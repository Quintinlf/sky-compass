/* Two Hamiltonians, no drawing.
   Hydrogen:  H = p^2/2m - e^2/(4 pi eps0 r)            its energy steps fix which colours are missing from a star's light
   Orion:     H = sum p^2/2m - sum G m_i m_j / r_ij     the stars' motion and their pull on one another
   Units for the stars: parsec, km/s, solar mass. */
(function (root) {
"use strict";
const D = Math.PI / 180;
/* ---- hydrogen ---- */
const R_H = 10967758.34, EV_NM = 1239.841984;                                  // Rydberg constant for hydrogen, 1/m; h c in eV nm
const energy = (n) => -EV_NM * R_H * 1e-9 / (n * n);                            // eV
const vacuum = (hi, lo = 2) => 1e9 / (R_H * (1 / (lo * lo) - 1 / (hi * hi)));    // nm
const nAir = (nm) => { const s = (1e3 / nm) ** 2; return 1 + 0.05792105 / (238.0185 - s) + 0.00167917 / (57.362 - s); };
const line = (hi, lo = 2) => { const v = vacuum(hi, lo); return v / nAir(v); };  // nm in air, as spectra are usually given

/* ---- the stars ---- */
const G = 4.30091e-3, YEAR = 1 / 977792.22, K = 4.740470463e-3;                 // pc (km/s)^2 / Msun; pc/(km/s) per year; km/s per mas/yr per pc
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
function axes(ra, dec) { const a = ra * D, d = dec * D; return { u: [Math.cos(d)*Math.cos(a), Math.cos(d)*Math.sin(a), Math.sin(d)], e: [-Math.sin(a), Math.cos(a), 0], n: [-Math.sin(d)*Math.cos(a), -Math.sin(d)*Math.sin(a), Math.cos(d)] }; }
function place(s) { const { u, e, n } = axes(s.ra, s.dec), k = K * s.pc; return { name: s.name, m: s.mass, x: u.map(c => c * s.pc), v: [0, 1, 2].map(i => u[i] * s.rv + e[i] * s.pm[0] * k + n[i] * s.pm[1] * k) }; }
function pull(S) { const a = S.map(() => [0, 0, 0]); for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const d = add(S[j].x, S[i].x, -1), r2 = dot(d, d) + 1e-6, k = G / (r2 * Math.sqrt(r2)); a[i] = add(a[i], d, k * S[j].m); a[j] = add(a[j], d, -k * S[i].m); } return a; }
/* Kinetic part measured from the group's own centre, so the shared drift doesn't count. Msun (km/s)^2. */
function hamiltonian(S) {
  const M = S.reduce((t, s) => t + s.m, 0), c = [0, 1, 2].map(i => S.reduce((t, s) => t + s.m * s.v[i], 0) / M); let T = 0, V = 0;
  for (const s of S) { const w = add(s.v, c, -1); T += s.m * dot(w, w) / 2; }
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const d = add(S[j].x, S[i].x, -1); V -= G * S[i].m * S[j].m / Math.sqrt(dot(d, d) + 1e-6); }
  return { T, V, H: T + V };
}
/* Leapfrog, which keeps H steady. years may be negative. gravity: false leaves the stars coasting. */
function run(S, years, steps = 200, every = 1, gravity = true) {
  S = S.map(s => ({ ...s, x: [...s.x], v: [...s.v] })); const h = years * YEAR / steps, out = [S.map(s => [...s.x])]; let a = gravity ? pull(S) : S.map(() => [0, 0, 0]);
  for (let k = 1; k <= steps; k++) { S.forEach((s, i) => { s.v = add(s.v, a[i], h / 2); s.x = add(s.x, s.v, h); }); if (gravity) a = pull(S); S.forEach((s, i) => { s.v = add(s.v, a[i], h / 2); }); if (k % every === 0) out.push(S.map(s => [...s.x])); }
  return { track: out, end: S };
}
/* Degrees from Alnilam's present place as seen from here: x to the west (right), y to the north (up). */
const C0 = axes(84.0534, -1.2019);
const see = (x) => { const z = dot(x, C0.u); return [-Math.atan2(dot(x, C0.e), z) / D, Math.atan2(dot(x, C0.n), Math.hypot(z, dot(x, C0.e))) / D]; };

/* ---- the sigil: only measurements in, same drawing out every time ---- */
function seeded(n) { return () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const RIPPLE = { width: 1.2, high: 1.6 };                                         // nm of spectrum along a stroke; degrees for a line that is fully black
function profile(sp, name) {                                                      // how deep the hydrogen line is, across the line
  if (!sp) return null; const at = line(name === "Betelgeuse" ? 3 : 5), lo = Math.round((at - RIPPLE.width - sp.from) / sp.step), hi = Math.round((at + RIPPLE.width - sp.from) / sp.step), cut = sp.flux.slice(lo, hi + 1).map(f => f / 1000);
  const top = [...cut].sort((a, b) => b - a)[Math.floor(cut.length * 0.15)]; return cut.map(f => Math.max(0, 1 - f / top));
}
function sigil(stars, spectra, years = 1e6, clouds = 14) {
  const S = stars.map(place), steps = 80, path = (S) => { const b = run(S, -years, steps).track, f = run(S, years, steps).track; return S.map((_, i) => [...b.slice(1).reverse(), ...f].map(q => see(q[i]))); };
  const main = path(S), rnd = seeded(1), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), ghosts = stars.map(() => []);
  for (let c = 0; c < clouds; c++) path(stars.map(s => place({ ...s, pm: s.pm.map((p, i) => p + gauss() * s.pm_err[i]), rv: s.rv + gauss() * s.rv_err, pc: Math.max(s.pc * 0.5, s.pc + gauss() * s.pc_err), mass: Math.max(1, s.mass + gauss() * s.mass_err) }))).forEach((p, i) => ghosts[i].push(p.filter((_, k) => k % 8 === 0)));
  const strokes = stars.map((s, i) => {
    const P = main[i], prof = profile(spectra[s.name], s.name), n = 160, len = P.length - 1, d = [P[len][0] - P[0][0], P[len][1] - P[0][1]], L = Math.hypot(...d) || 1, nx = -d[1] / L, ny = d[0] / L;
    const pts = []; for (let k = 0; k <= n; k++) { const t = k / n * len, j = Math.min(len - 1, Math.floor(t)), q = t - j; let h = 0; if (prof) { const w = k / n * (prof.length - 1), z = Math.min(prof.length - 2, Math.floor(w)); h = (prof[z] + (prof[z + 1] - prof[z]) * (w - z)) * RIPPLE.high; }
      pts.push([P[j][0] + (P[j + 1][0] - P[j][0]) * q + nx * h, P[j][1] + (P[j + 1][1] - P[j][1]) * q + ny * h]); }
    return { name: s.name, pts, now: see(S[i].x), ghosts: ghosts[i], moved: L, ripple: !!prof, depth: prof ? Math.max(...prof) : 0 };
  });
  const links = []; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const d = add(S[j].x, S[i].x, -1), r = Math.hypot(...d); links.push({ a: S[i].name, b: S[j].name, pc: r, bind: G * S[i].m * S[j].m / r, from: strokes[i].now, to: strokes[j].now }); }
  links.sort((p, q) => q.bind - p.bind); return { strokes, links: links.slice(0, 7), H: hamiltonian(S), years };
}
const api = { energy, vacuum, line, nAir, place, run, hamiltonian, see, sigil, profile, G, YEAR, EV_NM };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SkyHamilton = api;
})(typeof self !== "undefined" ? self : this);
