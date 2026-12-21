# 《雨夜来信》首页美术

以下为使用内置 imagegen 编辑玩家提供的参考图时采用的原始提示词。原图由本次需求提供。场景中的文字、图标、信封指示线和按钮均由前端绘制，游戏使用 WebP 文件。

## [横屏场景](../../public/assets/home/letter-in-the-rain.webp)

```text
Use case: precise-object-edit
Asset type: clean 16:9 landscape full-bleed photorealistic game environment plate, high resolution, 2048x1152.
Image 1 is the edit target. Preserve this exact cinematic image and framing, same young adult East Asian man's identity, profile, anatomy, pose, coat and bag, fine rain on hair, hand just reaching for the letter, scene geometry, lighting, blacks, color, detail and point of focus. Remove every overlaid game interface element. Seamlessly inpaint the empty dark wall in the top left instead of the icon, vertical line and Chinese title and all text. Remove the upper right time and clock icon. Remove the bottom icons and all lettering on both sides. Completely remove the floating keyboard E box, lettering, pointer line and diamond above the sealed envelope, seamlessly restoring the dark space below the lamp. No UI, no visible text or typography anywhere. Leave the cream envelope with red wax seal prominently on the desk at the exact original location (center x65% y81%). Keep the green banker's lamp and golden reflections, blinds, window with blue rainy neon city bokeh and the photos on the red-string evidence board exactly as is. Make only one tiny environmental addition for the game's near-future setting: on the right, tucked in the shadows among the books BELOW the evidence board to the RIGHT of the lamp stem, a small dark physical forensic terminal screen angled towards the detective, showing a very subtle dim cyan fingerprint scan with fine data lines, no legible words. It must be inconspicuous and realistic, secondary to the envelope. No floating holograms. Do not zoom, crop, restage or change the color grade. No margins or border.
```

## [竖屏场景](../../public/assets/home/letter-in-the-rain-portrait.webp)

```text
Use case: precise-object-edit
Asset type: vertical 9:19.5 phone game background, photorealistic high resolution, edge to edge.
Image 1 is the edit target. Recompose this exact rainy scene into a tall portrait photo by extending the dark room upwards and pulling the desk a little closer to the man. Remove ALL game UI, overlay text, icons, clock, boxes, lines and diamond. Nothing printed. Preserve the same handsome young adult East Asian male detective with wet hair, pensive right-facing profile, dark wool coat and leather strap. Keep him on the left, his head centered at x35%, y32%, looking down at the envelope. Absolutely reserve the uppermost 18% of the whole image as naturally dark empty headroom above him, faint shadowed wood wall, top of window and blinds, for adding interface later. Blue rain-streaked window, city bokeh in center behind him, evidence board on right. Keep original lighting and film quality, textures, warm vs cool color and deep blacks. Keep the brass and emerald green banker lamp on the right at mid-height casting golden pool of light on the rich worn desk. In shadow, a tiny real forensic screen with dim cyan fingerprint scan tucked beside books. His anatomically correct hand reaches out just short of the prominent cream envelope with a deep red wax seal lying horizontally in perspective on the desk. Envelope fully in frame with its seal at x62% and y76% of entire image. Dark wooden desk front below it, allowing the bottom 12% to have calm dark negative space. No UI, no writing or numbers or typography, NO overlay graphics. No border, no watermark. Portrait composition.
```

## 实时开场的素材分工

下列两张空景与一组现场照片使用内置 imagegen 生成，原始提示词随图保存。横竖屏办公室分别用于墙面、窗户和书桌的材质。人物沿用横屏场景中的侦探形象，投射到[带骨骼的角色网格](../../src/components/game/office/detective.js)上。灯光、雨滴、灰尘、手影及终端扫描线由[场景着色器](../../src/components/game/office/room.js)绘制。信封和火漆印使用[独立的几何体和程序纹理](../../src/components/game/office/letter.js)。

侦探的[左手](../../src/components/game/office/handModel.js)由程序生成，腕部、掌心、虎口和五指在同一张网格上细分。手背和指节取用横屏原画的皮肤纹理。[五指骨架](../../src/components/game/office/grasp.js)以信封左侧短边为参照。拇指压住火漆所在的一面，食指绕过翘起的纸边，从背面托住信封。捏合后，前臂带动信封[斜向抬起并转向侦探](../../src/components/game/office/pickup.js)，玩家最后从侧面看到火漆。

食指到小指各自在一个平面内向掌心弯曲。指甲和指腹沿关节的转轴定位，避免指尖弯过直角时两面翻转。调整指节角度、指腹半径、信封厚度或捏合时机后，可运行 `node --test tests/officeScene.test.js` 检查关节弯曲方向、指甲朝向、接触距离、穿模和信面朝向。

上方的横屏和竖屏原画同时用于 WebGL 2 不可用时的静态回退。开启减少动态效果时，场景停在侦探伸手的姿势，点击桌上信封可直接读信。照片按左上、右上、左下、右下的顺序展示，只描述首案公开场景，不解锁线索或变更进度。

## [横屏办公室](../../public/assets/home/rain-bureau.webp)

```text
Use case: precise-object-edit. Image 1 is the edit target. Preserve exact same 16:9 landscape framing, photorealism, office geometry and positions of all furniture, perspective, detail and lighting, as this is a clean environment texture for a live animated game shot. Two changes:
1. COMPLETELY REMOVE the man, his hand, his dark coat and shoulder bag and the cream envelope and seal from the desk, restoring uninterrupted rainy window, night lights, filing cabinets, chairs and desk beneath them. The wooden desk at center foreground should be empty and lit like before for animated game props. No people. Do NOT move the glowing green banker lamp, window, desk, desk edge or chair. The desk front edge still runs from 42% across and 80% down to the lower right. Keep the area immediately underneath the lamp shade quiet and dark.
2. Dress the set like a working detective's office. On the RIGHT wall make the rich cork evidence board much more prominent and intricate, reaching leftward just a little to behind the lamp, with red threads, many pins, black and white photos of a high rise and a shadowy visitor, a floor plan, fingerprint sheets and clues. Add a beautifully detailed black and brass vintage camera on the far right stack of books, a small cyan forensic terminal with a glowing fingerprint to the right of the lamp base and a few scattered photographic prints and a beautiful brass magnifying glass in extreme lower right foreground. Keep city neon and rain, cool vs warm color, detailed raking golden light on wood and original film exposure exactly the same. No added HUD, no graphic overlays or type or text, no borders. No people, no envelope.
```

## [竖屏办公室](../../public/assets/home/rain-bureau-portrait.webp)

```text
Use case: precise-object-edit. Image 1 is edit target, keep its exact tall narrow 898x1751 portrait framing, same photorealism, positions, geometry, perspective, rich detail and moody lighting. Image 2 is only a reference for the additional detective props and the office behind the man. Two changes to the portrait:
1. Completely REMOVE the man, coat, hand, bag and the cream envelope and wax seal from Image 1. Seamlessly fill the space behind the man with the rainy window with night city lights and the empty back of a leather chair. Restore the uninterrupted wooden desk at y70% for the animated letter prop; the center of the desk should be empty and lit like the original. Leave the green lamp exactly where it is. Keep the large dark headroom for the game title at top and the dark wooden front of the desk at the bottom.
2. Add detective elements matching Image 2. A cork evidence board full of connected red threads, maps and black and white noir photos on the far right. A brass magnifying glass and loose monochrome surveillance photographs on the extreme lower-right corner of the desk in the foreground near y80%. A small illuminated forensic terminal scanning a cyan fingerprint and a vintage camera next to the lamp on the right. Dark and moody, detailed blue rain and warm lamp. No people, no envelope, no text or logo, no user interface. Keep exact VERTICAL COMPOSITION of Image 1.
```

## [《霓虹血迹》四张现场照片](../../public/assets/home/neon-blood-photos.webp)

```text
Use case: photorealistic-natural. Asset type: a single square photographic contact sheet for the detective game NEON BLOOD. Strict two by two grid of four equal size SQUARE frames, no gaps between frames. Full bleed four monochrome noir film photographs, cinematic grain, contrast, believable minute physical details, city in year 2157 with classic architecture. Absolutely NO typography, borders, captions, words, labels or UI. The photos:
TOP LEFT: low-angle upward exterior view of a towering brooding art deco hotel skyscraper at night in the rain, only a few windows lit brightly near the roof, fog, neon reflected on the stone.
TOP RIGHT: high angle security camera photo of empty luxury penthouse lobby, marble flooring and metal elevator doors, a single long distinct shadow stretching in from outside the frame.
BOTTOM LEFT: dark data center in an upscale penthouse, rows of tall intricate server racks in the dark, some LED indicators, high floor city lights visible through window.
BOTTOM RIGHT: close focused macro crime scene photo, a broken microchip with tiny metal contacts and sharp scattered silicon fragments lying in a pool of side light on a polished concrete floor below a computer terminal.
Keep the four photos beautifully lit, black and white, fully separated by the exact halves of the square, no margins. No people visible, no gore.
```

## 首页题字与副题

中英文题字分别使用内置 imagegen 编辑本轮提供的两张参考图，保留透明通道，转为 1296 × 432 的 WebP。中文取参考图的「终端神探」，英文沿用项目名「Terminal Detective」。首页依语言加载对应题字，屏幕阅读器可直接读取一级标题。绿色终端的亮度变化使用各自的字形蒙版。

「序幕 · 雨落四十七层」点出第一案的地点。横屏将题字安排在档案柜上方，竖屏移至窗户上方的暗部。信封的「侦探亲启」写入纸张纹理，会随取信动作转向读者。下方保留原始生成提示词。

### [中文标题「终端神探」](../../public/assets/home/title-zh.webp)

```text
Use case: precise-object-edit, game title lettering for a small HUD on a dark cinematic office. Edit target: the attached reference image. Extract and meticulously restore ONLY its iconic Chinese typographic logo as a cut-out with true transparent alpha. Exact text one single horizontal line of 4 simplified characters: 终端神探. Make the characters exactly like the source: sculptural jagged angular Chinese display calligraphy, distinctive pointed torn ends, slightly weathered pale ivory gold letter faces with fine ink speckles, thin engraved rim lights, small dark oxblood dimensional edges and shadows. Keep the red tip of the first character, tiny luminous green >_ CRT in 端, the tiny dim red skyline in the base of 神, and a small brass magnifier with an emerald glowing fingerprint tucked into the LAST character only. Each of the four characters must remain immediately legible at 320px wide. Preserve every stroke accurately. Keep the silhouette compact, magnifier handle ending at lower right, no oversized ornament. Discard the entire background and ALL the props surrounding the wordmark including paper, photos, pins, threads, typewriter, skyline outside lettering, decorations, panels and loose texture. No English, no other writing, no label, no enclosing shape. All counters and gaps between letterforms transparent. Landscape wide 3:1 or wider asset, fit full wordmark edge-to-edge with a few pixels of clear breathing room, centered, no cropping of any strokes. True transparent background.
```

### [英文标题「Terminal Detective」](../../public/assets/home/title-en.webp)

```text
Use case: precise-object-edit. Edit target: attached English detective game logo. Make a clean transparent cutout of just this vintage noir English display lettering for a game HUD over a dark backdrop. Exact wording on ONE single horizontal line: Terminal Detective. Preserve the original bespoke tall slanted wedge serif lettering, sharp swash tails on T and D, weathered pale ivory gold ink with subtle dark red print shadow, the tiny green >_ inset, dark fedora behind the middle of the lettering rimmed with carmine red, slim worn brass magnifying glass behind D and the slim dark red underline. Preserve strong lettering legible at small scale. Remove hyphen, leave small word space instead. Compact silhouette, small hat and short handle so it looks like a single wordmark. Transparent negative spaces. Remove background completely, no paper, no board, no photos, no strings, no pins, no floating dirt, no extra text or border. No texture or dark banner behind mark. Extra wide landscape aspect ratio 3:1 or wider, wordmark as large as possible, full width, centered, avoid clipping any edges. Genuine transparent background with alpha.
```
