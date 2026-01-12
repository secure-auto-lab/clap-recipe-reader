/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ClapDetector, calculateRMS, DEFAULT_CONFIG } from './audioAnalysis';

// Global spies to verify calls independent of instance
const createBiquadFilterSpy = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    frequency: { value: 0 },
    type: 'lowpass'
}));

const getUserMediaSpy = vi.fn().mockResolvedValue({
    getTracks: () => [{ stop: vi.fn() }]
});

// Mock Web Audio API
class MockAudioContext {
    state = 'running';
    createAnalyser = vi.fn(() => ({
        fftSize: 2048,
        frequencyBinCount: 1024,
        smoothingTimeConstant: 0.3,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
    }));
    createMediaStreamSource = vi.fn(() => ({
        connect: vi.fn(),
        disconnect: vi.fn(),
    }));
    createBiquadFilter = createBiquadFilterSpy;
    resume = vi.fn();
    close = vi.fn();
}

global.AudioContext = MockAudioContext as any;

// Mock Navigator
Object.defineProperty(global, 'navigator', {
    value: {
        mediaDevices: {
            getUserMedia: getUserMediaSpy
        }
    },
    writable: true
});

describe('calculateRMS', () => {
    it('should calculate RMS correctly for silence', () => {
        const data = new Uint8Array(128).fill(128); // 128 is 0
        expect(calculateRMS(data)).toBe(0);
    });

    it('should calculate RMS correctly for max volume', () => {
        const data = new Uint8Array([0, 255]);
        const rms = calculateRMS(data);
        expect(rms).toBeGreaterThan(0.9);
    });
});

describe('ClapDetector', () => {
    let detector: ClapDetector;

    beforeEach(() => {
        // vi.useFakeTimers(); // MOVED TO SPECIFIC TEST
        // Clear global spies
        createBiquadFilterSpy.mockClear();
        getUserMediaSpy.mockClear();
        detector = new ClapDetector();
    });

    afterEach(() => {
        detector.stop();
        vi.clearAllMocks();
        vi.useRealTimers();
    });

    it('should initialize with default config', () => {
        expect(detector.getConfig()).toEqual(DEFAULT_CONFIG);
    });

    it('should start detection and connect audio graph with FILTER', async () => {
        const onClap = vi.fn();
        await detector.start(onClap, vi.fn());

        // Check main dependencies via global spies
        expect(getUserMediaSpy).toHaveBeenCalled();
        expect(createBiquadFilterSpy).toHaveBeenCalled();
    });

    it('should detect a clap when RMS exceeds threshold', async () => {
        vi.useFakeTimers(); // Enable here
        const onClap = vi.fn();
        await detector.start(onClap, vi.fn());

        const analyserMock = (detector as any).analyser;

        // 1. Initial Silence
        vi.setSystemTime(new Date(1000));
        analyserMock.getByteTimeDomainData.mockImplementation((array: Uint8Array) => {
            array.fill(128);
        });
        vi.advanceTimersByTime(20);

        // 2. Loud Clap
        vi.setSystemTime(new Date(2000)); // Advance > 150ms debounce
        analyserMock.getByteTimeDomainData.mockImplementation((array: Uint8Array) => {
            array.fill(255);
        });
        vi.advanceTimersByTime(20);

        // 3. Silence (Wait for validation)
        analyserMock.getByteTimeDomainData.mockImplementation((array: Uint8Array) => {
            array.fill(128);
        });

        vi.advanceTimersByTime(700); // Wait 700ms

        expect(onClap).toHaveBeenCalled();
    });
});
