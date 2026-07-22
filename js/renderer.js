/* Author: Parth Mishra */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getAtmosphere } from './atmospheres.js';

function _noise2d(x, y) {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function _fbm(x, y, octaves) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    v += a * _noise2d(x * f, y * f);
    f *= 2.0; a *= 0.5;
  }
  return v;
}

function _createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function createGrassTexture() {
  const c = _createCanvas(512, 512);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const d = img.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n1 = _fbm(x * 0.02, y * 0.02, 5);
      const n2 = _fbm(x * 0.08 + 100, y * 0.08 + 100, 3);
      const n3 = _noise2d(x * 0.5, y * 0.15);
      const i = (y * 512 + x) * 4;
      const baseG = 55 + n1 * 60;
      const variation = n2 * 30;
      const blade = n3 > 0.85 ? 30 : 0;
      d[i]     = Math.min(255, 25 + variation * 0.4);
      d[i + 1] = Math.min(255, baseG + variation + blade);
      d[i + 2] = Math.min(255, 15 + n1 * 15);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.15;
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const h = 2 + Math.random() * 6;
    const g = 70 + Math.random() * 80;
    ctx.strokeStyle = `rgb(20,${g},15)`;
    ctx.lineWidth = 0.5 + Math.random() * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 1.5, y - h);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMarsTexture() {
  const c = _createCanvas(512, 512);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const d = img.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n1 = _fbm(x * 0.015, y * 0.015, 6);
      const n2 = _fbm(x * 0.05 + 50, y * 0.05 + 50, 4);
      const n3 = _noise2d(x * 0.12, y * 0.12);
      const i = (y * 512 + x) * 4;
      const base = 120 + n1 * 50;
      const rock = n3 > 0.8 ? -40 : 0;
      d[i]     = Math.min(255, Math.max(0, base + n2 * 20 + rock));
      d[i + 1] = Math.min(255, Math.max(0, 45 + n1 * 25 + rock * 0.5));
      d[i + 2] = Math.min(255, Math.max(0, 30 + n1 * 15 + rock * 0.3));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 300; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 5;
    const s = 50 + Math.random() * 40;
    ctx.fillStyle = `rgba(${s},${s * 0.5},${s * 0.3},0.6)`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + Math.random()), Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 8 + Math.random() * 25;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(80,35,20,0.4)');
    grad.addColorStop(0.7, 'rgba(100,45,25,0.15)');
    grad.addColorStop(1, 'rgba(120,55,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createVenusTexture() {
  const c = _createCanvas(512, 512);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const d = img.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n1 = _fbm(x * 0.012, y * 0.012, 5);
      const n2 = _fbm(x * 0.04 + 200, y * 0.04 + 200, 3);
      const i = (y * 512 + x) * 4;
      d[i]     = Math.min(255, 140 + n1 * 50 + n2 * 30);
      d[i + 1] = Math.min(255, 85 + n1 * 35 + n2 * 15);
      d[i + 2] = Math.min(255, 40 + n1 * 20);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSnowTexture() {
  const c = _createCanvas(512, 512);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const d = img.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = _fbm(x * 0.02, y * 0.02, 4);
      const sparkle = _noise2d(x * 2, y * 2) > 0.97 ? 30 : 0;
      const i = (y * 512 + x) * 4;
      const v = 200 + n * 50 + sparkle;
      d[i]     = Math.min(255, v - 5);
      d[i + 1] = Math.min(255, v);
      d[i + 2] = Math.min(255, v + 10);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createStormTexture() {
  const c = _createCanvas(512, 512);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const d = img.data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = _fbm(x * 0.025, y * 0.025, 5);
      const wet = _noise2d(x * 0.1, y * 0.1) > 0.7 ? 15 : 0;
      const i = (y * 512 + x) * 4;
      const v = 40 + n * 35 + wet;
      d[i]     = v;
      d[i + 1] = v + 2;
      d[i + 2] = v + 5;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCloudTexture() {
  const c = _createCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 15 + Math.random() * 45;
    const alpha = 0.08 + Math.random() * 0.2;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(0.5, `rgba(240,245,255,${alpha * 0.5})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

const GROUND_TEXTURES = {
  earth_sealevel: createGrassTexture,
  earth_10km: createSnowTexture,
  earth_storm: createStormTexture,
  mars: createMarsTexture,
  venus: createVenusTexture
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.meshMesh = null;
    this.streamlineGroup = null;
    this.particlesGroup = null;
    this.groundMesh = null;
    this.windArrows = [];
    this.showStreamlines = true;
    this.showHeatmap = true;
    this.showPanels = false;
    this.animId = null;
    this.streamlines = [];
    this.time = 0;
    this.currentEnv = null;
    this._skyMesh = null;
    this._cloudGroup = null;
    this._init();
  }

  _init() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) console.warn('[renderer] Canvas has 0 dimensions');
    const fw = w || 800;
    const fh = h || 600;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);

    this.camera = new THREE.PerspectiveCamera(38, fw / fh, 0.01, 500);
    this.camera.position.set(3.5, 2, 4);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(fw, fh);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('WebGL context lost'); });
    this.canvas.addEventListener('webglcontextrestored', () => { console.log('WebGL context restored'); this._reinit(); });

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.1;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 12;
    this.controls.target.set(0, 0, 0);

    this.streamlineGroup = new THREE.Group();
    this.scene.add(this.streamlineGroup);
    this.particlesGroup = new THREE.Group();
    this.scene.add(this.particlesGroup);
    this._cloudGroup = new THREE.Group();
    this.scene.add(this._cloudGroup);

    this._initLights();

    window.addEventListener('resize', () => this._onResize());
    this._animate();
  }

  _reinit() {
    [this.ambientLight, this.sunLight, this.hemiLight, this.fillLight].forEach(l => {
      if (l) this.scene.remove(l);
    });
    this.meshMesh = null;
    this.groundMesh = null;
    this.groundEffectMesh = null;
    this._initLights();
    if (this.currentEnv) this.setEnvironment(this.currentEnv);
    this._onResize();
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight(0x8899aa, 0.7);
    this.scene.add(this.ambientLight);
    this.sunLight = new THREE.DirectionalLight(0xfff8e8, 1.2);
    this.sunLight.position.set(8, 12, 6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 0.1;
    this.sunLight.shadow.camera.far = 30;
    this.sunLight.shadow.camera.left = -5;
    this.sunLight.shadow.camera.right = 5;
    this.sunLight.shadow.camera.top = 5;
    this.sunLight.shadow.camera.bottom = -5;
    this.scene.add(this.sunLight);
    this.hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x3a5a2a, 0.4);
    this.scene.add(this.hemiLight);
    this.fillLight = new THREE.DirectionalLight(0x4466aa, 0.3);
    this.fillLight.position.set(-5, 3, -4);
    this.scene.add(this.fillLight);
  }

  setEnvironment(envKey) {
    const atm = getAtmosphere(envKey);
    const v = atm.visual;
    if (!v) return;
    this.currentEnv = envKey;

    this.scene.background = new THREE.Color(v.skyBottom);
    this.scene.fog = new THREE.FogExp2(v.fog, v.fogDensity);

    this.ambientLight.color.set(v.ambient);
    this.sunLight.color.set(v.sunColor);
    this.sunLight.intensity = v.sunIntensity;
    this.sunLight.position.set(...v.sunPos);
    this.hemiLight.color.set(v.skyBottom);
    this.hemiLight.groundColor.set(v.ground);

    this.renderer.toneMappingExposure = v.denseAtmosphere ? 0.7 : 1.0;

    this._rebuildGround(envKey);
    this._rebuildSkyDome(v.skyTop, v.skyBottom);
    this._buildClouds(envKey);

    if (v.starfield) {
      this._addStars(v.starDensity || 0.5);
    } else {
      this._removeStars();
    }
  }

  _rebuildGround(envKey) {
    if (this.groundMesh) {
      this.scene.remove(this.groundMesh);
      this.groundMesh.geometry.dispose();
      this.groundMesh.material.dispose();
    }

    const isCloud = envKey === 'earth_10km';
    const size = 20;
    const geo = new THREE.PlaneGeometry(size, size, 32, 32);

    if (!isCloud) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const h = _fbm(x * 0.15, y * 0.15, 4) * 0.2 + _noise2d(x * 0.4, y * 0.4) * 0.08;
        pos.setZ(i, h);
      }
      geo.computeVertexNormals();
    }

    const texFn = GROUND_TEXTURES[envKey] || GROUND_TEXTURES.earth_sealevel;
    const tex = texFn();
    tex.repeat.set(4, 4);

    const mat = new THREE.MeshPhongMaterial({
      map: tex,
      shininess: isCloud ? 5 : (envKey === 'earth_storm' ? 20 : 3),
      transparent: isCloud,
      opacity: isCloud ? 0.4 : 1.0,
      side: THREE.DoubleSide
    });

    this.groundMesh = new THREE.Mesh(geo, mat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -1.5;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
  }

  _buildClouds(envKey) {
    while (this._cloudGroup.children.length) {
      const c = this._cloudGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
      this._cloudGroup.remove(c);
    }
    if (envKey === 'mars' || envKey === 'venus') return;

    const cloudTex = createCloudTexture();
    const count = envKey === 'earth_10km' ? 5 : 3;
    const baseY = envKey === 'earth_10km' ? -0.5 : 2.5;

    for (let i = 0; i < count; i++) {
      const geo = new THREE.PlaneGeometry(14, 14);
      const mat = new THREE.MeshBasicMaterial({
        map: cloudTex, transparent: true,
        opacity: envKey === 'earth_10km' ? 0.35 : 0.2,
        depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.NormalBlending
      });
      const plane = new THREE.Mesh(geo, mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(
        (Math.random() - 0.5) * 4,
        baseY + i * 0.3,
        (Math.random() - 0.5) * 4
      );
      plane.userData.speed = 0.002 + Math.random() * 0.003;
      this._cloudGroup.add(plane);
    }
  }

  _rebuildSkyDome(topColor, bottomColor) {
    if (this._skyMesh) {
      this.scene.remove(this._skyMesh);
      this._skyMesh.geometry.dispose();
      this._skyMesh.material.dispose();
    }
    const geo = new THREE.SphereGeometry(120, 32, 16);
    const top = new THREE.Color(topColor);
    const bottom = new THREE.Color(bottomColor);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const y = geo.attributes.position.getY(i);
      const t = (y / 120 + 1) * 0.5;
      const c = new THREE.Color().copy(bottom).lerp(top, Math.pow(t, 0.7));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
    this._skyMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this._skyMesh);
  }

  _addStars(density) {
    this._removeStars();
    const count = Math.floor(600 * density);
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 100 + Math.random() * 15;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, sizeAttenuation: true });
    this._stars = new THREE.Points(geo, mat);
    this.scene.add(this._stars);
  }

  _removeStars() {
    if (this._stars) {
      this.scene.remove(this._stars);
      this._stars.geometry.dispose();
      this._stars.material.dispose();
      this._stars = null;
    }
  }

  _onResize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _animate() {
    try {
      this.animId = requestAnimationFrame(() => this._animate());
      this.time += 0.016;
      this.controls.update();
      this._animateParticles();
      this._animateClouds();
      this.renderer.render(this.scene, this.camera);
    } catch (e) {
      console.error('Render error:', e);
      this.animId = requestAnimationFrame(() => this._animate());
    }
  }

  _animateClouds() {
    for (const c of this._cloudGroup.children) {
      c.position.x += c.userData.speed;
      if (c.position.x > 8) c.position.x = -8;
    }
  }

  setMeshMesh(vertices, indices, cp) {
    if (this.meshMesh) {
      this.scene.remove(this.meshMesh);
      this.meshMesh.geometry.dispose();
      this.meshMesh.material.dispose();
    }
    if (!vertices || !indices || vertices.length === 0) return;

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(vertices.length);
    for (let i = 0; i < vertices.length; i++) pos[i] = vertices[i];
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();

    if (cp) {
      const colors = new Float32Array(vertices.length);
      const nTri = indices.length / 3;
      for (let i = 0; i < nTri; i++) {
        const val = cp[i];
        const t = Math.max(-2, Math.min(2, val)) / 4 + 0.5;
        let r, g, b;
        if (t < 0.25) { r = 0.1; g = 0.3 + t * 2; b = 0.9; }
        else if (t < 0.5) { r = 0.1; g = 0.8; b = 1.0 - (t - 0.25) * 3; }
        else if (t < 0.75) { r = (t - 0.5) * 3; g = 0.9; b = 0.2; }
        else { r = 1.0; g = 0.9 - (t - 0.75) * 3; b = 0.1; }
        for (let v = 0; v < 3; v++) {
          const vi = indices[i * 3 + v] * 3;
          colors[vi] = r; colors[vi + 1] = g; colors[vi + 2] = b;
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }

    const mat = new THREE.MeshPhongMaterial({
      vertexColors: !!cp,
      color: 0x3b82f6,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: cp ? 0.92 : 0.8,
      shininess: 40,
      specular: 0x222244
    });

    this.meshMesh = new THREE.Mesh(geo, mat);
    this.meshMesh.castShadow = true;

    // Auto-scale to fill ~60% of tunnel height
    const tunnelH = 3; // matches _rebuildTunnel H
    let meshMinY = Infinity, meshMaxY = -Infinity;
    for (let i = 1; i < vertices.length; i += 3) {
      meshMinY = Math.min(meshMinY, vertices[i]);
      meshMaxY = Math.max(meshMaxY, vertices[i]);
    }
    const meshHeight = meshMaxY - meshMinY || 1;
    const targetHeight = tunnelH * 0.6;
    this.meshMesh.scale.setScalar(targetHeight / meshHeight);

    this.scene.add(this.meshMesh);
  }

  setStreamlines(vertices, gridData, seedPoints, yawDeg) {
    this.streamlines = [];
    while (this.streamlineGroup.children.length) {
      const c = this.streamlineGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
      this.streamlineGroup.remove(c);
    }
    while (this.particlesGroup.children.length) {
      const c = this.particlesGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
      this.particlesGroup.remove(c);
    }
    this._smokeParticles = [];
    if (!vertices || vertices.length === 0) return;

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      minX = Math.min(minX, vertices[i]); maxX = Math.max(maxX, vertices[i]);
      minY = Math.min(minY, vertices[i + 1]); maxY = Math.max(maxY, vertices[i + 1]);
      minZ = Math.min(minZ, vertices[i + 2]); maxZ = Math.max(maxZ, vertices[i + 2]);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const meshRadius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) * 0.5;
    const yaw = (yawDeg || 0) * Math.PI / 180;
    const windDirX = -Math.cos(yaw);
    const windDirZ = Math.sin(yaw);
    const windLen = Math.sqrt(windDirX * windDirX + windDirZ * windDirZ) || 1;
    const wdx = windDirX / windLen;
    const wdz = windDirZ / windLen;

    this._smokeFlow = { cx, cy, cz, meshRadius, wdx, wdz, speed: 2.5 };

    const COLUMNS = 5;
    const ROWS_PER_COL = 12;
    const colSpacing = 0.6;
    const rowSpacing = 0.35;
    const upstreamDist = 5;
    const smokeTex = this._createSmokeTexture();

    const total = COLUMNS * ROWS_PER_COL;
    const positions = new Float32Array(total * 3);

    for (let col = 0; col < COLUMNS; col++) {
      const lateralOffset = (col - (COLUMNS - 1) / 2) * colSpacing;
      const perpX = -wdz;
      const perpZ = wdx;
      const startX = cx - wdx * upstreamDist + perpX * lateralOffset;
      const startZ = cz - wdz * upstreamDist + perpZ * lateralOffset;

      for (let row = 0; row < ROWS_PER_COL; row++) {
        const idx = col * ROWS_PER_COL + row;
        const t = row / ROWS_PER_COL;
        const initT = t;
        positions[idx * 3] = startX + wdx * (t * 10);
        positions[idx * 3 + 1] = cy + (Math.random() - 0.5) * 0.2;
        positions[idx * 3 + 2] = startZ + wdz * (t * 10);

        this._smokeParticles.push({
          col, row, t: initT,
          lateralOffset,
          speed: 1.0 + Math.random() * 0.4,
          drift: (Math.random() - 0.5) * 0.15,
          yPos: cy + (Math.random() - 0.5) * 0.3
        });
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: smokeTex,
      color: 0xe8f0ff,
      size: 0.6,
      transparent: true,
      opacity: 0.35,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
      depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    this.particlesGroup.add(pts);

    if (gridData) {
      const seeds = seedPoints || this._generateSeedPoints(vertices, 80);
      for (const seed of seeds) {
        const points = this._traceStreamline(gridData, seed[0], seed[1], seed[2], 400, 0.05);
        if (points.length < 10) continue;
        const positions2 = new Float32Array(points.length * 3);
        for (let i = 0; i < points.length; i++) {
          positions2[i * 3] = points[i][0];
          positions2[i * 3 + 1] = points[i][1];
          positions2[i * 3 + 2] = points[i][2];
        }
        const colors = new Float32Array(points.length * 3);
        for (let i = 0; i < points.length; i++) {
          const t = i / points.length;
          colors[i * 3] = 0.5; colors[i * 3 + 1] = 0.6 + t * 0.2; colors[i * 3 + 2] = 0.8 + t * 0.2;
        }
        const geo2 = new THREE.BufferGeometry();
        geo2.setAttribute('position', new THREE.BufferAttribute(positions2, 3));
        geo2.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat2 = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3 });
        this.streamlineGroup.add(new THREE.Line(geo2, mat2));
        this.streamlines.push(points);
      }
    }
  }

  _generateSeedPoints(vertices, count) {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      minX = Math.min(minX, vertices[i]); maxX = Math.max(maxX, vertices[i]);
      minY = Math.min(minY, vertices[i + 1]); maxY = Math.max(maxY, vertices[i + 1]);
      minZ = Math.min(minZ, vertices[i + 2]); maxZ = Math.max(maxZ, vertices[i + 2]);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const spread = Math.max(maxX - minX, maxY - minY, maxZ - minZ) * 2;

    const seeds = [];
    const rows = Math.ceil(Math.sqrt(count));
    const cols = Math.ceil(count / rows);
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = maxX + spread * 0.6; // upstream (wind enters from +X side)
      const y = cy + spread * ((col / Math.max(cols - 1, 1)) - 0.5) * 0.8;
      const z = cz + spread * ((row / Math.max(rows - 1, 1)) - 0.5) * 0.8;
      seeds.push([x, y, z]);
    }
    return seeds;
  }

  _traceStreamline(gridData, startX, startY, startZ, steps, stepSize) {
    const points = [[startX, startY, startZ]];
    let px = startX, py = startY, pz = startZ;
    const { grid, bounds, nx, ny, nz, sx, sy, sz } = gridData;
    const dt = stepSize;

    for (let i = 0; i < steps; i++) {
      const v = this._sampleVelocity(grid, bounds, nx, ny, nz, sx, sy, sz, px, py, pz);
      if (!v) break;
      const [u1, v1, w1] = v;
      const mag = Math.sqrt(u1 * u1 + v1 * v1 + w1 * w1);
      if (mag < 1e-6) break;

      const [u2, v2, w2] = this._sampleVelocity(grid, bounds, nx, ny, nz, sx, sy, sz,
        px + dt * 0.5 * u1, py + dt * 0.5 * v1, pz + dt * 0.5 * w1) || [u1, v1, w1];
      const [u3, v3, w3] = this._sampleVelocity(grid, bounds, nx, ny, nz, sx, sy, sz,
        px + dt * 0.5 * u2, py + dt * 0.5 * v2, pz + dt * 0.5 * w2) || [u1, v1, w1];
      const [u4, v4, w4] = this._sampleVelocity(grid, bounds, nx, ny, nz, sx, sy, sz,
        px + dt * u3, py + dt * v3, pz + dt * w3) || [u1, v1, w1];

      px += dt / 6 * (u1 + 2 * u2 + 2 * u3 + u4);
      py += dt / 6 * (v1 + 2 * v2 + 2 * v3 + v4);
      pz += dt / 6 * (w1 + 2 * w2 + 2 * w3 + w4);

      if (px < bounds.minX || px > bounds.maxX || py < bounds.minY || py > bounds.maxY || pz < bounds.minZ || pz > bounds.maxZ) break;
      points.push([px, py, pz]);
    }
    return points;
  }

  _sampleVelocity(grid, bounds, nx, ny, nz, sx, sy, sz, px, py, pz) {
    let fx = (px - bounds.minX) / (bounds.maxX - bounds.minX) * (nx - 1);
    let fy = (py - bounds.minY) / (bounds.maxY - bounds.minY) * (ny - 1);
    let fz = (pz - bounds.minZ) / (bounds.maxZ - bounds.minZ) * (nz - 1);
    fx = Math.max(0, Math.min(nx - 1.001, fx));
    fy = Math.max(0, Math.min(ny - 1.001, fy));
    fz = Math.max(0, Math.min(nz - 1.001, fz));

    const ix0 = Math.floor(fx), iy0 = Math.floor(fy), iz0 = Math.floor(fz);
    const tx = fx - ix0, ty = fy - iy0, tz = fz - iz0;
    const tx1 = 1 - tx, ty1 = 1 - ty, tz1 = 1 - tz;
    const idx = (iz, iy, ix) => (iz * ny * nx + iy * nx + ix) * 3;

    let u = 0, v = 0, w = 0;
    for (let dz = 0; dz <= 1; dz++) {
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const wt = (dx ? tx : tx1) * (dy ? ty : ty1) * (dz ? tz : tz1);
          const p = idx(iz0 + dz, iy0 + dy, ix0 + dx);
          u += wt * grid[p]; v += wt * grid[p + 1]; w += wt * grid[p + 2];
        }
      }
    }
    return [u, v, w];
  }

  _createVaporParticles() {}

  _interpolateStreamline(sl, t) {
    const fidx = t * (sl.length - 1);
    const i0 = Math.min(Math.floor(fidx), sl.length - 2);
    const frac = fidx - i0;
    const a = sl[i0], b = sl[i0 + 1];
    return [
      a[0] + (b[0] - a[0]) * frac,
      a[1] + (b[1] - a[1]) * frac,
      a[2] + (b[2] - a[2]) * frac
    ];
  }

  _createSmokeTexture() {
    const size = 128;
    const c = _createCanvas(size, size);
    const ctx = c.getContext('2d');
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,0.6)');
    grad.addColorStop(0.2, 'rgba(240,248,255,0.35)');
    grad.addColorStop(0.5, 'rgba(220,235,250,0.12)');
    grad.addColorStop(0.8, 'rgba(200,220,240,0.03)');
    grad.addColorStop(1, 'rgba(180,210,240,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }

  _animateParticles() {
    if (!this._smokeParticles || this._smokeParticles.length === 0) return;
    const pts = this.particlesGroup.children[0];
    if (!pts) return;
    const positions = pts.geometry.getAttribute('position');
    if (!positions) return;
    const flow = this._smokeFlow;
    if (!flow) return;
    const dt = 0.016;

    for (let i = 0; i < this._smokeParticles.length; i++) {
      const p = this._smokeParticles[i];
      p.t += p.speed * dt * 0.25;
      if (p.t > 1) {
        p.t -= 1;
        p.drift = (Math.random() - 0.5) * 0.15;
        p.yPos = flow.cy + (Math.random() - 0.5) * 0.3;
      }

      const travel = p.t * 10;
      const perpX = -flow.wdz;
      const perpZ = flow.wdx;
      let px = flow.cx - flow.wdx * 5 + flow.wdx * travel + perpX * p.lateralOffset;
      let py = p.yPos;
      let pz = flow.cz - flow.wdz * 5 + flow.wdz * travel + perpZ * p.lateralOffset;

      const dx = px - flow.cx;
      const dz = pz - flow.cz;
      const distXZ = Math.sqrt(dx * dx + dz * dz);
      if (distXZ < flow.meshRadius * 1.8 && distXZ > 0.01) {
        const push = Math.max(0, 1 - distXZ / (flow.meshRadius * 1.8));
        const pushDist = push * 1.2;
        px += (dx / distXZ) * pushDist;
        pz += (dz / distXZ) * pushDist;
      }

      py += p.drift * Math.sin(p.t * 6);

      positions.array[i * 3] = px;
      positions.array[i * 3 + 1] = py;
      positions.array[i * 3 + 2] = pz;
    }
    positions.needsUpdate = true;
  }

  setGroundPlane(enabled, groundHeight) {
    if (this.groundEffectMesh) {
      this.scene.remove(this.groundEffectMesh);
      this.groundEffectMesh.geometry.dispose();
      this.groundEffectMesh.material.dispose();
      this.groundEffectMesh = null;
    }
    if (!enabled) return;
    const geo = new THREE.PlaneGeometry(8, 8);
    const mat = new THREE.MeshPhongMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.12, side: THREE.DoubleSide });
    this.groundEffectMesh = new THREE.Mesh(geo, mat);
    this.groundEffectMesh.rotation.x = -Math.PI / 2;
    this.groundEffectMesh.position.y = -groundHeight;
    this.scene.add(this.groundEffectMesh);
  }

  setWindDirection(yawDeg) {
    this.windArrows.forEach(a => this.scene.remove(a));
    this.windArrows = [];
    const yawRad = yawDeg * Math.PI / 180;
    const dir = new THREE.Vector3(-Math.cos(yawRad), 0, Math.sin(yawRad)).normalize();
    const perpX = -dir.z;
    const perpZ = dir.x;
    for (let i = 0; i < 3; i++) {
      const lateral = (i - 1) * 0.6;
      const origin = new THREE.Vector3(
        -dir.x * 5 + perpX * lateral,
        0.5,
        -dir.z * 5 + perpZ * lateral
      );
      const arrow = new THREE.ArrowHelper(dir, origin, 1.0, 0x66aaff, 0.18, 0.08);
      this.scene.add(arrow);
      this.windArrows.push(arrow);
    }
  }

  setVisible(opts) {
    this.showStreamlines = opts.streamlines;
    this.showHeatmap = opts.heatmap;
    this.showPanels = opts.panels;
    this.streamlineGroup.visible = this.showStreamlines;
    this.particlesGroup.visible = this.showStreamlines;
    if (this.meshMesh) this.meshMesh.visible = this.showHeatmap;
    if (this.meshMesh) this.meshMesh.material.wireframe = this.showPanels;
  }

  dispose() {
    if (this.animId) cancelAnimationFrame(this.animId);
    this.renderer.dispose();
  }
}
