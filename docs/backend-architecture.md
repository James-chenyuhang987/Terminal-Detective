# Backend architecture

[Game overview](../README.md#technical-overview) · [Frontend architecture](frontend-architecture.md) · [Deployment guide](../cloudflare/README.md) · [Protocol reference](backend-authority.md)

A case is a story that many players can investigate. A **run** is one player's attempt at that case. Two saves of *Neon Blood* share the same case ID but have different run IDs, evidence, action points and histories.

## Request routing

The [Cloudflare Worker](../cloudflare/worker/index.js) handles `/api/*` before the static asset fallback. The Worker site uses a same-origin API. The GitHub Pages client calls the same Worker over HTTPS.

[Firebase verification](../cloudflare/worker/auth.js) establishes the UID and checks that the current sign-in used Google or GitHub. The UID selects the owner. A separate `session_id` identifies the device currently allowed to issue commands. Claiming a session on another device invalidates the previous device's writes.

| Handler | Owns | Typical requests |
| --- | --- | --- |
| [playerProfile](../cloudflare/worker/profileAuthority.js) | Account resources, team configuration and save selection | `claim_session`, `status`, `start_case`, `resume_run`, `settle_case` |
| [playerRun](../cloudflare/worker/run.js) | One investigation's actions and evidence | `status`, `inspect_options`, `inspect`, `question`, `link`, `report` |

Both handlers use `POST /api/apps/:appId/functions/<name>`. The [route reference](../cloudflare/README.md#api-surface) lists the public readiness endpoints and authentication requirements.

## One inspection from request to receipt

Suppose a player has selected an object in the current room. The [field panel](../src/components/game/investigation/InvestigationFieldPanel.jsx) can show the public observation immediately. Asking for verification methods creates a priced set of options tied to the current run.

```mermaid
sequenceDiagram
    participant UI as Field panel
    participant API as Worker
    participant DB as D1
    UI->>API: inspect_options at revision 7
    API->>DB: Store offer and receipt at revision 8
    API-->>UI: Methods, costs and option IDs
    UI->>API: inspect at revision 8, operation A
    API->>DB: Commit result and receipt at revision 9
    Note over UI,API: The response is lost
    UI->>API: Retry operation A with the original revision
    API->>DB: Read the saved receipt and current run
    API-->>UI: Original result and current state
```

A revision counts recorded operations. A turn counts gameplay actions. Requesting options advances the revision without spending a turn. The next inspection must use the revision returned with those options.

This example shows the shape of the second request. The identifiers are illustrative. The client copies `option_id` from the selected card.

```json
{
  "action": "command",
  "session_id": "example-session-01",
  "run_id": "example-run-01",
  "operation_id": "example-operation-a",
  "expected_revision": 8,
  "command": {
    "type": "inspect",
    "lang": "en",
    "option_id": "example-offer-card"
  }
}
```

1. [The run handler](../cloudflare/worker/run.js) checks the active session and loads the run by UID and run ID. It looks for a prior receipt before checking whether a fresh command can still modify that save.
2. [The command validator](../server/gameAuthority/runAuthority.js) checks the allowed fields for the run's investigation version. [The version 2 rules](../server/investigationV2/rules.js) match the option to the stored offer, check its revision and calculate the outcome. The server determines the cost and any evidence earned.
3. A D1 batch records the operation and updates the run. The conditional writes check the run revision, profile revision, device session and settlement state. If another request wins the race, the handler checks for a matching receipt again.
4. The response contains the public `run` and the operation's `result`. A matching retry returns `replayed: true`. If the player has since made another move, the result still describes the original inspection while the run reflects the latest state.

## Save lifecycle

The [storage layer](../cloudflare/worker/authorityStore.js) separates the player profile, individual runs and their histories.

| Table | Purpose |
| --- | --- |
| `users` | Maps the Firebase UID to the local account. |
| `profiles` | Tracks `profile_revision` and `active_session_id`. The profile JSON contains the player's resources and selected `active_run_id`. |
| `player_runs` | Stores one run snapshot, its revision, the operation that started it and its settlement status. |
| `profile_operations` and `run_operations` | Record the owner, operation ID, command hash, revisions and result for retries. |

- **Start.** `start_case` applies the entry cost, creates a run and selects it together. `new_save: true` preserves the previous save. The account can have up to 20 unsettled runs.
- **Switch.** The save library reads summaries from D1. `resume_run` selects an owned, unsettled run without charging again. A previously committed action can still be reconciled after a switch. New actions require the selected run.
- **Conclude.** An accepted report ends the investigation. `settle_case` uses the run ID to derive the outcome and rewards from the stored record. The transaction marks that run as settled and updates the profile. Repeating settlement cannot pay a second reward.

The [authority migration](../cloudflare/migrations/0004_authoritative_state.sql) defines the run and receipt tables. The [library migration](../cloudflare/migrations/0005_run_library.sql) preserves existing runs while allowing multiple open saves. See [migration precautions](../cloudflare/README.md#database-migrations) before changing a database.

## Case rules and browser data

The client requests `investigation_version: 2` when the server advertises it. Omitting the field creates a version 1 run. Each save retains its own rule set. The shared API still reports `authority_version: 1`.

[Version 2](../server/investigationV2/) groups report evidence by opportunity, method, motive and timeline. The server checks each conclusion and its supporting evidence. [Legacy rules](../server/detectiveRules/) remain available for older saves.

The browser build uses a [Vite plugin](../scripts/browser-case-projection.mjs) to remove conflict explanations, blank undiscovered clue descriptions and replace clue labels and weights with neutral values. During play, `publicRun` supplies `state.revealed_clues` for discovered evidence. The [bundle audit](../scripts/check-investigation-public-build.mjs) checks compiled JavaScript for private case text and scans client imports. These checks apply to the shipped client. The repository itself contains story spoilers.

## Failure handling

| Result | Client response |
| --- | --- |
| HTTP 200 with `result.error` | Treat the rejection as a recorded outcome. Use the returned revision and let the player choose again. |
| HTTP 400 for malformed input | Correct the request. No gameplay change was committed for that input. |
| `STALE_RUN` or `RUN_NOT_SELECTED` | Refresh the run or reselect the save. Ask the player to confirm a new action. |
| `SESSION_TAKEN` | Stop writes on the old device and reconnect through the profile flow. |
| `OPERATION_ID_REUSED` | Check the run ID, original revision and command against the stored receipt. |
| Timeout or uncertain write | Preserve the receipt. [The run client](../src/game/playerRun.js) retries with the same operation ID, revision and command. |

## Verify a change

These tests use local fixtures and SQLite. They cover the sign-in policy, competing writes, replay after a lost response, save switching, rule validation and client data filtering.

```bash
node --test tests/cloudflareAuth.test.js tests/authoritativeRun.test.js tests/cloudflareSaveLibrary.test.js
node --test tests/investigationV2Authority.test.js tests/browserCaseProjection.test.js
```

For environment checks, live sign-in tests and release verification, follow the [Cloudflare guide](../cloudflare/README.md#build-and-deploy).
