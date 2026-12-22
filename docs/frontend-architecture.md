# Frontend architecture

[Game overview](../README.md#technical-overview) · [Backend architecture](backend-architecture.md) · [Local setup](../README.md#run-locally)

The browser owns the camera, movement, dialogue presentation and unfinished drafts. The Worker owns investigation progress. Walking up to a terminal can reveal a prompt immediately. Spending an action point or adding evidence to the case file requires a confirmed response.

## From the URL to the scene

[App.jsx](../src/App.jsx) installs the language, settings and error providers. It then chooses an entry path.

```mermaid
flowchart TD
    App[App.jsx] -->|preview=landing| Preview[LandingPreview]
    App -->|Normal entry| Auth[Firebase sign-in]
    Auth --> Profile[ProfileAppShell]
    Profile --> Game[TerminalDetective]
    Preview --> Office[GameLanding]
    Game --> Office
    Game --> Library[SaveLibrary]
    Preview -->|Sample records| Library
    Game -->|Selected run| Run[InvestigationTerminal]
    Run --> Scene[3D scene]
    Run --> Desk[Field desk and report]
```

- [LandingPreview](../src/components/game/LandingPreview.jsx) renders the real office, letter and prologue. It supplies read-only sample records to the save library and bypasses the authentication and profile providers.
- [TerminalDetective](../src/pages/TerminalDetective.jsx) coordinates the signed-in screens. It loads the lobby, case selector and investigation with React lazy imports and preloads likely next screens. Changing accounts invalidates pending navigation and clears the selected run.
- [InvestigationTerminal](../src/components/game/InvestigationTerminal.jsx) keeps the current run and the network client together. It checks that an asynchronous reply still belongs to the active view before applying it. This prevents a late reply for one save from updating another.

## Two rendering paths

### The office and the letter

[OfficeStage](../src/components/game/office/OfficeStage.jsx) loads the [Three.js stage](../src/components/game/office/stage.js) into a WebGL 2 canvas. An orthographic camera keeps the desk, envelope and HTML controls aligned. Switching between portrait and landscape selects a different room composition. React owns the buttons, keyboard shortcuts and dialogs, so the letter remains usable with a static backdrop if WebGL is unavailable.

The pickup lasts **1.64 seconds**. Three modules share the same progress value.

| Module | Responsibility |
| --- | --- |
| [pickup.js](../src/components/game/office/pickup.js) | Defines a coordinate frame at the left edge of the envelope. First contact occurs at 32% and the grip closes at 59%. The far edge stays on the desk while the near edge rises. |
| [grasp.js](../src/components/game/office/grasp.js) | Solves the wrist and thumb positions and curls each finger toward the palm. After contact on both faces, the hand keeps a fixed pose relative to the envelope. |
| [handModel.js](../src/components/game/office/handModel.js) | Builds the wrist, palm and five digits as one continuous mesh. The joint axes keep the nail and finger pad on opposite sides as the finger bends. |

The stage projects the letter's shadow along the desk lamp's light direction. A covered or hidden office stops its frame loop. Reduced motion opens the letter directly. [Office tests](../tests/officeScene.test.js) check bone lengths, nail orientation and intersections with the desk, envelope and wax seal in both layouts.

### Exploring a crime scene

[TheaterScene](../src/components/game/theater/TheaterScene.jsx) uses React Three Fiber with a perspective camera. Drei loads room, character and prop GLBs from the [asset manifest](../public/assets/theater/manifest.json). Each animated character gets a separate skeleton.

1. **Input.** Keyboard and touch controls feed a camera-relative movement vector. The input handler recognizes a second press of the same WASD key within 300 ms. Losing focus clears held inputs.
2. **Movement.** [World geometry](../src/game/theaterWorld.js) and [locomotion](../src/game/theaterMotion.js) resolve the character's displacement against obstacles. Survey walk, walk and sprint target 0.82, 1.4 and 2.4 metres per second respectively. The simulation caps each frame step at 50 ms.
3. **Animation.** The detective's [footwork solver](../src/game/theaterFootwork.js) tracks footprints in world space and solves each leg against the resolved pose. [Secondary motion](../src/game/theaterSecondaryMotion.js) adds arm swing, torso rotation and gaze. The [camera](../src/game/theaterCamera.js) checks clearance to avoid passing through furniture.
4. **Rendering.** The canvas uses `frameloop="demand"`. Movement, camera easing and active animations request more frames. [Adaptive quality](../src/game/theaterQuality.js) samples active foreground frames, ignoring long idle gaps when choosing a pixel ratio and shadow settings.

## Trace an inspection

When a player examines an object, the [field panel](../src/components/game/investigation/InvestigationFieldPanel.jsx) first displays the public observation. Opening the methods list sends `inspect_options` with the target ID. The response groups options by investigator, including costs and availability. Switching objects hides old options immediately, even if a request is still in flight.

Selecting a card submits `inspect` with its `option_id`. The [run client](../src/game/playerRun.js) saves the pending request, then the [API client](../src/api/cloudflareClient.js) posts it to `playerRun`. The field panel compares the previous AP with the confirmed AP to display the cost. A preliminary finding and a verified clue have different uses in the report.

See [how the backend prices and commits the inspection](backend-architecture.md#one-inspection-from-request-to-receipt) for the corresponding server flow.

## What survives a refresh

| Data | Owner and lifetime |
| --- | --- |
| Position and camera | Scene state. The player can move locally without spending AP. A change of investigation zone requires a server-confirmed `travel` command. |
| Report draft | [Draft storage](../src/game/reportDraft.js) scopes a draft to the account and run and checks the case and investigation version on restore. A draft saved only in memory disappears on reload. |
| Unconfirmed action | [Run receipts](../src/game/playerRun.js) use local storage and a Web Lock per account and run. Recovery reuses the original operation ID. |
| Evidence, AP and rewards | Server state. The client rebuilds the view from the confirmed profile and run. |

The [language provider](../src/lib/lang.jsx) selects English or Simplified Chinese. The [narrative engine](../src/game/narrativeEngine.js) uses local templates and [case-specific text](../src/game/caseNarrativeLibrary.js) for the presentation of events.

## Verify a change

Run the relevant tests from the repository root.

```bash
node --test tests/officeScene.test.js tests/theaterInput.test.js tests/theaterFootwork.test.js
node --test tests/investigationFieldInteraction.test.js tests/reportDraft.test.js tests/playerRun.test.js
```

Use [the office preview](https://terminal-detective-codex.terminal-detective.workers.dev/?preview=landing) to check keyboard focus, touch, language switching and reduced motion. To reproduce a Pages build after a repository rename, set `GITHUB_ACTIONS=true` and `GITHUB_REPOSITORY=owner/repository` with `VITE_BASE_PATH` unset. [Vite](../vite.config.js) derives the asset prefix from the repository name. Use `import.meta.env.BASE_URL` when resolving assets from `public/`.
