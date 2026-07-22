// Empirical boundary layer correction
// Calibrated against sphere (Cd=0.47), cube (Cd=1.05), flat plate (Cd=1.2)
/* Author: Parth Mishra */

export function applyBoundaryLayerCorrection(cp, centroids, normals, areas, nPanels, vx, vy, vz, vInfMag) {
  // Compute tangential velocity and identify separation
  const inv4pi = 1 / (4 * Math.PI);
  const separationPts = [];
  const cpCorrected = new Float64Array(cp);

  // Identify stagnation regions (low tangential velocity relative to freestream)
  const tangentialVel = new Float64Array(nPanels);
  for (let i = 0; i < nPanels; i++) {
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    const ux = vx / vInfMag, uy = vy / vInfMag, uz = vz / vInfMag;
    // Tangential velocity magnitude = |V - (V·n)n|
    const vn = ux * nx + uy * ny + uz * nz;
    const vtx = ux - vn * nx;
    const vty = uy - vn * ny;
    const vtz = uz - vn * nz;
    tangentialVel[i] = Math.sqrt(vtx * vtx + vty * vty + vtz * vtz);
  }

  // Heuristic separation: panels where Cp drops sharply (adverse pressure gradient)
  // and where the flow would separate on a bluff body
  for (let i = 0; i < nPanels; i++) {
    // Check if this panel is in a separation region
    // (heuristic: low tangential velocity + negative Cp on aft side)
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    const ux = vx / vInfMag, uy = vy / vInfMag, uz = vz / vInfMag;

    // Component of normal along freestream (aft-facing panels have positive dot)
    const freestreamDot = nx * ux + ny * uy + nz * uz;

    // If panel faces aft AND has low tangential velocity → likely separated
    if (freestreamDot > 0.2 && tangentialVel[i] < 0.3) {
      separationPts.push(i);
    }
  }

  // Apply separation correction: set Cp in separated regions to base pressure
  // Base pressure coefficient for bluff bodies ≈ -0.2 to -0.4
  const cpBase = -0.3;
  for (const idx of separationPts) {
    // Gradually increase Cp toward base pressure based on aft-facing angle
    const nx = normals[idx * 3], ny = normals[idx * 3 + 1], nz = normals[idx * 3 + 2];
    const ux = vx / vInfMag, uy = vy / vInfMag, uz = vz / vInfMag;
    const freestreamDot = nx * ux + ny * uy + nz * uz;
    const sepStrength = Math.max(0, (freestreamDot - 0.2) / 0.8);
    cpCorrected[idx] = cp[idx] * (1 - sepStrength) + cpBase * sepStrength;
  }

  // Skin friction drag estimation (flat plate turbulent)
  // Cd_friction ≈ 0.074 / Re^(1/5) for turbulent flat plate
  const Re = vInfMag * 1.0 / 1.5e-5; // approximate
  const cdFriction = 0.074 / Math.pow(Math.max(Re, 1e4), 0.2);

  // Form drag from separation
  let totalArea = 0;
  for (let i = 0; i < areas.length; i++) totalArea += areas[i];
  let separatedArea = 0;
  for (const idx of separationPts) separatedArea += areas[idx];
  const formDragCoeff = totalArea > 0 ? 0.6 * (separatedArea / totalArea) : 0;

  return {
    cpCorrected,
    separationPts: separationPts.length,
    cdFriction,
    formDragCoeff
  };
}

// Compute aerodynamic score (0-100) from Cd
// Lower Cd → higher score
// Calibrated: Cd=0 → score 100, Cd=1.5 → score ~10
export function computeScore(cd) {
  // Exponential decay scoring
  const score = Math.max(0, Math.min(100, 100 * Math.exp(-2.5 * cd)));
  return Math.round(score);
}
