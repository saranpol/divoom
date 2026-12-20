export const fmtInt = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'));

export function fmtCompact(n) {
  if (n == null) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return String(Math.round(n));
}

export function fmtHashrate(hs) {
  if (hs == null) return '—';
  const eh = hs / 1e18;
  if (eh >= 1000) return `${(eh / 1000).toFixed(2)} ZH/s`;
  return `${eh.toFixed(eh >= 100 ? 0 : 1)} EH/s`;
}

export function fmtAgo(sec) {
  if (sec == null) return '—';
  if (sec < 60) return 'JUST NOW';
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} MIN AGO`;
  return `${Math.floor(m / 60)}H ${String(m % 60).padStart(2, '0')}M AGO`;
}

export function fmtDays(d) {
  if (d == null) return '—';
  if (d < 1) return `${Math.max(1, Math.round(d * 24))}H`;
  return `${fmtInt(d)}D`;
}

export const fmtPct = (p, digits = 2) => (p == null ? '—' : `${Math.abs(p).toFixed(digits)}%`);

/** sat/vB, keeping sub-1 fees readable (post-2025 relay floor is 0.1 sat/vB). */
export function fmtFee(f) {
  if (f == null) return '—';
  if (f < 10 && !Number.isInteger(f)) return f.toFixed(1).replace(/\.0$/, '');
  return String(Math.round(f));
}
