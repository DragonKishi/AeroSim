// Panel geometry computation + ground mirror image
/* Author: Parth Mishra */

export function buildPanels(vertices, indices, groundEffect, groundHeight) {
  const nTri = indices.length / 3;
  let totalPanels = nTri;

  // If ground effect, double the panel count with mirror images
  if (groundEffect) {
    totalPanels = nTri * 2;
  }

  // Preallocate flat arrays: centroid(3), normal(3), area, controlPoint(3) per panel
  const centroids = new Float64Array(totalPanels * 3);
  const normals = new Float64Array(totalPanels * 3);
  const areas = new Float64Array(totalPanels);
  const controlPoints = new Float64Array(totalPanels * 3);

  // Build real panels
  for (let i = 0; i < nTri; i++) {
    const i0 = indices[i * 3] * 3;
    const i1 = indices[i * 3 + 1] * 3;
    const i2 = indices[i * 3 + 2] * 3;

    const ax = vertices[i0], ay = vertices[i0 + 1], az = vertices[i0 + 2];
    const bx = vertices[i1], by = vertices[i1 + 1], bz = vertices[i1 + 2];
    const cx = vertices[i2], cy = vertices[i2 + 1], cz = vertices[i2 + 2];

    // Centroid
    const mx = (ax + bx + cx) / 3;
    const my = (ay + by + cy) / 3;
    const mz = (az + bz + cz) / 3;
    centroids[i * 3] = mx;
    centroids[i * 3 + 1] = my;
    centroids[i * 3 + 2] = mz;

    // Normal via cross product
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 1e-12) { nx /= len; ny /= len; nz /= len; }
    else { nx = 0; ny = 1; nz = 0; }
    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;

    // Area = 0.5 * |cross product|
    areas[i] = 0.5 * len;

    // Control point = centroid + small offset along normal
    const offset = 1e-4;
    controlPoints[i * 3] = mx + offset * nx;
    controlPoints[i * 3 + 1] = my + offset * ny;
    controlPoints[i * 3 + 2] = mz + offset * nz;
  }

  // Build mirror panels if ground effect
  if (groundEffect) {
    for (let i = 0; i < nTri; i++) {
      const j = i + nTri;
      const gx = centroids[i * 3];
      const gy = centroids[i * 3 + 1];
      const gz = centroids[i * 3 + 2];

      // Mirror across y=0 plane: y -> -y
      // The ground plane y position is offset by groundHeight
      // For image method: mirror across y=0, panel at y reflects to -y
      // Actually the ground effect mirror is relative to body position.
      // Convention: ground is at y=0, body is above.
      // Mirror: negate the y-coordinate of every vertex, then shift.
      // But since we normalize to origin, we mirror across the lowest y.
      // Simplification: mirror across y=0 for normalized meshes centered at origin.

      centroids[j * 3] = gx;
      centroids[j * 3 + 1] = -gy + 2 * groundHeight; // mirror + ground offset
      centroids[j * 3 + 2] = gz;

      normals[j * 3] = normals[i * 3];
      normals[j * 3 + 1] = -normals[i * 3 + 1]; // flip normal
      normals[j * 3 + 2] = normals[i * 3 + 2];

      areas[j] = areas[i];

      controlPoints[j * 3] = centroids[j * 3] + 1e-4 * normals[j * 3];
      controlPoints[j * 3 + 1] = centroids[j * 3 + 1] + 1e-4 * normals[j * 3 + 1];
      controlPoints[j * 3 + 2] = centroids[j * 3 + 2] + 1e-4 * normals[j * 3 + 2];
    }
  }

  return { centroids, normals, areas, controlPoints, nPanels: totalPanels };
}

// Compute characteristic length from mesh bounding box
export function characteristicLength(vertices) {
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

  return Math.max(maxX - minX, maxY - minY, maxZ - minZ);
}
