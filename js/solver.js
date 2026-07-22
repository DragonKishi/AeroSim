// 3D Source Panel Method solver
/* Author: Parth Mishra */

// Build N×N influence matrix: A[i][j] = influence of panel j on control point i
// For source panels: doublet-free source panel method
// A[i][j] = (1/4π) * (dot(r_ij, n_i)) / |r_ij|³ * area_j
// Self-influence: A[i][i] = -0.5 (from limit of panel on itself)
export function buildInfluenceMatrix(centroids, normals, areas, controlPoints, nPanels) {
  const A = new Float64Array(nPanels * nPanels);
  const inv4pi = 1 / (4 * Math.PI);

  for (let i = 0; i < nPanels; i++) {
    const cix = centroids[i * 3], ciy = centroids[i * 3 + 1], ciz = centroids[i * 3 + 2];
    const cpx = controlPoints[i * 3], cpy = controlPoints[i * 3 + 1], cpz = controlPoints[i * 3 + 2];
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];

    for (let j = 0; j < nPanels; j++) {
      const cjx = centroids[j * 3], cjy = centroids[j * 3 + 1], cjz = centroids[j * 3 + 2];
      // Use control point of i, centroid of j
      const rx = cjx - cpx, ry = cjy - cpy, rz = cjz - cpz;
      const r2 = rx * rx + ry * ry + rz * rz;

      if (i === j) {
        A[i * nPanels + i] = -0.5;
      } else {
        const r = Math.sqrt(r2);
        const r3 = r2 * r;
        const dot = rx * nx + ry * ny + rz * nz;
        A[i * nPanels + j] = inv4pi * dot * areas[j] / r3;
      }
    }
  }

  return A;
}

// LU factorization with partial pivoting (Doolittle)
export function luFactorize(A, n) {
  const LU = new Float64Array(A);
  const piv = new Int32Array(n);

  for (let i = 0; i < n; i++) piv[i] = i;

  for (let k = 0; k < n; k++) {
    // Find pivot
    let maxVal = Math.abs(LU[k * n + k]);
    let maxRow = k;
    for (let i = k + 1; i < n; i++) {
      const val = Math.abs(LU[i * n + k]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = i;
      }
    }

    // Swap rows
    if (maxRow !== k) {
      for (let j = 0; j < n; j++) {
        const tmp = LU[k * n + j];
        LU[k * n + j] = LU[maxRow * n + j];
        LU[maxRow * n + j] = tmp;
      }
      piv[k] = maxRow;
    }

    // Eliminate
    const pivot = LU[k * n + k];
    if (Math.abs(pivot) < 1e-14) continue;

    for (let i = k + 1; i < n; i++) {
      const factor = LU[i * n + k] / pivot;
      LU[i * n + k] = factor;
      for (let j = k + 1; j < n; j++) {
        LU[i * n + j] -= factor * LU[k * n + j];
      }
    }
  }

  return { LU, piv };
}

// Solve Ax = b given LU factorization
export function luSolve(LU, piv, b, n) {
  const x = new Float64Array(n);

  // Forward substitution with row swaps
  for (let i = 0; i < n; i++) {
    x[i] = b[piv[i]];
    for (let j = 0; j < i; j++) {
      x[i] -= LU[i * n + j] * x[j];
    }
  }

  // Back substitution
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) {
      x[i] -= LU[i * n + j] * x[j];
    }
    x[i] /= LU[i * n + i];
  }

  return x;
}

// Build RHS: boundary condition V·n = 0 on body surface
// For source panels: b[i] = -V_inf · n_i
export function buildRHS(normals, nPanels, vx, vy, vz) {
  const b = new Float64Array(nPanels);
  for (let i = 0; i < nPanels; i++) {
    b[i] = -(vx * normals[i * 3] + vy * normals[i * 3 + 1] + vz * normals[i * 3 + 2]);
  }
  return b;
}

// Compute tangential velocity at each panel for Cp calculation
// V_tang[i] = V_inf_tang + sum_j( source_j * G_ij )
// where G_ij is the tangential influence (derivative of potential along tangent)
export function computePanelVelocities(centroids, normals, areas, sourceStrengths, nPanels, vx, vy, vz) {
  const vt = new Float64Array(nPanels);
  const inv4pi = 1 / (4 * Math.PI);

  for (let i = 0; i < nPanels; i++) {
    const cpx = centroids[i * 3], cpy = centroids[i * 3 + 1], cpz = centroids[i * 3 + 2];
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];

    // Compute tangent direction (arbitrary perpendicular to normal)
    let tx, ty, tz;
    if (Math.abs(nx) < 0.9) {
      // Cross with x-axis
      tx = 0; ty = nz; tz = -ny;
    } else {
      // Cross with y-axis
      tx = -nz; ty = 0; tz = nx;
    }
    const tlen = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (tlen > 1e-12) { tx /= tlen; ty /= tlen; tz /= tlen; }

    // Tangential component of freestream
    let vTotal = vx * tx + vy * ty + vz * tz;

    // Add panel source contributions
    for (let j = 0; j < nPanels; j++) {
      if (i === j) continue;
      const cjx = centroids[j * 3], cjy = centroids[j * 3 + 1], cjz = centroids[j * 3 + 2];
      const rx = cpx - cjx, ry = cpy - cjy, rz = cpz - cjz;
      const r2 = rx * rx + ry * ry + rz * rz;
      const r3 = r2 * Math.sqrt(r2);

      // Source contribution to tangential velocity at panel i from panel j
      // This is the dot product of tangent with the velocity from source j
      const dotT = rx * tx + ry * ty + rz * tz;
      vTotal += inv4pi * sourceStrengths[j] * areas[j] * dotT / r3;
    }

    vt[i] = vTotal;
  }

  return vt;
}

// Compute Cp from tangential velocity
// Cp = 1 - (V_t / V_inf)²
export function computeCp(vt, nPanels, vInfMag) {
  const cp = new Float64Array(nPanels);
  const vInf2 = vInfMag * vInfMag;
  for (let i = 0; i < nPanels; i++) {
    cp[i] = 1 - (vt[i] * vt[i]) / vInf2;
  }
  return cp;
}

// Integrate forces from Cp
// Cd = -sum(Cp * nx * area) / (0.5 * V_inf² * S_ref)
// Cl = -sum(Cp * ny * area) / (0.5 * V_inf² * S_ref)
// Using freestream-aligned coordinate system
export function integrateForces(cp, normals, areas, nPanels, vx, vy, vz, vInfMag, sRef) {
  const q = 0.5 * vInfMag * vInfMag;
  let fx = 0, fy = 0, fz = 0;

  // Normalize freestream direction
  const ux = vx / vInfMag, uy = vy / vInfMag, uz = vz / vInfMag;

  for (let i = 0; i < nPanels; i++) {
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    // Force on panel = -Cp * q * area * normal
    const force = -cp[i] * q * areas[i];
    fx += force * nx;
    fy += force * ny;
    fz += force * nz;
  }

  // Drag = component along freestream, Lift = component perpendicular (upward)
  const drag = (fx * ux + fy * uy + fz * uz) / (q * sRef);
  // Lift = component in y-direction (perpendicular to freestream in xz plane, assuming y-up)
  const lift = fy / (q * sRef);

  return { drag, lift, fx, fy, fz };
}
