# Backend architecture

[中文版](#中文版) · [Game overview](../README.md#technical-overview) · [Frontend architecture](frontend-architecture.md) · [Deployment guide](../cloudflare/README.md) · [Protocol reference](backend-authority.md)

A **case** defines a story. A **run** records one player’s attempt. Two saves of *Neon Blood* share a case ID and can have different evidence, action points (AP) and outcomes. This guide follows one command through authentication, rules, storage and recovery.

[Request routing](#request-routing) · [Identity and device ownership](#identity-and-device-ownership) · [Command contract](#command-contract) · [One inspection from request to receipt](#one-inspection-from-request-to-receipt) · [Storage and concurrent writes](#storage-and-concurrent-writes) · [Save lifecycle](#save-lifecycle) · [Case rules and browser data](#case-rules-and-browser-data) · [Failure handling](#failure-handling) · [Local replay exercise](#local-replay-exercise) · [Verify a change](#verify-a-change)

## Request routing

The [Worker entry point](../cloudflare/worker/index.js) dispatches API requests before the static asset fallback. A Worker-hosted page uses its own origin. Cloudflare Pages and GitHub Pages both send requests to the Worker origin. Only GitHub Pages uses the repository directory in asset URLs. Compare the API origin, application ID and Firebase project separately when diagnosing a deployment.

```mermaid
flowchart TD
    W[Worker site] --> R[Worker router]
    P[Pages client] --> R
    R -->|Public| H[Readiness checks]
    R -->|Bearer token| F[Firebase verification]
    F --> A[Profile handler]
    F --> B[Run handler]
    A --> C[Account rules and settlement]
    B --> D[Versioned investigation rules]
    C --> E[D1 conditional batch]
    D --> E
    E --> S[Current public state and result]
```

The application prefix below is `/api/apps/:appId`. Replace `:appId` with the configured `APP_ID`. The [deployment guide](../cloudflare/README.md#api-surface) includes the full route list.

| Method and path | Responsibility | First diagnostic |
| --- | --- | --- |
| `GET /api/auth/config` | Return the configured project, provider policy and database checks. | Inspect `ready` and individual checks even when HTTP succeeds. |
| `GET /api/cloudflare/status` | Aggregate readiness. | A failed check yields 503. Separate Firebase configuration, connectivity and schema. |
| `GET /api/auth/session` | Verify the bearer token and return the account. | A valid sign-in still needs a profile device session for commands. |
| `GET …/entities/User/me` | Read account and profile data. | Verify that the app prefix matches the client. |
| `POST …/functions/playerProfile` | Claim a session, read account status or issue an account command. | Inspect `profile_revision`, `active_run` and `run_library` together. |
| `POST …/functions/playerRun` | Read a run or issue a command against one run. | Compare `run.id`, `run.revision` and the pending request. |
| `POST …/functions/detectiveRules` | Retired stateless endpoint. | Authenticated requests return 410 with `STATELESS_RULES_RETIRED`. Both investigation versions use `playerRun`. |

Preflight requests use `OPTIONS`. The origin check accepts the Worker origin, HTTP localhost or 127.0.0.1 during development, and configured origins in `CORS_ALLOWED_ORIGINS`. A Pages origin contains the scheme and host only. A repository path in that setting breaks matching. CORS controls browser access to responses. The handlers still authenticate every protected request. Authority responses use `Cache-Control: no-store`.

## Identity and device ownership

[auth.js](../cloudflare/worker/auth.js) extracts the Firebase ID token from the Authorization header. The [provider policy](../src/lib/authProviders.js) allows `google.com` and `github.com`. The current `firebase.sign_in_provider` must qualify even when the account has other linked identities.

1. Require an RS256 header with a key ID. Resolve it against Google's Secure Token certificates. Concurrent refreshes share one promise. Key retrieval has a 3.5-second timeout per attempt and up to two attempts for transient failures. A failed refresh backs off for five seconds. Refreshes for unknown key IDs are throttled for 60 seconds.
2. Use `jose` to verify the signature, audience and issuer against `FIREBASE_PROJECT_ID`. Validate subject, issue time, authentication time and expiry. An unavailable certificate service can yield `FIREBASE_KEYS_UNAVAILABLE`. Repeated sign-in prompts cannot fix this dependency.
3. Use the subject as the owner UID. Only a verified address is exposed as email. An account without one gets a private storage value for the database's unique email column. Conflicting verified addresses produce `FIREBASE_PROFILE_CONFLICT`. The system keeps save ownership tied to UID.
4. A profile `claim_session` sets `active_session_id` and reads back the row. Subsequent status and command calls supply `session_id`. Another claim can replace that value. The previous device then receives `SESSION_TAKEN`. A session ID alone cannot establish user identity.

**Readiness has a narrower scope than sign-in.** The Worker caches its database check for 15 seconds. It verifies the migration record, tables, required columns, primary keys, email uniqueness and owner relationships. Provider flags describe configuration and policy. [OAuth checks](../scripts/check-oauth.mjs) exercise authorization URLs and callbacks. To verify consent and restoration end to end, use an authorized test account for each provider and reopen a saved investigation after signing out and back in.

## Command contract

Use the [envelope parser](../cloudflare/worker/authorityStore.js) and the [protocol reference](backend-authority.md) together. An outer `action` selects a handler operation. The nested `command.type` selects a game rule. For example, a profile request to resume a save puts `run_id` inside `command`, while a run request puts `run_id` at the top level.

| Field | Scope and invariant |
| --- | --- |
| `case_id` | Story catalog key. Multiple runs may share it. |
| `run_id` | One attempt created by the Worker. Query with the authenticated UID. |
| `session_id` | Current device claim. Required even for run status. |
| `operation_id` | Unique per owner within the profile or run ledger. The run ledger shares this namespace across all of that owner's saves. |
| `expected_revision` | Nonnegative safe integer copied from the last confirmed snapshot of the resource being changed. |
| `turn_count` | Gameplay counter. Requesting an offer can increment the run revision while leaving this counter unchanged. |

[body.js](../cloudflare/worker/body.js) checks declared length and counts incoming bytes while streaming. The envelope limit is 32 KiB. The iterative depth check starts at zero and rejects nested containers above depth 16. Session, operation and run IDs use 16–128 characters from `A-Z`, `a-z`, `0-9`, dot, underscore, colon and hyphen. Case and option IDs have separate rules. Profiles, runs and individual stored results each have a 512 KiB serialized UTF-8 limit.

The parser rejects extra envelope keys and the old `action: patch`. [Profile commands](../server/gameAuthority/profileCommands.js) validate fields such as the identity patch, team configuration, purchases and rewards. The client requests an item and quantity. Prices and available resources come from server state. [Run validation](../server/gameAuthority/runAuthority.js) uses the stored investigation version to choose the accepted command fields.

Three version numbers travel together. `authority_version: 1` describes the command protocol. `save_library_version: 1` describes the summary format. `supported_investigation_versions: [1, 2]` advertises the rules available for new attempts. Omitting `investigation_version` at creation selects V1. Loading an older run preserves its rules.

## One inspection from request to receipt

The [field panel](../src/components/game/investigation/InvestigationFieldPanel.jsx) can display a public observation without a write. Verification methods need a quote. The example starts from a fresh investigation, with illustrative identifiers.

```mermaid
sequenceDiagram
    participant UI as Field panel
    participant API as Worker
    participant DB as D1
    UI->>API: inspect_options at revision 0
    API->>DB: Store offer and receipt at revision 1
    API-->>UI: Investigator packs and option IDs
    UI->>API: inspect at revision 1, operation A
    API->>DB: Commit state and receipt at revision 2
    Note over UI,API: Response lost after commit
    UI->>API: Retry A at original revision 1
    API->>DB: Read receipt and current run
    API-->>UI: Original result and current snapshot
```

```json
{
  "action": "command",
  "session_id": "example-session-01",
  "run_id": "example-run-id-01",
  "operation_id": "example-operation-a",
  "expected_revision": 1,
  "command": {
    "type": "inspect",
    "lang": "en",
    "option_id": "example-offer-card"
  }
}
```

1. **Offer.** `inspect_options` takes `target_id`. [V2 rules](../server/investigationV2/rules.js) check the target and build `packs[agent_id].cards`. Each card binds a method and executor to a price, stamina requirement, availability and review flag. The offer is stored against the resulting revision. An intervening command can invalidate it.
2. **Choice.** Copy `option_id` from the selected card. The handler verifies session and ownership, then looks for a prior operation. A fresh write requires an unsettled, selected run at the requested revision. The rule checks the saved offer and resolves the card. The client cannot supply its own AP cost or evidence.
3. **Outcome.** A fresh paid check advances the turn and charges the executor. A completed review consumes neither AP nor stamina and advances no turn. An unsuitable method can spend the quoted resources and increase confusion. On saves with scoped inspections, a valid preliminary finding credits up to one AP actually paid toward full verification of that object. This credit cannot move between objects.
4. **Confirmation.** [run.js](../cloudflare/worker/run.js) persists the operation result and new snapshot together. The response contains `result` for this operation and `run` for the current state. A matching retry sets `replayed: true`. If another action has since advanced the run, the returned state may be newer than the result. Refresh expired offers before another choice.

## Storage and concurrent writes

Start with the [profile ledger](../cloudflare/migrations/0003_profile_operations.sql), [authority schema](../cloudflare/migrations/0004_authoritative_state.sql) and [library migration](../cloudflare/migrations/0005_run_library.sql). Read the final schema in migration order. In particular, the last migration removes an earlier uniqueness restriction.

| Table | Identity and stored values | Invariant |
| --- | --- | --- |
| `users` | Firebase UID, storage address and display metadata | The account owns all profile and run rows. |
| `profiles` | One row per user, `profile_json`, `profile_revision`, `active_session_id`, `authority_version` | Selection lives inside the JSON as `active_run_id`. Session ownership lives in a column. |
| `profile_operations` | Owner plus operation ID, base and result revisions, `patch_hash`, `result_json` | The historical hash column now identifies a command. A run's start operation references this ledger. |
| `player_runs` | Run ID, owner, `start_operation_id`, snapshot, revision, settlement marker and timestamps | One start operation can create only one run for its owner. |
| `run_operations` | Owner plus operation ID, run ID, revisions, `command_hash`, `result_json` | A composite foreign key ties the operation to an owned run. The result revision equals the base plus one. |

**How a retry is identified.** The store recursively sorts object keys, preserves array order and hashes the serialized command with SHA-256. A matching receipt needs the same base revision, a result revision exactly one higher and a stored result. A run retry also needs the same run ID. The outer session can change after reconnecting. Changing `lang` inside the command, swapping ordered answers or changing the expected revision changes the comparison. Preserve the original payload for recovery.

**How a write wins.** Each handler reads a snapshot and computes a candidate outcome. The D1 batch uses conditional statements so a second writer cannot commit a candidate derived from stale data.

1. Insert a receipt with `INSERT OR IGNORE … SELECT … WHERE EXISTS`. A run write checks owner, run revision, unsettled state, active device and the profile revision read earlier. The profile revision guards against switching saves between the initial selection check and the batch.
2. Update the snapshot only if the expected revision still matches and the exact receipt exists. A profile batch can additionally insert a new run or mark a specific run settled before updating the profile. Those statements depend on the same operation.
3. Inspect the affected rows. If the final update changed zero rows, reread the receipt and current state. A matching concurrent request can be replayed. A different command using the same ID conflicts. A competing operation with another ID generally leaves a stale revision.

Consider two tabs sending A and B at run revision 4. If A commits first, the run becomes 5. Retrying A at 4 can return its result. B at 4 has no matching receipt and needs fresh state. Automatically changing B to 5 would apply an old choice under potentially different conditions. If the player has selected another save, A can still be reconciled after session and ownership checks. A fresh B against the old save gets `RUN_NOT_SELECTED`.

## Save lifecycle

[profileAuthority.js](../cloudflare/worker/profileAuthority.js) coordinates operations across account and investigation data. The two revision counters are independent. Starting a run advances the profile revision and creates run revision zero. Requesting a method changes the run revision. Settlement changes both.

1. **Initialize.** On first access the store creates a missing profile row and normalizes its contents once. The conditional conversion checks the old JSON and revision. A damaged record raises an error. Resetting it to a new profile could duplicate starting resources or disconnect a paid run.
2. **Start.** `start_case` checks the selected save and the limit of 20 unsettled runs. Without `new_save: true`, an existing selection produces `active_run_exists`. A full library produces `save_library_full`. `prepareCaseStart` validates team and entry resources. A successful batch commits the cost, start receipt, new run and selection. The capacity check also runs inside the batch.
3. **Browse.** `runLibrary` validates the JSON envelopes and projects a fixed set of columns using SQLite JSON functions. It fetches up to 20 unsettled and the latest 20 settled summaries, ordered by update time, creation time and ID. This display limit does not delete older records. SQLite timestamps without a suffix are interpreted as UTC. The selected run has a separate full public projection.
4. **Switch.** `resume_run` checks ownership and settlement and changes the selection without another entry fee. A missing legacy pointer can fall back to the formerly unique unsettled run. An explicit null means no selection. Preserve this difference during migrations.
5. **Finish.** A completed, failed or abandoned investigation may await settlement. `deriveRunSummary` checks the completion timestamp and filters destroyed clues. For a successful run it validates and judges the saved final report again. The client sends a run ID to `settle_case`. The server derives the summary, XP and rewards.
6. **Settle once.** The batch verifies the candidate run revision and unsettled flag, sets the settlement operation ID, increments the run revision and updates the profile. Selection clears only if it still points to this run. Replaying the same operation returns its receipt. A new settlement request against an already settled run returns a duplicate outcome without paying again.

## Case rules and browser data

[runAuthority.js](../server/gameAuthority/runAuthority.js) validates a command, checks run status and clones the input before applying a rule. A pending crisis permits only `crisis`, `recover` or `abandon`. A crashed investigation permits only `recover` or `abandon`. The legacy path uses [V1 rules](../server/detectiveRules/) and [action settlement](../server/gameAuthority/runSettlement.js). V2 dispatches to [investigation rules](../server/investigationV2/rules.js).

| V2 action | Valid input and effect |
| --- | --- |
| `travel` | Require a known adjacent zone with an open entrance. Moving to the current zone yields `traveled: false`. Successful movement updates the visited set and clears offers. |
| `interrogation_options` and `question` | Obtain options for the NPC, then submit the NPC and question IDs. Use the available executor when applicable. Testimony progression depends on the saved interview rules. |
| `link` | Supply exactly two clue IDs and one relation, `supports`, `contradicts` or `precedes`. A proposed relation still needs a rule match. |
| `puzzle` | Supply 1–12 answer IDs. The server uses the stored reconstruction and checks availability, resources and result. |
| `report` | Supply four choice IDs and all four arrays in `evidence_by_dimension`. Each array permits 0–9 IDs. An empty group can pass structural validation and still fail the evidence check. V1 requires a flat list of 1–4 evidence IDs. |

**Scoring.** The V2 judge checks the conclusions and the attached evidence for opportunity, method, motive and timeline. For each dimension at least one accepted route must be complete. A route requiring two clues needs both attached in that group. Merely discovering them cannot satisfy the report. An incorrect or insufficient submission receives D. A passing report earns C, a completed reconstruction raises that to B, at least two alternative exclusions raise it to A, and the independent hidden clue raises an A to S.

A rejected report records an attempt, clears offers and returns feedback. Evidence-only corrections depend on the stored policy. Other penalties can affect AP, reputation and confusion. The [explanation module](../server/investigationV2/reportExplanation.js) describes submitted evidence. Keep feedback limited to information the player has earned. Check [inspection content](../server/investigationV2/inspectionContent.js) before assuming preliminary findings exist. This feature currently requires V2, *Red Butterfly* (`Lvl_03`), design revision 1 and the matching inspection revision.

**Two filters protect the player experience.**

- At build time, the [Vite projection](../scripts/browser-case-projection.mjs) transforms the three case catalog modules in the browser graph. It clears conflict dictionaries and clue descriptions, substitutes neutral keywords and sets weights to `MEDIUM`. The plugin expects literal arrays and objects. Node and Wrangler retain the original data.
- At response time, `publicRun` copies allowed fields, exposes checkpoint count and fills `state.revealed_clues` only for unlocked IDs, including localized text. `publicInvestigation` supplies visible targets, requirements, testimony and the current public goal. The save picker receives summaries. [The build audit](../scripts/check-investigation-public-build.mjs) checks browser imports and compiled JavaScript for private material. The source repository itself contains story spoilers.

## Failure handling

Distinguish HTTP status, the top-level error code, and a recorded `result.error`. For example, an unknown command field fails before the rule executes. A correctly shaped inspection referencing an expired offer reaches the rule and can be recorded as `STALE_OPTIONS`. A D-grade report is a judged submission with its own critique and penalty.

| Observation | Meaning and recovery |
| --- | --- |
| 200 with `result.error` | A recorded rejection. Apply the returned revision. For `STALE_OPTIONS`, fetch fresh methods and select again. |
| 400 or 413 before writing | Check field names, version, nesting, request bytes and serialized state size. A rejected input has no new gameplay receipt. |
| 401 or 403 | Check bearer token, project, provider and whether the failed request was a CORS preflight. The client can refresh a token once on 401. |
| 404 `RUN_NOT_FOUND` | Verify the owner and selected run ID. A different owner cannot load the save. |
| 409 `STALE_PROFILE` or `STALE_RUN` | Refresh the corresponding resource. Keep profile and run revisions separate. |
| 409 `RUN_NOT_SELECTED` or `RUN_SETTLED` | Refresh the library and select an eligible run. Check for an existing receipt before treating an earlier action as lost. |
| 409 `SESSION_TAKEN` | Stop issuing writes on this device. Reconnect through the profile flow. |
| 409 `OPERATION_ID_REUSED` | Compare the original revision, run and exact command with the local record. Never use the same ID for a revised choice. |
| 500 `RUN_DATA_CORRUPT` | Check persisted JSON and timestamps in an isolated copy. Preserve the original records. |
| 503 or network timeout | The commit may already exist. [The run client](../src/game/playerRun.js) preserves the request for reconciliation. Retry the same operation after connectivity and ownership are restored. |

For diagnostics, collect the endpoint, command type, HTTP status, error code, revision pair and replay flag. Use synthetic identifiers in shared reports. Exclude bearer tokens, player email, full snapshots and private case answers.

## Local replay exercise

Run this block from the repository root after installing dependencies. Use Node.js 22.13+ or a newer release with `node:sqlite` enabled. The [fixture](../tests/cloudflareAuthorityDB.js) creates an in-memory SQLite database, supplies a test session and injects its device ID into requests. The example calls the actual handlers directly. It exercises rules, SQL and receipts without a deployed Worker, OAuth or a production database.

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { authorityDB, request, session } from './tests/cloudflareAuthorityDB.js'
import { handleProfileFunction } from './cloudflare/worker/profile.js'
import { handleRunFunction } from './cloudflare/worker/run.js'

const DB = authorityDB()
async function send(handler, body) {
  const response = await handler(request(body), { DB }, session)
  const data = await response.json()
  assert.equal(response.status, 200, data.code)
  assert.ok(!data.result?.error, data.result?.error)
  return data
}
const { active_run: start } = await send(handleProfileFunction, {
  action: 'command', operation_id: 'local-demo-start-001',
  expected_revision: DB.profile().profile_revision,
  command: { type: 'start_case', case_id: 'Lvl_01',
    investigation_version: 2, new_save: true }
})
const target = start.investigation.targets.find(t =>
  t.zone_id === start.state.current_zone && t.available && !t.completed)
assert.ok(target)
const make = (id, rev, command) => ({
  action: 'command', operation_id: id, run_id: start.id,
  expected_revision: rev, command
})
const offer = await send(handleRunFunction, make('local-demo-offer-001',
  start.revision, { type: 'inspect_options', target_id: target.target_id }))
const card = Object.values(offer.result.packs)
  .flatMap(pack => pack.cards).find(c => c.available && !c.review)
assert.ok(card)
const attempt = make('local-demo-inspect-001', offer.run.revision,
  { type: 'inspect', option_id: card.option_id })
const first = await send(handleRunFunction, attempt)
const again = await send(handleRunFunction, attempt)
const trace = [start, offer.run, first.run, again.run].map(r =>
  [r.revision, r.state.turn_count, r.state.action_points_left])
console.table(trace)
assert.deepEqual(trace.map(([r, t]) => [r, t]), [[0,0],[1,0],[2,1],[2,1]])
assert.equal(trace[1][2] - trace[2][2], card.ap_cost)
assert.equal(again.replayed, true)
assert.deepEqual(again.result, first.result)
assert.deepEqual(trace[2], trace[3])
assert.equal(DB.count('run_operations'), 2)
DB.sqlite.close()
JS
```

Read each row as revision, turn and remaining AP. In the default fixture the sequence was `(0, 0, 20)`, `(1, 0, 20)`, `(2, 1, 19)`, `(2, 1, 19)`. The assertion compares the charge to the live quote so a future price change is visible in the trace. There are two run receipts for three run requests. Starting the investigation belongs to the separate profile ledger. Choosing the first available card tests accounting regardless of whether it discovers a clue.

## Verify a change

Run the focused groups from the repository root. The first group exercises the gateway omitted by the local example. The next two test profile and run consistency. The final group checks investigation content and browser filtering.

```bash
node --test tests/cloudflareAuth.test.js tests/cloudflareGateway.test.js tests/cloudflareBody.test.js tests/authorityEnvelopeSecurity.test.js
node --test tests/authoritativeProfileCommands.test.js tests/cloudflareProfile.test.js tests/cloudflareSaveLibrary.test.js
node --test tests/authoritativeRun.test.js tests/authoritativeRunContract.test.js tests/authoritativeRunReducer.test.js
node --test tests/investigationV2Authority.test.js tests/investigationV2Content.test.js tests/browserCaseProjection.test.js
```

When adding a command, update the client builder and server allowlist, decide which revision it advances and define its public result. Test success, malformed input, a recorded rejection, replay after a dropped response and two competing writes. Include an older save and verify that private material stays out of both public JSON and compiled client assets.

Before changing storage, review [migration precautions](../cloudflare/README.md#database-migrations). The historical `0002_reset_for_firebase.sql` is destructive on existing data. Never rerun it on a live database. Confirm the binding, backup, migration history and recovery plan before applying any new migration. The [release workflow](../.github/workflows/deploy-pages.yml) deploys code separately. [Production smoke checks](../scripts/smoke-production.mjs) use public GET requests to validate readiness, build markers and assets on the Worker and Pages. The local exercise covers the write path that those checks intentionally leave untouched.

---

## 中文版

[English](#backend-architecture) · [游戏技术概览](../README.md#technical-overview) · [前端架构中文版](frontend-architecture.md#中文版) · [部署指南](../cloudflare/README.md) · [协议参考](backend-authority.md)

**案件**定义故事，**单次调查**记录一名玩家的一次尝试。《霓虹血迹》的两个存档共用案件 ID，可以拥有不同的证据、行动点（AP）与结局。本文追踪一条指令如何经过身份验证、规则判定、存储与恢复。

[请求路由](#请求路由) · [身份与设备归属](#身份与设备归属) · [指令协议](#指令协议) · [从核验请求到回执](#从核验请求到回执) · [存储与并发写入](#存储与并发写入) · [存档生命周期](#存档生命周期) · [案件规则与浏览器数据](#案件规则与浏览器数据) · [故障处理](#故障处理) · [本地重放实验](#本地重放实验) · [验证改动](#验证改动)

## 请求路由

[Worker 入口](../cloudflare/worker/index.js) 先分派 API 请求，再处理静态资源回退。Worker 托管的页面使用同源接口，Cloudflare Pages 和 GitHub Pages 都将请求发送到 Worker 所在的源。只有 GitHub Pages 的资源网址包含仓库目录。排查部署问题时，分别核对 API 来源、应用 ID 和 Firebase 项目。

```mermaid
flowchart TD
    W[Worker 主站] --> R[Worker 路由]
    P[Pages 客户端] --> R
    R -->|公开接口| H[就绪检查]
    R -->|Bearer 令牌| F[Firebase 验证]
    F --> A[档案处理器]
    F --> B[调查处理器]
    A --> C[账号规则与结算]
    B --> D[按版本选择调查规则]
    C --> E[D1 条件批量写入]
    D --> E
    E --> S[最新公开状态与操作结果]
```

下表的应用前缀为 `/api/apps/:appId`，将 `:appId` 替换为配置的 `APP_ID`。完整路由见[部署指南](../cloudflare/README.md#api-surface)。

| 方法和路径 | 职责 | 优先检查 |
| --- | --- | --- |
| `GET /api/auth/config` | 返回项目配置、登录提供商策略与数据库检查结果。 | HTTP 成功时也要核对 `ready` 和各分项。 |
| `GET /api/cloudflare/status` | 汇总就绪状态。 | 检查失败返回 503。区分 Firebase 配置、数据库连通性和表结构。 |
| `GET /api/auth/session` | 验证 Bearer 令牌并返回账号。 | 登录成功后，发送指令仍需档案设备会话。 |
| `GET …/entities/User/me` | 读取账号与档案数据。 | 检查应用前缀是否与客户端一致。 |
| `POST …/functions/playerProfile` | 认领会话、读取账号状态或执行账号指令。 | 一起核对 `profile_revision`、`active_run` 和 `run_library`。 |
| `POST …/functions/playerRun` | 读取或操作单次调查。 | 比较 `run.id`、`run.revision` 与待确认请求。 |
| `POST …/functions/detectiveRules` | 已停用的无状态接口。 | 认证后返回 410 和 `STATELESS_RULES_RETIRED`。两个调查版本均使用 `playerRun`。 |

预检请求使用 `OPTIONS`。来源检查允许 Worker 同源、开发环境的 HTTP localhost 或 127.0.0.1，以及 `CORS_ALLOWED_ORIGINS` 中配置的来源。Pages 来源仅含协议和主机，填入仓库路径会导致匹配失败。CORS 控制浏览器对响应的访问，处理器仍会验证每个受保护请求。权威状态响应使用 `Cache-Control: no-store`。

## 身份与设备归属

[auth.js](../cloudflare/worker/auth.js) 从 Authorization 请求头提取 Firebase ID 令牌。[登录提供商策略](../src/lib/authProviders.js) 允许 `google.com` 和 `github.com`。即使账号关联了其他身份，本次登录的 `firebase.sign_in_provider` 也必须符合要求。

1. 要求令牌头标明 RS256 并提供密钥 ID，再从 Google Secure Token 证书中查找。并发刷新共用一个 Promise。每次获取密钥的超时为 3.5 秒，临时故障最多尝试两次。刷新失败后退避五秒。未知密钥 ID 触发的刷新受 60 秒间隔限制。
2. 使用 `jose` 验证签名，并根据 `FIREBASE_PROJECT_ID` 核对受众与签发方。继续校验主体、签发时间、认证时间与到期时间。证书服务不可用可能返回 `FIREBASE_KEYS_UNAVAILABLE`，反复要求玩家登录无法修复该依赖。
3. 使用令牌主体作为所有者 UID。仅向外提供已验证的邮箱。没有这类邮箱的账号使用内部存储值满足数据库邮箱列的唯一性要求。已验证邮箱发生冲突时返回 `FIREBASE_PROFILE_CONFLICT`。存档归属始终按 UID 确定。
4. 档案的 `claim_session` 设置 `active_session_id` 并读回该行。后续状态查询和指令携带 `session_id`。另一次认领可以替换该值，原设备随后会收到 `SESSION_TAKEN`。仅凭会话 ID 无法确定用户身份。

**就绪检查只覆盖部分登录链路。** Worker 将数据库检查结果缓存 15 秒，检查迁移记录、数据表、必需列、主键、邮箱唯一性和所有者关联。提供商标志反映配置和策略。[OAuth 检查](../scripts/check-oauth.mjs) 验证授权网址与回调。完整验证授权与恢复时，需要分别使用获准的测试账号登录两个提供商，退出再登录，并重新打开已有存档。

## 指令协议

结合[请求封装解析器](../cloudflare/worker/authorityStore.js)和[协议参考](backend-authority.md)阅读。外层 `action` 选择处理器操作，内层 `command.type` 选择游戏规则。例如，恢复存档的档案请求将 `run_id` 放在 `command` 内，而调查请求将 `run_id` 放在顶层。

| 字段 | 作用范围与约束 |
| --- | --- |
| `case_id` | 故事目录键，多次调查可共用。 |
| `run_id` | Worker 创建的单次调查，查询时与认证后的 UID 一起使用。 |
| `session_id` | 当前设备认领的会话，查询调查状态时也必须提供。 |
| `operation_id` | 每个所有者在档案操作表或调查操作表内唯一。调查操作表中，该账号所有存档共用同一套操作 ID。 |
| `expected_revision` | 非负安全整数，从待修改资源最近一次已确认的快照复制。 |
| `turn_count` | 游戏回合计数。请求报价可以增加调查修订号，同时保持该计数不变。 |

[body.js](../cloudflare/worker/body.js) 检查声明的长度，并在流式读取时累计实际字节数。请求封装上限为 32 KiB。迭代深度检查从零开始，拒绝深度超过 16 的嵌套容器。会话、操作、调查 ID 长度为 16–128 个字符，可用 `A-Z`、`a-z`、`0-9`、点、下划线、冒号和连字符。案件与选项 ID 另有规则。档案、调查和每条持久化结果序列化为 UTF-8 后分别以 512 KiB 为上限。

解析器拒绝额外的封装字段及旧式 `action: patch`。[档案指令](../server/gameAuthority/profileCommands.js) 校验身份变更、队伍配置、购买和奖励等字段。客户端提交物品和数量，价格与可用资源来自服务端状态。[调查校验](../server/gameAuthority/runAuthority.js) 根据存档中的调查版本选择允许的指令字段。

这里有三套版本号。`authority_version: 1` 描述指令协议，`save_library_version: 1` 描述存档摘要格式，`supported_investigation_versions: [1, 2]` 声明新调查可以使用的规则。创建时省略 `investigation_version` 会选择 V1。加载旧存档时保留原规则。

## 从核验请求到回执

[现场调查台](../src/components/game/investigation/InvestigationFieldPanel.jsx) 展示公开观察无需写入。核验方法需要获取报价。下例从新调查开始，标识符仅作示意。

```mermaid
sequenceDiagram
    participant UI as 现场调查台
    participant API as Worker
    participant DB as D1
    UI->>API: 修订号 0 请求 inspect_options
    API->>DB: 在修订号 1 保存报价与回执
    API-->>UI: 返回探员方案与选项 ID
    UI->>API: 修订号 1 执行 inspect 操作 A
    API->>DB: 在修订号 2 提交状态与回执
    Note over UI,API: 提交后响应丢失
    UI->>API: 使用原修订号 1 重试 A
    API->>DB: 查询回执与当前调查
    API-->>UI: 返回原操作结果与最新快照
```

```json
{
  "action": "command",
  "session_id": "example-session-01",
  "run_id": "example-run-id-01",
  "operation_id": "example-operation-a",
  "expected_revision": 1,
  "command": {
    "type": "inspect",
    "lang": "en",
    "option_id": "example-offer-card"
  }
}
```

1. **报价。** `inspect_options` 接收 `target_id`。[V2 规则](../server/investigationV2/rules.js) 检查目标并生成 `packs[agent_id].cards`。每张卡片将方法、执行者与费用、体力要求、可用状态和复查标志绑定。报价关联到操作完成后的修订号，中途执行其他指令可能使它失效。
2. **选择。** 从选中的卡片复制 `option_id`。处理器验证会话与归属，随后查询以往操作。新写入要求调查尚未结算、已选中且修订号匹配。规则检查已保存的报价并解析卡片。客户端不能自行指定 AP 费用或获得的证据。
3. **结果。** 新的付费核验会推进回合并扣除执行者体力。复查已完成的项目不耗 AP 或体力，也不推进回合。方法不适用时仍可能消耗报价中的资源并增加混乱。支持分级核验的存档中，有效初查实际支付的 AP 可以抵扣同一物件的完整核验，最多抵扣 1 AP，不能跨物件使用。
4. **确认。** [run.js](../cloudflare/worker/run.js) 一起持久化操作结果和新快照。响应中的 `result` 对应本次操作，`run` 表示当前状态。匹配的重试会设置 `replayed: true`。如果之后又有其他动作推进调查，返回的状态就可能比操作结果更新。下一次选择前需要刷新过期报价。

## 存储与并发写入

依次阅读[档案操作表](../cloudflare/migrations/0003_profile_operations.sql)、[权威状态表结构](../cloudflare/migrations/0004_authoritative_state.sql)和[存档库迁移](../cloudflare/migrations/0005_run_library.sql)。按迁移顺序理解最终结构，尤其要注意最后一次迁移移除了早期的一项唯一性限制。

| 表 | 标识与存储内容 | 约束 |
| --- | --- | --- |
| `users` | Firebase UID、存储地址与展示资料 | 账号拥有其档案和全部调查记录。 |
| `profiles` | 每个用户一行，含 `profile_json`、`profile_revision`、`active_session_id`、`authority_version` | 所选存档记录在 JSON 的 `active_run_id` 内，会话归属保存在独立列。 |
| `profile_operations` | 所有者与操作 ID、基准和结果修订号、`patch_hash`、`result_json` | 沿用旧列名的哈希现在用于标识指令。开案记录引用该表。 |
| `player_runs` | 调查 ID、所有者、`start_operation_id`、快照、修订号、结算标志与时间戳 | 每个开案操作只能为该所有者创建一次调查。 |
| `run_operations` | 所有者与操作 ID、调查 ID、修订号、`command_hash`、`result_json` | 复合外键确保操作属于该账号的调查。结果修订号等于基准加一。 |

**如何识别重试。** 存储层递归排序对象键，保留数组顺序，使用 SHA-256 计算序列化指令的哈希。匹配回执还需要相同的基准修订号、恰好大一的结果修订号和已保存的结果。重试调查操作时调查 ID 也要一致。重新连接后外层会话可以改变。修改指令内的 `lang`、交换有序答案或更改预期修订号，都会影响匹配。恢复时应保留原请求内容。

**如何决定写入能否成功。** 处理器读取快照并计算候选结果。D1 批次使用带条件的语句，防止第二个写入方提交基于过期数据计算的结果。

1. 通过 `INSERT OR IGNORE … SELECT … WHERE EXISTS` 插入回执。调查写入检查所有者、调查修订号、未结算状态、当前设备和先前读取的档案修订号。档案修订号可以发现从最初检查选中状态到执行批次之间发生的存档切换。
2. 仅在预期修订号仍匹配且对应回执确实存在时更新快照。档案批次还可以在更新档案之前插入新调查或将指定调查标记为已结算。这些语句都依赖同一个操作。
3. 检查受影响行数。如果最后一次更新没有改动任何行，重新读取回执和当前状态。相同的并发请求可以重放。不同指令复用同一 ID 会冲突。另一个 ID 的竞争操作通常会遇到修订号过期。

假设两个标签页在调查修订号 4 分别发送 A 和 B。若 A 先提交，调查变为 5。使用原修订号 4 重试 A 可以取回结果。B 在修订号 4 没有匹配回执，需要刷新状态。若自动将 B 改为 5，就会在可能已改变的条件下执行旧选择。即使玩家已切换存档，A 通过会话和归属检查后仍可核对。此时针对旧档新发的 B 会收到 `RUN_NOT_SELECTED`。

## 存档生命周期

[profileAuthority.js](../cloudflare/worker/profileAuthority.js) 负责协调跨账号和调查数据的操作。两种修订号独立变化。开案推进档案修订号并创建修订号为零的调查。请求核验方法改变调查修订号，结算则同时改变两者。

1. **初始化。** 首次访问时，存储层补建缺失的档案行并一次性规范化内容。条件转换会核对旧 JSON 与修订号。记录损坏会报错。重置为新档案可能重复发放初始资源，或丢失与已付费调查的关联。
2. **开案。** `start_case` 检查当前选择和 20 份未结算调查的上限。已有选择且未传 `new_save: true` 时返回 `active_run_exists`。存档库已满返回 `save_library_full`。`prepareCaseStart` 核验队伍与开案资源。成功的批次同时提交扣费、开案回执、新调查和选择状态。批次内还会再次检查容量。
3. **浏览。** `runLibrary` 校验 JSON 封装，通过 SQLite JSON 函数提取固定字段。按更新时间、创建时间、ID 排序，最多读取 20 份未结算摘要和最近 20 份已结算摘要。展示上限不会删除更早的记录。没有时区后缀的 SQLite 时间戳按 UTC 解释。已选调查另有完整的公开视图。
4. **切换。** `resume_run` 检查归属和结算状态，切换选择时不再扣除开案费用。旧档案缺少指针时，可以回退到过去唯一的未结算调查。显式空值表示没有选择。迁移时应保留这一区别。
5. **结束。** 已完成、失败或放弃的调查仍可能等待结算。`deriveRunSummary` 检查完成时间并过滤已销毁的线索。成功的调查还要重新校验和评判已保存的最终报告。客户端向 `settle_case` 提交调查 ID，由服务端推导摘要、经验和奖励。
6. **只结算一次。** 批次验证目标调查的修订号与未结算标志，设置结算操作 ID，递增调查修订号并更新档案。只有当前选择仍指向这份调查时才清空选择。重放同一操作返回原回执。对已结算调查发起新的结算请求会返回重复结果，不会再次发奖。

## 案件规则与浏览器数据

[runAuthority.js](../server/gameAuthority/runAuthority.js) 校验指令、检查调查状态，在执行规则前复制输入。危机待处理时只允许 `crisis`、`recover` 或 `abandon`。调查崩溃时只允许 `recover` 或 `abandon`。旧路径使用 [V1 规则](../server/detectiveRules/)与[行动结算](../server/gameAuthority/runSettlement.js)。V2 则分派给[调查规则](../server/investigationV2/rules.js)。

| V2 操作 | 合法输入与作用 |
| --- | --- |
| `travel` | 要求目标区域已知、相邻且入口开放。前往当前区域会返回 `traveled: false`。成功移动会更新到访集合并清除报价。 |
| `interrogation_options` 和 `question` | 获取人物的提问方案，再提交人物与问题 ID。适用时选择可用执行者。证词推进取决于存档使用的询问规则。 |
| `link` | 提供恰好两个线索 ID 和一种关系，可选 `supports`、`contradicts` 或 `precedes`。提出的关系仍需通过规则匹配。 |
| `puzzle` | 提供 1–12 个答案 ID。服务端根据保存的重建内容检查可用性、资源和结果。 |
| `report` | 提供四个选项 ID 及 `evidence_by_dimension` 中的全部四个数组。每个数组允许 0–9 个 ID。空组可以通过结构校验，仍会在证据审查中失败。V1 要求包含 1–4 个证据 ID 的扁平列表。 |

**评分。** V2 评审检查机会、手段、动机、时间线四个维度的判断及所附证据。每个维度至少需要完整满足一条认可的证据路径。若某条路径要求两条线索，就必须将两条都附在该组。仅发现线索无法满足报告要求。判断有误或证据不足得 D。报告通过得 C，在此基础上完成专属重建升到 B，再排除至少两个替代解释升到 A，取得独立隐藏线索后从 A 升到 S。

报告被驳回时会记录一次尝试、清除报价并返回反馈。仅缺证据时的补正机会取决于存档策略。其他惩罚可能影响 AP、声望和混乱。[说明模块](../server/investigationV2/reportExplanation.js) 解释已经提交的证据。反馈范围应限于玩家已经取得的信息。判断是否支持初查前，先查看[核验内容](../server/investigationV2/inspectionContent.js)。此功能目前要求调查版本为 V2、案件为《红蝶陷阱》（`Lvl_03`）、设计修订号为 1，且核验修订号匹配。

**两处过滤保护玩家的推理体验。**

- 构建时，[Vite 投影插件](../scripts/browser-case-projection.mjs) 转换浏览器依赖图中的三个案件目录模块。清空冲突字典和线索描述，替换为中性关键词，并将权重设为 `MEDIUM`。插件要求使用字面量数组和对象。Node 与 Wrangler 保留原始数据。
- 返回响应时，`publicRun` 复制允许的字段，提供检查点数量，仅对已解锁 ID 填充 `state.revealed_clues` 及本地化文本。`publicInvestigation` 提供可见目标、前置条件、证词和当前公开目标。存档选择器接收摘要。[构建审计](../scripts/check-investigation-public-build.mjs) 检查浏览器导入与编译后的 JavaScript 是否包含私有内容。源码仓库本身包含剧情剧透。

## 故障处理

需要区分 HTTP 状态、顶层错误码和已记录的 `result.error`。例如，未知指令字段会在规则执行前失败。结构合法但引用过期报价的核验会进入规则层，可能记录为 `STALE_OPTIONS`。D 级报告则属于完成评审的提交，有独立的评语和惩罚。

| 观察结果 | 含义与恢复方式 |
| --- | --- |
| 200 且包含 `result.error` | 已记录的业务拒绝。应用返回的修订号。若为 `STALE_OPTIONS`，重新获取方法并选择。 |
| 写入前返回 400 或 413 | 检查字段名、版本、嵌套深度、请求字节数和序列化状态大小。被拒绝的输入没有新增玩法回执。 |
| 401 或 403 | 检查 Bearer 令牌、项目、提供商和失败请求是否为 CORS 预检。客户端收到 401 后可以刷新令牌一次。 |
| 404 `RUN_NOT_FOUND` | 核对所有者和已选调查 ID。其他所有者无法加载该存档。 |
| 409 `STALE_PROFILE` 或 `STALE_RUN` | 刷新对应资源，分别处理档案与调查修订号。 |
| 409 `RUN_NOT_SELECTED` 或 `RUN_SETTLED` | 刷新存档库并选择符合条件的调查。判断先前操作丢失前先查询已有回执。 |
| 409 `SESSION_TAKEN` | 停止在当前设备写入，通过档案流程重新连接。 |
| 409 `OPERATION_ID_REUSED` | 根据本地记录比对原修订号、调查和完整指令。修改后的选择不可复用原 ID。 |
| 500 `RUN_DATA_CORRUPT` | 在隔离副本中检查持久化 JSON 和时间戳，保留原始记录。 |
| 503 或网络超时 | 操作可能已经提交。[调查客户端](../src/game/playerRun.js) 会保留请求供核对。恢复连接和归属后重试同一操作。 |

排查时记录接口、指令类型、HTTP 状态、错误码、前后修订号和重放标志。共享报告使用模拟标识符，排除 Bearer 令牌、玩家邮箱、完整快照和案件私有答案。

## 本地重放实验

安装依赖后在仓库根目录运行下面的代码。使用 Node.js 22.13+ 或启用了 `node:sqlite` 的更新版本。[测试辅助模块](../tests/cloudflareAuthorityDB.js) 创建内存 SQLite 数据库、提供测试会话，并将设备 ID 注入请求。示例直接调用实际处理器，无需已部署的 Worker、OAuth 或生产数据库，即可验证规则、SQL 和回执。

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { authorityDB, request, session } from './tests/cloudflareAuthorityDB.js'
import { handleProfileFunction } from './cloudflare/worker/profile.js'
import { handleRunFunction } from './cloudflare/worker/run.js'

const DB = authorityDB()
async function send(handler, body) {
  const response = await handler(request(body), { DB }, session)
  const data = await response.json()
  assert.equal(response.status, 200, data.code)
  assert.ok(!data.result?.error, data.result?.error)
  return data
}
const { active_run: start } = await send(handleProfileFunction, {
  action: 'command', operation_id: 'local-demo-start-001',
  expected_revision: DB.profile().profile_revision,
  command: { type: 'start_case', case_id: 'Lvl_01',
    investigation_version: 2, new_save: true }
})
const target = start.investigation.targets.find(t =>
  t.zone_id === start.state.current_zone && t.available && !t.completed)
assert.ok(target)
const make = (id, rev, command) => ({
  action: 'command', operation_id: id, run_id: start.id,
  expected_revision: rev, command
})
const offer = await send(handleRunFunction, make('local-demo-offer-001',
  start.revision, { type: 'inspect_options', target_id: target.target_id }))
const card = Object.values(offer.result.packs)
  .flatMap(pack => pack.cards).find(c => c.available && !c.review)
assert.ok(card)
const attempt = make('local-demo-inspect-001', offer.run.revision,
  { type: 'inspect', option_id: card.option_id })
const first = await send(handleRunFunction, attempt)
const again = await send(handleRunFunction, attempt)
const trace = [start, offer.run, first.run, again.run].map(r =>
  [r.revision, r.state.turn_count, r.state.action_points_left])
console.table(trace)
assert.deepEqual(trace.map(([r, t]) => [r, t]), [[0,0],[1,0],[2,1],[2,1]])
assert.equal(trace[1][2] - trace[2][2], card.ap_cost)
assert.equal(again.replayed, true)
assert.deepEqual(again.result, first.result)
assert.deepEqual(trace[2], trace[3])
assert.equal(DB.count('run_operations'), 2)
DB.sqlite.close()
JS
```

每行依次表示修订号、回合和剩余 AP。默认测试数据下实测顺序为 `(0, 0, 20)`、`(1, 0, 20)`、`(2, 1, 19)`、`(2, 1, 19)`。断言将扣费与本次报价比较，未来价格变化也可以从输出中看到。三次调查请求只有两条调查回执。开案属于独立的档案操作表。选择第一张可用卡片即可检查扣费逻辑，无需保证该方法一定发现线索。

## 验证改动

在仓库根目录运行以下专项测试。第一组覆盖本地示例跳过的网关。接下来两组验证档案和调查的一致性。最后一组检查调查内容和浏览器数据过滤。

```bash
node --test tests/cloudflareAuth.test.js tests/cloudflareGateway.test.js tests/cloudflareBody.test.js tests/authorityEnvelopeSecurity.test.js
node --test tests/authoritativeProfileCommands.test.js tests/cloudflareProfile.test.js tests/cloudflareSaveLibrary.test.js
node --test tests/authoritativeRun.test.js tests/authoritativeRunContract.test.js tests/authoritativeRunReducer.test.js
node --test tests/investigationV2Authority.test.js tests/investigationV2Content.test.js tests/browserCaseProjection.test.js
```

新增指令时，同步更新客户端构造函数和服务端允许列表，明确它推进哪种修订号，并定义公开返回结果。测试成功、输入格式错误、已记录的拒绝、响应丢失后的重放和两次并发写入。加入旧版存档，确认公开 JSON 和编译后的客户端资源都没有泄露私有资料。

修改存储前先查阅[迁移注意事项](../cloudflare/README.md#database-migrations)。历史迁移 `0002_reset_for_firebase.sql` 会破坏已有数据，切勿在现有线上数据库重跑。应用任何新迁移前先核对绑定、备份、迁移历史与恢复计划。[发布工作流](../.github/workflows/deploy-pages.yml) 单独部署代码。[生产冒烟检查](../scripts/smoke-production.mjs) 使用公开 GET 请求验证 Worker 和 Pages 的就绪状态、构建标记与资源。本地实验覆盖这些检查刻意避开的写入流程。
