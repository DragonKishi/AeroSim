/* Author: Parth Mishra */
let simplifier = null;
let ready = false;

export async function initMeshoptimizer() {
  if (ready) return;
  const urls = [
    'https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_simplifier.js',
    'https://cdn.jsdelivr.net/npm/meshoptimizer@0.20.0/meshopt_simplifier.js',
    'https://unpkg.com/meshoptimizer@0.22.0/meshopt_simplifier.js'
  ];

  for (const url of urls) {
    try {
      const script = document.createElement('script');
      script.src = url;
      document.head.appendChild(script);
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
      });
      simplifier = window.MeshoptSimplifier;
      if (simplifier) {
        if (simplifier.ready) await simplifier.ready;
        ready = true;
        console.log('[meshprep] Loaded from', url);
        return;
      }
    } catch (e) { /* try next URL */ }
  }
  throw new Error('meshoptimizer WASM failed to load from any CDN');
}

export function decimateMesh(vertices, indices, targetTriangles) {
  if (!ready || !simplifier) throw new Error('meshoptimizer not initialized');

  const targetCount = targetTriangles * 3;

  // Weld duplicate vertices — meshoptimizer requires shared vertices to avoid WASM OOB
  const nTri = indices.length / 3;
  const vertMap = new Map();
  const weldedVerts = [];
  const weldedIdx = new Uint32Array(indices.length);
  let nextIdx = 0;

  for (let i = 0; i < nTri; i++) {
    for (let j = 0; j < 3; j++) {
      const vi = indices[i * 3 + j];
      const x = vertices[vi * 3], y = vertices[vi * 3 + 1], z = vertices[vi * 3 + 2];
      // Quantize to float32 precision for matching (meshoptimizer uses float32)
      const key = Math.fround(x) + ',' + Math.fround(y) + ',' + Math.fround(z);
      if (vertMap.has(key)) {
        weldedIdx[i * 3 + j] = vertMap.get(key);
      } else {
        vertMap.set(key, nextIdx);
        weldedVerts.push(x, y, z);
        weldedIdx[i * 3 + j] = nextIdx;
        nextIdx++;
      }
    }
  }

  console.log('[meshprep] Welded:', vertices.length / 3, '→', nextIdx, 'unique verts');

  const weldedF64 = new Float64Array(weldedVerts);
  const weldedF32 = new Float32Array(weldedF64);
  const result = simplifier.simplify(weldedIdx, weldedF32, 12, targetCount, 0.5);

  // Remap simplified indices back to Float64Array vertices
  const usedVerts = new Set(result);
  const remap = new Map();
  const newVerts = [];
  let idx = 0;
  for (const oldIdx of usedVerts) {
    remap.set(oldIdx, idx);
    newVerts.push(weldedVerts[oldIdx * 3], weldedVerts[oldIdx * 3 + 1], weldedVerts[oldIdx * 3 + 2]);
    idx++;
  }

  const newIndices = new Uint32Array(result.length);
  for (let i = 0; i < result.length; i++) {
    newIndices[i] = remap.get(result[i]);
  }

  return {
    vertices: new Float64Array(newVerts),
    indices: newIndices,
    numTriangles: result.length / 3
  };
}

// ponytail: pure JS fallback — uniform subsample, no allocations beyond output
export function fallbackDecimate(vertices, indices, targetTriangles) {
  const nTri = indices.length / 3;
  if (nTri <= targetTriangles) {
    return { vertices, indices, numTriangles: nTri };
  }

  // Uniform subsample: take every Nth triangle, keeps shape broadly
  const step = Math.ceil(nTri / targetTriangles);
  const kept = [];
  const usedVerts = new Set();
  for (let i = 0; i < nTri; i += step) {
    kept.push(i);
    usedVerts.add(indices[i * 3]);
    usedVerts.add(indices[i * 3 + 1]);
    usedVerts.add(indices[i * 3 + 2]);
  }

  const vertMap = new Map();
  const newVerts = [];
  let idx = 0;
  for (const oldIdx of usedVerts) {
    vertMap.set(oldIdx, idx);
    newVerts.push(vertices[oldIdx * 3], vertices[oldIdx * 3 + 1], vertices[oldIdx * 3 + 2]);
    idx++;
  }

  const newIndices = new Uint32Array(kept.length * 3);
  for (let i = 0; i < kept.length; i++) {
    const ti = kept[i];
    newIndices[i * 3] = vertMap.get(indices[ti * 3]);
    newIndices[i * 3 + 1] = vertMap.get(indices[ti * 3 + 1]);
    newIndices[i * 3 + 2] = vertMap.get(indices[ti * 3 + 2]);
  }

  return { vertices: new Float64Array(newVerts), indices: newIndices, numTriangles: kept.length };
}

// Orient normals outward using signed volume test
export function orientNormals(vertices, indices) {
  const n = indices.length / 3;
  let signedVolume = 0;

  for (let i = 0; i < n; i++) {
    const i0 = indices[i * 3] * 3;
    const i1 = indices[i * 3 + 1] * 3;
    const i2 = indices[i * 3 + 2] * 3;
    // Signed volume of tetrahedron formed by triangle and origin
    signedVolume += (
      vertices[i0] * (vertices[i1 + 1] * vertices[i2 + 2] - vertices[i1 + 2] * vertices[i2 + 1]) -
      vertices[i0 + 1] * (vertices[i1] * vertices[i2 + 2] - vertices[i1 + 2] * vertices[i2]) +
      vertices[i0 + 2] * (vertices[i1] * vertices[i2 + 1] - vertices[i1 + 1] * vertices[i2])
    );
  }

  // If signed volume is negative, flip all triangles
  if (signedVolume < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }
}

// Normalize mesh to fit in a unit sphere centered at origin
export function normalizeMesh(vertices) {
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

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const sx = maxX - minX;
  const sy = maxY - minY;
  const sz = maxZ - minZ;
  const scale = 2 / Math.max(sx, sy, sz);

  for (let i = 0; i < vertices.length; i += 3) {
    vertices[i] = (vertices[i] - cx) * scale;
    vertices[i + 1] = (vertices[i + 1] - cy) * scale;
    vertices[i + 2] = (vertices[i + 2] - cz) * scale;
  }

  return scale; // Return scale factor for reference length = 1.0
}

export function checkWatertightness(indices) {
  const edgeCounts = new Map();
  const n = indices.length / 3;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      const a = indices[i * 3 + j];
      const b = indices[i * 3 + (j + 1) % 3];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
    }
  }

  let boundaryEdges = 0;
  for (const count of edgeCounts.values()) {
    if (count !== 2) boundaryEdges++;
  }

  return boundaryEdges;
}
