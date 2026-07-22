/* Author: Parth Mishra */

import { getAtmosphere } from './atmospheres.js';

export class Controls {
  constructor(onChange) {
    this.onChange = onChange;
    this.state = {
      tier: 'fast',
      speed: 30,
      yaw: 0,
      density: 1.225,
      atmosphere: 'earth_sealevel',
      groundEffect: false,
      groundHeight: 0.1,
      showStreamlines: true,
      showHeatmap: true,
      showPanels: false
    };
    this._bind();
  }

  _bind() {
    document.querySelectorAll('.tier-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tier-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.tier = btn.dataset.tier;
        this.onChange(this.state);
      });
    });

    this._slider('wind-speed', 'speed', v => v, 'wind-speed-val');
    this._slider('wind-yaw', 'yaw', v => v, 'wind-yaw-val');
    this._slider('wind-density', 'density', v => parseFloat(v).toFixed(3), 'wind-density-val');

    document.getElementById('ground-toggle').addEventListener('change', (e) => {
      this.state.groundEffect = e.target.checked;
      document.getElementById('ground-height-label').classList.toggle('hidden', !e.target.checked);
      this.onChange(this.state);
    });
    this._slider('ground-height', 'groundHeight', v => parseFloat(v).toFixed(2), 'ground-height-val');

    document.getElementById('show-streamlines').addEventListener('change', (e) => {
      this.state.showStreamlines = e.target.checked;
      this.onChange(this.state);
    });
    document.getElementById('show-heatmap').addEventListener('change', (e) => {
      this.state.showHeatmap = e.target.checked;
      this.onChange(this.state);
    });
    document.getElementById('show-panels').addEventListener('change', (e) => {
      this.state.showPanels = e.target.checked;
      this.onChange(this.state);
    });
  }

  _slider(id, key, fmt, outputId) {
    const el = document.getElementById(id);
    const out = document.getElementById(outputId);
    if (!el || !out) return;
    el.addEventListener('input', () => {
      this.state[key] = parseFloat(el.value);
      out.textContent = fmt(el.value);
      this.onChange(this.state);
    });
  }

  getTierTarget() {
    return { fast: 500, balanced: 1000, high: 2000 }[this.state.tier] || 1000;
  }

  getMach() {
    const atm = getAtmosphere(this.state.atmosphere);
    return this.state.speed / atm.speedOfSound;
  }

  updateWarnings() {
    const mach = this.getMach();
    const mw = document.getElementById('mach-warning');
    const tw = document.getElementById('transonic-warning');
    if (mw) mw.classList.toggle('hidden', mach <= 0.3);
    if (tw) tw.classList.toggle('hidden', mach <= 0.7);
  }
}
