(() => {
  const button = document.getElementById('install-app');
  const help = document.getElementById('install-help');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let pendingPrompt;
  const installed = () => standalone.matches || navigator.standalone === true;
  function update() {
    button.hidden = installed() || !pendingPrompt;
    help.hidden = installed();
    help.textContent = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      ? 'Installer fra Safari: Del → Legg til på Hjem-skjermen.'
      : 'Du kan også installere appen fra nettleserens meny når den støtter det.';
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pendingPrompt = event;
    update();
  });
  button.addEventListener('click', async () => {
    if (!pendingPrompt) return;
    const prompt = pendingPrompt;
    pendingPrompt = null;
    button.hidden = true;
    try { await prompt.prompt(); await prompt.userChoice; }
    catch { /* The browser may withdraw an expired install prompt. */ }
    update();
  });
  window.addEventListener('appinstalled', () => { pendingPrompt = null; button.hidden = true; help.hidden = true; });
  standalone.addEventListener('change', update);
  update();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
        .catch(error => console.warn('Service worker registration failed', error));
    });
  }

  const dialog = document.getElementById('app-update');
  const currentRelease = document.querySelector('meta[name="fmtm-release"]')?.content;
  if (!dialog || !currentRelease) return;

  let checking = false;
  let availableRelease;
  const demoRelease = document.querySelector('meta[name="fmtm-show-update-once"]')?.content;
  const seenKey = 'fmtm-update-popup-seen';
  let demoSeen = new URL(location.href).searchParams.get('release') === currentRelease;
  try {
    demoSeen ||= localStorage.getItem(seenKey) === currentRelease;
    if (demoSeen && demoRelease === currentRelease) localStorage.setItem(seenKey, currentRelease);
  } catch {
    // Keep the one-time state for the current page if storage is unavailable.
  }

  function showUpdate(release) {
    if (document.hidden || document.querySelector('dialog[open]')) return false;
    availableRelease = release;
    dialog.returnValue = '';
    dialog.showModal();
    return true;
  }

  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'update' || !availableRelease) return;
    const url = new URL(location.href);
    url.searchParams.set('release', availableRelease);
    location.replace(url.href);
  });

  async function checkForRelease() {
    if (document.hidden || checking || dialog.open) return;
    checking = true;
    try {
      const url = new URL('./index.html', location.href);
      url.searchParams.set('check-release', Date.now());
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) return;
      const latest = new DOMParser().parseFromString(await response.text(), 'text/html');
      const release = latest.querySelector('meta[name="fmtm-release"]')?.content;
      if (release && release !== currentRelease) {
        showUpdate(release);
      } else if (release === currentRelease && demoRelease === currentRelease && !demoSeen && showUpdate(release)) {
        demoSeen = true;
        localStorage.setItem(seenKey, currentRelease);
      }
    } catch {
      // Keep the current version available while offline.
    } finally {
      checking = false;
    }
  }

  document.addEventListener('visibilitychange', checkForRelease);
  window.addEventListener('pageshow', checkForRelease);
})();
