# AeroSim :  Aerodynamic Simulator
### Author: Parth Mishra 
A browser-based aerodynamic simulator that estimates drag, lift, and pressure distribution on 3D models using the source panel method. Upload an STL or OBJ mesh, choose your environment, and watch aerodynamics come to life with vapor-like streamlines and pressure heatmaps.

> **Disclaimer:** AeroSim uses a potential-flow approximation. Results are indicative, not suitable for engineering decisions. Accuracy: ±30–50% for bluff bodies, ±15–25% for streamlined shapes.

 

## Quick Start

```bash
npx serve .
```

Open the displayed URL (typically `http://localhost:3000`) in a modern browser. Click "Upload 3D File" on the welcome screen and select an STL or OBJ file.

No build step. No Node dependencies beyond `serve`. Pure vanilla JS/HTML/CSS with ES modules.



## Features

### Welcome Flow
- **Welcome Screen** :  Stylish AeroSim branding with upload button
- **Loading Screen** :  Spinner + progress bar during parse/decimate/solve
- **Simulator** :  Full 3D wind tunnel with side panels

### Physics Engine
- **3D Source Panel Method** :  Computes pressure distribution by solving a system of linear equations over triangular panels
- **LU Factorization** :  One factorization per mesh; wind condition changes trigger fast O(N²) re-solves
- **64³ Velocity Grid** :  Precomputed grid for O(1) trilinear interpolation; enables 60fps streamline animation
- **Prandtl-Glauert Compressibility** :  Automatic correction for Mach > 0.15; hard block at Mach 0.7
- **Boundary Layer Correction** :  Empirical skin-friction + separation/form-drag heuristic
- **Ground Effect** :  Mirror-image panel method for ground-plane boundary condition
- **Shape Comparison** :  Upload two meshes and compare Cd/Cl/score side-by-side

### Environments
- **Earth Sea Level** :  Blue sky, green terrain, standard atmosphere
- **Earth 10 km** :  Deep blue sky, cloud layer below, thin atmosphere
- **Earth Storm** :  Dark overcast, high density, low visibility
- **Mars Surface** :  Red/orange terrain, thin CO₂ atmosphere, stars visible
- **Venus Surface** :  Thick yellow atmosphere, dense, low visibility

### Rendering (Three.js)
- 3D wind tunnel scene inside a cuboidal wireframe box
- **Vapor-like streamlines** :  800+ animated particles flowing through the velocity field with additive blending
- Pressure heatmap (Cp mapped to vertex colors with blue-green-yellow-red gradient)
- Sky dome with gradient matching environment
- Ground plane with procedural terrain variation
- Stars on Mars (upper hemisphere)
- Wind direction arrows
- Orbit controls for camera manipulation

### UI
- Modern dark theme with glassmorphism panels
- Environment selector buttons in topbar
- Three simulation tiers: Fast (500), Balanced (1000), High (2000 panels)
- Wind speed (1–100 m/s), yaw (±30°), density sliders
- Drag/lift polar chart (Chart.js)
- PDF export with 3D viewport screenshot (jsPDF)
- Debug overlay (toggle with backtick key)

 

## Architecture

```
index.html              ← Single-page shell, welcome/loading/simulator screens, import map
css/style.css           ← Design system, dark theme, responsive layout
js/
  main.js               ← App init, screen flow, state machine, inline worker
  loader.js             ← STL (binary/ASCII) and OBJ parser
  meshPrep.js           ← meshoptimizer WASM decimation + JS fallback + vertex welding
  panels.js             ← Panel centroids, areas, normals, control points, ground mirror
  velocityGrid.js       ← Trilinear interpolation, RK4 streamline tracing, seed generation
  boundaryLayer.js      ← Skin friction, separation heuristic, scoring
  compressibility.js    ← Prandtl-Glauert correction
  renderer.js           ← Three.js scene, environments, mesh, vapor streamlines, particles
  controls.js           ← UI controls, atmosphere sync, display toggles
  report.js             ← Score display, Chart.js drag polar, PDF export
  atmospheres.js        ← Atmosphere presets with physics + visual properties
```

**Key design decisions:**
- Zero build step :  all JS is vanilla ES modules with import maps
- The solver runs in a Web Worker (inlined as a string in `main.js`) to keep the UI responsive
- The worker script is self-contained: panel builder, LU solver, velocity grid builder
- Three.js, Chart.js, jsPDF loaded from CDN (import maps for Three.js, `defer` scripts for the rest)
- meshoptimizer WASM loaded from CDN with pure-JS fallback
- Renderer and controls are lazy-loaded so the app works even if Three.js CDN is unreachable

 

## Simulation Pipeline

```
Welcome Screen → Upload File
  → Loading Screen
  → Parse STL/OBJ
  → Normalize mesh (fit to unit sphere)
  → Orient normals outward (signed volume test)
  → Decimate (meshoptimizer WASM with vertex welding, or JS fallback)
  → [Worker] Build panels + ground mirror
  → [Worker] Assemble influence matrix (N²)
  → [Worker] LU factorization (O(N³))
  → [Worker] Solve for source strengths (O(N²))
  → [Worker] Compute Cp on each panel
  → [Worker] Build 64³ velocity grid (O(G³ × N))
  → Apply Prandtl-Glauert compressibility correction
  → Apply boundary layer correction (skin friction + separation)
  → Compute Cd, Cl, aerodynamic score
  → Render 3D visualization (mesh heatmap + vapor streamlines)
  → Generate drag polar chart
  → Simulator Screen → Enable PDF export + shape comparison
```

 

## Performance Tiers

| Tier | Target Panels | LU Factorization | Velocity Grid | Total First-Run |
| | | | | |
| Fast | 500 | ~70ms | ~2s | ~2.5s |
| Balanced | 1000 | ~560ms | ~4s | ~5s |
| High | 2000 | ~4.3s | ~8s | ~13s |

Wind condition re-solves (after initial factorization): < 5ms (forward/back substitution only).

 

## File Formats

| Format | Support | Notes |
| | | |
| STL Binary | Full | Auto-detected via file size check (`84 + N*50` bytes) |
| STL ASCII | Full | Fallback when binary detection fails |
| OBJ | Full | Parsed as text; faces with >3 vertices fan-triangulated |

**Recommended:** Models with 50k–200k triangles work best. Larger models are decimated automatically. Very large models (>1M triangles) may be slow to parse.

 

## Browser Requirements

- ES module support (all modern browsers)
- Web Workers
- WebGL (for Three.js)
- Canvas 2D (for Chart.js)
- `importmap` support (Chrome 89+, Edge 89+, Firefox 108+, Safari 16.4+)

 

## Known Limitations

- **Source panel method cannot predict lift** :  Cl values are informational only
- **Bluff body drag is under-predicted** :  Potential flow predicts full pressure recovery; empirical correction does the work
- **Separated flow regions are heuristic** :  Separation points are flagged, not computed
- **meshoptimizer WASM may fail to load** :  Falls back to uniform subsampling
- **Large OBJ files** :  Files >50MB may cause slow parsing due to intermediate JS arrays
- **No undo/redo** :  Wind parameter changes re-solve the entire simulation
- **Single mesh at a time** :  Shape comparison requires re-uploading

 

## Debug

Press backtick (`) to toggle the debug overlay showing all console output and errors.

 

## Credits

- [Three.js](https://threejs.org/) :  3D rendering
- [meshoptimizer](https://github.com/zeux/meshoptimizer) :  Mesh decimation (WASM)
- [Chart.js](https://www.chartjs.org/) :  Drag/lift polar charts
- [jsPDF](https://github.com/parallax/jsPDF) :  PDF export
- [Source Panel Method](https://en.wikipedia.org/wiki/Potential_flow) :  Aerodynamic solver theory
