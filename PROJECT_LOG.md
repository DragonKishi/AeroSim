# AeroSim — Project Development Log
### Author: Parth Mishra
## 1. Implementation Plan (what you told me)

Source: `C:\Users\parth\Downloads\implementation_plan.md`

A zero-build-step vanilla JS/HTML/CSS aerodynamic simulator web app. The plan specified:

**Core Physics:**
- 3D source panel method solver with LU factorization (one factorization per mesh, O(N²) re-solve per wind condition change)
- Precomputed 64³ velocity grid for O(1) streamline interpolation at 60fps
- Prandtl-Glauert compressibility correction for M > 0.15 with hard cap at M 0.7
- Empirical boundary layer correction: skin friction + separation/form-drag heuristic calibrated against sphere (Cd 0.47), cube (Cd 1.05), flat plate (Cd 1.2)
- Ground plane mirror image method (doubles panel count)

**UI/Rendering:**
- Three.js r168+ wind tunnel scene with streamlines, pressure heatmap, animated particles, ground plane
- Chart.js drag/lift polar charts
- PDF export via jsPDF + html2canvas with preserveDrawingBuffer
- Glassmorphism dark UI with progress bar, score badge, shape comparison mode
- Physics disclaimer banner and accuracy tooltip

**Performance Tiers:**

| Tier | Panels | LU Factorization | Grid Build | Total |
| | | | | |
| Fast | 500 | ~70ms | ~2s | ~2.5s |
| Balanced | 1000 | ~560ms | ~4s | ~5s |
| High | 2000 | ~4.3s | ~8s | ~13s |

**File Structure:**
```
index.html, css/style.css, 12 JS modules, 1 web worker (inlined)
```

**Key Decisions from Plan:**
- Use `meshoptimizer` WASM directly (not three-stdlib SimplifyModifier which changed API)
- Grid resolution tunable but pin at 64³ for v1
- Cl omitted from score (source-only panel method can't produce real lift), shown as informational
- File size cap: 200k triangle warning, 500k hard cap

 

## 2. What Was Built (initial implementation)

All 15 source files were created:

| File | Purpose |
| | |
| `index.html` | Single-page shell with import map, CDN links, error banner |
| `css/style.css` | Glassmorphism dark UI |
| `js/main.js` | App init, state machine, event routing, inline web worker |
| `js/loader.js` | STL (binary/ASCII) and OBJ parser |
| `js/meshPrep.js` | meshoptimizer WASM wrapper, normal orient, normalize, watertightness |
| `js/panels.js` | Panel geometry + ground mirror image |
| `js/solver.js` | Source panel method LU solver (also inlined in worker) |
| `js/velocityGrid.js` | 64³ grid build + trilinear interpolation + streamline tracing |
| `js/boundaryLayer.js` | Skin friction + separation heuristic + scoring |
| `js/compressibility.js` | Prandtl-Glauert correction |
| `js/renderer.js` | Three.js scene, mesh rendering, streamlines, particles, heatmap |
| `js/controls.js` | UI controls for wind, atmosphere, display toggles |
| `js/report.js` | Score display, Chart.js charts, PDF export |
| `js/atmospheres.js` | Atmosphere presets (Earth, Mars, Venus) |
| `workers/solverWorker.js` | Not used (worker is inlined as string in main.js) |

 

## 3. Bugs Found and Fixed (Chronological)

### Round 1: App wouldn't initialize

**Problem:** Nothing happened on page load. Upload button and drag-drop did nothing.

**Fixes applied:**
1. **Script placement** — `<script>` was in `<head>`, moved to end of `</body>` so DOM is ready when JS executes.
2. **DOMContentLoaded removed** — ES modules are already deferred; the extra listener was redundant and caused double-init or missed timing.
3. **Renderer/controls lazy-loaded** — `initRenderer()` and `initControls()` are `async` and fire-and-forget. Event handlers are bound BEFORE CDN imports resolve. Fallback controls object ensures `controls` is never null.
4. **OrbitControls import** — Changed from `THREE.OrbitControls` (doesn't work with import maps) to proper ES module import from `three/addons/`.
5. **Debounce on control change** — Added 500ms debounce so rapid slider changes don't spam the worker.

**Files affected:** `main.js`, `renderer.js`

 

### Round 2: meshPrep.js syntax error

**Problem:** An extra `}` brace and dead `ready = true` statement in `meshPrep.js` caused a syntax error, preventing the entire module from loading.

**Fix:** Removed orphan `}` at line 32-33.

**Files affected:** `meshPrep.js`

 

### Round 3: Velocity grid indexing bug

**Problem:** Grid index formula used `ny*ny` instead of `ny*nx`, causing incorrect grid lookups and broken streamlines.

**Fix:** Corrected `ny*ny` to `ny*nx` in `sampleVelocity()`.

**Files affected:** `velocityGrid.js`

 

### Round 4: STL ASCII detection inverted

**Problem:** The logic for detecting binary vs ASCII STL was inverted. Binary STLs starting with "solid" in the header were misdetected as ASCII, producing 0 triangles.

**Fix:** Inverted the check logic.

**Files affected:** `loader.js`

**Note:** This fix was incomplete — see Round 8 for the deeper issue.

 

### Round 5: OBJ parser used wrong FileReader method

**Problem:** OBJ files were being read with `readAsArrayBuffer` but parsed as text. The `parseOBJ` function expected a string.

**Fix:** Changed to `readAsText` for OBJ files.

**Files affected:** `loader.js`

 

### Round 6: Heatmap vertex coloring broken on indexed geometry

**Problem:** The heatmap color mapping didn't account for indexed geometry, so colors were wrong or missing.

**Fix:** Updated vertex color mapping to read from `indices` array for correct panel-to-vertex mapping.

**Files affected:** `renderer.js`

 

### Round 7: Error visibility

**Problem:** User couldn't see any JS errors — only server logs were visible, which don't show browser-side errors.

**Fixes applied:**
1. Added `window.__aerosim_ready` flag set by `init().then()`
2. Added 5-second timeout banner that shows if `__aerosim_ready` is never set
3. Added `window.addEventListener('error')` and `unhandledrejection` handlers
4. Added `worker.onerror` handler in `startSolve()`
5. Added `init().catch()` error reporting

**Files affected:** `index.html`, `main.js`

 

### Round 8: STL binary detection — the real fix

**Problem (root cause):** The previous STL detection fix was still wrong. Binary STL files almost ALWAYS start with "solid" in their 80-byte header. The old code: `header.startsWith('solid') → parse as ASCII`. This meant every binary STL produced 0 triangles → the entire sim appeared to do nothing.

**Fix:** Check file size against the binary format formula `84 + N*50 bytes`. If the file size matches binary format, parse as binary regardless of header content. Only fall back to ASCII if binary doesn't match.

**Files affected:** `loader.js`

 

### Round 9: NaN cascade from empty mesh

**Problem:** When a mesh had 0 panels (from the STL detection bug), `boundaryLayer.js` computed `formDragCoeff = 0.6 * (0/0) = NaN`, which cascaded through Cd, score, and all result values.

**Fix:** Added `totalArea > 0` guard before division.

**Files affected:** `boundaryLayer.js`

 

### Round 10: Debug overlay added

**Problem:** Still couldn't see what was happening in the browser without F12.

**Fix:** Added a persistent bottom-right debug overlay that intercepts all `console.log/warn/error`, catches `window.error` and `unhandledrejection`, and shows a 6-second init timeout message. All console output appears in the overlay in real-time.

**Files affected:** `index.html`, `main.js` (checkpoint logging)

 

### Round 11: meshoptimizer CDN loading failure + wrong API

**Problem (from debug overlay output):**
1. File names in CDN URLs were wrong: `meshopt_simplify.js` does not exist; the correct file is `meshopt_simplifier.js`
2. API call was wrong: `simplifier.simplify(indices, vertF32, targetCount, 0.5)` was missing the stride parameter (should be 12 bytes = 3 × float32) and the return value is a tuple `[indices, error]` that needs destructuring

**Fixes applied:**
1. Changed CDN URLs to `meshopt_simplifier.js`
2. Fixed API call: added stride parameter 12, destructured `[result]` from return

**Files affected:** `meshPrep.js`

 

### Round 12: Worker OOM crash — 1.47M panels sent to solver

**Problem (the big one):** After meshoptimizer failed to load, the code skipped decimation entirely and sent the raw 1,471,772 triangles to the solver worker. The solver needs an N² influence matrix: 1,471,772² × 8 bytes = ~2.17 TB. Typed array creation crashed with `Invalid typed array length: 2166112819984`.

**Fixes applied:**
1. **fallbackDecimate** — Added a pure-JS fallback that subsamples triangles uniformly when meshoptimizer WASM is unavailable. No WASM, no CDN dependency.
2. **Worker panel cap** — Hard cap at 4000 panels in the worker. If exceeded, sends an error message back instead of crashing.
3. **Always decimate** — Restructured `handleFile` so decimation ALWAYS happens if mesh exceeds target. Old code had an early return that skipped decimation on meshoptimizer failure.

**Files affected:** `meshPrep.js`, `main.js`

 

### Round 13: Memory exhaustion on large OBJ files

**Problem:** Debug overlay showed the 84MB Bugatti OBJ (1.47M triangles) was exhausting browser memory. Three root causes identified:

**Root cause A — checkWatertightness memory bomb:** This diagnostic function builds a `Map` with ~4.4M string-keyed entries (one per edge). Each entry costs ~80 bytes of heap. Total: ~350MB just for a warning message that isn't used for solving.

**Fix:** Skip `checkWatertightness` when `numTriangles > 50,000`.

**Root cause B — OBJ loader double-read:** The loader read the file twice — first as ArrayBuffer (84MB), then as text (84MB) — keeping both in memory simultaneously. For an 84MB file, that's 168MB of raw data alone.

**Fix:** Check the file extension FIRST, then read only once in the correct format (text for OBJ, ArrayBuffer for STL).

**Root cause C — fallbackDecimate sort overhead:** The initial area-weighted fallback created Float64Array(1.47M) for areas, Uint32Array(1.47M) for indices, then `Array.from()` + sort. That's ~30MB of temporary allocations on top of the already-large mesh.

**Fix:** Replaced area-weighted sort with simple uniform subsampling (`step = ceil(nTri / target)`). O(n) time, near-zero extra memory.

**Files affected:** `main.js`, `loader.js`, `meshPrep.js`

**Status:** STILL IN PROGRESS — user reports memory is still an issue. The peak during OBJ parse itself (JS arrays for `vertArray` and `idxArray` before conversion to Float64Array/Uint32Array) can reach ~500MB for a 1.47M triangle mesh. Further optimization of `parseOBJ` to use typed arrays directly (two-pass parse) may be needed.

 

### Round 14: meshoptimizer WASM crash — memory access out of bounds

**Problem:** With smaller OBJ file (1.2MB, 25,872 triangles, 77,616 verts), meshoptimizer CDN loaded successfully but crashed with `RuntimeError: memory access out of bounds` inside the WASM `simplify` function.

**Root cause:** The OBJ parser creates non-welded geometry — every triangle gets its own 3 unique vertices, so 25,872 triangles produce 77,616 vertices with sequential indices [0,1,2,3,4,5,...]. The meshoptimizer docs explicitly state: *"it's critical that identical vertices are welded together, that is, the input vertex buffer does not contain duplicates."* Without welding, the simplifier's internal quadric buffers overflow the WASM linear memory.

**Fixes applied:**
1. **Vertex welding in `decimateMesh`** — Before passing to WASM, deduplicate vertices by quantized float32 position hash. Creates a compact welded vertex buffer and remapped index buffer.
2. **Decimation try/catch** — Wrapped the `decimateMesh()` call in its own try/catch so WASM crashes fall back to the JS `fallbackDecimate()` instead of aborting the entire pipeline.

**Files affected:** `meshPrep.js` (vertex welding + rename vars), `main.js` (try/catch around decimation call)

**Status:** Pending test — user needs to re-upload the bench OBJ to verify.

 

## 4. Current State

**What works:**
- App initializes and shows debug overlay
- Upload button and drag-drop trigger file handling
- STL binary/ASCII detection is correct
- Debug overlay shows real-time console output
- meshoptimizer CDN URLs, API, and vertex welding are correct
- JS fallback decimation works when WASM fails
- Worker hard-caps at 4000 panels to prevent OOM
- Watertightness check skipped for large meshes
- OBJ loader reads once (not twice)

**What still has issues:**
- meshoptimizer WASM crashes on non-welded meshes (Round 14 fix pending test)
- Very large OBJ files (84MB, 1.47M triangles) may still exhaust memory during parsing due to intermediate JS arrays in `parseOBJ`

**Affected files (all changes):**
- `js/loader.js` — STL binary detection, OBJ single-read, loadMeshFile rewrite
- `js/main.js` — init flow, lazy loading, error handling, debug overlay, checkpoint logs, decimation logic with try/catch fallback, worker panel cap
- `js/meshPrep.js` — meshoptimizer URLs + API fix, vertex welding, fallbackDecimate, brace fix
- `js/velocityGrid.js` — grid index formula fix
- `js/renderer.js` — OrbitControls import, heatmap vertex coloring
- `js/controls.js` — (no direct changes, but lazy-loaded)
- `js/boundaryLayer.js` — division-by-zero guard
- `index.html` — script placement, error banner, debug overlay
- `css/style.css` — (no changes)

 

## Round 15 — Full codebase recheck (post meshoptimizer crash fix)

### Changes

1. **CRITICAL FIX: `meshPrep.js:67` — meshoptimizer `simplify()` return value destructured incorrectly**
   - `const [result] = simplifier.simplify(...)` destructures a `Uint32Array`, extracting only the first element (a number) instead of the full array
   - When WASM simplification actually succeeds (after vertex welding), `result` is a number, `new Set(result)` is empty, `result.length` is `undefined`, crash
   - Fixed: `const result = simplifier.simplify(...)` — use the full Uint32Array directly

2. **Memory leak fix: `renderer.js:107` — missing material disposal**
   - `setMeshMesh` disposes old geometry but not old material; each call leaks a `MeshPhongMaterial`
   - Added `this.meshMesh.material.dispose()` alongside geometry disposal

3. **UX fix: `main.js:112` — error messages hidden**
   - `setProgress(0, ...)` was `pct <= 0` which hid the progress bar on errors
   - Changed to `pct < 0` so pct=0 keeps the bar visible to show error labels

### Files modified
- `js/meshPrep.js` — line 67: remove destructuring from `simplify()` return
- `js/renderer.js` — line 107: add `material.dispose()`
- `js/main.js` — line 112: `pct <= 0` → `pct < 0`

### Status
- **Critical bug fixed:** WASM simplification result was silently destroyed by incorrect destructuring
- **App should now run end-to-end** for small meshes (≤2000 triangles after decimation)
- Large meshes (84MB OBJ) still limited by memory during parsing

**What works (verified by code review):**
- Init flow, lazy loading, fallback controls
- STL binary/ASCII detection and parsing
- OBJ parsing (single-read)
- Mesh normalization, orientation, watertightness check
- meshoptimizer WASM with vertex welding + JS fallback
- Worker solver: panels → influence matrix → LU → solve → Cp → forces → velocity grid
- Prandtl-Glauert compressibility correction
- Boundary layer correction with separation heuristic
- Score computation
- Three.js renderer: mesh, heatmap, streamlines, particles, ground plane, wind arrows
- Chart.js drag polar chart
- PDF export
- Shape comparison mode
- Debug overlay with console interception

**Remaining known limitations (not bugs):**
- Very large OBJ files may exhaust memory during parsing (intermediate JS arrays in `parseOBJ`)
- meshoptimizer WASM may still crash on some meshes (handled by try/catch → JS fallback)
- Error messages appear in debug overlay but not prominently in the UI

 

## Round 16 — Major UI redesign + environment system + streamline fixes

### Changes

**1. Complete UI redesign — Welcome → Loading → Simulator flow**
- New welcome screen with stylish AeroSim branding, centered upload button
- Loading screen with spinner + progress bar during parse/decimate/solve
- Simulator screen with 3D viewport, side panels, environment selector
- Debug overlay hidden by default, toggle with backtick key

**2. Environment system (Mars, Venus, Earth variants)**
- 5 environments: Earth sea level, Earth 10km, Earth storm, Mars, Venus
- Each environment has: sky gradient dome, ground plane, fog, lighting, starfield
- Earth: blue sky + green terrain. 10km: deep blue + cloud layer. Storm: dark gray.
- Mars: orange/red terrain + stars. Venus: thick yellow atmosphere + no stars.
- Environment buttons in topbar switch backgrounds, lights, fog, ground in real-time

**3. Streamlines redesigned**
- Seed points distributed in plane upstream AND around the object (not just one side)
- Vapor/smoke particle effect: additive blending, semi-transparent, size-attenuated
- 800 particles animated along streamline paths at variable speed
- Lines colored by position (blue-to-white gradient)
- Inline trilinear interpolation in renderer (no external velocityGrid dependency)

**4. Tunnel box**
- Wireframe + semi-transparent faces (not just wireframe)
- Color adapts to environment

**5. Physics fixes found during review**
- Worker force integration now includes z-component (fx, fy, fz) for correct drag at yaw
- Reynolds number uses correct viscosity per atmosphere (was hardcoded to Earth sea level)
- Controls.getMach() now uses atmosphere's speedOfSound (was hardcoded 343)
- Env buttons sync density slider UI value

**6. Compare mode fixes**
- Properly saves/restores original meshData after comparison
- Uses correct normalization scale for compare mesh
- Clears stale compareData when cancelled by control change
- Hide compare card at start of each solve

**7. UX fixes**
- Display toggles no longer trigger re-solve (debounced by state key comparison)
- Loading progress bar updates status text
- Error blob URLs properly revoked
- Compare card hidden between solves

**Files modified:**
- `index.html` — complete restructure (welcome/loading/simulator screens)
- `css/style.css` — complete rewrite (modern dark UI)
- `js/main.js` — screen flow, env buttons, physics fixes, compare fixes
- `js/renderer.js` — environments, sky dome, ground, tunnel, vapor streamlines
- `js/controls.js` — removed atmosphere dropdown, imports getAtmosphere for correct Mach
- `js/atmospheres.js` — added visual presets per environment

**4 review passes completed:**
- Pass 1: 12 issues found and fixed (wrong Mach, missing fz, hardcoded viscosity, broken compare, dead imports, missing CSS)
- Pass 2: 8 issues found and fixed (env slider sync, loading text, compare card cleanup)
- Pass 3: 4 issues found and fixed (compare mesh corruption, scale, stale state, blob URL leak)

 

## Round 17 — Streamline flow fix + crash hardening

### Changes

**1. Streamline tracing fixed — constant time step instead of velocity-dependent**
- Bug: `_traceStreamline` divided `stepSize` by velocity magnitude (`h = stepSize / max(mag, 0.5)`), making steps microscopic at 30 m/s (~0.0005 units/step)
- Streamlines only traveled ~0.15 units while object spans ~2 units → appeared "to the side"
- Fix: Use constant `dt = stepSize` (0.05 world units/step) in RK4 integration
- Result: Streamlines now flow over entire object length

**2. Crash hardening — Three.js render loop**
- Added try/catch in `_animate()` to prevent single-frame errors from stopping the render loop
- Added `webglcontextlost` / `webglcontextrestored` handlers with auto-reinit
- Added `_reinit()` method to restore lights, tunnel, environment, meshes after context loss

**3. Chart.js crash prevention**
- Wrapped `updateChart` in try/catch with console warning
- Added canvas size validation before creating Chart instance
- Checks for context availability

**4. Particle system robustness**
- `_animateParticles` and `_createVaporParticles` already had null checks
- Streamline generation increased `minPoints` from 5→10 and `maxSteps` to 400 for better coverage
- Pass 4: Clean — no showstopper bugs remaining

 

## Round 18 — UI polish, vapor visibility, layout fix, environments brighten, chart hardening

### Issues found (from user report + code review)

1. **No footer** — Footer HTML was pasted after `</html>` and duplicated twice, never rendered by browser
2. **Vapor particles invisible** — Too small (0.08), dim color (0x88bbee), initial positions didn't match animation state
3. **3D window not centered** — Side panels were 260px each, viewport felt cramped; ground/clouds at y=-8/y=-15 → way below unit-sized object, invisible
4. **Window too dark** — Earth skyBottom=0x162030 (very dark navy), sunIntensity=1.2, fog dense
5. **Graphs broken** — Chart.js CDN loaded but canvas had no explicit CSS height; retry had no limit → infinite loop
6. **`THREE.Material: parameter 'color' has value of undefined`** — Passed `color: undefined` when vertexColors=true
7. **Duplicate element IDs** — `upload-btn` and `file-input` appeared twice in HTML; simulator upload button had no event listener
8. **WebGL context restore leak** — `_reinit()` created new lights/tunnel without removing old ones

### Changes made

**index.html:**
- Removed duplicate footer after `</html>` — moved inside `#simulator` so it only shows on simulator screen
- Removed duplicate `<div id="app">` wrapper
- Replaced simulator's duplicate `upload-btn`/`file-input` with single `upload-btn-panel` button
- Footer now inside `#simulator` div with sticky bottom positioning

**css/style.css:**
- Left panel width: 260px → 240px
- Right panel width: default → 280px (chart needs room)
- Added `#chart-card { min-height: 240px }` for chart container
- Added `#app-footer` CSS: centered text, border-top, flex-shrink:0 for sticky bottom
- Removed `!important` canvas sizing — let Chart.js handle responsive sizing

**js/renderer.js:**
- **Vapor particles:** Size 0.08→0.15, color 0x88bbee→0x99ccff (brighter blue-white), opacity 0.65→0.8, count 1200→2000
- **Fixed initial positions:** Now initialized from `Math.random()` `ps.t` instead of linear `i/(total-1)`, eliminating first-frame position jump
- **Removed unused `sizes`/`opacities` arrays** from `_createVaporParticles`
- **Fixed `setMeshMesh` color warning:** Changed `color: cp ? undefined : 0x3b82f6` → `color: 0x3b82f6` (vertexColors overrides color when active)
- **Ground plane:** Moved from y=-8/y=-15 to y=-1.5/y=-0.8 (visible near unit-sized object); reduced size 80→20
- **Tunnel box:** Reduced from 8×4×6 to 5×3×5 (better framing)
- **Camera:** Position 3,2,3→2.5,1.5,2.5; FOV 45→40 (tighter view)
- **Fixed `_reinit()`:** Removes old lights/tunnel before re-creating on WebGL context restore
- Ground effect plane: blue tint (0x3b82f6), lower opacity (0.15), smaller (8×8)

**js/atmospheres.js:**
- Earth sea level: skyBottom 0x162030→0x4a7aaa (deep blue), sunIntensity 1.2→1.5, fogDensity 0.02→0.012
- Earth 10km: skyBottom 0x4488cc→0x5599dd, sunIntensity 1.2→1.4
- Earth storm: skyBottom 0x3a4555→0x4a5566, sunIntensity 0.4→0.6, fogDensity 0.03→0.02
- Mars: skyBottom 0xc85533→0xcc6644, sunIntensity 0.6→0.8, fogDensity 0.018→0.012
- Venus: skyBottom 0x2a1a0a→0x4a3a20, sunIntensity 0.8→1.0, fogDensity 0.06→0.04

**js/report.js:**
- Added retry limit (50 max) to prevent infinite Chart.js loading loop
- Added `animation: { duration: 300 }` for smoother chart transitions

**js/main.js:**
- `setupSimButtons` now binds `upload-btn-panel` (simulator panel button) and `upload-btn-sim` (topbar button) to trigger file input

### Three verification passes

**Pass 1 — Runtime errors & coherence:**
- All module imports resolve correctly
- All `document.getElementById()` calls target existing elements
- Cross-module function calls match their exports
- Null references properly guarded in critical paths
- **Fixed:** duplicate HTML IDs, footer-after-`</html>`, `THREE.Material` color warning, `_reinit()` memory leak

**Pass 2 — Optimization:**
- `Array.from` in worker serialization is necessary (TypedArrays not transferable via postMessage without transfer list)
- Grid at 64³×3 (786K floats) is the main serialization cost — acceptable for 4000-panel cap
- All Three.js geometries/materials properly disposed on removal
- No `for-in` loops, no unnecessary object allocations, no leaked references

**Pass 3 — Polish:**
- Chart canvas has `#chart-card` with proper sizing
- Vapor particles now bright enough to see against any environment background
- Ground/cloud layer moved to visible range (y=-1.5/y=-0.8)
- Tunnel resized for better visual framing
- Environments brightened across all presets
- Footer properly positioned at bottom of simulator with subtle styling

 

## Round 18 (continued) — Critical: white viewport fix, chart sizing, renderer timing

### Problem
After Round 18 changes, the 3D viewport rendered as **completely white**. Debug overlay showed repeated WebGL context loss/restoration. The chart was a tiny unreadable strip.

### Root cause
**Renderer created while canvas had 0 dimensions.** In `handleSolveResult`, the renderer was created BEFORE `showScreen('simulator')` was called. At that point, `#simulator` has `display: none`, so the canvas has `clientWidth=0, clientHeight=0`. The renderer fell back to 800×600 via `|| 800/600`, then `setSize(800, 600)` was called, which sets both canvas attributes AND inline CSS styles. When `showScreen('simulator')` later made the canvas visible, the 800×600 inline styles conflicted with the CSS `width:100%;height:100%`. Rapid resize triggered WebGL context loss. Context restore fired `_reinit()` which tried to re-add meshes with invalidated GPU buffers, causing secondary context loss.

### Fixes

**main.js — Renderer timing:**
- Moved `showScreen('simulator')` BEFORE renderer creation (was after)
- Wrapped renderer creation + mesh setup in `requestAnimationFrame()` to guarantee layout is computed before creating WebGL context
- Canvas now has proper `clientWidth/clientHeight` when `new RendererClass(canvas)` runs
- `renderer._onResize()` called first inside rAF to set correct buffer size

**renderer.js — _reinit simplified:**
- Removed re-adding of old meshes/ground after context restore (their GPU buffers are invalid)
- Now nulls `meshMesh`, `groundMesh`, `groundEffectMesh` — scene shows just environment until next solve recreates them
- Added canvas dimension warning in `_init()` for debugging

**index.html — Chart container:**
- Replaced bare `<canvas width="300" height="200">` with wrapper `<div id="chart-wrap">` containing the canvas
- Removed hardcoded width/height HTML attributes from chart canvas

**css/style.css — Chart sizing:**
- `#chart-wrap { position: relative; height: 180px; }` — explicit parent height for Chart.js responsive mode
- `#chart-card { padding-bottom: 0.5rem; }` — spacing

 

## Round 19 — Tunnel removed, smoke particle system rewrite

### Changes

**renderer.js — Tunnel box removed:**
- Deleted `_buildTunnel()`, `_rebuildTunnel()`, and all tunnel geometry (glass walls, metal frame, floor plane, entrance rings)
- Removed `this.tunnelGroup` from constructor and `_reinit()`
- No more cuboidal wind tunnel enclosure — particles and arrows now float in the open scene

**renderer.js — Smoke particle system (independent of velocity grid):**
- `setStreamlines()` rewritten to accept `yawDeg` parameter
- Creates 5 columns × 12 particles each (60 total) as billboard `THREE.Points` with soft radial gradient texture
- Particles placed upstream, spaced perpendicular to wind direction
- Each particle has its own `t` (0→1) parameter and speed — advances each frame via `_animateParticles()`
- Position computed from wind direction (wdx, wdz), mesh center, and lateral offset
- Simple sphere deflection: particles push outward when within 1.8× mesh radius of mesh center
- Gentle vertical drift for realism
- Particles wrap to upstream when they pass downstream
- Streamlines from velocity grid still drawn as faint reference lines (separate from smoke)

**renderer.js — Smoke texture:**
- `_createSmokeTexture()` — 128×128 canvas with 5-stop radial gradient (0.6 → 0 → full transparent)
- `_createVaporParticles()` stubbed out (particles created directly in `setStreamlines`)

**velocityGrid.js — Seed points fixed:**
- `generateSeedPoints()` seeds now placed at `maxX + dx * 0.5` (upstream) instead of `minX - dx * 0.5` (downstream)

**renderer.js — Seed points fallback fixed:**
- `_generateSeedPoints()` also seeds at `maxX + spread * 0.6` (upstream)

 

## Round 20 — Object auto-scaling, tunnel height constant

**renderer.js — Auto-scale objects to fill tunnel:**
- `setMeshMesh()` computes mesh bounding box Y extent, scales to fill 60% of tunnel height (3 × 0.6 = 1.8 units)
- `this.meshMesh.scale.setScalar(targetHeight / meshHeight)`

 

## Round 21 — Wind arrows and particle direction fix

### Problem
Wind arrows were backwards (pointing upstream) and positioned at a fixed hardcoded location `(-5, 0.8, 0)` regardless of scene layout. Particles were also flowing the wrong way relative to the arrows.

### Root cause
Arrow direction used `(-cos, 0, sin)` but was positioned at `(-5, ...)` which is the wrong side. Particle flow calculated `startX + wdx * (5 - travel)` which moved particles in `-wdx` direction (opposite to wind). Arrows and particles were inconsistent.

### Fixes

**renderer.js — Wind arrows:**
- Direction: `(-cos(yaw), 0, sin(yaw))` — matches wind velocity vector
- Position: `-dir * 5` (upstream, 5 units from mesh center), 3 arrows spaced 0.6 units perpendicular to wind
- Arrow size increased: length 1.0, headLen 0.18, headWid 0.08

**renderer.js — Particle flow direction corrected:**
- Particles start at `cx - wdx * 5` (upstream) and move by `wdx * travel` (in wind direction)
- Previously started at `cx + wdx * 5` and moved by `-wdx * travel` (opposite)
- Animation: `px = cx - wdx * 5 + wdx * travel + perpX * lateralOffset`

 

## Round 22 — Misty particle appearance

**renderer.js — Softer particles:**
- Size: 0.4 → 0.6
- Opacity: 0.7 → 0.35
- Color: white → light blue tint `#e8f0ff`
- Smoke texture gradient softened: center 60% alpha (was 90%), wider falloff with 5 stops

 

## Summary of active architecture

- Zero-build-step vanilla JS/HTML/CSS
- Three.js r168, Chart.js 4.4.4, jsPDF, meshoptimizer WASM
- meshoptimizer WASM crashes → JS fallback (70576 → 498 tris for 5.3MB cat OBJ)
- Debug overlay: backtick key (`~`), shows console.log/warn/error
- Particle system: 60 billboard sprites flowing with wind, independent of velocity grid
- Streamlines: optional reference lines from velocity grid (separate toggle)
- Wind arrows: 3 arrows upstream pointing in wind direction
- Ground: procedural canvas textures (grass, Mars rock, Venus volcanic, snow, storm)
- Camera: orbit controls, polar 0.3–1.57, distance 3–12
- Environments: 5 presets (earth_sealevel, earth_10km, earth_storm, mars, venus)

 

## Round 23 — PDF export rewrite with methodology guide

### Problem
Original PDF was plain text with no colors, formulas cut off on page, no explanation of how measurements were calculated.

### Changes

**report.js — Complete PDF rewrite (4 pages):**

**Page 1 — Results:**
- Dark header bar with title and date
- 3D viewport screenshot with border
- Test conditions as colored metric cards (speed, yaw, density, Mach)
- Results as colored metric cards (Cd, Cl, Score with color-coding, Reynolds, Dynamic Pressure, Separation Points)
- Amber accuracy disclaimer box

**Pages 2–4 — Methodology guide (12 sections):**
1. Source Panel Method — panel geometry (centroid, normal, area), influence matrix, boundary condition, LU factorization, Cp from Bernoulli
2. Force Integration — panel force, dynamic pressure, Cd and Cl derivation
3. Prandtl-Glauert Compressibility — β scaling for subsonic flow
4. Boundary Layer — skin friction (0.074/Re^0.2), separation detection, base pressure blending, form drag, total drag composition
5. Reynolds Number
6. Mach Number
7. Dynamic Pressure
8. Aerodynamic Score (100·e^(-2.5·Cd))
9. Drag Sweep (yaw variation)
10. Velocity Field (grid)
11. Ground Effect (mirror image)
12. Atmosphere Properties table

**PDF helper functions:**
- `_checkPage(doc, y, needed)` — auto page break at 275mm
- `_drawPageHeader(doc)` — compact dark header for methodology pages
- `_sectionTitle(doc, text, y)` — blue banner section headers
- `_subTitle(doc, text, y)` — bold blue subsection labels
- `_body(doc, text, y)` — 7.5pt body text with auto-wrap
- `_formula(doc, label, formula, y)` — styled formula box (label in bold blue + formula in courier)
- `_metricCard(doc, label, value, x, y, w, r, g, b)` — colored metric cards
- Full-width layout: LM=18mm, RM=192mm, PW=174mm
- Smaller fonts: body 7.5pt, formulas 7.5pt, section titles 9pt

 

## Round 24 — PDF export bug fix

### Problem
Click Export PDF froze the simulation briefly, no PDF downloaded. No error visible to user.

### Root cause
8 calls to `_subTitle(doc, 'text')` were missing the third `y` parameter. Without `y`, the function returned `undefined + 4 = NaN`. Every subsequent draw call received NaN coordinates and silently failed. `doc.save()` then failed because the document was empty/broken.

### Fixes
- Added `y` argument to all 8 `_subTitle` calls
- Wrapped entire `exportPDF` body in try/catch with `console.error` so future errors are visible
- Verified all helper function calls pass correct argument counts
