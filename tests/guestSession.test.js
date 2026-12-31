import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker/index.js';
import { authInternals } from '../cloudflare/worker/auth.js';
import { openGuestSession } from '../src/lib/guestSession.js';
import { authorityDB, SESSION_ID, USER_ID } from './cloudflareAuthorityDB.js';

const site = 'https://tdcase.pages.dev';
const server = 'https://worker.example';
const profile = '/api/apps/terminal-detective/functions/playerProfile';
const run = '/api/apps/terminal-detective/functions/playerRun';

function harness(t) {
  const DB = authorityDB();
  t.after(() => DB.sqlite.close());
  const env = {
    APP_ID: 'terminal-detective', FIREBASE_PROJECT_ID: 'fixture-test', DB, CORS_ALLOWED_ORIGINS: site,
    GUEST_CREATION_LIMIT: { limit: async () => ({ success: true }) },
  };
  const request = (path, token, body, origin = site) => worker.fetch(new Request(server + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { origin, 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }), env);
  const open = (token, origin) => request('/api/guest/session', token, {}, origin);
  return { DB, env, request, open };
}

test('guest progress survives reopening and stays separate from other guests and Firebase', async t => {
  const { DB, request, open } = harness(t);
  const original = DB.profile(USER_ID);
  const response = await open();
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const a = await response.json();
  const b = await (await open()).json();
  assert.notEqual(a.user.id, b.user.id);
  assert.match(a.token, /^tdg_[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(DB.sqlite.prepare('SELECT * FROM sessions').all()).includes(a.token));
  const claim = { action: 'claim_session', session_id: SESSION_ID };
  for (const guest of [a, b]) {
    const state = await (await request(profile, guest.token, claim)).json();
    assert.equal(state.account.id, guest.user.id);
    assert.equal(state.active_run, null);
  }
  const started = await (await request(profile, a.token, {
    session_id: SESSION_ID, action: 'command', command: { type: 'start_case', case_id: 'Lvl_01', investigation_version: 2 },
    operation_id: 'guest-start-case-0001', expected_revision: 0,
  })).json();
  const runId = started.result.run.id;
  const status = { action: 'status', session_id: SESSION_ID, run_id: runId };
  assert.equal((await request(run, a.token, status)).status, 200);
  assert.equal((await request(run, b.token, status)).status, 404);
  const resumed = await (await open(a.token)).json();
  assert.deepEqual(resumed, { user: a.user });
  assert.equal((await (await request(profile, a.token, claim)).json()).active_run.id, runId);
  assert.equal((await (await request(profile, b.token, claim)).json()).active_run, null);
  assert.deepEqual(DB.profile(USER_ID), original);
  assert.equal(DB.count('sessions'), 2);
});

test('guest keys cannot be used for account requests or select an account ID', async t => {
  const { request, open, DB } = harness(t);
  const { user, token } = await (await open()).json();
  for (const path of ['/api/auth/session', '/api/apps/terminal-detective/entities/User/me']) {
    assert.equal((await request(path, token)).status, 401);
  }
  assert.throws(() => authInternals.validateClaims({ sub: user.id }, 'fixture-test'), { code: 'INVALID_FIREBASE_TOKEN' });
  assert.equal((await open(user.id)).status, 401);
  assert.equal((await open('tdg_' + 'a'.repeat(64))).status, 401);
  DB.sqlite.prepare('UPDATE sessions SET user_id = ?').run(USER_ID);
  assert.equal((await open(token)).status, 401);
  assert.equal((await request(profile, token, { action: 'claim_session', session_id: SESSION_ID })).status, 401);
  assert.equal(DB.count('sessions'), 1);
});

test('unknown origins, expired keys and creation limits never allocate replacement profiles', async t => {
  const { DB, open, env } = harness(t);
  assert.equal((await open(null, 'https://other.example')).status, 403);
  const { token } = await (await open()).json();
  env.GUEST_CREATION_LIMIT.limit = async () => ({ success: false });
  assert.equal((await open()).status, 429);
  assert.equal((await open(token)).status, 200);
  DB.sqlite.exec("UPDATE sessions SET expires_at = datetime('now', '-1 second')");
  assert.equal((await open(token)).status, 401);
  assert.equal(DB.count('sessions'), 1);
  assert.equal(DB.count('users'), 3);
});

test('guest browser sends the saved key only as a header, and never replaces it on a network failure', async t => {
  const { env, DB } = harness(t);
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  const fetchImpl = (url, options) => {
    assert.equal(url, server + '/api/guest/session');
    return worker.fetch(new Request(url, { ...options, headers: { ...options.headers, origin: site } }), env);
  };
  const open = () => openGuestSession(server, { storage, fetchImpl });
  const first = await open();
  await assert.rejects(openGuestSession(server, { storage, fetchImpl: async () => { throw new Error(); } }), { feedbackCode: 'network' });
  assert.deepEqual(await open(), first);
  DB.sqlite.exec("UPDATE sessions SET expires_at = datetime('now', '-1 second')");
  await assert.rejects(open(), { feedbackCode: 'guest_expired' });
  assert.equal(values.size, 0);
  assert.equal(DB.count('sessions'), 1);
});

test('storage restrictions do not allocate an inaccessible guest and generic 401s keep the key', async () => {
  let requests = 0;
  const blocked = { getItem: () => null, setItem: () => { throw new Error('read only'); } };
  const fetchImpl = async () => { requests++; return Response.json({}, { status: 401 }); };
  await assert.rejects(openGuestSession(server, { storage: blocked, fetchImpl }), { feedbackCode: 'browser_unsupported' });
  assert.equal(requests, 0);
  let saved = 'tdg_' + '9'.repeat(64);
  const storage = { getItem: () => saved, removeItem: () => { saved = null; } };
  await assert.rejects(openGuestSession(server, { storage, fetchImpl }), { feedbackCode: 'network' });
  assert.equal(requests, 1);
  assert.ok(saved);
});
