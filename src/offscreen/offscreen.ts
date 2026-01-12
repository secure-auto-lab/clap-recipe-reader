import { ClapDetector } from '../utils/audioAnalysis'
import type { AudioAnalysisConfig } from '../utils/audioAnalysis'

const originalLog = console.log;
const originalError = console.error;

function forwardLog(type: 'log' | 'error', args: any[]) {
    // Convert args to string to ensure they can be sent via message
    const message = args.map(arg => {
        if (arg instanceof Error) {
            return JSON.stringify({ name: arg.name, message: arg.message }, Object.getOwnPropertyNames(arg));
        }
        return typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    }).join(' ');

    chrome.runtime.sendMessage({
        action: 'FORWARD_LOG',
        type,
        message: `[Offscreen] ${message}`
    }).catch(() => {
        // Ignore errors if background is not listening/ready
    });
}

console.log = (...args) => {
    originalLog.apply(console, args);
    forwardLog('log', args);
};

console.error = (...args) => {
    originalError.apply(console, args);
    forwardLog('error', args);
};

let detector: ClapDetector | null = null
let isRecording = false

// メッセージハンドリング
chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {
    if (message.action === 'START_RECORDING') {
        startRecording(message.config)
        sendResponse({ success: true })
    } else if (message.action === 'STOP_RECORDING') {
        stopRecording()
        sendResponse({ success: true })
    } else if (message.action === 'UPDATE_CONFIG') {
        forwardLog('log', ['[Offscreen] Received UPDATE_CONFIG', message.config]);
        if (detector) {
            detector.updateConfig(message.config)
            forwardLog('log', ['[Offscreen] Config updated:', detector.getConfig()]);
        }
        sendResponse({ success: true })
    }
})

async function startRecording(config: Partial<AudioAnalysisConfig> = {}) {
    if (isRecording) return

    try {
        if (detector) {
            detector.stop()
        }

        detector = new ClapDetector(config)
        // Monitor volume stats
        let lastLogTime = Date.now();
        let maxRms = 0;

        await detector.start(
            () => {
                // Single Clap (Down)
                chrome.runtime.sendMessage({ action: 'CLAP_DETECTED_DOWN' });
            },
            () => {
                // Double Clap (Up)
                chrome.runtime.sendMessage({ action: 'CLAP_DETECTED_UP' });
            },
            (volume) => {
                // Track max volume per second
                if (volume > maxRms) maxRms = volume;

                const now = Date.now();
                if (now - lastLogTime > 1000) {
                    if (maxRms > 0.01) {
                        // forwardLog('log', [`[ClapDetector] Mic Level (Max RMS): ${maxRms.toFixed(4)}`]);
                    } else if (maxRms === 0) {
                        forwardLog('log', ['[ClapDetector] Mic Level is 0 (SILENT). Check input device.']);
                    }
                    maxRms = 0;
                    lastLogTime = now;
                }
            }
        )
        isRecording = true
    } catch (error) {
        console.error('Offscreen recording error:', error)
    }
}

function stopRecording() {
    if (detector) {
        detector.stop()
        detector = null
    }
    isRecording = false
}
// Notify background that we are ready
chrome.runtime.sendMessage({ action: 'OFFSCREEN_LOADED' }).catch(() => { });
forwardLog('log', ['[Offscreen] Script Loaded & Ready']);
