const GUEST_KEY = 'td_guest_v1';

function error(feedbackCode) {
  return Object.assign(new Error(feedbackCode), { feedbackCode });
}

export function hasGuestSave() {
  try { return Boolean(localStorage.getItem(GUEST_KEY)); } catch { return false; }
}

// An invalid or unavailable save must never silently create a different owner.
export async function openGuestSession(serverUrl, { fetchImpl = fetch, storage = undefined } = {}) {
  let token;
  try {
    storage ??= localStorage;
    token = storage.getItem(GUEST_KEY);
    if (!token) {
      // Do not allocate a profile when the frame cannot persist its key.
      storage.setItem(GUEST_KEY + ':probe', '1');
      storage.removeItem(GUEST_KEY + ':probe');
    }
  } catch {
    throw error('browser_unsupported');
  }
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  let response;
  try {
    response = await fetchImpl(serverUrl + '/api/guest/session', {
      method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(12000),
    });
  } catch { throw error('network'); }
  const data = await response.json().catch(() => null);
  if (response.status === 401 && token && data?.code === 'GUEST_EXPIRED') {
    try {
      if (storage.getItem(GUEST_KEY) === token) storage.removeItem(GUEST_KEY);
    } catch { throw error('browser_unsupported'); }
    throw error('guest_expired');
  }
  if (response.status === 429) throw error('rate_limited');
  if (!response.ok) throw error('network');
  if (data?.user?.sign_in_provider !== 'guest' || !data.user.id?.startsWith('guest:')
    || !/^tdg_[a-f0-9]{64}$/.test(token || data.token)) throw error('invalid_credential');
  if (!token) {
    try {
      if (!storage.getItem(GUEST_KEY)) storage.setItem(GUEST_KEY, data.token);
      token = storage.getItem(GUEST_KEY);
    } catch { throw error('browser_unsupported'); }
    if (token !== data.token) throw error('guest_retry');
  }
  return { user: data.user, token };
}
