// A guest has no Firebase identity. Only the opaque browser key, never the
// public owner ID or an email address, grants access to this separate save.
const TOKEN = /^tdg_[a-f0-9]{64}$/;
const LIFETIME_DAYS = 30;

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function tokenHash(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return hex(new Uint8Array(digest));
}

function guestSession(id) {
  return {
    user_id: id,
    user: { id, full_name: 'Guest', email: null, email_verified: false, auth_providers: [], sign_in_provider: 'guest' },
  };
}

export async function createGuest(request, env) {
  const key = request.headers.get('CF-Connecting-IP') || 'local';
  if (!env.GUEST_CREATION_LIMIT || !env.DB) {
    throw Object.assign(new Error('Guest service unavailable'), { code: 'DATABASE_UNAVAILABLE', status: 503 });
  }
  if (!(await env.GUEST_CREATION_LIMIT.limit({ key })).success) {
    throw Object.assign(new Error('Too many guests'), { code: 'GUEST_RATE_LIMITED', status: 429 });
  }
  const id = 'guest:' + crypto.randomUUID();
  const token = 'tdg_' + hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await tokenHash(token);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, email_verified, display_name) VALUES (?, ?, 0, 'Guest')").bind(id, id),
    env.DB.prepare("INSERT INTO profiles (user_id, profile_json) VALUES (?, '{}')").bind(id),
    env.DB.prepare(`INSERT INTO sessions (id, user_id, token_hash, expires_at)
      VALUES (?, ?, ?, datetime('now', '+${LIFETIME_DAYS} days'))`).bind(id, id, hash),
  ]);
  return { user: guestSession(id).user, token };
}

export async function readGuest(token, env, renew = false) {
  if (!TOKEN.test(token)) return null;
  const hash = await tokenHash(token);
  const condition = "token_hash = ? AND id = user_id AND user_id GLOB 'guest:*' AND expires_at > CURRENT_TIMESTAMP";
  const row = renew
    ? await env.DB.prepare(`UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP,
        expires_at = datetime('now', '+${LIFETIME_DAYS} days') WHERE ${condition} RETURNING user_id`).bind(hash).first()
    : await env.DB.prepare(`SELECT user_id FROM sessions WHERE ${condition}`).bind(hash).first();
  return row ? guestSession(row.user_id) : null;
}
