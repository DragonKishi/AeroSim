
/* Author: Parth Mishra */
export const ATMOSPHERES = {
  earth_sealevel: {
    name: 'Earth — Sea Level',
    density: 1.225,
    viscosity: 1.789e-5,
    speedOfSound: 343,
    temp: 288.15,
    visual: {
      skyTop: 0x1a2a4a,
      skyBottom: 0x4a7aaa,
      ground: 0x3a5a3a,
      groundAccent: 0x2a4a2a,
      fog: 0x3a4a6a,
      fogDensity: 0.012,
      ambient: 0x5a7a9a,
      sunColor: 0xfffff0,
      sunIntensity: 1.5,
      sunPos: [8, 12, 6],
      envMapIntensity: 0.5,
      starfield: false,
      cloudLayer: true
    }
  },
  earth_10km: {
    name: 'Earth — 10 km',
    density: 0.4135,
    viscosity: 1.458e-5,
    speedOfSound: 299.5,
    temp: 223.15,
    visual: {
      skyTop: 0x0a1a3a,
      skyBottom: 0x5599dd,
      ground: 0xeeeeff,
      groundAccent: 0xdde8f0,
      fog: 0x99aacc,
      fogDensity: 0.005,
      ambient: 0x99aadd,
      sunColor: 0xfffff8,
      sunIntensity: 1.4,
      sunPos: [10, 8, 8],
      envMapIntensity: 0.5,
      starfield: false,
      cloudLayer: true
    }
  },
  earth_storm: {
    name: 'Earth — Storm',
    density: 1.4128,
    viscosity: 1.81e-5,
    speedOfSound: 340,
    temp: 283.15,
    visual: {
      skyTop: 0x1a2233,
      skyBottom: 0x4a5566,
      ground: 0x3a4555,
      groundAccent: 0x2e3848,
      fog: 0x3a4555,
      fogDensity: 0.02,
      ambient: 0x556677,
      sunColor: 0xddddee,
      sunIntensity: 0.6,
      sunPos: [8, 10, 5],
      envMapIntensity: 0.2,
      starfield: false
    }
  },
  mars: {
    name: 'Mars — Surface',
    density: 0.020,
    viscosity: 1.27e-5,
    speedOfSound: 240,
    temp: 210,
    visual: {
      skyTop: 0x1a0a05,
      skyBottom: 0xcc6644,
      ground: 0x9a4a3a,
      groundAccent: 0x7a3a2a,
      fog: 0xaa5544,
      fogDensity: 0.012,
      ambient: 0x995533,
      sunColor: 0xffeedd,
      sunIntensity: 0.8,
      sunPos: [8, 12, 6],
      envMapIntensity: 0.3,
      starfield: true,
      starDensity: 0.2
    }
  },
  venus: {
    name: 'Venus — Surface',
    density: 65.0,
    viscosity: 3.9e-5,
    speedOfSound: 290,
    temp: 737,
    visual: {
      skyTop: 0x2a1510,
      skyBottom: 0x4a3a20,
      ground: 0x5a3a25,
      groundAccent: 0x4a2a1a,
      fog: 0x4a3430,
      fogDensity: 0.04,
      ambient: 0x775533,
      sunColor: 0xffeecc,
      sunIntensity: 1.0,
      sunPos: [6, 8, 4],
      envMapIntensity: 0.3,
      starfield: false,
      denseAtmosphere: true
    }
  }
};

export function getAtmosphere(key) {
  return ATMOSPHERES[key] || ATMOSPHERES.earth_sealevel;
}

export function computeMach(speed, speedOfSound) {
  return speed / speedOfSound;
}

export function computeReynolds(density, speed, characteristicLength, viscosity) {
  return (density * speed * characteristicLength) / viscosity;
}

export function computeDynamicPressure(density, speed) {
  return 0.5 * density * speed * speed;
}
