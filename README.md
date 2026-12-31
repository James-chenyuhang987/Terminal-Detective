# Terminal Detective

Solve eight cyberpunk mysteries in a 3D browser game available in English and Simplified Chinese.

**[Play on tdcase.pages.dev](https://tdcase.pages.dev/)** · [Preview without signing in](https://tdcase.pages.dev/?preview=landing) · [Original site](https://terminal-detective-codex.terminal-detective.workers.dev/) · [GitHub Pages mirror](https://james-chenyuhang987.github.io/Terminal-Detective/)

https://github.com/user-attachments/assets/619d1e15-b104-4a1f-bf7b-20572877c187

[Original trailer](art/promo/terminal-detective-preview.mp4) · 9.8 seconds · 1080p MP4 · 13.6 MB

## Rain on the 47th Floor

> The rain swallowed the footsteps. The door log kept three names.

In 2157, Victor Zhao is found dead in his data center on the 47th floor. Three visitors entered his suite in the hour before his death. A letter from the Royal Detective Bureau asks you to reconstruct that hour.

Open the letter on the desk, browse the scene photos or study the map on the evidence board. The **preview** includes the opening sequence and a read-only library of sample saves. Select **EN** in the lower-right corner to switch to English.

<details>
<summary>View the opening screen</summary>

![Terminal Detective home screen. A detective reaches for a sealed letter under a green lamp as rain runs down the office window.](docs/images/terminal-detective-home.jpg)

</details>

On [PixelPunk](https://pixelpunk.studio/library/tdcase-af529154), choose **Play as guest** to investigate inside the page. **Resume guest game** opens your separate guest profile. Return on the same site and browser within 30 days to renew access. Clearing site data removes the key to that profile. Guest progress does not transfer to a signed-in account.

Sign in with **Google** or **GitHub** to share your account saves across the three sites. If an embedded player blocks sign-in, use **Alternative game link** to open the game in a separate tab. Unsubmitted drafts and pending requests stay in the original browser and site. Confirm any pending action there before switching.

## How to investigate

1. **Survey the scene.** Walk through open rooms, rotate objects and review your notes for free. A timestamp can tell you when a door opened. Who walked through it is a separate question.
2. **Direct your team.** Choose an investigator and a method for each object. Check the action point (AP) and stamina costs before committing. Preliminary checks give you leads. A full verification gives you evidence to cite in your report.
3. **Test a statement.** Ask a follow-up question or confront a witness with a record. Link two pieces of evidence to show support, a contradiction or which event came first.
4. **Reconstruct the crime.** Depending on the case, put events in order, compare records or retrace a route. Search the evidence archive and attach support for **opportunity, method, motive and timeline**.

If the reviewer rejects your report, revisit the flagged sections and resubmit. An accepted report closes that investigation. For a higher grade, complete the reconstruction, rule out alternative explanations and find independent corroboration before you submit.

<details>
<summary><strong>Browse all eight cases</strong> · Spoiler-free briefings</summary>

| Case | Difficulty | Briefing |
| --- | --- | --- |
| Neon Blood | Omega | Three visitors enter a penthouse before a death on the 47th floor. |
| Ghost Protocol | Hard | A scientist disappears from a sealed quantum research lab. |
| Red Butterfly | Normal | A patron dies of neural overload at an underground club. |
| Zero Echo | Hard | A polar archive's sealed cold vault becomes a crime scene. |
| Skyfall Silence | Omega | A murder aboard an orbital elevator coincides with the disappearance of a military container. |
| Midnight Auction | Normal | An appraiser dies and a national treasure vanishes from a floating museum. |
| Abyssal Echo | Hard | A dead engineer's distress call reaches a deep-sea research station. |
| White Tower Paradox | Omega | A city's prediction system insists an auditor's death was impossible. |

Starting a new investigation costs 10 energy on Normal, 15 on Hard or 20 on Omega.

</details>

Open **Saved cases** to search by case or location and resume without spending more energy. You can keep up to 20 open investigations, including separate saves for the same case.

## Controls

| Action | Input |
| --- | --- |
| Open the letter | Click or tap the envelope, or press `Space` or `E` |
| Move around a scene | `W` `A` `S` `D`, arrow keys or on-screen directions |
| Look around | Drag to orbit the camera |
| Walk slowly to inspect the scene | Press `C` to toggle survey walk |
| Sprint | Hold `R` while moving, or double-tap the same WASD key within 300 ms and hold the second press |
| Interact with a nearby object or person | Press `E` |

## Technical overview

The **frontend** uses React and Vite to load the office and investigation screens on demand. Three.js animates the detective's hand and the envelope in the opening. In the field, React Three Fiber renders the rooms and characters, while the movement system keeps the detective's feet planted through turns and changes of pace.

**[Frontend architecture and 3D rendering](docs/frontend-architecture.md)**

The **backend** runs on a Cloudflare Worker that verifies Firebase sign-ins and applies deterministic case rules. It records actions and results together in D1, so a player can retry after a lost response without spending action points twice. Gameplay requires no generative AI service.

**[Backend architecture, case rules and cloud saves](docs/backend-architecture.md)**

## Run locally

Use Node.js 22.12 or later and npm. The office preview runs without Firebase configuration, a Worker or a database.

```bash
git clone https://github.com/James-chenyuhang987/Terminal-Detective.git
cd Terminal-Detective
npm ci
npm run dev:5177
```

Open [the local office](http://127.0.0.1:5177/?preview=landing). Use a WebGL 2 browser to see the animated scene. The office has a static fallback, and reduced motion skips the letter pickup.

For the full game, follow the [Cloudflare and Firebase setup guide](cloudflare/README.md). The Vite server handles the interface. Sign-in, live investigations and cloud saves also require a configured API.

### Verify changes

```bash
npm test
npm run typecheck
npm run lint
npm run security:check
npm run build
```

Use `npm run preview` to serve the production build locally. Append `?preview=landing` to the URL Vite prints to review the opening.

## Inside the project

| Area | Where to start |
| --- | --- |
| Opening scene | [Office renderer](src/components/game/office/stage.js), [hand animation](src/components/game/office/grasp.js) and [art notes](art/home/letter-in-the-rain.md) |
| 3D investigation | [Controls and camera](src/components/game/theater/TheaterScene.jsx), [Blender assets](docs/theater-assets.md) and [field demo](art/theater/validation-motion-v12/field.mp4) |
| Detective animation | [Movement comparison](art/theater/validation-motion-v12/comparison.mp4), [frame viewer](art/theater/validation-motion-v12/review.html) and [V12 validation data](art/theater/validation-motion-v12/validation.json) |
| Investigation UI | [Field inspections](src/components/game/investigation/InvestigationFieldPanel.jsx) and [report editor](src/components/game/investigation/TerminalPanels.jsx) |
| Cases and dialogue | [Case summaries](src/game/caseSummaries.js), [bilingual narration](src/game/narrativeEngine.js) and [investigation design notes](docs/investigation-v2.md) |
| Rules and saves | [Investigation rules](server/investigationV2/), [Worker API](cloudflare/worker/index.js) and [save protocol](docs/backend-authority.md) |
| Releases | [Deployment workflow](.github/workflows/deploy-pages.yml), [operations guide](cloudflare/README.md) and [changelog in Chinese](CHANGELOG.md) |

## License

© 2026 James Chen. The [MIT License](LICENSE) covers the original software and technical documentation. James Chen reserves all rights to the original game art, models, animations, characters, stories and case content. See [Copyright and licensing scope](COPYRIGHT.md) for details and third-party terms.
