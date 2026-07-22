// Web Worker wrapping panels + solver + velocity grid
/* Author: Parth Mishra */

importScripts(
  '../js/panels.js',
  '../js/solver.js',
  '../js/velocityGrid.js'
);

// Wait — can't use importScripts with ES modules from same-origin file://.
// This worker will be inlined via Blob URL instead.

// Worker receives messages:
// { type: 'solve', vertices, indices, wind, groundEffect, groundHeight, tierTarget }
// Posts back:
// { type: 'progress', phase, progress }
// { type: 'result', panels, sources, luData, gridData, cp, forces }

self.onmessage = function(e) {
  const msg = e.data;

  if (msg.type === 'solve') {
    try {
      solve(msg);
    } catch (err) {
      self.postMessage({ type: 'error', message: err.message });
    }
  }
};

function solve(data) {
  const { vertices, indices, wind, groundEffect, groundHeight, tierTarget } = data;
  const { speed, yaw, density } = wind;

  const inv4pi = 1 / (4 * Math.PI);

  // Wind vector
  const yawRad = yaw * Math.PI / 180;
  const vx = -speed * Math.cos(yawRad);
  const vy = 0;
  const vz = speed * Math.sin(yawRad);
  const vInfMag = speed;

  // Step 1: Build panels
  self.postMessage({ type: 'progress', phase: 'Building panels...', progress: 0 });
  const panelData = buildPanelsInline(vertices, indices, groundEffect, groundHeight);
  const { centroids, normals, areas, controlPoints, nPanels } = panelData;

  self.postMessage({ type: 'progress', phase: 'Panels built', progress: 0.1 });

  // Step 2: Build influence matrix
  const A = buildInfluenceMatrixInline(centroids, normals, areas, controlPoints, nPanels);

  self.postMessage({ type: 'progress', phase: 'LU factorization...', progress: 0.2 });

  // Step 3: LU factorize
  const lu = luFactorizeInline(A, nPanels);

  self.postMessage({ type: 'progress', phase: 'Solving...', progress: 0.4 });

  // Step 4: Build RHS and solve
  const b = buildRHSInline(normals, nPanels, vx, vy, vz);
  const sources = luSolveInline(lu.LU, lu.piv, b, nPanels);

  self.postMessage({ type: 'progress', phase: 'Computing pressures...', progress: 0.5 });

  // Step 5: Compute Cp
  const vt = computePanelVelocitiesInline(centroids, normals, areas, sources, nPanels, vx, vy, vz);
  const cp = computeCpInline(vt, nPanels, vInfMag);

  // Step 6: Integrate forces
  let sRef = 0;
  for (let i = 0; i < nPanels; i++) sRef += areas[i];
  sRef = Math.max(sRef, 0.01);

  const forces = integrateForcesInline(cp, normals, areas, nPanels, vx, vy, vz, vInfMag, sRef);

  self.postMessage({ type: 'progress', phase: 'Building velocity grid...', progress: 0.6 });

  // Step 7: Build velocity grid
  const gridResult = buildVelocityGridInline(centroids, normals, areas, sources, nPanels, vx, vy, vz, vertices, (iz, nz) => {
    self.postMessage({ type: 'progress', phase: `Grid slice ${iz + 1}/${nz}`, progress: 0.6 + 0.35 * (iz / nz) });
  });

  self.postMessage({ type: 'progress', phase: 'Done', progress: 1.0 });

  // Send full result
  self.postMessage({
    type: 'result',
    nPanels,
    sources: Array.from(sources),
    cp: Array.from(cp),
    forces,
    sRef,
    centroids: Array.from(centroids),
    normals: Array.from(normals),
    areas: Array.from(areas),
    grid: Array.from(gridResult.grid),
    bounds: gridResult.bounds,
    nx: gridResult.nx,
    ny: gridResult.ny,
    nz: gridResult.nz,
    sx: gridResult.sx,
    sy: gridResult.sy,
    sz: gridResult.sz
  });
}

// ========== Inline implementations (duplicated from modules for worker context) ==========

function buildPanelsInline(vertices, indices, groundEffect, groundHeight) {
  const nTri = indices.length / 3;
  let totalPanels = groundEffect ? nTri * 2 : nTri;
  const centroids = new Float64Array(totalPanels * 3);
  const normals = new Float64Array(totalPanels * 3);
  const areas = new Float64Array(totalPanels);
  const controlPoints = new Float64Array(totalPanels * 3);

  for (let i = 0; i < nTri; i++) {
    const i0 = indices[i * 3] * 3, i1 = indices[i * 3 + 1] * 3, i2 = indices[i * 3 + 2] * 3;
    const ax = vertices[i0], ay = vertices[i0 + 1], az = vertices[i0 + 2];
    const bx = vertices[i1], by = vertices[i1 + 1], bz = vertices[i1 + 2];
    const cx = vertices[i2], cy = vertices[i2 + 1], cz = vertices[i2 + 2];
    centroids[i * 3] = (ax + bx + cx) / 3;
    centroids[i * 3 + 1] = (ay + by + cy) / 3;
    centroids[i * 3 + 2] = (az + bz + cz) / 3;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx2 = cx - ax, vy2 = cy - ay, vz2 = cz - az;
    let nx = uy * vz2 - uz * vy2, ny = uz * vx2 - ux * vz2, nz = ux * vy2 - uy * vx2;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 1e-12) { nx /= len; ny /= len; nz /= len; }
    normals[i * 3] = nx; normals[i * 3 + 1] = ny; normals[i * 3 + 2] = nz;
    areas[i] = 0.5 * len;
    controlPoints[i * 3] = centroids[i * 3] + 1e-4 * nx;
    controlPoints[i * 3 + 1] = centroids[i * 3 + 1] + 1e-4 * ny;
    controlPoints[i * 3 + 2] = centroids[i * 3 + 2] + 1e-4 * nz;
  }

  if (groundEffect) {
    for (let i = 0; i < nTri; i++) {
      const j = i + nTri;
      centroids[j * 3] = centroids[i * 3];
      centroids[j * 3 + 1] = -centroids[i * 3 + 1] + 2 * groundHeight;
      centroids[j * 3 + 2] = centroids[i * 3 + 2];
      normals[j * 3] = normals[i * 3];
      normals[j * 3 + 1] = -normals[i * 3 + 1];
      normals[j * 3 + 2] = normals[i * 3 + 2];
      areas[j] = areas[i];
      controlPoints[j * 3] = centroids[j * 3] + 1e-4 * normals[j * 3];
      controlPoints[j * 3 + 1] = centroids[j * 3 + 1] + 1e-4 * normals[j * 3 + 1];
      controlPoints[j * 3 + 2] = centroids[j * 3 + 2] + 1e-4 * normals[j * 3 + 2];
    }
  }
  return { centroids, normals, areas, controlPoints, nPanels: totalPanels };
}

function buildInfluenceMatrixInline(centroids, normals, areas, controlPoints, nPanels) {
  const A = new Float64Array(nPanels * nPanels);
  const inv4pi = 1 / (4 * Math.PI);
  for (let i = 0; i < nPanels; i++) {
    const cpx = controlPoints[i * 3], cpy = controlPoints[i * 3 + 1], cpz = controlPoints[i * 3 + 2];
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    for (let j = 0; j < nPanels; j++) {
      const cjx = centroids[j * 3], cjy = centroids[j * 3 + 1], cjz = centroids[j * 3 + 2];
      const rx = cjx - cpx, ry = cjy - cpy, rz = cjz - cpz;
      if (i === j) { A[i * nPanels + i] = -0.5; continue; }
      const r2 = rx * rx + ry * ry + rz * rz;
      const r = Math.sqrt(r2);
      const dot = rx * nx + ry * ny + rz * nz;
      A[i * nPanels + j] = inv4pi * dot * areas[j] / (r2 * r);
    }
  }
  return A;
}

function luFactorizeInline(A, n) {
  const LU = new Float64Array(A);
  const piv = new Int32Array(n);
  for (let i = 0; i < n; i++) piv[i] = i;
  for (let k = 0; k < n; k++) {
    let maxVal = Math.abs(LU[k * n + k]), maxRow = k;
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(LU[i * n + k]);
      if (v > maxVal) { maxVal = v; maxRow = i; }
    }
    if (maxRow !== k) {
      for (let j = 0; j < n; j++) {
        const tmp = LU[k * n + j]; LU[k * n + j] = LU[maxRow * n + j]; LU[maxRow * n + j] = tmp;
      }
      piv[k] = maxRow;
    }
    const pivot = LU[k * n + k];
    if (Math.abs(pivot) < 1e-14) continue;
    for (let i = k + 1; i < n; i++) {
      const f = LU[i * n + k] / pivot;
      LU[i * n + k] = f;
      for (let j = k + 1; j < n; j++) LU[i * n + j] -= f * LU[k * n + j];
    }
  }
  return { LU, piv };
}

function luSolveInline(LU, piv, b, n) {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = b[piv[i]];
    for (let j = 0; j < i; j++) x[i] -= LU[i * n + j] * x[j];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) x[i] -= LU[i * n + j] * x[j];
    x[i] /= LU[i * n + i];
  }
  return x;
}

function buildRHSInline(normals, nPanels, vx, vy, vz) {
  const b = new Float64Array(nPanels);
  for (let i = 0; i < nPanels; i++)
    b[i] = -(vx * normals[i * 3] + vy * normals[i * 3 + 1] + vz * normals[i * 3 + 2]);
  return b;
}

function computePanelVelocitiesInline(centroids, normals, areas, sources, nPanels, vx, vy, vz) {
  const vt = new Float64Array(nPanels);
  const inv4pi = 1 / (4 * Math.PI);
  for (let i = 0; i < nPanels; i++) {
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    let tx, ty, tz;
    if (Math.abs(nx) < 0.9) { tx = 0; ty = nz; tz = -ny; }
    else { tx = -nz; ty = 0; tz = nx; }
    const tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (tl > 1e-12) { tx /= tl; ty /= tl; tz /= tl; }
    let vTotal = vx * tx + vy * ty + vz * tz;
    const cpx = centroids[i * 3], cpy = centroids[i * 3 + 1], cpz = centroids[i * 3 + 2];
    for (let j = 0; j < nPanels; j++) {
      if (i === j) continue;
      const cjx = centroids[j * 3], cjy = centroids[j * 3 + 1], cjz = centroids[j * 3 + 2];
      const rx = cpx - cjx, ry = cpy - cjy, rz = cpz - cjz;
      const r2 = rx * rx + ry * ry + rz * rz;
      const dotT = rx * tx + ry * ty + rz * tz;
      vTotal += inv4pi * sources[j] * areas[j] * dotT / (r2 * Math.sqrt(r2));
    }
    vt[i] = vTotal;
  }
  return vt;
}

function computeCpInline(vt, nPanels, vInfMag) {
  const cp = new Float64Array(nPanels);
  const vInf2 = vInfMag * vInfMag;
  for (let i = 0; i < nPanels; i++) cp[i] = 1 - (vt[i] * vt[i]) / vInf2;
  return cp;
}

function integrateForcesInline(cp, normals, areas, nPanels, vx, vy, vz, vInfMag, sRef) {
  const q = 0.5 * vInfMag * vInfMag;
  let fx = 0, fy = 0;
  const ux = vx / vInfMag, uy = vy / vInfMag;
  for (let i = 0; i < nPanels; i++) {
    const force = -cp[i] * q * areas[i];
    fx += force * normals[i * 3];
    fy += force * normals[i * 3 + 1];
  }
  return { drag: (fx * ux + fy * uy) / (q * sRef), lift: fy / (q * sRef) };
}

function buildVelocityGridInline(centroids, normals, areas, sources, nPanels, vx, vy, vz, vertices, onSlice) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    minX = Math.min(minX, vertices[i]); maxX = Math.max(maxX, vertices[i]);
    minY = Math.min(minY, vertices[i + 1]); maxY = Math.max(maxY, vertices[i + 1]);
    minZ = Math.min(minZ, vertices[i + 2]); maxZ = Math.max(maxZ, vertices[i + 2]);
  }
  const pad = 1.5;
  const bounds = {
    minX: minX - (maxX - minX) * pad, maxX: maxX + (maxX - minX) * pad,
    minY: minY - (maxY - minY) * pad, maxY: maxY + (maxY - minY) * pad,
    minZ: minZ - (maxZ - minZ) * pad, maxZ: maxZ + (maxZ - minZ) * pad
  };
  const G = 64, totalCells = G * G * G;
  const grid = new Float64Array(totalCells * 3);
  const sx = (bounds.maxX - bounds.minX) / (G - 1);
  const sy = (bounds.maxY - bounds.minY) / (G - 1);
  const sz = (bounds.maxZ - bounds.minZ) / (G - 1);
  const inv4pi = 1 / (4 * Math.PI);

  for (let iz = 0; iz < G; iz++) {
    for (let iy = 0; iy < G; iy++) {
      for (let ix = 0; ix < G; ix++) {
        const px = bounds.minX + ix * sx;
        const py = bounds.minY + iy * sy;
        const pz = bounds.minZ + iz * sz;
        let u = vx, v = vy, w = vz;
        for (let j = 0; j < nPanels; j++) {
          const cjx = centroids[j * 3], cjy = centroids[j * 3 + 1], cjz = centroids[j * 3 + 2];
          const rx = px - cjx, ry = py - cjy, rz = pz - cjz;
          const r2 = rx * rx + ry * ry + rz * rz;
          if (r2 < 1e-10) continue;
          const coeff = inv4pi * sources[j] * areas[j] / (r2 * Math.sqrt(r2));
          u += coeff * rx; v += coeff * ry; w += coeff * rz;
        }
        const idx = (iz * G * G + iy * G + ix) * 3;
        grid[idx] = u; grid[idx + 1] = v; grid[idx + 2] = w;
      }
    }
    if (onSlice) onSlice(iz, G);
  }
  return { grid, bounds, nx: G, ny: G, nz: G, sx, sy, sz };
}
