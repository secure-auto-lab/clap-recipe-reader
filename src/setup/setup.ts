document.getElementById('requestBtn')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('status');
    if (!statusEl) return;

    statusEl.textContent = '要求中...';
    statusEl.className = 'status';

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());

        statusEl.textContent = '成功しました！このタブを閉じて構いません。';
        statusEl.className = 'status success';

        // 少し待ってから閉じるのもありだが、ユーザーに閉じてもらう
    } catch (err) {
        console.error(err);
        statusEl.textContent = 'エラー: ' + err;
        statusEl.className = 'status error';
    }
});
