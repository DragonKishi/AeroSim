// 64³ velocity grid precomputation
/* Author: Parth Mishra */

const GRID_SIZE = 64;

export function getGridSize() { return GRID_SIZE; }

// Compute bounding box from mesh vertices
function computeBounds(vertices, padding) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i < vertices.length; i += 3) {
    minX = Math.min(minX, vertices[i]);
    maxX = Math.max(maxX, vertices[i]);
    minY = Math.min(minY, vertices[i + 1]);
    maxY = Math.max(maxY, vertices[i + 1]);
    minZ = Math.min(minZ, vertices[i + 2]);
    maxZ = Math.max(maxZ, vertices[i + 2]);
  }

  const dx = (maxX - minX) * padding;
  const dy = (maxY - minY) * padding;
  const dz = (maxZ - minZ) * padding;

  return {
    minX: minX - dx, maxX: maxX + dx,
    minY: minY - dy, maxY: maxY + dy,
    minZ: minZ - dz, maxZ: maxZ + dz
  };
}

// Evaluate velocity field at a single point from panel sources
function evaluateVelocity(px, py, pz, centroids, normals, areas, sources, nPanels, vx, vy, vz) {
  let u = vx, v = vy, w = vz;
  const inv4pi = 1 / (4 * Math.PI);

  for (let j = 0; j < nPanels; j++) {
    const cjx = centroids[j * 3], cjy = centroids[j * 3 + 1], cjz = centroids[j * 3 + 2];
    const rx = px - cjx, ry = py - cjy, rz = pz - cjz;
    const r2 = rx * rx + ry * ry + rz * rz;

    if (r2 < 1e-10) continue;

    const r3 = r2 * Math.sqrt(r2);
    const coeff = inv4pi * sources[j] * areas[j] / r3;
    u += coeff * rx;
    v += coeff * ry;
    w += coeff * rz;
  }

  return [u, v, w];
}

// Build the velocity grid. Returns Float64Array of size GRID_SIZE³ × 3
export function buildVelocityGrid(centroids, normals, areas, sources, nPanels, vx, vy, vz, vertices, onSlice) {
  const bounds = computeBounds(vertices, 1.5);
  const nx = GRID_SIZE, ny = GRID_SIZE, nz = GRID_SIZE;
  const totalCells = nx * ny * nz;
  const grid = new Float64Array(totalCells * 3);

  const sx = (bounds.maxX - bounds.minX) / (nx - 1);
  const sy = (bounds.maxY - bounds.minY) / (ny - 1);
  const sz = (bounds.maxZ - bounds.minZ) / (nz - 1);

  // Stream each z-slice for progressive display
  for (let iz = 0; iz < nz; iz++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const px = bounds.minX + ix * sx;
        const py = bounds.minY + iy * sy;
        const pz = bounds.minZ + iz * sz;
        const idx = (iz * ny * nx + iy * nx + ix) * 3;
        const [u, v, w] = evaluateVelocity(px, py, pz, centroids, normals, areas, sources, nPanels, vx, vy, vz);
        grid[idx] = u;
        grid[idx + 1] = v;
        grid[idx + 2] = w;
      }
    }
    if (onSlice) onSlice(iz, nz);
  }

  return { grid, bounds, nx, ny, nz, sx, sy, sz };
}

// Trilinear interpolation at world position
export function sampleVelocity(gridData, px, py, pz) {
  const { grid, bounds, nx, ny, nz, sx, sy, sz } = gridData;

  // Map world coords to grid indices
  let fx = (px - bounds.minX) / (bounds.maxX - bounds.minX) * (nx - 1);
  let fy = (py - bounds.minY) / (bounds.maxY - bounds.minY) * (ny - 1);
  let fz = (pz - bounds.minZ) / (bounds.maxZ - bounds.minZ) * (nz - 1);

  // Clamp
  fx = Math.max(0, Math.min(nx - 1.001, fx));
  fy = Math.max(0, Math.min(ny - 1.001, fy));
  fz = Math.max(0, Math.min(nz - 1.001, fz));

  const ix0 = Math.floor(fx), iy0 = Math.floor(fy), iz0 = Math.floor(fz);
  const ix1 = ix0 + 1, iy1 = iy0 + 1, iz1 = iz0 + 1;
  const tx = fx - ix0, ty = fy - iy0, tz = fz - iz0;
  const tx1 = 1 - tx, ty1 = 1 - ty, tz1 = 1 - tz;

  const w000 = tx1 * ty1 * tz1;
  const w100 = tx * ty1 * tz1;
  const w010 = tx1 * ty * tz1;
  const w110 = tx * ty * tz1;
  const w001 = tx1 * ty1 * tz;
  const w101 = tx * ty1 * tz;
  const w011 = tx1 * ty * tz;
  const w111 = tx * ty * tz;

  function sampleAt(ix, iy, iz) {
    return (iz * ny * nx + iy * nx + ix) * 3;
  }

  const p000 = sampleAt(ix0, iy0, iz0);
  const p100 = sampleAt(ix1, iy0, iz0);
  const p010 = sampleAt(ix0, iy1, iz0);
  const p110 = sampleAt(ix1, iy1, iz0);
  const p001 = sampleAt(ix0, iy0, iz1);
  const p101 = sampleAt(ix1, iy0, iz1);
  const p011 = sampleAt(ix0, iy1, iz1);
  const p111 = sampleAt(ix1, iy1, iz1);

  return [
    w000 * grid[p000] + w100 * grid[p100] + w010 * grid[p010] + w110 * grid[p110] +
    w001 * grid[p001] + w101 * grid[p101] + w011 * grid[p011] + w111 * grid[p111],

    w000 * grid[p000 + 1] + w100 * grid[p100 + 1] + w010 * grid[p010 + 1] + w110 * grid[p110 + 1] +
    w001 * grid[p001 + 1] + w101 * grid[p101 + 1] + w011 * grid[p011 + 1] + w111 * grid[p111 + 1],

    w000 * grid[p000 + 2] + w100 * grid[p100 + 2] + w010 * grid[p010 + 2] + w110 * grid[p110 + 2] +
    w001 * grid[p001 + 2] + w101 * grid[p101 + 2] + w011 * grid[p011 + 2] + w111 * grid[p111 + 2]
  ];
}

// Generate streamline seed points distributed in front of the object
export function generateSeedPoints(vertices, count) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i < vertices.length; i += 3) {
    minX = Math.min(minX, vertices[i]);
    maxX = Math.max(maxX, vertices[i]);
    minY = Math.min(minY, vertices[i + 1]);
    maxY = Math.max(maxY, vertices[i + 1]);
    minZ = Math.min(minZ, vertices[i + 2]);
    maxZ = Math.max(maxZ, vertices[i + 2]);
  }

  const seeds = [];
  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;

  // Seeds distributed in a plane upstream and around the object
  const rows = Math.ceil(Math.sqrt(count));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / rows);
    const col = i % rows;
    const x = maxX + dx * 0.5; // upstream (wind enters from +X side)
    const y = minY + dy * (col / (rows - 1 || 1));
    const z = minZ + dz * (row / (rows - 1 || 1));
    seeds.push([x, y, z]);
  }

  return seeds;
}

// Trace a streamline through the velocity grid using RK4
export function traceStreamline(gridData, startX, startY, startZ, steps, stepSize) {
  const points = [[startX, startY, startZ]];
  let px = startX, py = startY, pz = startZ;

  for (let i = 0; i < steps; i++) {
    const [u1, v1, w1] = sampleVelocity(gridData, px, py, pz);
    const mag = Math.sqrt(u1 * u1 + v1 * v1 + w1 * w1);
    if (mag < 1e-8) break;

    const h = stepSize / Math.max(mag, 1);

    const k1x = u1, k1y = v1, k1z = w1;
    const [u2, v2, w2] = sampleVelocity(gridData, px + h * 0.5 * k1x, py + h * 0.5 * k1y, pz + h * 0.5 * k1z);
    const [u3, v3, w3] = sampleVelocity(gridData, px + h * 0.5 * u2, py + h * 0.5 * v2, pz + h * 0.5 * w2);
    const [u4, v4, w4] = sampleVelocity(gridData, px + h * u3, py + h * v3, pz + h * w3);

    px += h / 6 * (k1x + 2 * u2 + 2 * u3 + u4);
    py += h / 6 * (k1y + 2 * v2 + 2 * v3 + v4);
    pz += h / 6 * (k1z + 2 * w2 + 2 * w3 + w4);

    points.push([px, py, pz]);
  }

  return points;
}
