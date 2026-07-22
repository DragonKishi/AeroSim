// Prandtl-Glauert compressibility correction
/* Author: Parth Mishra */
export function prandtlGlauertCp(cpIncomp, mach) {
  if (mach <= 0.15) return cpIncomp;
  const beta = Math.sqrt(Math.max(0.0001, 1 - mach * mach));
  return cpIncomp / beta;
}

export function machWarning(mach) {
  if (mach > 0.7) return 'danger';
  if (mach > 0.3) return 'warn';
  return null;
}

export function machBannerClass(mach) {
  if (mach > 0.7) return 'compress-danger';
  if (mach > 0.3) return 'compress-warn';
  return '';
}
