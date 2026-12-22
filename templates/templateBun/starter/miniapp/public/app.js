(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const badge = document.getElementById('status-badge');
  const envValue = document.getElementById('env-value');
  const userValue = document.getElementById('user-value');
  const backendValue = document.getElementById('backend-value');
  const pingBtn = document.getElementById('ping-btn');
  const actionResult = document.getElementById('action-result');

  const initData = tg && tg.initData ? tg.initData : '';

  function setBadge(text, state) {
    badge.textContent = text;
    badge.className = 'badge' + (state ? ' ' + state : '');
  }

  function applySafeArea() {
    if (!tg) return;
    const top =
      (tg.safeAreaInset && tg.safeAreaInset.top ? tg.safeAreaInset.top : 0) +
      (tg.contentSafeAreaInset && tg.contentSafeAreaInset.top ? tg.contentSafeAreaInset.top : 0);
    const bottom = tg.safeAreaInset && tg.safeAreaInset.bottom ? tg.safeAreaInset.bottom : 0;
    document.documentElement.style.setProperty('--safe-top', top + 'px');
    document.documentElement.style.setProperty('--safe-bottom', bottom + 'px');
  }

  if (tg) {
    tg.ready();
    tg.expand();
    applySafeArea();
    if (typeof tg.onEvent === 'function') {
      tg.onEvent('safeAreaChanged', applySafeArea);
      tg.onEvent('contentSafeAreaChanged', applySafeArea);
    }
  }

  async function init() {
    envValue.textContent = initData ? 'Telegram Mini App' : 'Browser preview';

    try {
      const healthRes = await fetch('./api/health', { cache: 'no-store' });
      const health = await healthRes.json();
      backendValue.textContent = health.ok ? health.runtime : 'Offline';
    } catch {
      backendValue.textContent = 'Unreachable';
      setBadge('Backend error', 'warn');
      return;
    }

    if (!initData) {
      userValue.textContent = 'Open in Telegram';
      setBadge('Preview mode', 'warn');
      return;
    }

    try {
      const meRes = await fetch('./api/me', {
        method: 'POST',
        headers: { 'X-Telegram-Init-Data': initData },
      });
      if (!meRes.ok) {
        setBadge('Auth failed', 'warn');
        userValue.textContent = 'Invalid initData';
        return;
      }
      const data = await meRes.json();
      const u = data.user;
      userValue.textContent = u
        ? [u.first_name, u.username ? '@' + u.username : ''].filter(Boolean).join(' ')
        : 'Verified';
      setBadge(data.is_owner ? 'Owner verified' : 'Verified', 'ok');
    } catch {
      setBadge('Verify error', 'warn');
    }
  }

  pingBtn.addEventListener('click', async () => {
    if (tg && tg.HapticFeedback) {
      tg.HapticFeedback.impactOccurred('light');
    }
    if (!initData) {
      actionResult.textContent = 'Open this Mini App inside Telegram to test signed requests.';
      return;
    }
    pingBtn.disabled = true;
    actionResult.textContent = 'Sending signed request…';
    try {
      const res = await fetch('./api/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': initData,
        },
        body: JSON.stringify({ message: 'Ping from Mini App!', notify: false }),
      });
      const data = await res.json();
      actionResult.textContent = data.ok
        ? 'Verified OK at ' + new Date(data.receivedAt).toLocaleTimeString()
        : data.error || 'Request rejected';
    } catch {
      actionResult.textContent = 'Network error.';
    } finally {
      pingBtn.disabled = false;
    }
  });

  init();
})();
