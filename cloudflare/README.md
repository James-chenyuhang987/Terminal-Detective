# Terminal Detective on Cloudflare

[Game overview](../README.md) · [Play on Cloudflare Pages](https://tdcase.pages.dev/) · [Worker site](https://terminal-detective-codex.terminal-detective.workers.dev/) · [Worker health](https://terminal-detective-codex.terminal-detective.workers.dev/api/cloudflare/status) · [Authentication configuration](https://terminal-detective-codex.terminal-detective.workers.dev/api/auth/config)

The [Worker](worker/index.js) serves the Vite build and handles `/api/*`. Firebase Authentication identifies the player. Cloudflare D1 stores profiles, investigation state and operation receipts under the Firebase UID. Cloudflare Pages serves the game at the root of `tdcase.pages.dev`. The GitHub Pages mirror serves it under the repository path. Both use the same Worker API, Firebase project and D1 database.

For a quick look at the game, follow the [office preview instructions](../README.md#run-locally). See the [frontend guide](../docs/frontend-architecture.md) for rendering and the [backend guide](../docs/backend-architecture.md) for how the Worker processes an investigation. The steps below cover setup and deployment.

## Local setup

Run commands from the repository root with Node.js 22.12 or later. Install dependencies with `npm ci`. The [lockfile](../package-lock.json) pins the tools and [wrangler.jsonc](../wrangler.jsonc) defines the Worker runtime, static assets and D1 binding.

### 1. Configure the client and Worker

Copy [.env.example](../.env.example) to `.env.local` if you do not already have a local configuration. Fill in the public values from your Firebase Web App.

```dotenv
VITE_APP_ID=terminal-detective
VITE_API_SERVER_URL=same-origin
VITE_FIREBASE_API_KEY=<web-api-key>
VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<project-id>
VITE_FIREBASE_APP_ID=<firebase-web-app-id>
```

Match these settings in [wrangler.jsonc](../wrangler.jsonc).

| Worker setting | Required value |
| --- | --- |
| `vars.APP_ID` | The game's `VITE_APP_ID`, which defaults to `terminal-detective`. |
| `vars.FIREBASE_PROJECT_ID` | The same project as `VITE_FIREBASE_PROJECT_ID`. |
| `vars.CORS_ALLOWED_ORIGINS` | Comma-separated exact origins for both Pages sites. Include `https://tdcase.pages.dev` for the short URL. Use an exact origin such as `https://james-chenyuhang987.github.io` without a path or trailing slash. |
| `d1_databases` | One binding named `DB` with a valid database ID and the [migrations directory](migrations/). |
| `ratelimits` | The `GUEST_CREATION_LIMIT` binding limits new guest profiles per IP to six per minute at each Cloudflare location. Existing profiles can still resume. |

The checked-in configuration points to the project's production resources. For an independent deployment, choose your own Worker name, Firebase project, D1 database and origins. If you change the database name, also update the D1 commands in [package.json](../package.json). Review the hostnames in the [OAuth check](../scripts/check-oauth.mjs) and the [production workflow](../.github/workflows/deploy-pages.yml).

The Worker accepts same-origin requests and HTTP requests from `localhost` and `127.0.0.1` during development. The [release validator](../scripts/release-config.mjs) still requires a nonempty list of allowed origins. Signed-in players send a Firebase ID token with each protected request.

### Embedded guest play

The embedded player offers guest play without an OAuth popup. The [guest service](worker/guest.js) uses the existing D1 `sessions` table. A POST to `/api/guest/session` creates a new owner under the reserved `guest:` prefix. The browser keeps an opaque key in site storage. D1 stores its hash. Returning with the key renews access for 30 days. Expiry ends access and does not delete the stored data.

Only guest renewal, `playerProfile` and `playerRun` accept guest keys. The same server rules and save limits apply. Account authentication and linking still require Firebase. Guest saves cannot be merged with account saves. Run `node --test tests/guestSession.test.js` to exercise isolation and expiry with an in-memory database.

### 2. Enable Google and GitHub

1. In Firebase Authentication, enable **Google** and **GitHub** only. Configure the Google app name and support email. Disable email/password, email links, anonymous sign-in and any other providers.
2. Authorize `localhost`, the Worker hostname and each frontend hostname in Firebase. Enter hostnames without paths or ports. Use `localhost` in the browser for local sign-in.
3. Create a GitHub OAuth App for the game. Set its homepage to the game URL and its callback to `https://<project-id>.firebaseapp.com/__/auth/handler`. For a custom auth domain, configure and verify that host and its callback separately.
4. Enter the GitHub client ID and secret in the Firebase GitHub provider settings. **Keep the client secret out of the repository, Wrangler and all `VITE_` variables.** The Worker uses Google's public certificates and needs no Firebase service-account key.
5. Enable one account per email and email enumeration protection. For an existing project, review recovery options for password-only players before disabling their sign-in method.

### 3. Start a local database and server

```bash
npm run release:check
npm run cloudflare:d1:local
npm run cloudflare:dev
```

The D1 command uses `--local`. Wrangler serves the built client and the API together. Open the local URL it prints, using `localhost` as the hostname. Check `/api/cloudflare/status` for `ok: true` and `/api/auth/config` for `ready: true`.

For frontend hot reload, set `VITE_API_SERVER_URL` to the running Worker's origin in `.env.local`, restart `npm run dev:5177` and visit [localhost:5177](http://localhost:5177/). Sign-ins and game actions use whichever backend you select.

## API surface

Protected routes require `Authorization: Bearer <Firebase ID token>`. Replace `:appId` with the Worker's `APP_ID`.

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /api/auth/config` | Public | Report the project, provider policy, D1 connection and schema readiness. |
| `GET /api/cloudflare/status` | Public | Check overall readiness. Returns HTTP 503 until the checks pass. |
| `GET /api/auth/session` | Token | Return the verified account and `firebase-cloudflare` backend identifier. |
| `POST /api/auth/logout` | Public | Acknowledge logout. The client signs out of Firebase. |
| `GET /api/apps/:appId/entities/User/me` | Token | Read the player's account and profile. |
| `POST /api/apps/:appId/functions/playerProfile` | Token | Claim a device session, read status or submit a profile command. |
| `POST /api/apps/:appId/functions/playerRun` | Token | Read an owned investigation or submit an action for the selected save. |
| `POST /api/apps/:appId/functions/detectiveRules` | Token | Retired. Authenticated requests receive HTTP 410 with `STATELESS_RULES_RETIRED`. Use `playerRun` for both investigation versions. |

Unknown `/api/*` paths return a JSON 404. Frontend routes fall back to the single-page app.

### Identity and sessions

[Token verification](worker/auth.js) checks the RS256 signature, key ID, issuer, audience, expiry, issue time, authentication time and UID. The current `firebase.sign_in_provider` must be `google.com` or `github.com`. Linking a provider does not authorize an old password session.

The Worker derives ownership from the UID. When a player has no verified email, D1 stores an internal `uid:` key with a hex-encoded UID in its unique email column. The API returns a null email and a false verification flag. A verified address collision between UIDs raises a conflict and leaves the saves separate.

The Worker caches Google certificates and shares refresh requests. Each attempt has a 3.5-second deadline including body parsing. Network errors and temporary HTTP 429, 500, 502, 503 or 504 responses get one retry. Unknown key IDs have a one-minute refresh limit. A failed refresh starts a five-second backoff.

### Investigation state and recovery

- For a write, the browser sends `action: "command"`, `command`, `session_id`, `operation_id` and `expected_revision`. Investigation commands also include `run_id`. D1 checks the active device session and revision before applying changes. The server calculates costs, findings, progress and rewards.
- Each operation ledger stores a hash of the command, its revisions and the original result. Retrying the same operation after a lost response returns that result alongside the current state. Reusing its ID for different input fails.
- A recorded business rejection returns HTTP 200 with `result.error` and advances the revision. Invalid command fields or forged snapshots return HTTP 400 without an economic write. Requests are limited to 32 KiB and stored profiles, runs and results to 512 KiB each.
- `start_case` charges the entry cost and creates a run atomically. Use `new_save: true` to keep the current investigation and start a separate one. Without it, a selected run yields `active_run_exists`. The account limit is 20 unsettled saves.
- `resume_run` selects an existing save without charging again. `settle_case` calculates rewards from a finished run and clears the selection only if that run was selected. Starting resources are granted once.
- The client requests investigation version 2 when the server advertises support. Omitting the version creates a version 1 run. Existing saves retain their rules. Both use `authority_version: 1` and the same [command and recovery protocol](../docs/backend-authority.md).

The browser keeps a pending receipt until confirmation. A device takeover makes the previous device read-only. Preserve pending receipts during recovery. Clearing browser data can erase unconfirmed operations. Confirmed saves remain in D1.

## Database migrations

> [!WARNING]
> [Migration 0002](migrations/0002_reset_for_firebase.sql) deleted legacy accounts, sessions and profiles during the original Firebase rollout. **Never rerun it against a database with player data.** Keep migration history intact.

For a new environment, confirm that the database is empty before applying the full chain. For an existing environment, check the account, database ID and applied migrations, prepare a backup and recovery plan, and review each pending migration separately. The remote command `npm run cloudflare:d1:remote` changes the configured live database. Normal builds, code deployments and smoke tests never run it.

| Migration | Effect |
| --- | --- |
| [0003](migrations/0003_profile_operations.sql) | Creates the profile operation ledger. |
| [0004](migrations/0004_authoritative_state.sql) | Adds versioned profiles, stored operation results, owned runs and their command ledger. |
| [0005](migrations/0005_run_library.sql) | Preserves runs and receipts, fills missing current-run pointers and replaces the single-run constraint with a library index. |

Readiness requires the `0005_run_library.sql` migration record, the expected tables, columns and primary keys, a complete unique index on `users.email` and cascading owner foreign keys. The Worker caches readiness for 15 seconds.

## Build and deploy

The [production workflow](../.github/workflows/deploy-pages.yml) runs on pushes to `main` and manual dispatch. All three jobs use the same 40-character commit SHA. New pushes queue behind an active deployment.

| GitHub Actions setting | Location |
| --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Repository variables containing the public Web App settings. |
| `CLOUDFLARE_API_TOKEN` | Repository secret with permission to deploy this Worker. |
| `CLOUDFLARE_PAGES_API_TOKEN` | Optional separate repository secret with Cloudflare Pages edit access for the target account. If absent, the existing deployment token needs that permission. |
| `CLOUDFLARE_ACCOUNT_ID` | Repository secret or variable for the target account. |

1. **Validate.** The Worker job checks credentials and installs dependencies. `npm run cloudflare:deploy` runs tests, type checking, lint, the security scan, release validation, the production build, the [public bundle audit](../scripts/check-investigation-public-build.mjs), a Wrangler dry run and `npm run auth:check` before publishing.
2. **Publish the Worker.** Wrangler ships the API and static assets together with `VITE_API_SERVER_URL=same-origin`. The workflow checks the published site and API before starting the two independent Pages jobs.
3. **Publish Cloudflare Pages.** Create the Direct Upload project `tdcase` once in the target account. The job builds with `VITE_BASE_PATH=/` and the Worker API origin, audits the bundle and publishes only `dist` using the locked Wrangler version. Running outside the checkout avoids inheriting the Worker configuration or a preview branch. The smoke test checks the production hostname.
4. **Publish GitHub Pages.** The mirror job builds the client with the Worker origin as its API URL. [Vite](../vite.config.js) derives the asset path from `GITHUB_REPOSITORY`, so a rename takes effect on the next build. The job checks the bundle, deploys the mirror and tests the exact Pages URL including the repository subpath. A failed check marks the job as failed. It does not roll back a published site.

For a local dry run, use `npm run cloudflare:check`. For a manual Worker release, `npm run cloudflare:deploy` runs the same preflight checks and publishes the Worker. Run the post-deployment checks separately. A manual Worker deployment leaves both Pages sites unchanged.

### Configuration checks

`npm run release:check` reads `.env`, `.env.local`, `.env.production` and `.env.production.local` in order. Later files take precedence. Shell and CI values override all files, including with empty strings. It rejects missing or placeholder values, malformed auth domains, invalid Web App IDs, project or application ID mismatches, invalid D1 bindings and unsafe origins.

`npm run auth:check` verifies the Firebase project number, authorized hosts and both OAuth authorization URLs and callbacks. It does not complete consent or exchange a token. To test real sign-in, use a test account with each provider, load a save, refresh, sign out and sign in again.

### Read-only release checks

[The smoke test](../scripts/smoke-production.mjs) uses public GET requests only. It checks both readiness endpoints, the exact `td-build` marker, the entry scripts, stylesheets, module preloads and their content types. It verifies that the entry bundle contains the expected application ID, Firebase project and API origin. Pages assets must stay under the deployed subpath.

Export `VITE_BUILD_SHA` for the published commit, `VITE_FIREBASE_PROJECT_ID` and `VITE_APP_ID` from the release configuration. Set `PAGE_URL` to the URL returned by the Pages deployment.

```bash
export SMOKE_API_URL=https://terminal-detective-codex.terminal-detective.workers.dev

SMOKE_TARGET=worker SMOKE_SITE_URL="$SMOKE_API_URL/" node scripts/smoke-production.mjs
SMOKE_TARGET=pages SMOKE_SITE_URL=https://tdcase.pages.dev/ node scripts/smoke-production.mjs
SMOKE_TARGET=pages SMOKE_SITE_URL="$PAGE_URL" node scripts/smoke-production.mjs
```

The test allows five rounds, ten seconds per request and 120 seconds overall. It waits 2, 4, 8 and 16 seconds between attempts so a new homepage and its assets have time to reach the same edge. Temporary network errors, HTTP 429 or 5xx responses, stale or missing assets and HTML returned in place of a script can trigger a retry. Invalid JSON, configuration mismatches, redirects, other incorrect content types and HTTP 403 fail immediately. The test never signs in or writes to D1.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| Sign-in fails before the provider opens | Check the frontend and Worker project IDs, authorized hostname and `/api/auth/config`. Allow pop-ups and retry. |
| The Worker returns 503 | Inspect the database and schema checks, binding and migration record. Avoid resetting the database. |
| An investigation becomes read-only | Check whether another device claimed the session. Preserve any pending receipt while resolving the conflict. |
| A page fails to load after release | The [client](../src/lib/chunkRecovery.js) attempts one cache-busting reload per 90-second window across failed lazy imports. Use **Load latest version** to retry manually. Reloading leaves receipts intact. |
