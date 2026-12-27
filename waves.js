/* Light on its way to you: what the air does to it, and a small 3D scene. The physics is at the top. */
(function (root) {
"use strict";
const D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/* Dimming straight up through clear air, in magnitudes. Air molecules (Hansen & Travis 1974), a thin ozone layer, fine dust
   (the clear-sky dust law measured at Paranal, Patat 2011). heightKm: how high you stand. */
function extinction(nm, heightKm = 0) {
  const l = nm / 1000, air = 0.008569 * l ** -4 * (1 + 0.0113 * l ** -2 + 0.00013 * l ** -4) * Math.exp(-heightKm / 8.4);
  const ozone = 0.032 * Math.exp(-(((nm - 590) / 62) ** 2) / 2) + (nm < 345 ? 0.9 * Math.exp((310 - nm) / 5.5) : 0), dust = 0.013 * l ** -1.38 * Math.exp((2.64 - heightKm) / 2.2);
  return 1.0857 * (air + ozone) + dust;
}
/* How many times thicker the air is than straight up (Kasten & Young 1989). */
const airmass = (alt) => 1 / (Math.sin(alt * D) + 0.50572 * (alt + 6.07995) ** -1.6364);
const through = (nm, alt, h = 0) => 10 ** (-0.4 * extinction(nm, h) * airmass(alt));
const planck = (nm, T) => 1 / (nm ** 5 * (Math.exp(1.438777e7 / (nm * T)) - 1));
/* Photons a second through a 7 mm pupil between 400 and 700 nm, for a glowing body of this temperature and V magnitude. */
function photons(mag, T, alt) {
  const area = Math.PI * 0.0035 ** 2, f0 = 3.631e-11 * 10 ** (-0.4 * mag) / planck(550, T); let above = 0, here = 0;   // W/m2/nm at 550 nm for magnitude 0
  for (let l = 402.5; l < 700; l += 5) { const n = f0 * planck(l, T) * 5 * area / (1.98644586e-16 / l); above += n; here += n * through(l, alt); }
  return { above, here };
}
/* From gamma rays to radio: [up to this wavelength in m, name, rough height in km where most of it is stopped (0 = reaches you), by what] */
const BANDS = [[1e-11, "Gamma rays", 30, "Air atoms stop them. Only satellites and balloons see them directly."], [1e-8, "X-rays", 90, "Air atoms soak them up high above you."], [1e-7, "Far ultraviolet", 130, "Oxygen and nitrogen soak it up."], [2e-7, "Far ultraviolet", 95, "Oxygen soaks it up, and makes ozone as it does."],
  [3.05e-7, "Ultraviolet", 40, "Ozone stops it. Most of the light of Orion's hottest stars ends here."], [3.8e-7, "Near ultraviolet", 0, "Some gets through. Your eye can't see it."], [7e-7, "Visible light", 0, "Gets through. This is the starlight you see."], [1.35e-6, "Near infrared", 0, "Mostly gets through."], [2.5e-6, "Infrared", 0, "Gets through in gaps between water's bands."], [4.2e-6, "Infrared", 0, "Gets through in gaps between water's bands."], [5e-6, "Infrared", 45, "Carbon dioxide and water stop it."], [8e-6, "Infrared", 9, "Water vapour stops it."], [1.35e-5, "Heat infrared", 0, "Gets through a clear gap. Warm things on Earth glow here too."], [1.8e-5, "Heat infrared", 35, "Carbon dioxide stops it."], [3e-4, "Far infrared", 9, "Water vapour stops it. Telescopes fly or climb above it."], [1e-3, "Submillimetre", 5, "Water vapour stops much of it. ALMA works from a 5 km high desert."], [20, "Radio", 0, "Gets through, even cloud."], [Infinity, "Long radio", 250, "The charged upper air reflects it back into space."]];
const band = (m) => { const i = BANDS.findIndex(b => m < b[0]); return { name: BANDS[i][1], stop: BANDS[i][2], why: BANDS[i][3] }; };
function rgb(nm) {                                                               // a screen's best guess at a pure colour
  let r = 0, g = 0, b = 0; if (nm < 440) { r = (440 - nm) / 60; b = 1; } else if (nm < 490) { g = (nm - 440) / 50; b = 1; } else if (nm < 510) { g = 1; b = (510 - nm) / 20; } else if (nm < 580) { r = (nm - 510) / 70; g = 1; } else if (nm < 645) { r = 1; g = (645 - nm) / 65; } else r = 1;
  const k = nm < 420 ? 0.35 + 0.65 * Math.max(0, nm - 380) / 40 : nm > 680 ? 0.35 + 0.65 * Math.max(0, 740 - nm) / 60 : 1; return [r, g, b].map(v => Math.round(255 * (clamp(v, 0, 1) * k) ** 0.8));
}
const RAYS = [420, 470, 530, 590, 660];
/* What survives at height km on the way down, 0..1 */
function left(m, km, alt) { const b = band(m); if (b.stop) return 1 / (1 + Math.exp((b.stop - km) / (b.stop * 0.09 + 0.6))); if (m > 3.8e-7 && m < 7e-7) return through(m * 1e9, alt) ** Math.exp(-km / 8.4); return 1; }

/* ---- the scene ---- */
const LAYERS = [[0, "You", "#6fbf8a"], [12, "Weather", "#7fb3e6"], [25, "Ozone", "#b58bea"], [90, "Thin air", "#6d8bd6"], [250, "Charged air", "#e59ac0"]], TOP = 420;
const up = (km) => Math.log1p(km / 6) / Math.log1p(TOP / 6);                      // squeezed, so low layers can be seen
const km = (y) => 6 * Math.expm1(y * Math.log1p(TOP / 6));
/* o: {turn, tilt, alt, star: {T, name}, m: metres or null for starlight, t: seconds} */
function scene(cv, o) {
  const dpr = Math.min(2, root.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, g = cv.getContext("2d"); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = "#050815"; g.fillRect(0, 0, W, H);
  const ct = Math.cos(o.turn), st = Math.sin(o.turn), cp = Math.cos(o.tilt), sp = Math.sin(o.tilt), S = Math.min(W * 0.62, H * 0.6);
  const P = ([x, y, z]) => { const a = x * ct - z * st, c = x * st + z * ct, b = (y - 0.55) * cp - c * sp, d = 3.1 + (y - 0.55) * sp + c * cp, k = 3.1 / d; return [W / 2 + a * S * k, H * 0.5 - b * S * 1.32 * k, k]; };
  for (let i = 0; i < 70; i++) { const h = Math.sin(i * 127.1) * 43758.5453, q = h - Math.floor(h), h2 = Math.sin(i * 311.7) * 24634.6345, w = h2 - Math.floor(h2); g.fillStyle = `rgba(220,228,255,${0.15 + 0.35 * q})`; g.fillRect(w * W, q * H * 0.8, 1.2, 1.2); }
  const disc = (y, r, fill, line) => { g.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 2 * Math.PI, p = P([r * Math.cos(a), y, r * Math.sin(a)]); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); } };
  const lean = Math.cos(o.alt * D) * 0.95, dir = [lean, 1.18, 0], star = [dir[0], dir[1], dir[2]], at = (s) => [star[0] * s, star[1] * s, star[2] * s];
  disc(0, 0.62, "#173626", "#6fbf8a"); for (const [h, , c] of LAYERS.slice(1)) disc(up(h), 0.62, c + "26", c + "99");
  // the wave: drawn long, real waves are far too small to show
  const rays = o.m == null ? RAYS.map(n => n * 1e-9) : [o.m], N = 260, max = Math.max(...RAYS.map(n => planck(n, o.star.T)));
  rays.forEach((m, r) => {
    const nm = m * 1e9, vis = nm >= 380 && nm <= 740, col = vis ? rgb(nm) : nm < 380 ? [178, 140, 255] : [255, 150, 120], share = o.m == null ? Math.sqrt(planck(nm, o.star.T) / max) : 1;
    const wl = o.m == null ? 0.05 * nm / 540 : 0.025 + 0.1 * clamp((Math.log10(m) + 12) / 14, 0, 1), side = o.m == null ? (r - 2) * 0.05 : 0, ang = r * 0.62; let was = null;
    for (let i = 0; i <= N; i++) {
      const s = 0.97 - i / N * 0.97, q = at(s), y = q[1], live = left(m, y > 1 ? 1e4 : km(y), o.alt), wave = Math.sin(2 * Math.PI * (s / wl + o.t * 0.9)) * 0.045 * share * Math.sqrt(live), near = Math.min(1, s * 5, (1 - s) * 9);
      const p = P([q[0] + wave * Math.cos(ang) * near, y, q[2] + side * near + wave * Math.sin(ang) * near]);
      if (was && live > 0.015) { g.strokeStyle = `rgba(${col},${(0.12 + 0.88 * live) * (0.35 + 0.65 * share)})`; g.lineWidth = 2.1 * p[2]; g.beginPath(); g.moveTo(was[0], was[1]); g.lineTo(p[0], p[1]); g.stroke(); } was = p;
    }
  });
  const sp0 = P(star), hot = o.star.T > 7000 ? "190,212,255" : "255,176,112", gl = g.createRadialGradient(sp0[0], sp0[1], 1, sp0[0], sp0[1], 34); gl.addColorStop(0, `rgb(${hot})`); gl.addColorStop(0.25, `rgba(${hot},.75)`); gl.addColorStop(1, `rgba(${hot},0)`); g.fillStyle = gl; g.fillRect(sp0[0] - 34, sp0[1] - 34, 68, 68);
  const you = P([0, 0, 0]), head = P([0, 0.07, 0]); g.strokeStyle = "#eef1fb"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(you[0], you[1]); g.lineTo(head[0], head[1] + 3); g.stroke(); g.fillStyle = "#eef1fb"; g.beginPath(); g.arc(head[0], head[1], 3.6, 0, 7); g.fill();
  g.font = "13px system-ui, sans-serif"; g.textBaseline = "middle"; g.textAlign = "left";
  for (const [h, n, c] of LAYERS) { const p = P([0, up(h), 0]); g.fillStyle = "rgba(5,8,21,.7)"; const s = h ? `${n}, ${h} km` : n, w = g.measureText(s).width; g.fillRect(6, p[1] - 9, w + 8, 18); g.fillStyle = c; g.fillText(s, 10, p[1]); }
  g.fillStyle = "#eef1fb"; g.textAlign = "center"; g.fillText(o.star.name, clamp(sp0[0], 50, W - 50), Math.max(12, sp0[1] - 40));
}
const api = { extinction, airmass, through, planck, photons, band, BANDS, rgb, left, scene };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SkyWaves = api;
})(typeof self !== "undefined" ? self : this);
