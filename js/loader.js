
/* Author: Parth Mishra */


export function parseSTL(buffer) {
  const bytes = new Uint8Array(buffer);

  // Binary STL: 80 header + 4 count + N*50 bytes. Many binary files start with "solid" in the header,
  // so don't trust the header alone — verify against file size.
  if (buffer.byteLength >= 84) {
    const view = new DataView(buffer);
    const nTri = view.getUint32(80, true);
    if (nTri > 0 && Math.abs(buffer.byteLength - (84 + nTri * 50)) <= 1) {
      return parseBinarySTL(buffer);
    }
  }

  // Otherwise try ASCII, fall back to binary if it yields nothing
  const ascii = parseAsciiSTL(buffer);
  if (ascii.numTriangles > 0) return ascii;
  return parseBinarySTL(buffer);
}

function parseBinarySTL(buffer) {
  const view = new DataView(buffer);
  const numTriangles = view.getUint32(80, true);
  const vertices = new Float64Array(numTriangles * 9);
  let offset = 84;
  for (let i = 0; i < numTriangles; i++) {
    offset += 12; // skip normal
    for (let j = 0; j < 9; j++) {
      vertices[i * 9 + j] = view.getFloat32(offset, true);
      offset += 4;
    }
    offset += 2; // skip attribute
  }
  const indices = new Uint32Array(numTriangles * 3);
  for (let i = 0; i < numTriangles * 3; i++) indices[i] = i;
  return { vertices, indices, numTriangles };
}

function parseAsciiSTL(buffer) {
  const text = new TextDecoder().decode(buffer);
  const verts = [];
  const tris = [];
  const lines = text.split('\n');
  let i = 0;
  let triIndex = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.startsWith('vertex')) {
      const parts = line.split(/\s+/);
      verts.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
    }
    if (line === 'endloop') {
      if (verts.length - triIndex * 9 === 9) {
        tris.push(triIndex * 3, triIndex * 3 + 1, triIndex * 3 + 2);
        triIndex++;
      }
    }
    i++;
  }
  const vertices = new Float64Array(verts);
  const indices = new Uint32Array(tris);
  return { vertices, indices, numTriangles: triIndex };
}

export function parseOBJ(text) {
  const lines = text.split('\n');
  const positions = [];
  const faceIndices = [];
  const vertArray = [];
  const idxArray = [];
  let vertCount = 0;

  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'v') {
      positions.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
    } else if (parts[0] === 'f') {
      const face = [];
      for (let i = 1; i < parts.length; i++) {
        const vi = parseInt(parts[i].split('/')[0]) - 1;
        face.push(vi);
      }
      // Triangulate: fan from first vertex
      for (let i = 1; i < face.length - 1; i++) {
        const ia = face[0], ib = face[i], ic = face[i + 1];
        // Check if we already have this vertex combo
        vertArray.push(
          positions[ia * 3], positions[ia * 3 + 1], positions[ia * 3 + 2],
          positions[ib * 3], positions[ib * 3 + 1], positions[ib * 3 + 2],
          positions[ic * 3], positions[ic * 3 + 1], positions[ic * 3 + 2]
        );
        idxArray.push(vertCount, vertCount + 1, vertCount + 2);
        vertCount += 3;
      }
    }
  }

  return {
    vertices: new Float64Array(vertArray),
    indices: new Uint32Array(idxArray),
    numTriangles: idxArray.length / 3
  };
}

export function loadMeshFile(file) {
  const isObj = file.name.toLowerCase().endsWith('.obj');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(isObj ? parseOBJ(reader.result) : parseSTL(reader.result));
      } catch (e) { reject(e); }
    };
    reader.onerror = reject;
    if (isObj) reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  });
}
