// Score calculation, chart rendering, PDF export
/* Author: Parth Mishra */
let chartInstance = null;
let _chartRetries = 0;

export function updateChart(canvasId, cdData, clData) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (typeof Chart === 'undefined') {
      _chartRetries++;
      if (_chartRetries > 50) { _chartRetries = 0; return; }
      setTimeout(() => updateChart(canvasId, cdData, clData), 200);
      return;
    }
    _chartRetries = 0;

    if (chartInstance) chartInstance.destroy();

    chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: cdData.map((_, i) => (i * 5).toString()),
        datasets: [
          {
            label: 'Cd vs Yaw',
            data: cdData,
            borderColor: '#3b82f6',
            backgroundColor: 'rgba(59,130,246,0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 2
          },
          {
            label: 'Cl vs Yaw',
            data: clData,
            borderColor: '#22c55e',
            backgroundColor: 'rgba(34,197,94,0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        plugins: { legend: { labels: { color: '#7a8599', font: { size: 10 } } } },
        scales: {
          x: { title: { display: true, text: 'Yaw (°)', color: '#7a8599' }, ticks: { color: '#7a8599' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { title: { display: true, text: 'Coefficient', color: '#7a8599' }, ticks: { color: '#7a8599' }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  } catch (e) { console.warn('Chart error:', e.message); }
}

export function showResults(cd, cl, score, re, mach, q, sepCount) {
  document.getElementById('results-waiting').classList.add('hidden');
  document.getElementById('results-content').classList.remove('hidden');
  document.getElementById('res-metrics').classList.remove('hidden');
  document.getElementById('aero-tooltip').classList.remove('hidden');

  document.getElementById('res-cd').textContent = `~${cd.toFixed(3)}`;
  document.getElementById('res-cl').textContent = `~${cl.toFixed(3)}`;
  document.getElementById('res-score').textContent = `${score}`;
  document.getElementById('res-re').textContent = re.toExponential(2);
  document.getElementById('res-mach').textContent = mach.toFixed(3);
  document.getElementById('res-q').textContent = `${q.toFixed(1)} Pa`;
  document.getElementById('res-sep').textContent = sepCount;

  const scoreEl = document.getElementById('res-score');
  if (score >= 80) scoreEl.style.color = '#22c55e';
  else if (score >= 50) scoreEl.style.color = '#f59e0b';
  else scoreEl.style.color = '#ef4444';
}

export function updateComparison(shapeA, shapeB) {
  const card = document.getElementById('compare-card');
  const content = document.getElementById('compare-content');
  card.classList.remove('hidden');

  const cdDiff = ((shapeB.cd - shapeA.cd) / shapeA.cd * 100).toFixed(1);
  const winner = shapeB.cd < shapeA.cd ? 'B' : 'A';
  const winnerLabel = winner === 'B' ? '▲ Shape B' : '▲ Shape A';

  content.innerHTML = `
    <div class="compare-row">
      <div class="compare-label">Shape A</div>
      <div class="compare-label">Shape B</div>
    </div>
    <div class="compare-row">
      <div>Cd: ~${shapeA.cd.toFixed(3)}</div>
      <div>Cd: ~${shapeB.cd.toFixed(3)}</div>
    </div>
    <div class="compare-row">
      <div>Score: ${shapeA.score}</div>
      <div>Score: ${shapeB.score}</div>
    </div>
    <div class="compare-row">
      <div class="compare-winner">${winnerLabel} (${Math.abs(cdDiff)}% drag)</div>
    </div>
  `;
}

// ── KaTeX formula rendering ──

function _renderFormulaImage(latex, displayMode) {
  return new Promise((resolve) => {
    const container = document.createElement('div');
    container.style.cssText = 'position:absolute;left:-9999px;top:-9999px;background:#fff;padding:4px 8px;display:inline-block;color:#000 !important;';
    container.classList.add('katex');
    document.body.appendChild(container);

    try {
      katex.render(latex, container, { displayMode: !!displayMode, throwOnError: false });
    } catch (e) {
      container.textContent = latex;
    }

    // Force all KaTeX text to black
    container.querySelectorAll('*').forEach(el => {
      el.style.color = '#000';
    });

    html2canvas(container, { scale: 1.5, backgroundColor: '#ffffff', logging: false }).then(canvas => {
      const dataUrl = canvas.toDataURL('image/png');
      document.body.removeChild(container);
      resolve({ dataUrl, w: canvas.width, h: canvas.height });
    }).catch(() => {
      document.body.removeChild(container);
      resolve(null);
    });
  });
}

// ── PDF Helpers ──

const LM = 18;
const RM = 192;
const PW = RM - LM;
const LINE_H = 3.8;

function _drawFooter(doc) {
  const fy = 287;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(LM, fy, RM, fy);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('Built by Parth Mishra', LM, fy + 4);
  doc.setTextColor(59, 130, 246);
  doc.text('github.com/DragonKishi', RM - doc.getTextWidth('github.com/DragonKishi'), fy + 4);
}

function _checkPage(doc, y, needed) {
  if (y + needed > 275) {
    doc.addPage();
    _drawPageHeader(doc);
    return 50;
  }
  return y;
}

function _drawPageHeader(doc) {
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFillColor(59, 130, 246);
  doc.rect(0, 32, 210, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('AeroSim: Methodology and Formulae', LM, 18);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(140, 165, 200);
  doc.text('How AeroSim calculates every measurement', LM, 26);
}

function _sectionTitle(doc, text, y) {
  y = _checkPage(doc, y, 12);
  doc.setFillColor(59, 130, 246);
  doc.roundedRect(LM, y - 1, PW, 7, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(text, LM + 3, y + 4);
  return y + 10;
}

function _subTitle(doc, text, y) {
  y = _checkPage(doc, y, 8);
  doc.setTextColor(30, 64, 175);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text(text, LM, y);
  return y + 4;
}

function _body(doc, text, y) {
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  const lines = doc.splitTextToSize(text, PW - 6);
  for (const line of lines) {
    y = _checkPage(doc, y, LINE_H);
    doc.text(line, LM + 4, y);
    y += LINE_H;
  }
  return y + 1;
}

function _formula(doc, imgData, y) {
  if (!imgData) return y;
  const maxW = PW - 10;
  const maxH = 6;
  const ratio = imgData.w / imgData.h;
  let drawH = Math.min(maxH, imgData.h / 2);
  let drawW = drawH * ratio;
  if (drawW > maxW) { drawW = maxW; drawH = drawW / ratio; }
  y = _checkPage(doc, y, drawH + 3);
  doc.setFillColor(240, 245, 255);
  doc.setDrawColor(180, 200, 230);
  doc.setLineWidth(0.3);
  doc.roundedRect(LM, y - 1.5, PW, drawH + 3, 1, 1, 'FD');
  try {
    doc.addImage(imgData.dataUrl, 'PNG', LM + 5, y, drawW, drawH);
  } catch (e) {}
  return y + drawH + 5;
}

function _metricCard(doc, label, value, x, y, w, r, g, b) {
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(x, y, w, 16, 1.5, 1.5, 'F');
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.5);
  doc.line(x + 0.5, y, x + 0.5, y + 16);
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.text(label, x + 3, y + 5);
  doc.setTextColor(r, g, b);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(String(value), x + 3, y + 12.5);
}

// ── Main Export ──

export async function exportPDF(renderer) {
  try {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('p', 'mm', 'a4');

  const cd = document.getElementById('res-cd')?.textContent || '—';
  const cl = document.getElementById('res-cl')?.textContent || '—';
  const score = document.getElementById('res-score')?.textContent || '—';
  const re = document.getElementById('res-re')?.textContent || '—';
  const mach = document.getElementById('res-mach')?.textContent || '—';
  const q = document.getElementById('res-q')?.textContent || '—';
  const sep = document.getElementById('res-sep')?.textContent || '—';
  const speed = document.getElementById('wind-speed')?.value || '30';
  const yaw = document.getElementById('wind-yaw')?.value || '0';
  const density = document.getElementById('wind-density')?.value || '1.225';

  // Pre-render all KaTeX formulas
  console.log('[exportPDF] Rendering formulas...');
  const F = {};
  const formulas = [
    ['centroid',    'C_i = \\frac{v_0 + v_1 + v_2}{3}'],
    ['normal',      '\\hat{n}_i = \\frac{(v_1 - v_0) \\times (v_2 - v_0)}{|(v_1 - v_0) \\times (v_2 - v_0)|}'],
    ['area',        'A_i = \\tfrac{1}{2} |(v_1 - v_0) \\times (v_2 - v_0)|'],
    ['influence',   'A_{ij} = \\frac{1}{4\\pi} \\, \\frac{\\vec{r}_{ij} \\cdot \\hat{n}_i}{|\\vec{r}_{ij}|^3} \\, A_j'],
    ['self',        'A_{ii} = -\\tfrac{1}{2}'],
    ['rhs',         'b_i = -(\\vec{V}_\\infty \\cdot \\hat{n}_i)'],
    ['cpressure',   'C_{p_i} = 1 - \\left(\\frac{V_{t_i}}{V_\\infty}\\right)^2'],
    ['vtangential', 'V_{t_i} = \\vec{V}_\\infty \\cdot \\hat{t}_i + \\sum_j \\frac{\\sigma_j A_j}{4\\pi} \\frac{\\vec{r}_{ij} \\cdot \\hat{t}_i}{|\\vec{r}_{ij}|^3}'],
    ['force',       'F_i = -C_{p_i} \\cdot q \\cdot A_i'],
    ['dynpress',    'q = \\tfrac{1}{2} \\, \\rho \\, V^2'],
    ['cd',          'C_d = \\frac{\\vec{F} \\cdot \\hat{V}}{q \\cdot S_{\\text{ref}}}'],
    ['cl',          'C_l = \\frac{F_y}{q \\cdot S_{\\text{ref}}}'],
    ['pg',          '\\beta = \\sqrt{1 - M^2}, \\quad C_p^{\\text{comp}} = \\frac{C_p}{\\beta}'],
    ['skinfric',    'C_{d,\\text{fric}} = \\frac{0.074}{Re^{0.2}}'],
    ['separated',   '\\text{Separated if: } \\hat{n} \\cdot \\hat{V} > 0.2 \\text{ and } V_t < 0.3'],
    ['cpbase',      'C_{p,\\text{base}} = -0.3'],
    ['sepstr',      's = \\max\\!\\left(0, \\frac{\\hat{n}\\cdot\\hat{V} - 0.2}{0.8}\\right)'],
    ['cpcorr',      'C_p^{\\text{corr}} = C_p(1-s) + C_{p,\\text{base}} \\cdot s'],
    ['cdform',      'C_{d,\\text{form}} = 0.6 \\cdot \\frac{A_{\\text{sep}}}{A_{\\text{total}}}'],
    ['cdtotal',     'C_{d,\\text{total}} = |C_{d,\\text{press}}| + C_{d,\\text{fric}} + C_{d,\\text{form}}'],
    ['re',          'Re = \\frac{\\rho \\, V \\, L}{\\mu}'],
    ['mach',        'M = \\frac{V}{a}'],
    ['score',       '\\text{score} = \\text{clamp}\\!\\left(0, 100, \\, 100 \\, e^{-2.5 \\, C_d}\\right)'],
    ['cdyaw',       'C_d(\\psi) = C_{d_0}\\left(0.15\\cos(2\\psi) + 0.85\\right)'],
    ['clyaw',       'C_l(\\psi) = C_{l_0} \\cdot 2\\sin(\\psi)'],
    ['velocity',    '\\vec{V}(P) = \\vec{V}_\\infty + \\sum_j \\frac{\\sigma_j A_j}{4\\pi} \\frac{P - c_j}{|P - c_j|^3}'],
    ['mirror',      'c_m = (x,\\, -y+2h,\\, z), \\quad \\hat{n}_m = (n_x,\\, -n_y,\\, n_z)'],
  ];

  for (const [key, tex] of formulas) {
    F[key] = await _renderFormulaImage(tex, false);
  }
  console.log('[exportPDF] Formulas rendered');

  // ══════ PAGE 1: Title + Results ══════
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 40, 'F');
  doc.setFillColor(59, 130, 246);
  doc.rect(0, 40, 210, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('AeroSim Aerodynamic Report', LM, 22);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(180, 200, 230);
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  doc.text(`${dateStr}  |  Source Panel Method + Empirical Boundary Layer Correction`, LM, 32);

  let y = 48;

  // 3D viewport
  const canvas = document.getElementById('three-canvas');
  if (canvas) {
    try {
      const imgData = canvas.toDataURL('image/png');
      doc.addImage(imgData, 'PNG', LM, y, PW, 75);
      doc.setDrawColor(203, 213, 225);
      doc.rect(LM, y, PW, 75, 'S');
    } catch (e) {}
  }
  y += 80;

  _sectionTitle(doc, 'Test Conditions', y); y += 8;
  _metricCard(doc, 'SPEED', `${speed} m/s`, LM, y, 44, 59, 130, 246);
  _metricCard(doc, 'YAW', `${yaw}°`, LM + 47, y, 40, 168, 85, 247);
  _metricCard(doc, 'DENSITY', `${density} kg/m3`, LM + 90, y, 46, 34, 197, 94);
  _metricCard(doc, 'MACH', mach, LM + 139, y, PW - 139, 234, 88, 12);
  y += 22;

  _sectionTitle(doc, 'Results', y); y += 8;
  const scoreNum = parseFloat(score) || 0;
  let sr, sg, sb;
  if (scoreNum >= 80) { sr = 34; sg = 197; sb = 94; }
  else if (scoreNum >= 50) { sr = 245; sg = 158; sb = 11; }
  else { sr = 239; sg = 68; sb = 68; }
  _metricCard(doc, 'DRAG COEFFICIENT (Cd)', cd, LM, y, 58, 59, 130, 246);
  _metricCard(doc, 'LIFT COEFFICIENT (Cl)', cl, LM + 61, y, 58, 34, 197, 94);
  _metricCard(doc, 'SCORE', score, LM + 122, y, PW - 122, sr, sg, sb);
  y += 22;
  _metricCard(doc, 'REYNOLDS NUMBER', re, LM, y, 58, 168, 85, 247);
  _metricCard(doc, 'DYNAMIC PRESSURE', q, LM + 61, y, 58, 234, 88, 12);
  _metricCard(doc, 'SEPARATION POINTS', sep, LM + 122, y, PW - 122, 239, 68, 68);
  y += 24;

  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.3);
  doc.roundedRect(LM, y, PW, 12, 1.5, 1.5, 'FD');
  doc.setTextColor(146, 64, 14);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('Disclaimer: AeroSim uses a potential-flow (source panel) approximation with empirical boundary-layer corrections.', LM + 3, y + 4.5);
  doc.text('Results are indicative for education and comparison. Accuracy +/-30-50% for bluff bodies, +/-15-25% for streamlined shapes.', LM + 3, y + 9);
  _drawFooter(doc);

  // ══════ PAGE 2: Source Panel Method ══════
  doc.addPage(); _drawPageHeader(doc); y = 50;

  y = _sectionTitle(doc, '1. Source Panel Method', y);
  y = _body(doc, 'The body surface is modeled as flat triangular panels, each carrying a uniform source distribution. Source strengths are solved so the flow satisfies the no-penetration boundary condition.', y);
  y += 1;
  y = _subTitle(doc, 'Panel Geometry', y);
  y = _formula(doc, F.centroid, y);  y = _body(doc, 'Centroid: the average of three vertex positions. The source is centered here.', y);
  y = _formula(doc, F.normal, y);   y = _body(doc, 'Outward-facing unit normal via cross product.', y);
  y = _formula(doc, F.area, y);     y = _body(doc, 'Triangle area: half the cross product magnitude.', y);
  y += 1;
  y = _subTitle(doc, 'Influence Matrix', y);
  y = _formula(doc, F.influence, y); y = _body(doc, 'Velocity induced at control point i by a unit source at panel j. The 1/4pi factor is the 3D Green function.', y);
  y = _formula(doc, F.self, y);      y = _body(doc, 'Self-influence: exact result from potential theory.', y);
  y += 1;
  y = _subTitle(doc, 'Boundary Condition and Solve', y);
  y = _formula(doc, F.rhs, y);       y = _body(doc, 'No-penetration: the freestream normal component is cancelled by the source distribution.', y);
  y = _body(doc, 'The system A*sigma = b is solved via LU decomposition (Doolittle, partial pivoting). One factorization per mesh, O(N^2) back-substitution per wind condition.', y);
  y += 1;
  y = _subTitle(doc, 'Pressure Coefficient', y);
  y = _formula(doc, F.vtangential, y);
  y = _formula(doc, F.cpressure, y);  y = _body(doc, "Bernoulli's equation: Cp = 1 is stagnation (zero velocity), Cp < 0 is accelerated flow.", y);
  _drawFooter(doc);

  // ══════ PAGE 3: Forces + Boundary Layer ══════
  doc.addPage(); _drawPageHeader(doc); y = 50;

  y = _sectionTitle(doc, '2. Force Integration', y);
  y = _formula(doc, F.force, y);    y = _body(doc, 'Force on each panel: pressure coefficient * dynamic pressure * area.', y);
  y = _formula(doc, F.dynpress, y); y = _body(doc, 'Dynamic pressure: kinetic energy per unit volume. The fundamental scaling parameter.', y);
  y = _formula(doc, F.cd, y);       y = _body(doc, 'Drag coefficient: freestream-direction force, normalized by q and reference area.', y);
  y = _formula(doc, F.cl, y);       y = _body(doc, 'Lift coefficient: vertical force, normalized the same way.', y);
  y += 1;

  y = _sectionTitle(doc, '3. Prandtl-Glauert Compressibility', y);
  y = _formula(doc, F.pg, y);
  y = _body(doc, 'Subsonic compressibility amplifies pressure disturbances. As M -> 1, Cp diverges (transonic drag rise). Applied when M > 0.15, capped at M < 0.7.', y);
  y += 1;

  y = _sectionTitle(doc, '4. Boundary Layer Correction', y);
  y = _body(doc, 'The panel method is inviscid. These empirical corrections add skin friction and separation effects.', y);
  y += 1;
  y = _subTitle(doc, 'Skin Friction', y);
  y = _formula(doc, F.skinfric, y);  y = _body(doc, 'Turbulent flat-plate skin friction. Valid for Re between 10^5 and 10^7.', y);
  y += 1;
  y = _subTitle(doc, 'Separation Detection', y);
  y = _formula(doc, F.separated, y); y = _body(doc, 'A panel is separated when it faces downstream AND local velocity is low.', y);
  y += 1;
  y = _subTitle(doc, 'Base Pressure and Form Drag', y);
  y = _formula(doc, F.cpbase, y);
  y = _formula(doc, F.sepstr, y);
  y = _formula(doc, F.cpcorr, y);
  y = _body(doc, 'Separated panels blend toward Cp = -0.3 (wake pressure deficit).', y);
  y = _formula(doc, F.cdform, y);   y = _body(doc, 'Form drag: fraction of separated area * 0.6 (empirical, calibrated to sphere/cube).', y);
  y += 1;
  y = _subTitle(doc, 'Total Drag', y);
  y = _formula(doc, F.cdtotal, y);  y = _body(doc, 'Sum of pressure drag, skin friction, and form drag. Matches experiments +/-30-50%.', y);
  _drawFooter(doc);

  // ══════ PAGE 4: Parameters + Score ══════
  doc.addPage(); _drawPageHeader(doc); y = 50;

  y = _sectionTitle(doc, '5. Reynolds Number', y);
  y = _formula(doc, F.re, y);
  y = _body(doc, 'Ratio of inertial to viscous forces. Determines laminar vs turbulent flow. L = 2m (normalized model).', y);
  y += 1;

  y = _sectionTitle(doc, '6. Mach Number', y);
  y = _formula(doc, F.mach, y);
  y = _body(doc, 'Flow speed / speed of sound. M < 0.3 = incompressible. Speed varies: 343 m/s (sea level), 240 m/s (Mars).', y);
  y += 1;

  y = _sectionTitle(doc, '7. Aerodynamic Score', y);
  y = _formula(doc, F.score, y);
  y = _body(doc, 'Exponential decay: Cd = 0 -> 100, Cd = 0.5 -> ~29, Cd = 1.0 -> ~8. Calibrated: sphere ~30, cube ~7, teardrop ~78.', y);
  y += 1;

  y = _sectionTitle(doc, '8. Drag Sweep (Yaw Variation)', y);
  y = _formula(doc, F.cdyaw, y);
  y = _formula(doc, F.clyaw, y);
  y = _body(doc, 'Empirical yaw variation. Cd peaks at 45°, Cl varies sinusoidally.', y);
  y += 1;

  y = _sectionTitle(doc, '9. Velocity Field and Ground Effect', y);
  y = _formula(doc, F.velocity, y);
  y = _body(doc, 'Total velocity = freestream + all panel contributions. Builds the 64^3 grid for streamlines.', y);
  y = _formula(doc, F.mirror, y);
  y = _body(doc, 'Ground effect via mirror-image panels below the ground plane.', y);
  y += 2;

  y = _sectionTitle(doc, '10. Atmosphere Properties', y);
  const headers = ['Environment', 'rho (kg/m3)', 'mu (Pa.s)', 'a (m/s)', 'Notes'];
  const data = [
    ['Earth Sea Level', '1.225', '1.789e-5', '343', 'Standard ISA'],
    ['Earth 10 km',    '0.4135', '1.458e-5', '299.5', 'Cold, thin'],
    ['Earth Storm',    '1.4128', '1.81e-5', '340', 'Dense, turbulent'],
    ['Mars Surface',   '0.020', '1.27e-5', '240', 'CO2, thin'],
    ['Venus Surface',  '65.0', '3.9e-5', '290', 'CO2, dense']
  ];
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  const tableH = 30;
  y = _checkPage(doc, y, tableH + 2);
  doc.rect(LM, y, PW, tableH, 'FD');
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  const colX = [LM + 2, LM + 42, LM + 74, LM + 106, LM + 132];
  headers.forEach((h, i) => doc.text(h, colX[i], y + 6));
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0, 0, 0);
  data.forEach((row, ri) => {
    row.forEach((cell, ci) => doc.text(cell, colX[ci], y + 13 + ri * 4));
  });
  _drawFooter(doc);

  doc.save('aerosim_report.pdf');
  console.log('[exportPDF] Done');
  } catch (e) { console.error('[exportPDF] Error:', e); }
}
