// Independent of the hashed module graph. A newly deployed HTML page can
// arrive before its entry script, so React's error boundary cannot help yet.
window.addEventListener('load', () => {
  const boot = document.getElementById('td-boot');
  if (!boot) return;
  const url = new URL(window.location.href);
  const status = boot.querySelector('[role="status"]');
  const failed = '游戏未能载入，请检查网络后重试。 / Check your connection and reload.';
  if (url.searchParams.has('__td_reload')) {
    status.textContent = failed;
    return;
  }
  status.textContent = '游戏资源暂不可用，稍后自动重试。 / Retrying shortly…';
  window.setTimeout(() => {
    if (!boot.isConnected) return;
    status.textContent = failed;
    if (!navigator.onLine) return;
    url.searchParams.set('__td_reload', Date.now().toString(36));
    window.location.replace(url.href);
  }, 10000);
}, { once: true });
