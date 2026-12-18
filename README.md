# SAW Motors — website

Website of **SAW Motors**, the authorised partner for ACE Tractors and FORMA in Nepal: a front page with the company's story, interactive 3D pages for 22 machines, their PDF leaflets, a search, and spare parts pages.

- **FORMA:** mobile cranes FC-15, FC-21, FE 150, FE 210, FE 250, FE 300 and FEX 360; truck mounted crane FETC 800; FBL 96 / FBL 100 backhoe loader; FSD 115 / FSD 124 soil compactor
- **ACE:** twelve tractors from 26 to 98 HP, in four power classes
- **Spare parts:** a page per machine (`/parts/…`): the machine in 3D, taken apart by areas; for six ACE tractors every part of ACE's catalogue with its drawing; prices and stock from SAW Motors' own list in Google Sheets

React 19 · TypeScript · Vite · three.js · React Three Fiber · drei · custom GLSL · GSAP ScrollTrigger · Zustand.

```powershell
npm install
```
```powershell
npm run dev
```
```powershell
npm run build
```

`npm run typecheck` runs `tsc --noEmit`. The dev server runs on http://localhost:5173. `npm run build` also renders all 48 pages to HTML (`vite.prerender.ts`): front page, two brand pages, 22 machine pages and 23 spare parts pages. Deploy the whole `dist/` folder to the root of a domain.

### Publishing

GitHub Pages hosts the site. Every push to `main` builds it and puts it online (`.github/workflows/publish.yml`):

```powershell
git add -A
git commit -m "what changed"
git push
```

The **Actions** tab on GitHub shows the progress; a green tick means the new version is live. The workflow passes the web address to the build as `SITE_URL`, so links shared on WhatsApp and Facebook show a picture. After a change of domain, run the workflow once more (Actions → Publish website → Run workflow).

All links start at `/`, so the site needs the top of an address: a repository named `<organization>.github.io` or a domain of its own, not a subfolder.

---

## 1. File tree

```
vite.prerender.ts          ← writes one finished page per address: HTML, inlined CSS and font, title, link preview, preloads
src/
├─ prerender.tsx           ← renders the pages to strings for that step
├─ brand/                  ← FORMA and ACE logo paths from the leaflets (for drawing on the machines)
├─ assets/brand/           ← the same logos as SVG images
├─ assets/home/            ← loops and stills of the front page (see §9)
├─ assets/stage/           ← one picture per machine that fills a phone's stage while the 3D loads (see §6)
├─ assets/studio-lights.webp ← baked reflections (see canvas/studio/)
├─ data/
│  ├─ company.ts           ← every fact about SAW Motors: contacts, offices, hours, services
│  ├─ homeStory.ts         ← front page: hero machines, story texts and what the 3D stage plays
│  ├─ brands.ts, routes.ts ← FORMA | ACE, the 48 addresses with their titles
│  ├─ categories.ts        ← which machine belongs to which category, once (top bar, form, search, parts)
│  ├─ leaflets.ts, leaflets.json ← the PDF leaflet of every machine (see §11)
│  ├─ searchIndex.ts, thumbs.ts  ← what the search finds, built from the data (see §12)
│  ├─ parts/               ← spare parts: catalogue.ts + ng.json (ACE's catalogue), areas.ts, partsSearch.ts, sheet.ts (price list), see §13–15
│  ├─ tractors.ts          ← ACE dataset: twelve models, 2WD and 4WD
│  ├─ tractorChapters.ts, tractorComparison.ts ← tractor texts, table rows, "what changes"
│  ├─ engineScenes.ts      ← the four scenes of Chapter 2 and their numbered stations
│  ├─ machines.ts          ← FORMA dataset, typed and verified; registry of all products
│  ├─ chapters.ts          ← chapter copy GENERATED from the spec (no figure typed twice)
│  ├─ comparison.ts        ← Chapter 6 comparison rows (accessors into machines.ts)
│  └─ worldRegions.ts      ← coarse continent outlines + export regions for the dot map
├─ store/
│  └─ useExperienceStore.ts← Zustand (reactive UI state) + `transient` (per-frame state)
├─ lib/
│  ├─ navigate.ts          ← addresses, back button, `openProduct()`
│  ├─ stage.ts             ← wake / sleep switch between the page and the WebGL stage; `play`: movement outside the chapters
│  ├─ engineCycle.ts       ← four-stroke and crank maths, shared by the 3D engine and the panel
│  ├─ engineMarkers.ts     ← numbered stations in the engine bay (3D ⇄ panel)
│  ├─ layout.ts            ← which of the two page layouts is on, and its lines in pixels (see §6)
│  ├─ freeArea.ts          ← the part of the screen the interface leaves free (for the camera)
│  ├─ idle.ts              ← small jobs in idle time, late layout of hidden text
│  ├─ text.ts              ← line breaks, minus signs and number grouping
│  ├─ tracks.ts            ← keyframe tracks over the chapter coordinate, damping helpers
│  └─ kinematics.ts        ← boom calibration, conservative load-chart lookup, backhoe IK
├─ shaders/
│  ├─ hydraulicFlow.{vert,frag}.glsl    ← pressure / flow pulses (ShaderMaterial)
│  ├─ engineFlow.{vert,frag}.glsl       ← coolant, air, exhaust gas, power + glass parts (ShaderMaterial)
│  ├─ plume.{vert,frag}.glsl            ← exhaust leaving the stack (instanced puffs)
│  ├─ backdrop.{vert,frag}.glsl         ← lit studio wall behind the machine
│  ├─ workingEnvelope.{vert,frag}.glsl  ← reach / height envelope projection (ShaderMaterial)
│  ├─ compaction.{vert,frag}.glsl       ← soil under the compactor's drum, vibration waves
│  ├─ draft.{vert,frag}.glsl            ← hologram only, for the first frames
│  ├─ pivot.pars.vert.glsl              ← joint matrices for merged machines
│  ├─ blueprint.*.glsl                  ← blueprint ⇄ X-ray scan (onBeforeCompile patch for PBR)
│  ├─ ground.{vert,frag}.glsl           ← studio floor grid
│  ├─ uniforms.ts                       ← uniform objects shared BY REFERENCE across materials
│  └─ materials.ts                      ← material factories + blueprint patch
├─ components/
│  ├─ canvas/
│  │  ├─ Experience.tsx    ← <Canvas>, lights, recovery from a lost GPU context
│  │  ├─ Stage.tsx         ← owns drawing: shader warm-up, on-demand rendering, shadow updates
│  │  ├─ ResolutionGovernor.ts ← adaptive pixel ratio
│  │  ├─ StudioEnvironment.tsx ← unpacks the baked reflections
│  │  ├─ studio/           ← StudioLights, and two development tools: StudioBaker, ClipRecorder
│  │  ├─ Director.tsx      ← per-frame inputs (reset snap, shared uniforms, hydraulics)
│  │  ├─ batch/            ← RigBatch + bakeRig: merge a rig into one mesh per material
│  │  ├─ CameraRig.tsx / cameraShots.ts ← scroll camera; wide shots are fitted to the free area
│  │  ├─ Ground.tsx
│  │  ├─ engine/           ← EngineBay (running engine), enginePipes (routes), ExhaustPlume, MarkerProjector
│  │  ├─ effects/          ← WorkingEnvelope, SoilStrip, ContactShadowPass
│  │  ├─ parts/            ← geometry (plate, sheet, lathe…), material set, Cabin, cylinders, hoses, wheels, decals
│  │  └─ machines/
│  │     ├─ MachineSwitch.tsx            ← mounts one rig (lazy + idle prefetch)
│  │     ├─ crane/      CraneRig, CraneBody, CraneAttachments, craneLayout, craneChoreography
│  │     ├─ backhoe/    BackhoeRig, BackhoeBody, BackhoeTools, layout, linkage, backhoeChoreography
│  │     ├─ compactor/  CompactorRig, CompactorBody, compactorLayout, compactorChoreography
│  │     ├─ truck/      TruckRig, TruckBody, truckLayout, truckChoreography (FETC 800)
│  │     └─ tractor/    TractorRig, TractorBody, hood, TractorImplements, tractorLayout, turning, tractorChoreography
│  │  └─ explorer/         ← spare parts pages: the machine merged by areas, taken apart, labels (see §13)
│  ├─ home/                ← front page: HomeHero, HomeStory, HomeCompany, LoopPicture, LocationMap, EnquiryForm
│  ├─ parts/               ← spare parts pages: PartsApp, MachineParts, DrawingView, ExplorerStage, MyList, usePrices
│  ├─ scroll/              ← ScrollController (machine pages, Chapter-1 reset), HomeScroll (front page)
│  └─ ui/                  ← TopBar, MainNav, ProductSwitcher, SawLogo, Contact, TractorPanel, TractorRange, TractorSilhouette, CompareTable, ChapterRail, ChapterPanels, ChapterSix, StagePicture, TelemetryHUD,
│                            Logo, EngineMarkers, EnginePanels, SceneTabs, LoadChartTable, DipperPanel, CompactionPanel, AttachmentToggles, SpecComparison, ExportMap
├─ assets/fonts/            ← Archivo variable font in two files (page characters, accented letters) + its OFL licence
└─ styles/
   ├─ theme.css             ← font, type voices, colour roles, the four grounds
   ├─ global.css            ← shell, intro, chapter panels, HUD, the two layouts
   ├─ sheet.css             ← Chapter 6: spec sheet, tractor range, export map, contacts, footer
   ├─ home.css              ← front page
   ├─ search.css            ← the search window
   └─ parts.css             ← spare parts pages
tools/                     ← Python, not part of the website build
├─ leaflets.py             ← puts a PDF leaflet on the site (see §11)
└─ parts/                  ← catalogue.py reads a parts catalogue, make_workbook.py writes the price list (see §14–15)
```

---

## 2. Architecture in one paragraph

GSAP ScrollTrigger turns the scroll position into one number, the **chapter coordinate `cf`**. `−1…0` is the intro, `0…6` are the chapters, and Chapter *k* spans `[k−1, k)`. On phones and portrait tablets the text sets the pace instead: `measureStops()` pairs scroll positions with values of `cf`, so the machine always does what the reader is reading about. **Every** scroll-driven value is a pure function of `cf` via keyframe tracks: camera, boom luff and extension, articulation, outriggers, dig cycle, and the shader uniforms. `cf` and all per-frame values live in a plain mutable `transient` object. The R3F `useFrame` loop and the GSAP ticker read it, so scrolling never causes a React render. React re-renders only when the product, chapter, or a toggle changes.

```
scroll ─► ScrollController ──► transient.cf ──► Director (useFrame −2): snap, shared uniforms, hydraulics
                                      │      ├─► CameraRig (−1): damped cf → shot tracks → view offset
                                      │      └─► Rig (0): tracks → damped pose → transforms, telemetry
                                      └─► gsap.ticker: overlay fades, HUD numbers, chart highlights (DOM, no React)
```

## 3. Core UX rule: a product click always starts at Chapter 1

The switcher, the intro cards, the tractor range and the comparison-table headers all call `openProduct()` (`lib/navigate.ts`), which changes the address and calls `selectProduct(id, model?)`, which runs on every click, even when the product is already active.

1. **State** (`store/useExperienceStore.ts → selectProduct`). In one atomic `set`: `activeProduct = id`, `activeChapter = 1`, `resetToken++`, the boom variant goes back to its default, the standard dipper, the FSD 115 and its standard drum are fitted, and all attachments return to `DEFAULT_ATTACHMENTS`. Before React commits, `requestTransientReset()` sets `transient.cf = 0` and `resetRequested = true`, and ends whatever the front page was playing (`play.joints = null`).
2. **Scroll** (`ScrollController.tsx → resetToChapterOne`, a layout effect keyed on `resetToken`, so it runs after the new product's DOM commits and before paint):
   - `gsap.killTweensOf(window)` aborts any in-flight chapter-rail scroll.
   - `ScrollTrigger.refresh()` re-measures.
   - `window.scrollTo({ top: chapterOffset(1), behavior: 'instant' })` jumps; `chapterOffset(1)` is the Chapter 1 trigger's exact `start`.
   - `ScrollTrigger.update()` syncs.
   - `transient.cf` is pinned to exactly `0`, so sub-pixel rounding can never leave the scene in the intro or at 0.0003.
   - The scroll position is held for 450 ms, and against a flick of the finger for as long as it pulls, so leftover momentum cannot carry the page away from Chapter 1. Any new touch, click or key press releases it.
3. **Scene** (`Director.tsx`). On the next frame `resetRequested` becomes `snapThisFrame = true` for exactly one frame. In that frame every damped system jumps straight to its Chapter 1 target with zero damping: camera, boom, dipper, outriggers, stabilizers, the blueprint/x-ray uniforms and the hydraulic pressures and flow phases. Switching to a *different* product also remounts the rig (`key={product}`) and frees its merged geometry. Materials are shared by all machines, so nothing is recompiled. A rig mounting later (lazy chunk) snaps on its own first frame.

The token-compare guard keeps React StrictMode's double effect run from causing a spurious jump. The `resetToken` effect is the only place that scrolls programmatically, apart from the chapter rail.

## 4. Custom GLSL

| Shader | Kind | Driven by |
|---|---|---|
| `hydraulicFlow` | Two `ShaderMaterial`s, *hose* (opaque) and *sleeve* (additive), shared by all 13 circuits; each vertex carries its circuit index | `uPressures[]` from actuator speed and static load; `uFlowPhases[]` integrated on the CPU (`phase += dt·speed·dir`), so flow reverses smoothly when a cylinder changes direction; `uFocus` for Chapter 2 emphasis. `aDist` (arc length in metres) is baked into each hose geometry so pulse spacing is constant. |
| `engineFlow` | Two `ShaderMaterial`s, *flow* (opaque) and *glow* (additive glass, burning charge) | Each vertex knows its line; `uv.x` blends that line's inlet and outlet heat, `aDist` spaces the pulses, and the line's kind picks the colour ramp (coolant, gas, air, power). `stepEngine()` sets heat, flow and visibility per line from `engineDrive`, which follows the scroll. |
| `plume` | Instanced billboards | Position, spread and fade of every puff are computed in the vertex shader from one time uniform. |
| `backdrop` | One screen-covering triangle | `CameraRig` writes where the subject is, so the light pool stays behind the machine. Dithered against banding; falls back to the page colour at the edges. |
| `workingEnvelope` | `ShaderMaterial`, additive, in the boom / dig plane | Annular sector −7°…+70° (crane) or the dig sector (backhoe), revealed by an angular sweep. Polar grid, live boom line and arc, tip marker, and dashed reference lines at **every published load-chart radius**, with the active SWL row highlighted. Horizontal lines mark tip height, dig depth and working height. All lines anti-aliased with `fwidth`. |
| `blueprint` | `onBeforeCompile` patch on every machine PBR material | `uBpReveal`: the Chapter 1 scan plane converts the hologram into painted metal. `uBpXray`: Chapter 2 pushes the body back to blueprint and the oil lines are drawn over it. `uCut`: dissolves the hood inside the engine-bay box (`setEngineBay`) into a wire cage. While the body is a hologram the shader returns before the PBR lighting (`blueprint.early`), which is what makes Chapter 2 affordable. |
| `compaction` | `ShaderMaterial` | Cross-section of the soil in the compactor's Chapter 3: stones pack together behind the drum, and pressure and vibration waves follow amplitude, frequency and force of the running setting. Illustrative; the leaflet gives no compaction depth. |
| `draft` | `ShaderMaterial` | Same picture as the hologram branch of `blueprint`, without any lighting code. Draws the first frames while the painted materials compile. |
| `ground` | `ShaderMaterial` | Anti-aliased 1 m / 5 m grid with distance fade. Opacity drops while the backhoe digs below grade. |

Uniforms that many materials share (`uTime`, `uBpReveal`, …) are **one object referenced by every material**, so one write per frame updates all of them. Materials and decal textures are created once and live as long as the app; per-rig geometry is disposed when the rig unmounts or changes.

## 5. Spec fidelity

- **Every figure comes from `data/machines.ts`.** The chapter copy, HUD labels, comparison table and load charts are generated from it.
- **The leaflets outrank the written brief, and the newest leaflet outranks the older one.** Corrections made when the dataset was rechecked against them:

  | Item | Brief | Leaflet (used) |
  |---|---|---|
  | FC-21 3-part boom, SWL at 4.7 m | 5.0 T | **6.0 T** |
  | Rear-view camera, front outriggers, rotating beacon (both cranes) | optional | **standard** |
  | Self-adjusting hook block, wheel guards | standard equipment | **safety** |
  | FC-15 18.9 m boom, FC-21 3-part boom | alternative | **optional equipment** |
  | FC-15 15.3 m / 0.5 T chart point | boom | **fly-jib tip (18.6 m height)** |
  | FC-21 engine | "cooled turbocharged" | **turbocharged** |
  | Tyre codes | separators missing | `11.00 x 20 - 16 PR`, `16.90 - 28 – 12 PR` |

  The FC-21 leaflet itself gives two heights for the 3-part boom (12.1 m in the table, 11.5 m on the chart); both are shown.
- **The backhoe follows the 08/25 leaflet** (`Forma Backhoe Loader.pdf`, FBL100&96/08/25), which replaced the 02/24 one.

  | Item | 02/24 leaflet | 08/25 leaflet (used) |
  |---|---|---|
  | Operating weight | 8,190 kg (4WD) | **8,040 kg** |
  | Main pump flow / relief pressure | 118 / 140 lpm, 210 bar | **118 / 145 lpm, 225 bar** |
  | Perkins 1104D-44TA | 100 HP | **100 HP (74.5 kW) @ 2200 rpm** |
  | Standard dipper | not published | **own column: 4.25 m dig depth, 5.50 m reach, …** |
  | Extendible dipper, dig depth in / out | 4,190 / 5,410 mm | **4.00 / 5.00 m, now an option** |
  | Cabin | ROPS | **ROPS & FOPS** |
  | Marketing H.Q. | Surajkund | **New Delhi, new phone, no fax** |

  All other extendible-dipper changes are listed in the header of `machines.ts`. New in 08/25: dipper tearout force, king post travel, reach from the stabilizer, full operating height, standard excavator bucket, eight optional items, the country network and "Strength You Can Trust". Equipment that only the 02/24 leaflet lists (6-in-1 bucket, rock breaker, smaller buckets, 14.00 x 25 tyres, telematics) is kept.
- **The soil compactor follows its leaflet** (`soil compactor_landscape_18March.pdf`). Cells of the weights table slipped one row there; arithmetic shows where they belong (static linear load = drum module ÷ drum width, tyre module = operating weight − drum module). The header of `machines.ts` has the details.
- **Crane telemetry ↔ 3D are one model** (`kinematics.ts → calibrateBoom`). Two published figures pin the boom geometry:
  - At +70° fully extended, the tip height equals the variant's published height (15.5 / 18.9 / 20.1 / 11.5 m).
  - Lowered and fully extended, the standard boom reaches the last row of its chart (FC-15: 12.2 m, FC-21: 16.6 m).

  Reach is measured from the front axle, as on the leaflet drawings. The other arcs on both charts come out within about 5 %, the leaflets' own tolerance. The rendered boom uses the same lengths, so the HUD and the picture agree.
- **SWL is read conservatively.** The HUD takes the first published radius ≥ the actual radius and never interpolates upward. Beyond the last row it shows "off chart". The FC-15's 15.3 m row only counts while the fly jib is fitted. With the jib, SWL is capped at the published 1.25 T.
- **Backhoe link lengths are solved** so the fully stretched arm reproduces the published ground reach to the slew centre of each dipper (5.50 m standard, 5.40 / 6.50 m extendible). The dig-cycle keyframes are **solved by IK** onto the published max dig depth, working height and reach at full height, and the load-over pose uses the same IK. When the reader pauses on a held keyframe, the HUD reads the brochure figure; verified in-browser, max dig depth settles at −4.25 m standard and −5.00 m extended. The extendible dipper slides out only during the dig cycle and travels retracted.
- **The running engine is illustrative.** The leaflets give power, torque, rated speed, emission stage, clutch or torque converter, gear counts and "4 cylinder, water cooled", but no temperatures, flow rates or internal layout. The panels say so, published figures stay fixed, and moving readings are tagged `sim`. After-treatment is shown only where the leaflet lists it (FC-21 standard, FC-15 with the optional 101 HP engine).
- **Simulated values are labelled `sim`** in the HUD: circuit load %, and system pressure as a fraction of the 225 bar relief.
- Tyre diameters in `rig` are nominal values derived from the size codes, for visuals only.

## 6. Look & realism (brochure-matched)

The rigs follow the brochures (`Forma FC-15.pdf`, `leaflet Forma FC-21.pdf`, `Forma Backhoe Loader.pdf`, `soil compactor_landscape_18March.pdf`). Crane proportions were measured on the FC-21 leaflet's side view against its 4.3 m wheelbase and scaled by wheelbase for the FC-15.

- **Palette** (`parts/MachineMaterials.tsx`):
  - powder-coat with a light clearcoat, in each machine's own colour (`LIVERIES`): white cranes and compactor, cream backhoe;
  - charcoal chassis, gloss-black boom head, hook block and buckets;
  - matte-black cab frame and hoses;
  - brushed steel, chrome rods, tinted reflective glass;
  - emissive headlamps, tail lights, amber reflectors and beacon.
- **Procedural textures** (`parts/textures.ts`, no downloads): hazard chevrons, diamond tread-plate bump map.
- **Logo:** the original vector artwork from the leaflet cover, converted path for path with its chrome bevel. Used in the top bar, footer, app icon and on every machine, so it is sharp at any size. Brand orange is the leaflet ink, C0 M55 Y100 (`#f68b1f`).
- **Livery** (`parts/CanvasDecals.tsx`): FORMA logo, boxed model plate, stripe bar and capacity marks taken from the load chart (highest capacity nearest the heel, mirrored on the far side), "0.8T" sheave plate; silver-framed "FBL 100" and FORMA plates on the backhoe; FORMA and model number on the compactor's frame.
- **Cranes:**
  - articulation joint at 40 % of the wheelbase ahead of the rear axle;
  - low left-hand ROPS cab with curved wide-view windscreen and white lower door;
  - boom offset right over the cab, with a goose-neck heel carrying the winch;
  - white twin lift cylinders, telescoping sections with black wear-pad collars;
  - chevron sheave plates and hook block on N rope falls (4 for FC-15, 6 for FC-21 from the spec);
  - pick-point hooks under the boom, front bumper with chevrons and 4 headlamps, checker deck, tubular wheel guards, chevron counterweight, exhaust and air cleaner.
- **Backhoe** (08/25 photos):
  - cream hood, roof, fenders, loader arms, boom and dipper; black buckets and chassis;
  - vertical stabilizer legs, and a king post that slides 0.90 m along the rear frame;
  - loader and bucket linkages solved from their pin positions, so every link keeps its length;
  - R-4 traction rear tyres, mudguards that steer with the front wheels.
- **Soil compactor:**
  - articulates 37° and tips the drum half 10° either way; canopy or closed cab;
  - smooth, driven or pad foot drum (120 pads), longer frame for the FSD 124;
  - Chapter 3 opens the drum: an off-centre weight spins inside it, slowed down and enlarged.
- **Engine bay (Chapter 2):** after the hydraulics, three scenes look into the running engine. Tabs in the panel jump between them.
  - *Power:* a real slider-crank mechanism in slow motion with firing order 1-3-4-2, the burning charge in each cylinder, flywheel, clutch, and gears that mesh at the right ratio. Engine speed follows the scroll up to the published 2200 RPM.
  - *Coolant:* the engine warms up, the thermostat opens, and coolant switches from the bypass to the radiator.
  - *Exhaust:* air cleaner → turbocharger → cylinders → manifold → turbine → After Treatment System (FC-21), AdBlue (compactor) or silencer → stack and plume.

  The hood is at the rear on the cranes and the compactor and at the front on the backhoe; `enginePipes.ts` routes the pipes to each machine's own stack and air cleaner.
- **Hardware** (`parts/Details.tsx`): bolts, pivot pins with collars, louvres, grab loops, door gaps. Placed after the leaflet photos, like the black telescoping boom sections, the hose reel and the model plates.
- **Live mechanics:** the winch drum, head sheaves and hook-block sheaves spin with the hoist; wheels roll and steer.
- **Lighting:** a 2k shadow-mapped key light, a shadow catcher over a lit studio floor, contact shadows, and a procedural Lightformer environment that gives the clearcoat and glass their highlights.

### Layouts by screen shape

A machine page has two layouts. `styles/global.css` chooses by the shape of the screen and sets `--reading`; `lib/layout.ts` reads the result, so the 3D framing and the scroll positions always agree with what is on screen. `READING_QUERY` repeats the rule for the pictures that have to be fetched before the styles are known: change both together.

| Screen | Layout |
|---|---|
| Landscape from 901 × 521 px (laptops, desktops, tablets on their side) | **Beside**: fixed panels next to the machine, fading with the scroll; instrument cluster bottom right; up to 1100 px a narrower panel and a one-line strip |
| Portrait (phones, tablets) | **Reading**: the 3D stage is a window under the top bar, the chapters are ordinary text that scrolls below it, the readings are one line along the lower edge of the stage |
| Phones on their side, narrow windows | **Reading**, sideways: text on the left, stage on the right |
| ≥ 1800 / 2400 / 3400 px wide | `--k` scales the whole interface by 1.14 / 1.4 / 2 |

- **Reading layout.** Four lengths describe it: `--stage-x` and `--stage-h` (the window of the stage), `--text` (width of the text) and `--rest` (the line on which a chapter comes to rest). The text passes under the stage, Chapter 6 passes over it. Nothing lies on the machine, nothing has to be opened, and no text is cut off.
- **Top bar on phones:** company, brands and price question in the first line, the four machines in the second, the progress of the chapters along its lower edge.
- **The stage is never empty.** A picture of the machine (`StagePicture.tsx`, `assets/stage/`) is there with the first text. The live stage takes its place once it has its paint, and nothing jumps, because both put the machine in the same spot: the picture shows a third more studio than a phone's stage, `shapes.json` holds the proportions of each machine, and `.stage-picture` works out its size by the rule of `measureWindow` in `lib/freeArea.ts`. Change them together. On a device without WebGL 2 the picture stays, on laptops too. A machine chosen later arrives as a blueprint and gets its paint by itself within 1.7 s. After a change to a machine or to the opening shot, record the pictures and `shapes.json` again: http://localhost:5173/#record:stage
- **Nothing selected is hidden.** The browser scrolls by itself for the Tab key and for find in page, and it does not know that the stage lies over the page. `scroll-padding-top` in `global.css` tells it on machine pages. On the front page a handler in `HomeScroll.tsx` shows the scene of a selected link, because a finished scene lies under the next band. Try both after a change to the stage or the story: Tab and Shift+Tab through a whole page at 390 px.
- **Camera.** `lib/freeArea.ts` measures what the interface leaves free, and `CameraRig` chooses distance and image centre so that the whole machine, with its fitted attachments, fills that area. The points that must stay in view are the `subjects` in `cameraShots.ts`. Where one subject follows another, let the second fade in exactly while the first fades out; in a gap the machine can leave the picture.
- **Labels on the engine** (`MarkerProjector.tsx`) move apart by themselves and stay inside the stage.
- **Chapter 6 on phones:** the groups of the specification table fold, two or three tractors stand in columns under their names, and more machines are listed line by line. Nothing scrolls sideways.
- **Browser bars.** A phone shows about 60 to 90 px less while the browser shows its bars, and that is how every visit starts. Sizes that must not jump use `svh`; check a change with the bars shown and hidden, not only at the full size of the screen.
- **Notches.** A phone held sideways keeps 47 to 62 px free on both sides for its camera. Text, buttons and the place of the machine stay clear of it (`--gutter`, `layout.notch`).
- **Three browser engines.** Safari and Firefox lay some things out differently from Chrome: Safari gave the front page's opening scene wrong rows through `subgrid`, so they are written out. Look at a change in all three, on a phone's and on a laptop's screen. Playwright brings WebKit, the engine of Safari, to Windows.
- **Nothing may stick out sideways.** A phone lays out the whole page, with everything fixed on it, as wide as its widest part. `contain-intrinsic-size: auto 3600px` once reserved that number as a *width* too, and every ACE page came up four times too wide and looked empty. Use `contain-intrinsic-height`; `.scroller` also clips what sticks out.

### Interface theme

All tokens are in `styles/theme.css`. Change them there and the whole page follows.

- **Type.** One variable family, Archivo, used at different widths: condensed capitals for titles (`.t-display`) and condensed tabular figures (`.t-figure`), normal width for reading. The font is served from the project, so no request goes to a third party. The build puts the main file into the HTML; `archivo-more.woff2` only loads when a text has accented letters. The files cover weights 400–800 and widths 62–100 %; cut new ones from the original Archivo to go beyond that.
- **Colour has jobs.** Orange marks what the visitor chose (product, option, region) and the brand. Cyan marks what is live from the machine: HUD, active load-chart row, dig phase. It is the same cyan as the envelope and blueprint shaders.
- **Four grounds.** Chapters 1–5 sit in the dark studio, the spec sheet is powder-coat white (`.on-powder`), the export map is FORMA orange (`.on-orange`) and everything about the company is SAW gold (`.on-saw`). A ground class re-assigns the same tokens, so components need no variants. `--studio` must equal `BG_COLOR` in `Ground.tsx`.
- **Chapter 6 must stay opaque** from 30 lvh down, because the 3D stage stops drawing behind it.
- **The HUD is wide and low** so it clears the Chapter 3 envelope. In the backhoe's dig chapter it switches to `.hud--narrow`, because the wide version would hide the bucket at full depth.

## 7. Swapping in `.glb` models

Each rig is a hierarchy of named pivot groups, and each pivot is a swap point. Crane: `frontFrame` (articulation Y), `boom` (luff Z), section groups (extension X), hook. Backhoe: loader arm and bucket, `swing` (slew Y), boom, dipper, inner dipper, bucket, stabilizer legs.

To swap one in, load it with `useGLTF` and replace the primitive meshes inside a pivot with `<primitive object={nodes.X} />`, keeping the pivot group and its transform. Then call `applyMachinePatch(material)` on the imported materials so the reveal and x-ray still work. Meshes with imported materials are drawn individually and follow their pivot automatically; they cast key-light shadows but are not part of the contact-shadow pass. Any new moving group needs `userData={PIVOT}`. Cylinders and hoses can stay procedural; they are driven from the pivot transforms.

## 8. Performance & optimization notes

Measured on an Intel HD 520 laptop (dual-core i3-6006U), production build, first visit with empty caches on a simulated 4G line (9 Mbit/s, 80 ms):

| | Before | After |
|---|---|---|
| Text on screen | 1.5 s | 0.7 s |
| Machine on screen | 8.0 s | 3.0 s |
| Longest freeze while loading | 1.2 s | 0.18 s |
| Layout shift | 0 | 0 |

The table is from the FORMA-only site on an idle laptop. Measured again on 2026-12-16 with other programs running (median of five runs), the machine pages with ACE load like that site did: text after 1.0–1.4 s (before: 1.6 s), machine ready after 5.1–5.3 s (before: 5.2 s).

Scrolling ran at 59–60 fps on this laptop when idle, and at 40–48 fps with other programs using most of the processor. A frame takes about 20 draw calls.

- **The page is finished HTML** (`vite.prerender.ts`), and so are `404.html` (a mistyped address shows the front page), `robots.txt` and, with `SITE_URL`, `sitemap.xml`. Text, cards and the comparison table are rendered at build time and hydrated later, and the style sheet and the main typeface are part of the file. A button pressed before the app has started is replayed. Components therefore must render the same on the server: no `window` during render.
- **Hidden text is laid out in idle time** (`lib/idle.ts`, `data-laid`). Setting 36 cuts of the typeface at once costs a third of a second.
- **The machine arrives in three steps** (`Stage.tsx`). First the hologram, with small shaders (`draft`). Behind it the painted materials, which take seconds to compile on a small laptop; the Chapter 1 scan waits for them (`stage.painted`). Then, in idle time, the engine bay (`engineBuilt`), the envelope and the soil.
- **Reflections are baked.** Filtering the studio lights blocked the page for 0.9 s, so the result ships as a 28 kB picture. After a change in `studio/StudioLights.tsx`, open http://localhost:5173/#bake-studio and save the download as `src/assets/studio-lights.webp`.
- **One draw call per material** (`batch/bakeRig.ts`). A rig is written as ~280 small meshes, which is easy to read and edit but far too many draw calls. `<RigBatch>` mounts it off-screen and merges it into one mesh per material. Every vertex stores the index of its moving joint, and the vertex shader looks up that joint's matrix. Animation code still drives ordinary groups. Mark any group that moves with `userData={PIVOT}`; a group that moves without the mark will look frozen.
- **Surface palette.** Plain-coloured materials (`graphite`, `steel`, `rubber`…) are swatches in one shared material, so adding a colour adds no draw call.
- **Shaders compile in the background** with `compileAsync`. Nothing may toggle lights or shadows at runtime: that changes every shader and freezes the page for seconds.
- **Draw only when needed** (`lib/stage.ts`). The stage draws while something changes and for 2.6 s afterwards, then sleeps. Moving engine parts use `QUIET_PIVOT`, so they never trigger a shadow redraw, and the engine is only drawn while the hood is open. Chapters 2–3 and the beacon / telematics options keep it awake, and it stops completely behind Chapter 6. On the front page the machines work on while nobody scrolls; there it draws every second frame. Anything new that changes the picture must call `wake()`.
- **Shadows on demand.** The 2k key-light map and the contact shadows redraw only when a joint moves.
- **Adaptive sharpness** (`ResolutionGovernor.ts`). In motion the stage renders 1 to 1.75 pixels per CSS pixel: it climbs while frames are on time, steps back when they are not, and judges every scene separately. At rest it draws one frame at 2 pixels or more and leaves it up, so a machine you are looking at is always crisp. It never goes below 1. A front page machine that works while nobody scrolls gets 30 frames a second, so each can be sharper: on this laptop all five scenes reach 2 pixels (before: 1.5 to 1.75 for those that moved).
- **The page does not wait for three.js.** The 3D code is a separate chunk. Text, cards and specs are usable first, and stay usable when WebGL 2 is missing.
- **No React state in `useFrame`.** Scroll progress, poses and telemetry are mutable `transient` fields. The HUD, overlay fades, rail progress and chart highlights are written straight to the DOM from `gsap.ticker`, and only when a value changes.
- **No `backdrop-filter`.** Blurring a live canvas re-filters every panel on every frame, so panels use a more opaque background instead.
- **The export map costs nothing at load.** Its dots are computed shortly before it scrolls into view, and its animations run only while visible.
- **Camera follows the path.** The camera damps the *chapter coordinate*, not its position, so a fast scrollbar drag still follows the choreographed path (orbiting around the machine) instead of cutting through it. A projection `setViewOffset` keeps the subject clear of the chapter panel without hand-tuned shots.
- **Phones draw less.** In the reading layout the canvas is only as large as the stage, about 40 % of the screen, so each picture costs less than half and can be sharper.
- **The first picture waits for nothing that cannot be seen** (`data-first` in `index.html`): chapters further down and Chapter 6 join right after the first paint. The landing screen above Chapter 1 must be there from the start: adding it later moves the whole page in the eyes of the browser and spoils the layout shift score.
- **Older iPhones.** iPhone 6s, 7 and SE stay on iOS 15. `build.target` in `vite.config.ts` translates class syntax that they cannot read, and the source must not use look-behind in regular expressions (`(?<=`, `(?<!`): one of them keeps the whole script from starting there.
- **A phone can take the GPU away** from a page in the background, for example while the visitor writes on WhatsApp. `Experience.tsx` then builds the stage again as soon as the page is in view; the chapter and the machine stay as they were.
- **Mobile & ScrollTrigger.**
  - `ScrollTrigger.config({ ignoreMobileResize: true })`, so address-bar show/hide doesn't trigger refreshes.
  - Section heights use `lvh`, panels and the stage of the reading layout use `svh`, so neither scroll offsets nor the canvas change while the bars hide.
  - A turned phone gets the other layout and stays at the same place in the story.
  - `prefers-reduced-motion` disables parallax and camera damping.
  - `history.scrollRestoration = 'manual'`: an address decides where its page opens, and the back button returns to the same place in the front page's story.

## 9. Front page

**Hero.** One gold scene: the company stands between its brands, and the two machines of each brand form one group that looks towards the name. A group is one picture on the same gold as the page (`--saw-gold`, `GOLD` in the recorder), so no border shows; it is always shown whole, never cropped. Names and machines are plain links, so they work before the app has started. `place` in `homeStory.ts` says where each machine can be clicked; change it together with `GROUPS` in the recorder. The orange brand logos always stand on a dark plate, as on the leaflets.

**Every machine on this page moves.** Hero, brand doors and services are recorded loops (`LoopPicture.tsx`): a still at once, and the same picture as a film on top of it. The hero's loops are fetched when the browser is idle, the others when the reader comes near, and only the ones on screen run. With reduced motion or data saving the still stays. What a machine does is written in `ClipRecorder.tsx`: `joints` are tracks over the loop, `drives` lets it roll on the spot. Loops close without a jump because every wheel makes whole half turns (`driven` in `lib/stage.ts`) and the hook whole swings.

**Nothing overlaps.** The group pictures may reach a little into the middle column, but their machines never do: in every position they leave the outer 9 % on the company's side free, and the two machines of a group keep a gap of at least 2 % of its height. Check this again after a change to `GROUPS`, with the boom and the bucket at their furthest reach.

The hero comes first. On this page the 3D code only starts when the first screen is complete, or at the first scroll, touch or key (`firstScreen` in `App.tsx`); the story's stills stand in until the stage has caught up. What lies below the story is laid out in idle time (`data-laid`, see `HomeScroll.tsx`). On the laptop and line of §8, in one settled browser, old and new build in turn (median of five runs, 2026-12-16, other programs running; "before" are the loops in which the tractors hardly moved):

| | First visit, before | now | Reload, before | now |
|---|---|---|---|---|
| Text on screen | 0.5 s | 0.55 s | 0.85 s | 0.75 s |
| Pictures on screen | 1.0 s | 0.9 s | 0.6 s | 0.5 s |
| Machines move | 1.9 s | 1.85 s | 1.3 s | 1.7 s |
| 3D stage ready | 4.0 s | 4.0 s | 2.7 s | 2.7 s |
| Downloaded | 2.0 MB | 3.0 MB | 0.1 MB | 0.1 MB |

The doors and services add up to 2.4 MB, but only for readers who get there. The films come from the cache on a reload once they have played through, if the host sends an `ETag` or `Last-Modified`.

**Story.** The live 3D stage shows through the page. `HomeScroll.tsx` turns the scroll position of a scene into the chapter coordinate `cf` of its machine, so rigs, camera and shaders are reused as they are. `homeStory.ts` says which stretch each scene plays. A scene can also lead single joints itself, with tracks over its own scroll (`joints`; see `play` in `lib/stage.ts`): the crane of the first scene drives in, stops and raises its boom, and the tractor works on while nobody scrolls. `camera` gives the camera a stretch of its own; in "Safer" it keeps the arm of the backhoe away from the words.

The coloured bands between the scenes cover the whole screen while the machine changes; keep them opaque and taller than the screen. A scene stays in place until the next band has risen over it, so words and machine never cross.

**Company.** All facts come from `data/company.ts`. The Google map is only requested when the visitor gets near it. The enquiry form stores nothing: it writes a message and opens WhatsApp.

**Recording the pictures again** after a change to a machine, the lights or the camera: open http://localhost:5173/#record in Chrome. It plays the machines on the real stage and downloads every file; the header of `studio/ClipRecorder.tsx` says where each one belongs. `#record:group|door` records only the files whose names match. There are two kinds of job: `SCENES` and `PREVIEWS` stand in the dark studio with the choreographed camera; `GROUPS` and `CUTOUTS` cut machines out of the studio and place them with a camera of their own (`StudioView` in `lib/stage.ts`), one in front of the other. The two groups take about three minutes each on a small laptop, the other loops about half a minute. Do not save source files meanwhile: the page would reload. `public/og/home.jpg` is a screenshot of the hero at 1200 × 630.

**CSS note.** The build's minifier drops the property `translate` when it holds a `calc()` with percentages. Use `transform: translate()` or a margin; the dev server does not show the fault.

## 10. Tractors

- **One rig for twelve models.** `tractorLayout.ts` gives every model and drive its published length, wheelbase, height, width, track and tyre sizes. `look` in `tractors.ts` says how the cover photo dresses it: colour, open seat, canopy or cabin, mudguards, weights. The side views in Chapter 6 are drawn from the same layout, to one scale.
- **Sides.** x points forward, y up, and **+z is the right side**. The exhaust, the mirror and the lift levers stand on the right, the injection pump and the filters on the left, as on the covers.
- **Bodywork** follows the photos. `hood.ts` describes the hood as a curved surface; everything that lies on it (graphics, straps, the face of the VEER 3000) asks it for points. The graphics are traced from the ACE 7575 cover (`drawHoodSide`); the ACE 100 has its own (`drawHood100`).
- **Wheels** (`tractorWheels.ts`, `AgriWheel.tsx`). Lugged tyres have a direction: the noses of the bars touch the ground first, so the left and the right tyre are mirror images. The sidewall carries the size code of the chosen version. Rear wheel weights turn with the wheel.
- **Steering and turning circle** (`turning.ts`). The front wheels turn about their king pins, and their axles point at the centre of the circle. The angle follows from the published diameter, so it is never typed by hand: `steer` in `tractorChoreography.ts` is a **share of the full lock, −1 to +1, not degrees**. In Chapter 4 the tractor drives once around its circle to the left, and every wheel rolls the length of its own path. The ACE 9000 leaflet only gives the circle with one braked wheel. The VEER 3000 and the DI 7500 have no confirmed circle, so they stand still and only show the steering.
- **Missing figures stay missing.** A value that the leaflet does not print is left out of `tractors.ts` and shows as a dash; the table in Chapter 6 drops a row that none of the chosen models can fill. The header of `tractors.ts` lists the decisions that cannot be seen from the figures.
- **"What changes" and "Differences only"** compare by meaning (`sameFigure` in `tractorComparison.ts`): "7.50-16" and "7.50x16" count as the same tyre. The page still shows each figure as its leaflet prints it.
- **Engine.** `EngineBay` runs with two, three or four cylinders, with or without a turbocharger. Its layout is illustrative. The DI 305 NG and DI 854 NG follow their Hindi leaflets (09/21); `tractorLayout.ts` gives them their own light bodywork (`LIGHT_NG`).
- **After a change to a machine, look at the movement too.** Still pictures once hid front wheels that spun several full turns. Scroll slowly through Chapters 2 to 4, and watch the wheels against the hood and the mudguards at full lock.

## 11. Leaflets (PDF downloads)

Every machine page has a "Leaflet" section near its end (cover, size, **Download PDF**, **Send by WhatsApp**) and a small link in Chapter 1. With tractors and cranes it follows the chosen model. The files are the manufacturers' leaflets, unchanged.

**Add or replace a leaflet:**

```powershell
python tools/leaflets.py fe-250 "C:\path\to\FE 250.pdf"
```

The first word is the last part of the machine's address (`/forma/fe-250/` → `fe-250`). The script copies the file to `public/leaflets/`, draws its cover into `src/assets/leaflets/` and writes size and pages into `src/data/leaflets.json`. A leaflet in another language than English is named in `LANGUAGE` in `leaflets.ts`. The PDFs are only fetched on a click, so their size does not slow the pages.

## 12. Search

The search field of the top bar (a magnifier on phones) opens one window (`components/ui/Search.tsx`). It finds machines by any spelling (`fc15`, `FC-15`), typing errors, everyday words ("JCB", "roller", "hydra") and Nepali words, by power, capacity, tyre size and cylinders, and leaflets and services. `searchIndex.ts` builds the entries from the data, so no figure is typed twice; add words in `SYNONYMS`.

Parts are found by name or by any piece of the part number (`partsSearch.ts`). The catalogue is only loaded with the first search. `EVERYDAY` turns what customers say into the catalogue's words: "clutch plate" finds the clutch linings and friction plates of the clutch, "self motor" the starter motor. Add such pairs there, with the area where the part sits.

## 13. Spare parts pages

`/parts/` lists every machine; `/parts/<machine>/` is its page, for example `/parts/di-550-ng/` or `/parts/fc-21/`. They are an app of their own (`components/parts/PartsApp.tsx`, started from `main.tsx`), prerendered like every page, so every part number stands in the HTML for search engines. The address keeps the place: `/parts/di-550-ng/#engine/crank-case/4` opens the crank case drawing with part 4 chosen, so a link can be sent to a customer, and Back goes back one step.

Visitors reach them from the main menu of every top bar, FORMA | ACE | SPARE PARTS (`components/ui/MainNav.tsx`; it says "PARTS" where room is short), from "spare parts" in the front page's first screen and its services, from the leaflet section of every machine page, and from the search.

- **Layer 1, the machine.** The pieces fly together into the finished machine; dragging turns it, the slider takes it apart, and the areas carry their names. A tap on an area (on the machine or in the list) brings it out of the machine, while the rest turns to blue glass. The rigs name their areas with `userData={piece('engine:block')}` on a group (`canvas/explorer/piece.ts`): everything below belongs to that area, down to the next named group. `explorer.ts` merges the rig by piece and material once; on the machine pages the names are ignored. The areas of each kind of machine are listed in `data/parts/areas.ts`; `ALIAS` maps the names that all rigs share (the engine bay says `gearbox`) to the area of that machine (a crane's `transmission`).
- **Layer 2, the drawing.** For the six tractors of ACE's catalogue (DI 305 NG, DI 854 NG, DI 350 NG, DI 450 NG, DI 550 NG, DI 6565) an assembly opens ACE's drawing in the look of the site (`DrawingView.tsx`): its parts slide into place, and a part chosen in the drawing or in the list lights up orange with its pointer. Zoom with the buttons, two fingers or Ctrl and the wheel. The 2WD / 4WD switch shows the parts of that drive; the 3D tractor follows it.
- **Similar names.** DI 305 NG has 2 cylinders, DI 350 NG 3; wherever both can stand together the page says so, and each shows only its own parts.
- **Asking.** Every part has "Ask for this part" (WhatsApp with name, number and place) and "Add to my list"; the list sends several parts in one message. Without a price the page says "Ask for the price". Areas without drawings (the FORMA machines for now) have "Ask for a part in this area".

## 14. Price list (Google Sheets)

SAW Motors keeps prices, stock and changed names in one workbook, and the parts pages read it live (`data/parts/sheet.ts`, `components/parts/usePrices.ts`). The last list read is kept in the visitor's browser, so prices still show when Google cannot be reached.

**Make the workbook** (once, or again after a new catalogue):

```powershell
python tools/parts/make_workbook.py
```

It writes `tools/parts/out/SAW Motors parts price list.xlsx` (not kept in git): the tab **ACE parts** with every part number of the catalogue, name, tractors and area; **FORMA parts**, empty; and **Help**, which explains everything to the staff. Upload it to the company's Google Drive, open it with Google Sheets, then *File → Share → Publish to web*, once for the tab "ACE parts" and once for "FORMA parts", each as *Comma-separated values (.csv)*. Paste the two links into `SHEET_LINKS` in `src/data/parts/sheet.ts` and publish the site once. From then on a change in the sheet shows on the site within about five minutes, without a new build.

| Column | Use |
|---|---|
| Catalogue number | Grey, never changed: it connects the row with the drawing |
| New part number | Where ACE or FORMA replaced a number, or the number of a new part |
| Part name, Price (Rs.), In stock, Note | Free to change; the page follows |
| Machines, Area | Filled in for the catalogue; needed for new parts (drop-down lists) |
| Hide | `x` takes a part off the page |

A row without a catalogue number is a part of SAW Motors' own: it appears in its area under "Also from SAW Motors". `/parts/?check` lists the rows the site could not read, with their row numbers. The published tabs can be read by anyone: selling prices only, never purchase prices.

## 15. Parts catalogues

`tools/parts/catalogue.py` turns ACE's catalogue of the NG tractors (PDF) into `src/data/parts/ng.json` and the drawings in `public/parts/ng/` (picture without printed numbers, outlines of the parts, where each number points, and a small picture for the lists):

```powershell
python tools/parts/catalogue.py "C:\path\to\catalogue.pdf"            # tables and drawings, about 10 minutes
python tools/parts/catalogue.py "C:\path\to\catalogue.pdf" --tables   # only the tables, seconds
python tools/parts/catalogue.py --thumbnails                            # only the small pictures
```

What the PDF does not say is written by hand beside the script: `assemblies.json` gives each assembly its name, area and version (single or dual clutch, 2WD or 4WD axle, lift for 1,200 or 1,800 kg) and corrects printing errors; `labels.json` holds the numbers of the drawings that are pictures, read by eye. `names.py` writes the names in sentence case. The catalogue's own slips are corrected only where the catalogue itself proves them (3.10 printed as "3.1" right after 3.9); everything else stays as printed, and unclear part numbers say "please ask us".

A **FORMA catalogue** needs the same: a reading of its tables and drawings, its column order and an `assemblies.json` of its own. Until then FORMA parts come from the price list.

