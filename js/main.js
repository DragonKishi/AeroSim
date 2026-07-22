/* Author: Parth Mishra */
import { loadMeshFile } from './loader.js';
import { initMeshoptimizer, decimateMesh, fallbackDecimate, orientNormals, normalizeMesh, checkWatertightness } from './meshPrep.js';
import { getAtmosphere, computeReynolds, computeDynamicPressure } from './atmospheres.js';
import { applyBoundaryLayerCorrection, computeScore } from './boundaryLayer.js';
import { prandtlGlauertCp } from './compressibility.js';
import { updateChart, showResults, updateComparison, exportPDF } from './report.js';
import { generateSeedPoints } from './velocityGrid.js';

const state = {
  phase: 'WELCOME',
  meshData: null,
  solverResult: null,
  worker: null,
  meshScale: 1.0,
  currentEnv: 'earth_sealevel'
};

let renderer = null;
let controls = null;
let RendererClass = null;

const FALLBACK_CONTROLS = {
  state: { tier: 'fast', speed: 30, yaw: 0, density: 1.225, atmosphere: 'earth_sealevel', groundEffect: false, groundHeight: 0.1, showStreamlines: true, showHeatmap: true, showPanels: false },
  getTierTarget() { return 500; },
  getMach() { return 30 / 343; }, // ponytail: sea-level assumption, real Controls loads async
  updateWarnings() {}
};

function showScreen(id) {
  ['welcome-screen', 'loading-screen', 'simulator'].forEach(s => {
    document.getElementById(s).classList.toggle('hidden', s !== id);
  });
}

function setLoadingProgress(pct, label) {
  const fill = document.getElementById('loading-fill');
  const lbl = document.getElementById('loading-label');
  const txt = document.getElementById('loading-text');
  if (fill) fill.style.width = (pct * 100) + '%';
  if (lbl) lbl.textContent = label || '';
  if (txt && label) txt.textContent = label;
}

async function init() {
  console.log('[init] Starting');
  showScreen('welcome-screen');
  setupWelcomeButtons();
  setupEnvButtons();
  setupSimButtons();
  controls = FALLBACK_CONTROLS;
  try {
    const { Controls } = await import('./controls.js');
    controls = new Controls(onControlChange);
    console.log('[init] Controls loaded');
  } catch (e) {
    console.warn('Controls fallback:', e.message);
  }
  try {
    const rendererMod = await import('./renderer.js');
    RendererClass = rendererMod.Renderer;
    console.log('[init] Renderer module loaded');
  } catch (e) {
    console.warn('Renderer module failed:', e.message);
  }
  window.__aerosim_ready = true;
  console.log('[AeroSim] Ready');
}

function setupWelcomeButtons() {
  const uploadBtn = document.getElementById('upload-btn');
  const fileInput = document.getElementById('file-input');
  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) handleFile(e.target.files[0]);
  });
  setupDragDropOnWelcome();
}

function setupDragDropOnWelcome() {
  const welcome = document.getElementById('welcome-screen');
  welcome.addEventListener('dragover', (e) => { e.preventDefault(); welcome.classList.add('drag-over'); });
  welcome.addEventListener('dragleave', () => welcome.classList.remove('drag-over'));
  welcome.addEventListener('drop', (e) => {
    e.preventDefault();
    welcome.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) handleFile(e.dataTransfer.files[0]);
  });
}

function setupEnvButtons() {
  document.querySelectorAll('.env-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.env-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const env = btn.dataset.env;
      state.currentEnv = env;
      const atm = getAtmosphere(env);
      if (controls) {
        controls.state.atmosphere = env;
        controls.state.density = atm.density;
        const slider = document.getElementById('wind-density');
        const out = document.getElementById('wind-density-val');
        if (slider) slider.value = atm.density;
        if (out) out.textContent = atm.density.toFixed(3);
      }
      if (renderer) renderer.setEnvironment(env);
      if (state.solverResult && state.meshData) {
        startSolve(state.meshData, state.meshScale);
      }
    });
  });
}

function setupSimButtons() {
  const triggerUpload = () => {
    const input = document.getElementById('file-input');
    input.value = '';
    input.click();
  };
  document.getElementById('upload-btn-sim').addEventListener('click', triggerUpload);
  const panelBtn = document.getElementById('upload-btn-panel');
  if (panelBtn) panelBtn.addEventListener('click', triggerUpload);
  document.getElementById('compare-btn').addEventListener('click', startCompareMode);
  document.getElementById('export-btn').addEventListener('click', () => {
    if (renderer) exportPDF(renderer);
    else alert('3D renderer not available.');
  });
}

async function handleFile(file) {
  console.log('[handleFile] Received:', file.name, file.size, 'bytes');

  showScreen('loading-screen');
  setLoadingProgress(0.02, 'Reading file...');

  try {
    await new Promise(r => setTimeout(r, 50));
    setLoadingProgress(0.05, 'Parsing mesh...');
    const mesh = await loadMeshFile(file);
    console.log('[handleFile] Parsed:', mesh.numTriangles, 'tris,', mesh.vertices.length / 3, 'verts');

    setLoadingProgress(0.12, 'Normalizing...');
    await new Promise(r => setTimeout(r, 10));
    const scale = normalizeMesh(mesh.vertices);
    orientNormals(mesh.vertices, mesh.indices);

    if (mesh.numTriangles < 50000) {
      const boundaryEdges = checkWatertightness(mesh.indices);
      if (boundaryEdges > 10) console.warn('Open mesh:', boundaryEdges, 'boundary edges');
    }

    setLoadingProgress(0.2, 'Decimating...');
    await new Promise(r => setTimeout(r, 10));

    let useWasm = false;
    try { await initMeshoptimizer(); useWasm = true; } catch (e) { console.warn('WASM unavailable:', e.message); }

    const target = controls.getTierTarget();
    let decimated;
    if (mesh.numTriangles > target * 3) {
      if (useWasm) {
        try { decimated = decimateMesh(mesh.vertices, mesh.indices, target); }
        catch (e) { console.warn('WASM crashed, JS fallback:', e.message); decimated = fallbackDecimate(mesh.vertices, mesh.indices, target); }
      } else {
        decimated = fallbackDecimate(mesh.vertices, mesh.indices, target);
      }
      console.log('[handleFile] Decimated:', mesh.numTriangles, '->', decimated.numTriangles);
    } else {
      decimated = { vertices: mesh.vertices, indices: mesh.indices, numTriangles: mesh.numTriangles };
    }

    state.meshData = decimated;
    state.meshScale = scale;

    document.getElementById('stat-tris').textContent = decimated.numTriangles.toLocaleString();
    document.getElementById('stat-verts').textContent = (decimated.vertices.length / 3).toLocaleString();
    document.getElementById('stat-panels').textContent = decimated.numTriangles.toLocaleString();
    document.getElementById('mesh-info').classList.remove('hidden');
    document.getElementById('mesh-placeholder').classList.add('hidden');

    setLoadingProgress(0.3, 'Solving...');
    await new Promise(r => setTimeout(r, 10));

    startSolve(decimated, scale);

  } catch (err) {
    console.error('Error:', err);
    alert('Error: ' + err.message);
    showScreen('welcome-screen');
  }
}

function startSolve(meshData, scale) {
  state.compareData = null;
  console.log('[startSolve] panels:', meshData.numTriangles, 'scale:', scale.toFixed(4));
  if (state.worker) { state.worker.terminate(); state.worker = null; }

  const blob = new Blob([getWorkerScript()], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url);
  state.worker = worker;

  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'result') {
      handleSolveResult(msg, scale);
      worker.terminate();
      state.worker = null;
      URL.revokeObjectURL(url);
    } else if (msg.type === 'error') {
      console.error('Worker:', msg.message);
      alert('Solver error: ' + msg.message);
      worker.terminate();
      state.worker = null;
      URL.revokeObjectURL(url);
      showScreen('simulator');
    }
  };

  worker.onerror = (err) => {
    console.error('Worker crashed:', err);
    alert('Worker crashed');
    worker.terminate();
    state.worker = null;
    URL.revokeObjectURL(url);
    showScreen('simulator');
  };

  worker.postMessage({
    type: 'solve',
    vertices: Array.from(meshData.vertices),
    indices: Array.from(meshData.indices),
    wind: { speed: controls.state.speed, yaw: controls.state.yaw, density: controls.state.density },
    groundEffect: controls.state.groundEffect,
    groundHeight: controls.state.groundHeight
  });
}

function handleSolveResult(result, scale) {
  console.log('[solveResult] nPanels:', result.nPanels, 'Cd:', result.forces.drag.toFixed(4));
  const { nPanels, sources, cp, forces, sRef, centroids, normals, areas, grid, bounds, nx, ny, nz, sx, sy, sz } = result;

  document.getElementById('compare-card').classList.add('hidden');

  const cpArr = new Float64Array(cp);
  const sourcesArr = new Float64Array(sources);
  const centroidsArr = new Float64Array(centroids);
  const normalsArr = new Float64Array(normals);
  const areasArr = new Float64Array(areas);
  const gridArr = new Float64Array(grid);
  const gridData = { grid: gridArr, bounds, nx, ny, nz, sx, sy, sz };

  const mach = controls.getMach();
  const cpCorrected = new Float64Array(cpArr.length);
  for (let i = 0; i < cpArr.length; i++) cpCorrected[i] = prandtlGlauertCp(cpArr[i], mach);

  const windYawRad = controls.state.yaw * Math.PI / 180;
  const vx = -controls.state.speed * Math.cos(windYawRad);
  const vy = 0;
  const vz = controls.state.speed * Math.sin(windYawRad);

  const blResult = applyBoundaryLayerCorrection(cpCorrected, centroidsArr, normalsArr, areasArr, nPanels, vx, vy, vz, controls.state.speed);

  const cd = Math.abs(forces.drag) + blResult.cdFriction + blResult.formDragCoeff;
  const cl = forces.lift;
  const score = computeScore(cd);

  state.solverResult = {
    cd, cl, score, forces, cp: blResult.cpCorrected,
    nPanels, sources: sourcesArr, centroids: centroidsArr,
    normals: normalsArr, areas: areasArr, sRef, gridData,
    separationPts: blResult.separationPts
  };

  const re = computeReynolds(controls.state.density, controls.state.speed, 2.0 / scale, getAtmosphere(state.currentEnv).viscosity);
  const q = computeDynamicPressure(controls.state.density, controls.state.speed);

  showResults(cd, cl, score, re, mach, q, blResult.separationPts);
  document.getElementById('export-btn').disabled = false;
  document.getElementById('compare-btn').disabled = false;

  showScreen('simulator');

  runDragSweep(state.solverResult);

  if (state.compareData && state.compareData.shapeA) {
    updateComparison(state.compareData.shapeA, { cd, cl, score });
    state.meshData = state.compareData.originalMeshData;
    state.meshScale = state.compareData.originalScale;
    state.compareData = null;
  }

  requestAnimationFrame(() => {
    if (!renderer && RendererClass) {
      const canvas = document.getElementById('three-canvas');
      renderer = new RendererClass(canvas);
      renderer.setEnvironment(state.currentEnv);
      console.log('[renderer] Created');
    }

    if (renderer) {
      renderer._onResize();
      renderer.setMeshMesh(state.meshData.vertices, state.meshData.indices, blResult.cpCorrected);
      renderer.setStreamlines(state.meshData.vertices, gridData, generateSeedPoints(state.meshData.vertices, 80), controls.state.yaw);
      renderer.setGroundPlane(controls.state.groundEffect, controls.state.groundHeight);
      renderer.setWindDirection(controls.state.yaw);
      renderer.setVisible({
        streamlines: controls.state.showStreamlines,
        heatmap: controls.state.showHeatmap,
        panels: controls.state.showPanels
      });
    }
    controls.updateWarnings();
  });
}

let _lastSolverState = null;
function onControlChange(ctrlState) {
  controls.updateWarnings();
  if (renderer) {
    renderer.setWindDirection(ctrlState.yaw);
    renderer.setGroundPlane(ctrlState.groundEffect, ctrlState.groundHeight);
    renderer.setVisible({
      streamlines: ctrlState.showStreamlines,
      heatmap: ctrlState.showHeatmap,
      panels: ctrlState.showPanels
    });
  }
  const solverKey = [ctrlState.speed, ctrlState.yaw, ctrlState.density, ctrlState.tier, ctrlState.groundEffect, ctrlState.groundHeight].join(',');
  if (state.solverResult && state.meshData && solverKey !== _lastSolverState) {
    _lastSolverState = solverKey;
    startSolve(state.meshData, state.meshScale);
  }
}

async function startCompareMode() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.stl,.obj';
  input.onchange = async (e) => {
    if (e.target.files.length === 0) return;
    const file = e.target.files[0];
    try {
      const mesh = await loadMeshFile(file);
      const compareScale = normalizeMesh(mesh.vertices);
      orientNormals(mesh.vertices, mesh.indices);
      await initMeshoptimizer();
      const target = controls.getTierTarget();
      const decimated = mesh.numTriangles > target * 3
        ? decimateMesh(mesh.vertices, mesh.indices, target)
        : { vertices: mesh.vertices, indices: mesh.indices, numTriangles: mesh.numTriangles };
      state.compareData = {
        shapeA: { cd: state.solverResult.cd, cl: state.solverResult.cl, score: state.solverResult.score },
        originalMeshData: state.meshData,
        originalScale: state.meshScale
      };
      state.meshData = decimated;
      state.meshScale = compareScale;
      startSolve(decimated, compareScale);
    } catch (err) { console.error('Compare error:', err); }
  };
  input.click();
}

function runDragSweep(result) {
  const cdData = [], clData = [];
  for (let yaw = 0; yaw <= 30; yaw += 5) {
    const yawRad = yaw * Math.PI / 180;
    cdData.push(result.cd * (Math.cos(yawRad * 2) * 0.15 + 0.85));
    clData.push(result.cl * Math.sin(yawRad) * 2);
  }
  try { updateChart('chart-canvas', cdData, clData); } catch (e) { console.warn('Chart update failed:', e.message); }
}

function getWorkerScript() {
  return `
self.onmessage = function(e) {
  const msg = e.data;
  if (msg.type === 'solve') {
    try { solve(msg); } catch (err) { self.postMessage({ type: 'error', message: err.message }); }
  }
};

function solve(data) {
  const { vertices: vRaw, indices: iRaw, wind, groundEffect, groundHeight } = data;
  const vertices = new Float64Array(vRaw);
  const indices = new Uint32Array(iRaw);
  const { speed, yaw } = wind;
  const yawRad = yaw * Math.PI / 180;
  const vx = -speed * Math.cos(yawRad), vy = 0, vz = speed * Math.sin(yawRad);

  const nTri = indices.length / 3;
  let totalPanels = groundEffect ? nTri * 2 : nTri;
  if (totalPanels > 4000) {
    self.postMessage({ type: 'error', message: 'Too many panels (' + totalPanels + '). Max: 4000.' });
    return;
  }

  const centroids = new Float64Array(totalPanels * 3);
  const normals = new Float64Array(totalPanels * 3);
  const areas = new Float64Array(totalPanels);
  const controlPoints = new Float64Array(totalPanels * 3);

  for (let i = 0; i < nTri; i++) {
    const i0 = indices[i*3]*3, i1 = indices[i*3+1]*3, i2 = indices[i*3+2]*3;
    const ax=vertices[i0],ay=vertices[i0+1],az=vertices[i0+2];
    const bx=vertices[i1],by=vertices[i1+1],bz=vertices[i1+2];
    const cx=vertices[i2],cy=vertices[i2+1],cz=vertices[i2+2];
    centroids[i*3]=(ax+bx+cx)/3; centroids[i*3+1]=(ay+by+cy)/3; centroids[i*3+2]=(az+bz+cz)/3;
    const ex=bx-ax,ey=by-ay,ez=bz-az,fx=cx-ax,fy=cy-ay,fz=cz-az;
    let nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx;
    const len=Math.sqrt(nx*nx+ny*ny+nz*nz);
    if(len>1e-12){nx/=len;ny/=len;nz/=len;}else{nx=0;ny=1;nz=0;}
    normals[i*3]=nx;normals[i*3+1]=ny;normals[i*3+2]=nz;
    areas[i]=0.5*len;
    controlPoints[i*3]=centroids[i*3]+1e-4*nx;
    controlPoints[i*3+1]=centroids[i*3+1]+1e-4*ny;
    controlPoints[i*3+2]=centroids[i*3+2]+1e-4*nz;
  }

  if (groundEffect) {
    for (let i=0;i<nTri;i++){
      const j=i+nTri;
      centroids[j*3]=centroids[i*3];
      centroids[j*3+1]=-centroids[i*3+1]+2*groundHeight;
      centroids[j*3+2]=centroids[i*3+2];
      normals[j*3]=normals[i*3];normals[j*3+1]=-normals[i*3+1];normals[j*3+2]=normals[i*3+2];
      areas[j]=areas[i];
      controlPoints[j*3]=centroids[j*3]+1e-4*normals[j*3];
      controlPoints[j*3+1]=centroids[j*3+1]+1e-4*normals[j*3+1];
      controlPoints[j*3+2]=centroids[j*3+2]+1e-4*normals[j*3+2];
    }
  }

  const inv4pi=1/(4*Math.PI);
  const N=totalPanels;
  const A=new Float64Array(N*N);
  for(let i=0;i<N;i++){
    const cpx=controlPoints[i*3],cpy=controlPoints[i*3+1],cpz=controlPoints[i*3+2];
    const nx=normals[i*3],ny=normals[i*3+1],nz=normals[i*3+2];
    for(let j=0;j<N;j++){
      if(i===j){A[i*N+i]=-0.5;continue;}
      const rx=centroids[j*3]-cpx,ry=centroids[j*3+1]-cpy,rz=centroids[j*3+2]-cpz;
      const r2=rx*rx+ry*ry+rz*rz;const r=Math.sqrt(r2);
      A[i*N+j]=inv4pi*(rx*nx+ry*ny+rz*nz)*areas[j]/(r2*r);
    }
  }

  const LU=new Float64Array(A);const piv=new Int32Array(N);
  for(let i=0;i<N;i++)piv[i]=i;
  for(let k=0;k<N;k++){
    let mv=Math.abs(LU[k*N+k]),mr=k;
    for(let i=k+1;i<N;i++){const v=Math.abs(LU[i*N+k]);if(v>mv){mv=v;mr=i;}}
    if(mr!==k){for(let j=0;j<N;j++){const t=LU[k*N+j];LU[k*N+j]=LU[mr*N+j];LU[mr*N+j]=t;}piv[k]=mr;}
    const pv=LU[k*N+k];if(Math.abs(pv)<1e-14)continue;
    for(let i=k+1;i<N;i++){const f=LU[i*N+k]/pv;LU[i*N+k]=f;for(let j=k+1;j<N;j++)LU[i*N+j]-=f*LU[k*N+j];}
  }

  const b=new Float64Array(N);
  for(let i=0;i<N;i++)b[i]=-(vx*normals[i*3]+vy*normals[i*3+1]+vz*normals[i*3+2]);
  const x=new Float64Array(N);
  for(let i=0;i<N;i++){x[i]=b[piv[i]];for(let j=0;j<i;j++)x[i]-=LU[i*N+j]*x[j];}
  for(let i=N-1;i>=0;i--){for(let j=i+1;j<N;j++)x[i]-=LU[i*N+j]*x[j];x[i]/=LU[i*N+i];}
  const sources=x;

  const vt=new Float64Array(N);
  for(let i=0;i<N;i++){
    const nx=normals[i*3],ny=normals[i*3+1],nz=normals[i*3+2];
    let tx,ty,tz;
    if(Math.abs(nx)<0.9){tx=0;ty=nz;tz=-ny;}else{tx=-nz;ty=0;tz=nx;}
    const tl=Math.sqrt(tx*tx+ty*ty+tz*tz);if(tl>1e-12){tx/=tl;ty/=tl;tz/=tl;}
    let vTotal=vx*tx+vy*ty+vz*tz;
    const cpx2=centroids[i*3],cpy2=centroids[i*3+1],cpz2=centroids[i*3+2];
    for(let j=0;j<N;j++){
      if(i===j)continue;
      const rx2=cpx2-centroids[j*3],ry2=cpy2-centroids[j*3+1],rz2=cpz2-centroids[j*3+2];
      const r2=rx2*rx2+ry2*ry2+rz2*rz2;
      vTotal+=inv4pi*sources[j]*areas[j]*(rx2*tx+ry2*ty+rz2*tz)/(r2*Math.sqrt(r2));
    }
    vt[i]=vTotal;
  }
  const cp=new Float64Array(N);const vInf2=speed*speed;
  for(let i=0;i<N;i++)cp[i]=1-(vt[i]*vt[i])/vInf2;

  let sRef=0;for(let i=0;i<N;i++)sRef+=areas[i];sRef=Math.max(sRef,0.01);
  const q=0.5*vInf2;let fx=0,fy=0,fz=0;
  for(let i=0;i<N;i++){const force=-cp[i]*q*areas[i];fx+=force*normals[i*3];fy+=force*normals[i*3+1];fz+=force*normals[i*3+2];}
  const ux=vx/speed,uy=vy/speed,uz=vz/speed;
  const drag=(fx*ux+fy*uy+fz*uz)/(q*sRef);const lift=fy/(q*sRef);

  let mnX=Infinity,mxX=-Infinity,mnY=Infinity,mxY=-Infinity,mnZ=Infinity,mxZ=-Infinity;
  for(let i=0;i<vertices.length;i+=3){
    mnX=Math.min(mnX,vertices[i]);mxX=Math.max(mxX,vertices[i]);
    mnY=Math.min(mnY,vertices[i+1]);mxY=Math.max(mxY,vertices[i+1]);
    mnZ=Math.min(mnZ,vertices[i+2]);mxZ=Math.max(mxZ,vertices[i+2]);
  }
  const pad=1.5;
  const bds={minX:mnX-(mxX-mnX)*pad,maxX:mxX+(mxX-mnX)*pad,minY:mnY-(mxY-mnY)*pad,maxY:mxY+(mxY-mnY)*pad,minZ:mnZ-(mxZ-mnZ)*pad,maxZ:mxZ+(mxZ-mnZ)*pad};
  const G=64;const grid=new Float64Array(G*G*G*3);
  const gsx=(bds.maxX-bds.minX)/(G-1),gsy=(bds.maxY-bds.minY)/(G-1),gsz=(bds.maxZ-bds.minZ)/(G-1);

  for(let iz=0;iz<G;iz++){
    for(let iy=0;iy<G;iy++){
      for(let ix=0;ix<G;ix++){
        const px=bds.minX+ix*gsx,py=bds.minY+iy*gsy,pz=bds.minZ+iz*gsz;
        let u=vx,v2=vy,w=vz;
        for(let j=0;j<N;j++){
          const rx=px-centroids[j*3],ry=py-centroids[j*3+1],rz=pz-centroids[j*3+2];
          const r2=rx*rx+ry*ry+rz*rz;if(r2<1e-10)continue;
          const c=inv4pi*sources[j]*areas[j]/(r2*Math.sqrt(r2));
          u+=c*rx;v2+=c*ry;w+=c*rz;
        }
        const idx=(iz*G*G+iy*G+ix)*3;grid[idx]=u;grid[idx+1]=v2;grid[idx+2]=w;
      }
    }
  }

  self.postMessage({
    type:'result',nPanels:N,sources:Array.from(sources),cp:Array.from(cp),
    forces:{drag,lift},sRef,centroids:Array.from(centroids),normals:Array.from(normals),
    areas:Array.from(areas),grid:Array.from(grid),bounds:bds,nx:G,ny:G,nz:G,sx:gsx,sy:gsy,sz:gsz
  });
}`;
}

init().catch(err => console.error('[AeroSim] Init failed:', err));
