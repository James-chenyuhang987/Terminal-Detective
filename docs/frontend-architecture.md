# Frontend architecture

[中文版](#中文版) · [Game overview](../README.md#technical-overview) · [Backend architecture](backend-architecture.md) · [Local setup](../README.md#run-locally)

The browser moves the detective immediately. The Worker confirms changes to the investigation. Walking to a desk, asking for a price and spending action points (AP) are three separate events. This guide follows them from input to a recoverable save.

[From the URL to the scene](#from-the-url-to-the-scene) · [Sign-in and profile synchronization](#sign-in-and-profile-synchronization) · [Two rendering paths](#two-rendering-paths) · [Trace an inspection](#trace-an-inspection) · [Evidence and reports](#evidence-and-reports) · [What survives a refresh](#what-survives-a-refresh) · [Build paths and diagnostics](#build-paths-and-diagnostics) · [Verify a change](#verify-a-change)

## From the URL to the scene

[main.jsx](../src/main.jsx) mounts React. [App.jsx](../src/App.jsx) wraps all entry points in an error boundary, a language provider and a settings provider. To reproduce a problem, first record the URL, account state and selected save. An office visible on screen can belong to two different component trees.

```mermaid
flowchart TD
    A[App] -->|preview=landing| P[LandingPreview]
    A -->|Normal entry| F[AuthProvider]
    F -->|Signed out| G[AuthGate]
    F -->|Signed in| H[ProfileAppShell]
    H --> T[TerminalDetective]
    P --> O[GameLanding]
    T --> O
    P -->|Samples| S[SaveLibrary]
    T -->|Cloud summaries| S
    T -->|Selected run| I[InvestigationTerminal]
    I --> R[TheaterScene]
    I --> D[Field panel and report]
```

- **Office preview.** [LandingPreview](../src/components/game/LandingPreview.jsx) supplies the actual letter and prologue with read-only sample saves. Inspect the [live preview](https://terminal-detective-codex.terminal-detective.workers.dev/?preview=landing) without a player account. A successful preview verifies presentation only. The separate `preview=opening` and `preview=home-styles` branches are design showcases.
- **Normal entry.** [AuthContext](../src/lib/AuthContext.jsx) resolves sign-in while a loading state covers the app. A signed-out visitor sees the Google and GitHub choices. A signed-in player enters [ProfileAppShell](../src/components/ProfileAppShell.jsx), where the cloud profile becomes available to the game.
- **Navigation.** [TerminalDetective](../src/pages/TerminalDetective.jsx) owns screen state. The browser path alone cannot reconstruct the selected save. Lazy imports split expensive screens, and idle callbacks preload likely successors. The fallback timer is 120 ms when the idle API is absent. Preloading a module has no entry cost.

| Screen | Data needed | Transition worth testing |
| --- | --- | --- |
| `LANDING` | Localized office and prologue state | Open the letter once, dismiss an overlay, then reopen it with the keyboard. |
| `REGISTRATION` and `HOME` | Detective identity and profile | A player without a detective name needs registration. Existing profiles can continue to their hub. |
| `LOBBY` and `CASE_SELECT` | Team, inventory, selected case and server capabilities | Preserve the return screen when changing the team. Confirm the new run before mounting it. |
| `SAVES` | Cloud summaries or preview fixtures | Select by run ID. Back returns to the office or hub that opened the library. |
| `GAME` | Owned run, session and case data | Re-enter a mounted investigation without charging for a new one. |

A selected investigation can stay mounted under a hidden, inert wrapper. `presentationActive` tells it when the player returns. Treat screen visibility, component lifetime and run identity as separate conditions. On a UID change, navigation tokens expire and the shell resets the selected case. A delayed start response must never switch the new account into the previous player's investigation.

## Sign-in and profile synchronization

Follow a login through three independent checks. This helps isolate a working OAuth popup followed by an unavailable save library.

1. **Identity.** Firebase provides an ID token. [authToken.js](../src/lib/authToken.js) attaches it to authenticated requests. A 401 on a request carrying a token allows one forced refresh. Cancellation also applies while waiting for the token. A second failure should reach the caller.
2. **Session bootstrap.** [authSession.js](../src/lib/authSession.js) shares in-flight work for the same token and caches a successful session. Its defaults allow a 10-second timeout and two transient retries for network failure or statuses 408, 429, 502, 503 and 504. Generation checks prevent stale responses from filling a cleared cache. These limits apply to login bootstrap. A run command has a separate timeout and recovery path.
3. **Profile ownership.** [ProfileContext](../src/lib/ProfileContext.jsx) binds the owner UID and a generation to asynchronous work. Claiming a device session establishes write access. The provider serializes profile commands and uses a 20-second polling interval. A poll encountering pending work needs to reconcile it before treating the profile as current.

| Sync state | What the caller should do |
| --- | --- |
| `online` | Read the confirmed profile and submit changes through the command API. |
| `pending` | Keep the saved operation and wait for reconciliation. A second purchase would be a separate action. |
| `readonly` | Another session may own the account. Reconnect deliberately before sending changes. |
| `storage_unavailable` | Check browser storage permissions and quota. A missing receipt can make a charge impossible to reconcile locally. |
| `recovery` | Inspect the reported problem and preserve existing receipts. Avoid replacing the profile with defaults. |

[profileCommands.js](../src/game/profileCommands.js) checks fields by command type, records the owner, lineage, operation ID, base revision and command, and checks the saved entry on read. Its checksum helps detect damaged local data. The Worker independently validates every request. Use `start_case` with `new_save: true` for a separate save and `resume_run` for continuation. Request investigation version 2 only when advertised. Two attempts at the same case share their case ID, so keying a component or draft by case alone mixes progress.

## Two rendering paths

### The office and the letter

[GameLanding](../src/components/game/GameLanding.jsx) owns the envelope button, focus, busy flag and dialog timing. The HTML button handles click and touch. The shortcut handler accepts Space or E and filters composing or modified keystrokes. [usePresentationMotion](../src/components/ui/usePresentationMotion.js) combines motion preferences with foreground state. Reduced motion opens the letter directly. A covering dialog pauses the stage.

[OfficeStage](../src/components/game/office/OfficeStage.jsx) imports the renderer asynchronously. It selects the tall composition at `max-aspect-ratio: 6/5`. A change across that boundary replaces the canvas. Cleanup removes the context-loss listener and disposes the old renderer, including an instance that finishes loading after cancellation. Failed loading or a lost WebGL 2 context leaves a static fallback with working HTML controls.

The [stage](../src/components/game/office/stage.js) combines room textures, animated light and weather, a posed detective and a movable envelope under an orthographic camera. [room.js](../src/components/game/office/room.js) defines coordinates for the lamp, seal, actor, window and desktop in two reference spaces, 1672 × 941 and 959 × 1640. For example, the seal moves from (1087, 762) to (606, 1270). When relocating the letter, inspect both the visible seal and its DOM hit area at each aspect ratio.

**Timing and contact.** The opening lasts 1,640 ms. [pickup.js](../src/components/game/office/pickup.js) returns the edge position, orientation and grasp parameters for a normalized progress value. Trace these samples when checking a new pose.

| Progress | Paper motion | Hand constraint |
| --- | --- | --- |
| 0 to 0.32 | Paper rests on the desk. | Reach the contact point at about 525 ms. Keep finger lengths fixed. |
| 0.32 to 0.59 | Slide and pivot the 234 × 137 sheet. The near edge rises while the far edge stays supported. | Close the pinch by about 968 ms. Check thumb clearance against the two faces and the seal. |
| 0.59 to 1 | Interpolate toward the lifted pose and the reading angle. | Carry the hand with the moving paper frame. A second independent wrist animation can cause visible sliding. |

[grasp.js](../src/components/game/office/grasp.js) distinguishes hand and cuff axes. Each finger has separate joint bends, spread, flexion plane and timing. The thumb targets the paper as the grip closes. [handModel.js](../src/components/game/office/handModel.js) builds a continuous wrist, palm and fingers. Check the direction from pad to nail throughout the motion, especially when the wrist rotates. [detective.js](../src/components/game/office/detective.js) places the arm around that wrist target. Changing the elbow to compensate for a reversed palm can hide the error at one angle and amplify it at another.

The stage projects the letter along the lamp ray onto the desk plane. It also passes paper orientation, wrist location, time and light intensity to the room. Keep these values on the same frame as the pose. Ambient time steps are capped at 0.25 s. Opening progress uses elapsed time, and the return path subtracts elapsed seconds divided by 1.26. The drawing thresholds are 1/36 s at rest and 1/64 s during pickup or return. Actual frame rates depend on the display. Resize caps device pixel ratio at 1.75 and output scale at 1.18 times the reference resolution.

### Exploring a crime scene

[TheaterScene](../src/components/game/theater/TheaterScene.jsx) uses React Three Fiber, a perspective camera and a demand-driven canvas. Drei loads room, prop and character GLBs using the [manifest](../public/assets/theater/manifest.json). Animated instances need separate skeletons so one witness's mixer cannot move another witness. Keep frequently changing vectors, pressed keys and pose state in refs or the simulation objects. Publish meaningful changes such as a different nearby object to React.

```mermaid
flowchart TD
    K[Keys and touch] --> I[Camera relative intent]
    I --> M[Acceleration and collision]
    M --> P[Resolved position and heading]
    P --> A[Avatar root and clip mixer]
    A --> F[Foot contacts and secondary motion]
    P --> C[Orbit and lens clearance]
    P --> N[Nearby interaction]
    F --> V[Render on demand]
    C --> V
    N --> U[React prompt]
```

1. **Collect intent.** WASD, arrows and touch supply movement. Drag deltas are consumed once per frame. C toggles survey walk and E interacts. Holding R or pressing the same physical WASD key twice within 300 ms and holding the second press activates sprint. Auto-repeat cannot provide a second press. The handler consumes each pair and tracks sprint keys separately, so releasing W while R is held retains sprint. Losing focus, pausing or suspending clears held input.
2. **Resolve movement.** [theaterWorld.js](../src/game/theaterWorld.js) defines a radius of 0.28 m and a maximum step of 0.05 s. [theaterMotion.js](../src/game/theaterMotion.js) operates on camera-relative input and resolves movement against the room. Survey, walk and sprint target 0.82, 1.4 and 2.4 m/s. At a steady 60 Hz a walk covers about 2.33 cm per frame in open space. Compare actual displacement with this baseline only after acceleration. A wall can reduce it to zero.
3. **Turn.** [theaterHeading.js](../src/game/theaterHeading.js) limits angular speed to 680°/s and acceleration to 4,400°/s², subdividing integration into steps of at most 1/240 s. During a conversation the actor turns toward its target and stores that facing. On dismissal the first free frame should preserve the final conversation heading.
4. **Pose.** The world updates before the avatar samples foot positions. Remove last frame's additive corrections before evaluating a fresh clip pose. [theaterFootwork.js](../src/game/theaterFootwork.js) tracks two footprints in world space. Phase 0 represents left heel contact and 0.5 right heel contact. The solver rolls a supporting shoe around its contact patch, reconstructs the ankle and solves leg rotations in actor space. The clip-based foot lock and plant path leaves active field footwork intact.
5. **Add expression.** [Secondary motion](../src/game/theaterSecondaryMotion.js) uses the gait phase to coordinate arm swing, torso counter-rotation and gaze. Inspect the start, stop and slow walk separately. A stable stance with a stiff torso points toward secondary motion. Feet sliding while moving into furniture suggests a discrepancy between requested and resolved travel. Repeated drift during idle warrants a check for accumulated offsets.
6. **Place the camera.** [theaterCamera.js](../src/game/theaterCamera.js) caches static room triangles behind bounding boxes. Lens clearance uses the center ray and eight perimeter samples so a clear center can still detect a corner clipping the frame. The boom retracts immediately when blocked and eases outward as space returns. Check a narrow doorway both while rotating in place and while backing through it.

### Frame budget and quality

With `frameloop="demand"`, input, easing and unfinished animation request another frame. Measure while walking in the foreground. An idle gap represents time when no draw was requested. [theaterQuality.js](../src/game/theaterQuality.js) ignores inactive samples and intervals outside (0, 0.12] seconds. It smooths frame time using a weight of `1 - exp(-2 × deltaSeconds)`.

| Mode | DPR setting | Shadows | Antialiasing setting |
| --- | --- | --- | --- |
| Low or lowest automatic tier | 1 | Off | Off |
| Initial automatic tier | 1.35 | 512 | On |
| Upper automatic tier | 1.5 | 512 | On |
| Manual high | 1.75 | 1024 | On |

Automatic adjustment needs at least 60 samples and two seconds. A smoothed frame time over 28 ms for three seconds lowers the tier. The upper tier uses 23 ms. Below 18 ms for six seconds raises it. After a change there is an eight-second cooldown. For a fair comparison, repeat the same route with fixed quality before enabling automatic adaptation. Record viewport, DPR, frame time and tier alongside any video.

## Trace an inspection

Use the [local replay exercise](backend-architecture.md#local-replay-exercise) to reproduce the following trace. It takes the first available card in a fresh V2 fixture. The actual prices depend on the save and investigator.

| Player action | Wire operation | Run revision | Turn | AP |
| --- | --- | --- | --- | --- |
| Walk up and read the observation | Local presentation | 0 | 0 | 20 |
| Ask for methods | `inspect_options` | 1 | 0 | 20 |
| Use the chosen card | `inspect` | 2 | 1 | 19 |
| Recover the lost response | Same `inspect` operation | 2 | 1 | 19 |

The [field panel](../src/components/game/investigation/InvestigationFieldPanel.jsx) shows public observations even when prerequisites block verification. A route indicates a connected zone and its public access requirement. A transition sends `travel` with `zone_id`. Moving within the same room is local.

When the player requests methods, `loadOptions` sends `target_id`. It tags the request with the current view and a sequence number. Changing objects, rooms, languages or runs invalidates stale cards. The effect deliberately avoids depending on every revision. Fetching an offer itself increments the revision, so such a dependency would keep asking for another offer.

Read `result.packs[agent_id].cards`. The UI displays `ap_cost`, `stamina_cost`, availability and review status. Submit the selected `option_id` exactly as returned. Compare AP before and after confirmation. A zero AP delta can mean a discounted check that still spent stamina and a turn. A free review leaves all three unchanged. A preliminary finding can provide context while full verification remains outstanding.

[InvestigationTerminal](../src/components/game/InvestigationTerminal.jsx) adds the language and checks the active client before and after awaiting the request. It commits `run.state`, `linked_pairs` and crisis state before surfacing any confirmed `result.error`. Only the owning request token releases the busy flag. A late reply can therefore update neither the wrong investigation nor the next request's busy flag. See [the server trace](backend-architecture.md#one-inspection-from-request-to-receipt) for how a price becomes a receipt.

## Evidence and reports

The [narrative engine](../src/game/narrativeEngine.js) and [case text](../src/game/caseNarrativeLibrary.js) turn events into localized presentation. [lang.jsx](../src/lib/lang.jsx) keeps the preference in `td_lang_v1`. Persist identifiers across language changes. A translated button label or an array index can change while its underlying choice remains the same.

- **Interview.** Load `interrogation_options` for the NPC, then send `question` with the selected question ID. Keep the dialogue identity through confirmation. If the player closed a conversation during recovery, check the dialogue sequence before showing a delayed response.
- **Deduction.** Keep both proposed clue IDs and the proposed relation local until the player submits `link`. A V2 relation can be `supports`, `contradicts` or `precedes`. Ordering matters for temporal statements. Use the confirmed pairs for completed links.
- **Reconstruction.** Store the working arrangement separately from the submission. Send `puzzle` with `answer_ids`. Show the executor, current quote and availability from the run. Local card movement cannot complete the puzzle.
- **Report.** [TerminalPanels](../src/components/game/investigation/TerminalPanels.jsx) presents four decisions and a searchable archive. A clue may support multiple dimensions. Removing it in one step should preserve its attachments in the other steps. Show the returned critique and available correction policy after rejection. Keep the draft available for revision.

| Local selection | Submitted choice | Key in V2 `evidence_by_dimension` |
| --- | --- | --- |
| `conclusionId` | `conclusion_id` | `opportunity` |
| `methodId` | `method_id` | `method` |
| `motiveId` | `motive_id` | `motive` |
| `timelineId` | `timeline_id` | `timeline` |

[reportDraft.js](../src/game/reportDraft.js) normalizes V1 evidence as a flat list of up to four IDs. V2 keeps up to nine per dimension and derives a deduplicated list for display. Sanitization waits for the legal options and discovered IDs. Once both are present it intersects available evidence with discovered evidence and removes invalid choices. Filtering against an empty placeholder while options load would erase legitimate work on refresh.

## What survives a refresh

| Data | Storage and recovery |
| --- | --- |
| Movement and camera | [runWorkspace.js](../src/game/runWorkspace.js) can restore position, facing, yaw and pitch per room. It considers up to 16 entries, resets height to ground and clamps pitch to 0.35–1.05 radians. The room checks collision and spawn safety again. Velocity and held keys start fresh. |
| Reconstruction and proposed links | Separate local entries by UID and run, with a puzzle ID for reconstruction. Each workspace entry has a 32,768-byte limit. |
| Report | A 16,384-byte envelope includes owner, run, case and investigation version. [Local storage helpers](../src/game/localDraftStorage.js) can recover an older session draft when a persistent entry is absent. Memory-only edits disappear on reload. |
| Pending command | A durable record contains the original request. Keep it until the outcome is known. |
| Evidence, AP and rewards | Reconstruct from the Worker response. The browser cannot restore these from a draft. |

**Recovering a command.** [playerRun.js](../src/game/playerRun.js) scopes its storage key and exclusive Web Lock to the encoded UID and run ID. A busy tab returns `RUN_REQUEST_BUSY`. Missing lock support yields `RUN_LOCK_UNAVAILABLE`. Check HTTPS or localhost and browser support. A new command needs a known revision and an empty pending slot.

1. Store the serialized request and immediately read it back. If storage fails, stop before sending. This is stricter than the memory fallback for unfinished notes.
2. Invoke `playerRun` through [cloudflareClient.js](../src/api/cloudflareClient.js). A 15-second timeout aborts the local wait. The Worker may have already committed.
3. On `resume()`, concurrent callers share one promise. With a pending record, retry the original operation ID, revision and command using the current device session. Otherwise request `status`.
4. Validate the authority version, matching run IDs, revision, clue and pair arrays and command result. Confirm that the record still matches before removal and verify that removal succeeded. A changed record must survive for investigation.
5. HTTP 400, `STALE_RUN`, `RUN_SETTLED` and `RUN_NOT_SELECTED` clear that pending intent. Refresh or reselect and let the player choose again. Never silently transfer a choice to a newer revision.

## Build paths and diagnostics

[Vite](../vite.config.js) gives an explicit `VITE_BASE_PATH` precedence. With it unset, a GitHub Pages build under `GITHUB_ACTIONS=true` takes the final component of `GITHUB_REPOSITORY` as its directory. A repository ending in `.github.io` uses the root. The Worker and Cloudflare Pages builds both use `/`. Resolve public files through `import.meta.env.BASE_URL`. The API origin is configured separately.

| Symptom | First comparison |
| --- | --- |
| Office works, profile does not load | Check whether the URL is a preview. In normal entry inspect session and profile requests separately. |
| Controls respond but the desk is still | Check reduced motion, foreground state, covering dialogs, WebGL 2 and texture requests. |
| One object shows another object's methods | Compare the target, zone, language and request sequence before accepting the offer. |
| Fresh HTML, old lazy module | Check asset URL, HTTP status, MIME type and build marker. [chunkRecovery.js](../src/lib/chunkRecovery.js) limits automatic cache-busting reloads to one per 90 seconds. Preserve pending receipts. |

## Verify a change

Run the relevant groups from the repository root after [local setup](../README.md#run-locally).

```bash
node --test tests/authSession.test.js tests/profileProviderCommands.test.js tests/chunkRecovery.test.js
node --test tests/officeScene.test.js tests/theaterInput.test.js tests/theaterFootwork.test.js tests/theaterHeading.test.js
node --test tests/theaterCamera.test.js tests/theaterRenderer.test.js tests/theaterSecondaryMotion.test.js
node --test tests/investigationFieldInteraction.test.js tests/investigationPanelAccessibility.test.js
node --test tests/reportDraft.test.js tests/reportDraftRecovery.test.js tests/runWorkspace.test.js tests/playerRun.test.js
```

For a manual check, try landscape and portrait, keyboard and touch, both languages and reduced motion. On an isolated test save, switch targets while methods load, open a report, attach a clue in two dimensions, reload and verify both references. Switch to another run of the same case and confirm that neither selection follows. For a character change, also follow the [asset guide](theater-assets.md) and record a start, turn, stop and conversation against a fixed camera.

---

## 中文版

[English](#frontend-architecture) · [游戏技术概览](../README.md#technical-overview) · [后端架构中文版](backend-architecture.md#中文版) · [本地运行](../README.md#run-locally)

浏览器即时驱动侦探移动，Worker 确认调查进度的变化。走到桌前、询问核验费用、消耗行动点（AP）是三个独立事件。本文从输入开始，追踪这些事件如何形成可恢复的存档。

[从网址进入现场](#从网址进入现场) · [登录与档案同步](#登录与档案同步) · [两条渲染路径](#两条渲染路径) · [追踪一次核验](#追踪一次核验) · [证据与报告](#证据与报告) · [刷新后保留什么](#刷新后保留什么) · [构建路径与排查](#构建路径与排查) · [验证改动](#验证改动)

## 从网址进入现场

[main.jsx](../src/main.jsx) 挂载 React。[App.jsx](../src/App.jsx) 在所有入口外层提供错误边界、语言和设置。复现问题时先记下网址、账号状态和所选存档。画面上相同的办公室，可能来自两棵不同的组件树。

```mermaid
flowchart TD
    A[App] -->|preview=landing| P[LandingPreview]
    A -->|普通入口| F[AuthProvider]
    F -->|未登录| G[AuthGate]
    F -->|已登录| H[ProfileAppShell]
    H --> T[TerminalDetective]
    P --> O[GameLanding]
    T --> O
    P -->|示例存档| S[SaveLibrary]
    T -->|云端摘要| S
    T -->|选中的调查| I[InvestigationTerminal]
    I --> R[TheaterScene]
    I --> D[现场调查台与报告]
```

- **办公室预览。** [LandingPreview](../src/components/game/LandingPreview.jsx) 使用实际的委托信与序幕，另提供只读示例存档。无需账号即可打开[线上预览](https://terminal-detective-codex.terminal-detective.workers.dev/?preview=landing)。预览成功只能验证表现层。`preview=opening` 和 `preview=home-styles` 两个分支用于设计展示。
- **普通入口。** [AuthContext](../src/lib/AuthContext.jsx) 确认登录状态期间显示加载界面。未登录玩家可以选择 Google 或 GitHub。已登录玩家进入 [ProfileAppShell](../src/components/ProfileAppShell.jsx)，游戏从这里获得云端档案。
- **页面导航。** [TerminalDetective](../src/pages/TerminalDetective.jsx) 管理页面状态，仅凭浏览器路径无法还原当前存档。开销较大的页面按需导入，空闲时预加载可能进入的页面。浏览器缺少空闲回调接口时改用 120 毫秒的定时器。预加载模块不会扣除开案费用。

| 页面 | 需要的数据 | 值得验证的切换过程 |
| --- | --- | --- |
| `LANDING` | 本地化办公室与序幕状态 | 打开委托信，关闭弹层，再用键盘打开。 |
| `REGISTRATION` 与 `HOME` | 侦探身份和玩家档案 | 尚无侦探名的玩家需先注册，已有身份的玩家可以进入个人主页。 |
| `LOBBY` 与 `CASE_SELECT` | 队伍、背包、所选案件与服务端支持的功能 | 调整队伍后保留返回路径，确认新调查已创建再挂载。 |
| `SAVES` | 云端摘要或预览样例 | 按调查 ID 选择，返回时回到打开存档库的办公室或个人主页。 |
| `GAME` | 归当前账号所有的调查、会话与案件数据 | 重新进入仍挂载的调查，无需再次支付开案费用。 |

已选中的调查可以留在隐藏且不可交互的容器内。`presentationActive` 通知组件玩家何时返回。页面可见性、组件生命周期、调查身份需要分别判断。UID 改变时，导航令牌失效，外层组件清空所选案件。即使旧账号的开案响应延迟到达，也不能将新账号带入原玩家的调查。

## 登录与档案同步

如果 OAuth 弹窗正常完成，存档库却无法打开，可以沿登录流程分别检查以下三层。

1. **身份。** Firebase 提供 ID 令牌。[authToken.js](../src/lib/authToken.js) 将它附加到需要认证的请求上。已携带令牌的请求收到 401 后允许强制刷新一次，等待令牌期间也支持取消。再次失败时应将错误交给调用方。
2. **初始化会话。** [authSession.js](../src/lib/authSession.js) 让同一令牌的并发请求共用进行中的任务，并缓存成功会话。默认超时 10 秒，网络失败或收到 408、429、502、503、504 时最多额外重试两次。通过检查请求所属的代次，避免旧响应重新填入已清空的缓存。这些限制用于登录初始化，调查指令另有超时与恢复流程。
3. **档案归属。** [ProfileContext](../src/lib/ProfileContext.jsx) 为异步工作绑定账号 UID 与代次。认领设备会话后获得写入权限。提供器串行处理档案指令，轮询间隔为 20 秒。轮询遇到未确认操作时，应先核对结果再将档案视为最新状态。

| 同步状态 | 调用方应如何处理 |
| --- | --- |
| `online` | 读取已确认的档案，通过指令接口提交变更。 |
| `pending` | 保留已保存的操作并等待核对。再次购买会产生另一笔操作。 |
| `readonly` | 其他会话可能已接管账号。先明确重新连接，再提交变更。 |
| `storage_unavailable` | 检查浏览器存储权限和配额。缺少回执信息可能导致本机无法核对扣费。 |
| `recovery` | 排查提示的问题并保留已有凭据，避免用默认值覆盖档案。 |

[profileCommands.js](../src/game/profileCommands.js) 按指令类型检查字段，记录所有者、操作所属序列、操作 ID、基准修订号与指令，并在读取时检查记录。校验和用于发现本地数据损坏，Worker 仍会独立校验每个请求。另开存档使用带 `new_save: true` 的 `start_case`，继续调查使用 `resume_run`。只有服务端声明支持时才请求调查版本 2。同一案件的两次调查共用案件 ID，如果仅按案件给组件或草稿设键，就会混淆进度。

## 两条渲染路径

### 办公室与委托信

[GameLanding](../src/components/game/GameLanding.jsx) 管理信封按钮、焦点、忙碌状态和对话框时序。HTML 按钮响应点击与触摸。快捷键处理器接受空格或 E，并过滤输入法正在组字或带特定修饰键的按键。[usePresentationMotion](../src/components/ui/usePresentationMotion.js) 同时考虑动效偏好与前台状态。开启减少动态效果后直接打开委托信，弹窗覆盖办公室时暂停场景。

[OfficeStage](../src/components/game/office/OfficeStage.jsx) 异步导入渲染器。满足 `max-aspect-ratio: 6/5` 时使用竖版构图。跨过这一临界值会替换画布。清理时移除上下文丢失监听器，释放旧渲染器，取消后才加载完的实例也会被释放。加载失败或 WebGL 2 上下文丢失时显示静态后备画面，HTML 控件仍可操作。

[场景渲染器](../src/components/game/office/stage.js) 用正交相机组合房间纹理、动态光照与天气、带姿态的侦探和可移动的信封。[room.js](../src/components/game/office/room.js) 在 1672 × 941 和 959 × 1640 两套参考坐标中定义台灯、火漆、人物、窗户和桌面的位置。例如火漆中心从 (1087, 762) 移至 (606, 1270)。移动信封时，要在两种宽高比下同时检查火漆的画面位置和 DOM 点击区域。

**时序与接触。** 开信动作持续 1,640 毫秒。[pickup.js](../src/components/game/office/pickup.js) 根据归一化进度返回纸边位置、朝向和抓握参数。调整姿势时可逐段检查下表中的采样点。

| 进度 | 纸张运动 | 手部约束 |
| --- | --- | --- |
| 0 至 0.32 | 纸张平放桌面。 | 约 525 毫秒时到达接触点，保持指骨长度不变。 |
| 0.32 至 0.59 | 尺寸为 234 × 137 的纸张滑动并转动。近边抬起，远边仍由桌面支撑。 | 约 968 毫秒时完成捏合。检查拇指与纸张正反面、火漆之间的间隙。 |
| 0.59 至 1 | 向抬起姿势和阅读角度插值。 | 手随纸张的局部坐标系移动。另加独立的手腕动画容易出现滑动。 |

[grasp.js](../src/components/game/office/grasp.js) 区分手和袖口的坐标轴。各手指分别设置关节弯曲、张角、屈曲平面与时序，捏合时拇指追踪纸面目标。[handModel.js](../src/components/game/office/handModel.js) 将手腕、手掌和手指建成连续网格。要检查整个过程中从指腹指向指甲的方向，尤其是转腕阶段。[detective.js](../src/components/game/office/detective.js) 根据手腕目标放置手臂。用肘部姿势补偿翻转的手掌，可能在一个角度掩盖错误，在另一个角度放大错误。

渲染器沿台灯光线将信封投影到桌面，同时向房间传入纸张朝向、手腕位置、时间和灯光强度。这些值应与人物姿态使用同一帧的数据。环境时间步长上限为 0.25 秒。开信按实际经过时间计算进度，回程按经过秒数除以 1.26 递减。待机时绘制间隔阈值为 1/36 秒，拿起或放回时为 1/64 秒，实际帧率受屏幕刷新率影响。尺寸调整时设备像素比上限为 1.75，输出尺寸上限为参考分辨率的 1.18 倍。

### 探索案发现场

[TheaterScene](../src/components/game/theater/TheaterScene.jsx) 使用 React Three Fiber、透视相机和按需渲染的画布。Drei 根据[资源清单](../public/assets/theater/manifest.json) 加载房间、道具和人物 GLB。每个动画实例都需要独立骨架，避免一个证人的动画混合器带动另一个证人。高频变化的向量、按键和姿态保存在 ref 或模拟对象中，附近交互目标发生变化时再通知 React。

```mermaid
flowchart TD
    K[键盘与触摸] --> I[相机相对输入]
    I --> M[加速与碰撞]
    M --> P[解算后的位置与朝向]
    P --> A[角色根节点与动画混合]
    A --> F[足底接触与次级动作]
    P --> C[相机环绕与镜头避障]
    P --> N[附近交互目标]
    F --> V[按需渲染]
    C --> V
    N --> U[React 交互提示]
```

1. **收集输入。** WASD、方向键和触摸提供移动方向。拖动增量每帧消费一次。C 切换慢走，E 交互。按住 R，或在 300 毫秒内连按两次同一个 WASD 物理键并保持第二次按下，即可疾跑。系统自动重复按键不能充当第二次按下。处理器消费每一对连按，并分别记录疾跑键，因此按住 R 时松开 W 仍保留疾跑状态。失焦、暂停或挂起都会清空持续按键。
2. **解算位移。** [theaterWorld.js](../src/game/theaterWorld.js) 定义 0.28 米的角色半径和 0.05 秒的最大步长。[theaterMotion.js](../src/game/theaterMotion.js) 将相机相对输入转换为移动，并处理房间碰撞。慢走、步行、疾跑的目标速度分别为 0.82、1.4、2.4 米/秒。稳定在 60 Hz 时，空旷地带正常步行每帧约 2.33 厘米。加速完成后再与这一基准比较，墙壁可能让实际位移降至零。
3. **转向。** [theaterHeading.js](../src/game/theaterHeading.js) 将角速度限制在 680°/秒，角加速度限制在 4,400°/秒²，将积分过程拆成最长 1/240 秒的子步。交谈时角色朝向目标并保存这一朝向。关闭对话后，恢复自由移动的第一帧应延续交谈结束时的朝向。
4. **计算姿态。** 世界先更新，角色再采样双脚位置。每次重新计算动画姿态前都要移除上一帧的附加修正。[theaterFootwork.js](../src/game/theaterFootwork.js) 在世界空间追踪两只脚的落点。相位 0 表示左脚跟触地，0.5 表示右脚跟触地。解算器让支撑脚绕接触区域滚动，重建脚踝位置，在角色空间求解腿部旋转。基于动画片段的锁脚与贴地逻辑会保留现场步态已经求出的结果。
5. **补充表情和动作。** [次级动作](../src/game/theaterSecondaryMotion.js) 根据步态相位协调摆臂、躯干反转和视线。分别检查起步、停止与慢走。若支撑脚稳定而躯干僵硬，可先看次级动作。顶住家具时脚底打滑，应比较期望位移与实际位移。待机时持续漂移，则检查姿态偏移是否逐帧累积。
6. **放置相机。** [theaterCamera.js](../src/game/theaterCamera.js) 缓存静态房间三角形，并用包围盒筛选。镜头避障采样中心射线及周边八个位置，即使中心畅通也能检测画面边角穿模。受阻时镜头立即收近，空间恢复后平滑拉远。在狭窄门口分别测试原地旋转和倒退穿门。

### 帧预算与画质

设置 `frameloop="demand"` 后，输入、缓动和尚未结束的动画会请求下一帧。应在前台行走时测量，空闲间隔可能只是没有绘制请求。[theaterQuality.js](../src/game/theaterQuality.js) 忽略非活动采样以及不在 (0, 0.12] 秒内的间隔，使用 `1 - exp(-2 × deltaSeconds)` 作为平滑帧耗时的权重。

| 模式 | 设备像素比设置 | 阴影 | 抗锯齿设置 |
| --- | --- | --- | --- |
| 低画质或自动最低档 | 1 | 关闭 | 关闭 |
| 自动初始档 | 1.35 | 512 | 开启 |
| 自动最高档 | 1.5 | 512 | 开启 |
| 手动高画质 | 1.75 | 1024 | 开启 |

自动调整至少需要 60 个样本和两秒采样时间。平滑后的帧耗时持续三秒超过 28 毫秒会降档，最高自动档使用 23 毫秒阈值。持续六秒低于 18 毫秒会升档。每次切档后冷却八秒。为了公平比较，先用固定画质重复相同路线，再开启自动调整。录屏时同时记录视口、设备像素比、帧耗时与档位。

## 追踪一次核验

可以用[本地重放实验](backend-architecture.md#本地重放实验)复现下表。实验从全新的 V2 测试存档中选取第一张可用卡片。实际费用会随存档和探员变化。

| 玩家动作 | 网络操作 | 调查修订号 | 回合 | AP |
| --- | --- | --- | --- | --- |
| 走近并阅读观察描述 | 本地展示 | 0 | 0 | 20 |
| 查看核验方法 | `inspect_options` | 1 | 0 | 20 |
| 执行所选方案 | `inspect` | 2 | 1 | 19 |
| 找回丢失的响应 | 重发同一次 `inspect` | 2 | 1 | 19 |

即使前置条件尚未满足，[现场调查台](../src/components/game/investigation/InvestigationFieldPanel.jsx) 仍可显示公开观察。路线会标明相邻区域及公开的通行条件。切换区域时提交带 `zone_id` 的 `travel`，同一房间内的行走在本地完成。

玩家请求核验方法时，`loadOptions` 发送 `target_id`，并用当前视图与序号标记这次请求。切换物件、房间、语言或存档都会使过期卡片失效。此处的副作用刻意避免依赖每一次修订号变化。获取报价本身就会递增修订号，若将其作为依赖，就会不断请求新报价。

读取 `result.packs[agent_id].cards`。界面展示 `ap_cost`、`stamina_cost`、可用状态及是否为复查。提交时原样使用所选卡片的 `option_id`。比较确认前后的 AP。即使 AP 差值为零，享受减免的新核验也可能消耗体力和回合。免费复查则三者都不变。初步发现能补充背景信息，关键证据仍可能有待完整核验。

[InvestigationTerminal](../src/components/game/InvestigationTerminal.jsx) 补充语言参数，在等待请求前后检查当前客户端。它先应用 `run.state`、`linked_pairs` 和危机状态，再显示已确认的 `result.error`。只有持有相应令牌的请求可以解除忙碌状态。这样迟到的响应既不会改错调查，也不会解除下一次请求的锁定。[服务端流程](backend-architecture.md#从核验请求到回执)说明了如何将报价写成回执。

## 证据与报告

[叙事引擎](../src/game/narrativeEngine.js) 和[案件文本](../src/game/caseNarrativeLibrary.js) 将事件转化为本地化内容。[lang.jsx](../src/lib/lang.jsx) 将语言偏好保存在 `td_lang_v1`。切换语言时应保留标识符。同一个选项的译文和数组位置都可能变化。

- **询问。** 为目标人物加载 `interrogation_options`，再使用选中的问题 ID 发送 `question`。确认期间保留对话身份。如果恢复过程中玩家已关闭对话，应先核对对话序号，再决定是否显示迟到的回答。
- **推理。** 两条候选线索的 ID 和拟议关系先留在本地，直到玩家提交 `link`。V2 的关系可以是 `supports`、`contradicts` 或 `precedes`。时间关系要注意先后顺序。已完成的关联以确认后返回的配对为准。
- **重建。** 将工作中的排列与最终提交分开保存。发送带 `answer_ids` 的 `puzzle`。从调查状态展示执行者、当前报价与可用条件。仅在本地移动卡片不能完成谜题。
- **报告。** [TerminalPanels](../src/components/game/investigation/TerminalPanels.jsx) 展示四项判断和可搜索的档案。同一条线索可以支持多个维度。从某一步移除时应保留其他步骤的附件。报告被驳回后，展示返回的评语与可用的补正规则，并保留草稿供修改。

| 本地选择 | 提交字段 | V2 的 `evidence_by_dimension` 键 |
| --- | --- | --- |
| `conclusionId` | `conclusion_id` | `opportunity` |
| `methodId` | `method_id` | `method` |
| `motiveId` | `motive_id` | `motive` |
| `timelineId` | `timeline_id` | `timeline` |

[reportDraft.js](../src/game/reportDraft.js) 把 V1 证据规范为最多四个 ID 的扁平列表。V2 每个维度最多保留九个 ID，并生成去重列表供展示。清理草稿要等合法选项和已发现的 ID 全部就绪，再取可用证据与已发现证据的交集，并去掉无效选择。如果加载期间按空占位列表过滤，刷新时会误删有效内容。

## 刷新后保留什么

| 数据 | 存储与恢复 |
| --- | --- |
| 移动与相机 | [runWorkspace.js](../src/game/runWorkspace.js) 可以按房间恢复位置、角色朝向、相机偏航角和俯仰角。最多检查 16 条记录，将高度归零贴地，俯仰角限制在 0.35–1.05 弧度。房间再次检查碰撞和出生点安全性。速度与持续按键重新初始化。 |
| 重建与拟议关联 | 按 UID 和调查 ID 分开保存本机记录，重建还区分谜题 ID。每条工作区记录上限为 32,768 字节。 |
| 报告 | 上限 16,384 字节的封装记录包含所有者、调查、案件和调查版本。缺少持久化记录时，[本机存储辅助函数](../src/game/localDraftStorage.js) 可恢复旧版会话草稿。仅保存在内存中的修改会在刷新后丢失。 |
| 待确认指令 | 持久化记录包含原始请求，保留至结果明确。 |
| 证据、AP 和奖励 | 根据 Worker 响应重建，浏览器无法从草稿中恢复这些数据。 |

**恢复指令。** [playerRun.js](../src/game/playerRun.js) 用编码后的 UID 与调查 ID 确定存储键和独占 Web Lock 的作用范围。其他标签页占用时返回 `RUN_REQUEST_BUSY`，不支持锁时返回 `RUN_LOCK_UNAVAILABLE`。检查是否使用 HTTPS 或 localhost，并确认浏览器支持。发出新指令前需要已知修订号且没有待确认记录。

1. 保存序列化请求并立即读回。存储失败就停止发送。这比未提交笔记允许退回内存的处理更严格。
2. 通过 [cloudflareClient.js](../src/api/cloudflareClient.js) 调用 `playerRun`。15 秒后本地停止等待，此时 Worker 可能已经提交。
3. 并发调用 `resume()` 会共用同一个 Promise。有待确认记录时，保留原操作 ID、修订号和指令，使用当前设备会话重试。否则请求 `status`。
4. 校验权威协议版本、调查 ID 是否一致、修订号、线索与配对数组以及指令结果。删除前确认记录仍然匹配，删除后验证确实成功。内容已变化的记录需要留下排查。
5. HTTP 400、`STALE_RUN`、`RUN_SETTLED` 和 `RUN_NOT_SELECTED` 会清除这次待确认操作。刷新或重新选择存档后，由玩家再次决定。不能把之前的选择自动套用到新修订号上。

## 构建路径与排查

[Vite](../vite.config.js) 优先使用显式设置的 `VITE_BASE_PATH`。未设置时，`GITHUB_ACTIONS=true` 的 GitHub Pages 构建使用 `GITHUB_REPOSITORY` 最后一段作为目录。仓库名以 `.github.io` 结尾时使用根路径。Worker 和 Cloudflare Pages 均使用 `/`。解析公共文件时使用 `import.meta.env.BASE_URL`。API 来源单独配置。

| 现象 | 优先核对 |
| --- | --- |
| 办公室正常，档案未加载 | 检查网址是否为预览入口。普通入口分别检查会话和档案请求。 |
| 控件响应正常，桌面没有动效 | 检查减少动态效果、前台状态、遮挡弹窗、WebGL 2 与纹理请求。 |
| 物件展示了另一件物品的核验方法 | 接受报价前比对目标、区域、语言和请求序号。 |
| HTML 已更新，延迟加载的模块仍是旧版 | 检查资源网址、HTTP 状态、MIME 类型和构建标记。[chunkRecovery.js](../src/lib/chunkRecovery.js) 将绕过缓存的自动重载限制为每 90 秒一次。保留待确认凭据。 |

## 验证改动

完成[本地配置](../README.md#run-locally)后，在仓库根目录运行相关测试组。

```bash
node --test tests/authSession.test.js tests/profileProviderCommands.test.js tests/chunkRecovery.test.js
node --test tests/officeScene.test.js tests/theaterInput.test.js tests/theaterFootwork.test.js tests/theaterHeading.test.js
node --test tests/theaterCamera.test.js tests/theaterRenderer.test.js tests/theaterSecondaryMotion.test.js
node --test tests/investigationFieldInteraction.test.js tests/investigationPanelAccessibility.test.js
node --test tests/reportDraft.test.js tests/reportDraftRecovery.test.js tests/runWorkspace.test.js tests/playerRun.test.js
```

手动检查时覆盖横竖屏、键盘与触摸、中英文和减少动态效果。在隔离的测试存档中，加载核验方法时切换目标，打开报告，将同一线索附在两个维度，刷新后检查两处引用。再切到同案另一份存档，确认两处选择都没有跟过去。调整角色时还应参阅[资源指南](theater-assets.md)，在固定镜头下录制起步、转向、停止和交谈。
