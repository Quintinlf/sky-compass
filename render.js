/* Draws the sky on one canvas. Stereographic: circles on the sky stay circles here. */
(function (root) {
"use strict";
const E = root.SkyEphemeris, C = root.SkyCore, A = root.Astro;
const D = Math.PI / 180, SIGNS = C.SIGNS;
const COLOR = { horizon: "#7fb8a4", equatorial: "#9cc2ff", tropical: "#f2cf7a", sidereal: "#d9a0e8", galactic: "#a9b4d6" };
const BODY = { Sun: "#ffe28a", Moon: "#f2e6c2", Mercury: "#cfc6b8", Venus: "#fff6dc", Mars: "#ff8a6b", Jupiter: "#f3ddb8", Saturn: "#e8cf8d", Uranus: "#a9e0e0", Neptune: "#8fb0ff" };
const starColor = (bv) => bv == null ? "#e8ebf5" : bv < -0.1 ? "#a9c4ff" : bv < 0.15 ? "#cfdcff" : bv < 0.45 ? "#f3f4ff" : bv < 0.8 ? "#fff3dc" : bv < 1.3 ? "#ffd9a8" : "#ffb98a";
const fmt = (n) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n) + "°";

function Renderer(canvas, data) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, CY = 0, dpr = 1, S = 1, V = null, boxes = [];
  const U = new Float32Array(data.stars.length * 3);
  data.stars.forEach((s, i) => U.set(E.unit(s[0], s[1]), i * 3));
  const figs = data.figures.map(f => ({ ...f, units: f.lines.map(l => l.map(([a, b]) => E.unit(a, b))) }));

  /* Official borders follow lines of right ascension and declination, so cut them short to keep their shape. */
  const borders = (data.borders || []).map(l => { const out = []; for (let i = 1; i < l.length; i++) { const [a, b] = l[i-1], dx = l[i][0] - a, dy = l[i][1] - b, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx) * Math.cos(b * D), Math.abs(dy)) / 3)); for (let k = i > 1 ? 1 : 0; k <= n; k++) out.push(E.unit(a + dx * k / n, b + dy * k / n)); } return out; });
  const sets = {}; const byHip = new Map(data.stars.map((s, i) => [s[9], i]));
  for (const k in data.art || {}) sets[k] = data.art[k].map(f => ({ name: f.name, lines: f.lines.map(l => l.filter(h => byHip.has(h)).map(h => E.unit(data.stars[byHip.get(h)][0], data.stars[byHip.get(h)][1]))) })).map(f => ({ ...f, mid: f.lines.flat().length ? E.normalize(f.lines.flat().reduce((p, q) => p.map((x, i) => x + q[i]), [0, 0, 0])) : null }));
  const art = root.SkyArt ? root.SkyArt.Art(data, () => canvas.dispatchEvent(new Event("artready"))) : null;

  function resize() {
    dpr = Math.min(2.5, root.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); CY = H / 2;
  }
  const lens = (view, fov) => { V = view; S = (Math.min(W, H) / 2) / (2 * Math.tan(fov * D / 4)); };
  function project(v) {
    const z = V[6]*v[0] + V[7]*v[1] + V[8]*v[2];
    if (z < -0.7) return null;
    const k = 2 * S / (1 + z);
    return [W / 2 + (V[0]*v[0] + V[1]*v[1] + V[2]*v[2]) * k, CY - (V[3]*v[0] + V[4]*v[1] + V[5]*v[2]) * k];
  }
  function unproject(px, py) {
    const X = (px - W / 2) / S, Y = (CY - py) / S, r = X * X + Y * Y, k = 4 / (4 + r), z = (4 - r) / (4 + r);
    return [0, 1, 2].map(i => V[i] * X * k + V[3 + i] * Y * k + V[6 + i] * z);
  }
  const on = (p, m = 0) => p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;
  function path(points) {
    let last = null; ctx.beginPath();
    for (const v of points) {
      const p = project(v);
      if (p && last && (on(p, 300) || on(last, 300))) { ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); }
      last = p;
    }
    ctx.stroke();
  }
  function text(str, x, y, { color = "#9aa3c2", size = 12, align = "left", force = false, bold = false, font = "system-ui, sans-serif" } = {}) {
    ctx.font = `${bold ? 600 : 400} ${size}px ${font}`;
    const w = ctx.measureText(str).width, l = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    const box = [l - 2, y - size, l + w + 2, y + 3];
    if (!force && boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return false;
    boxes.push(box); ctx.textAlign = "left";
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(6,9,21,.75)"; ctx.strokeText(str, l, y); ctx.fillStyle = color; ctx.fillText(str, l, y);
    return true;
  }
  const circle = (M, lat, a = 0, b = 360, step = 3) => { const out = []; for (let l = a; l <= b + 1e-6; l += step) out.push(E.apply(M, E.unit(l, lat))); return out; };
  const meridian = (M, lon, lim) => { const out = []; for (let l = -lim; l <= lim + 1e-6; l += 3) out.push(E.apply(M, E.unit(lon, l))); return out; };

  function ground(alpha) {
    const p = [V[2], V[5], V[8]];                 // the zenith, seen from the phone
    ctx.fillStyle = `rgba(16,20,22,${alpha})`; ctx.beginPath();
    if (Math.abs(p[2]) < 0.004) {
      const n = Math.hypot(p[0], p[1]), dx = p[0] / n, dy = -p[1] / n, L = 4 * (W + H);
      const a = [W / 2 - dy * L, CY + dx * L], b = [W / 2 + dy * L, CY - dx * L];
      ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(b[0] - dx * L, b[1] - dy * L); ctx.lineTo(a[0] - dx * L, a[1] - dy * L); ctx.fill();
      return;
    }
    const cx = W / 2 + 2 * p[0] / p[2] * S, cy = CY - 2 * p[1] / p[2] * S, r = 2 / Math.abs(p[2]) * S;
    ctx.arc(cx, cy, r, 0, 2 * Math.PI);
    if (p[2] > 0) { ctx.rect(-10, -10, W + 20, H + 20); ctx.fill("evenodd"); } else ctx.fill();
  }

  /* A soft skyline. The heights are made up; the flat line under it is the true horizon. */
  const hill = (az) => 0.55 + 0.5 * Math.sin(az * 0.11 + 1) + 0.35 * Math.sin(az * 0.37 + 2) + 0.45 * Math.max(0, Math.sin(az * 1.3) * Math.sin(az * 0.21)) + 0.12 * Math.sin(az * 5.1);
  function skyline() {
    ctx.fillStyle = "#05080a";
    for (let a = 0; a < 360; a += 1) {
      const q = [E.unit(-a, -0.2), E.unit(-a, Math.max(0.1, hill(a))), E.unit(-a - 1.08, Math.max(0.1, hill(a + 1))), E.unit(-a - 1.08, -0.2)].map(project);
      if (q.some(p => !p) || !q.some(p => on(p, 60))) continue;
      ctx.beginPath(); ctx.moveTo(...q[0]); for (const p of q.slice(1)) ctx.lineTo(...p); ctx.fill();
    }
  }
  /* The belt the planets keep to: 8 degrees either side of the Sun's path. */
  function zodiacBand(F, zodiac) {
    for (let s = 0; s < 12; s++) for (let h = 0; h < 30; h += 15) {
      const edge = []; for (let a = 0; a <= 15; a += 2.5) edge.push([a, 8]); for (let a = 15; a >= 0; a -= 2.5) edge.push([a, -8]);
      const q = edge.map(([l, b]) => project(E.apply(F.ecl2hor, E.unit(s * 30 + h + l, b)))); if (q.some(p => !p) || !q.some(p => on(p, 400))) continue;
      ctx.fillStyle = s % 2 ? "rgba(242,207,122,.10)" : "rgba(242,207,122,.18)"; ctx.beginPath(); ctx.moveTo(...q[0]); for (const p of q.slice(1)) ctx.lineTo(...p); ctx.fill();
    }
    ctx.strokeStyle = COLOR.tropical; ctx.lineWidth = 1; ctx.globalAlpha = 0.55; path(circle(F.ecl2hor, 8)); path(circle(F.ecl2hor, -8)); for (let l = 0; l < 360; l += 30) path(meridian(F.ecl2hor, l, 8)); ctx.globalAlpha = 1;
    for (let s = 0; s < 12; s++) { const p = project(E.apply(F.ecl2hor, E.unit(s * 30 + 15, 5.2))); if (on(p)) text(SIGNS[s], p[0], p[1], { color: COLOR.tropical, size: 14, align: "center", font: "Georgia, serif" }); }
    if (!zodiac) return;
    const M = E.mul(F.j2hor, E.rotX(-E.EPS_J2000)), c = "#8fd0c0"; ctx.strokeStyle = c; ctx.lineWidth = 2;
    data.ecliptic.forEach(([name, from, to]) => {
      const tick = [-13, -8].map(b => E.apply(M, E.unit(from, b))); path(tick); path(circle(M, -10.5, from + 0.6, to - 0.6, 2));
      const p = project(E.apply(M, E.unit((from + to) / 2, -12.5))); if (on(p)) text(name, p[0], p[1], { color: c, size: 13, align: "center" });
    });
  }

  function grid(kind, M, fov, F, { faint = false, color = COLOR[kind], signsOnly = false, tag = "" } = {}) {
    const wide = fov > 75, zod = kind === "tropical" || kind === "sidereal";
    const dLat = wide ? 30 : 10, dLon = wide ? 30 : kind === "equatorial" ? 15 : 10;
    ctx.strokeStyle = color;
    if (!signsOnly) {
      ctx.lineWidth = 1; ctx.globalAlpha = faint ? 0.15 : 0.26;
      for (let l = -90 + dLat; l < 90; l += dLat) if (l) path(circle(M, l));
      for (let l = 0; l < 360; l += dLon) path(meridian(M, l, l % 30 ? 70 : 87));
    } else { ctx.lineWidth = 1; ctx.globalAlpha = 0.6; for (let l = 0; l < 360; l += 30) path(meridian(M, l, 12)); }
    ctx.globalAlpha = 0.9; ctx.lineWidth = 2; path(circle(M, 0)); ctx.globalAlpha = 1;
    const c = E.toLonLat(E.apply(E.transpose(M), [V[6], V[7], V[8]]));
    if (zod) for (let s = 0; s < 12; s++) {
      const p = project(E.apply(M, E.unit(s * 30 + 15, signsOnly ? (kind === "sidereal" ? -5 : 5) : 3)));
      if (on(p)) text(SIGNS[s] + tag, p[0], p[1], { color, size: 14, align: "center", font: "Georgia, serif" });
    }
    if (signsOnly) return;
    const lat0 = Math.max(-60, Math.min(60, Math.round(c.lat / dLat) * dLat)), lon0 = Math.round(c.lon / dLon) * dLon;
    for (let l = 0; l < 360; l += dLon) {
      const p = project(E.apply(M, E.unit(l, lat0)));
      if (!on(p, -8)) continue;
      const az = E.norm360(-l);
      const label = kind === "equatorial" ? `${l / 15}h` : kind === "horizon" ? `${az}°` : zod ? (l % 30 ? `${l % 30}°` : `0° ${SIGNS[l / 30]}`) : `${l}°`;
      text(label, p[0] + 4, p[1] - 4, { color, size: 11 });
    }
    for (let l = -90 + dLat; l < 90; l += dLat) {
      const p = project(E.apply(M, E.unit(lon0, l)));
      if (on(p, -8) && l !== lat0) text(fmt(l), p[0] + 4, p[1] - 4, { color, size: 11 });
    }
  }

  function moon(p, r, F, m, s, lit) {
    const k = s[0]*m[0] + s[1]*m[1] + s[2]*m[2], t = s.map((q, i) => q - k * m[i]);   // toward the Sun, along the sky
    const a = Math.atan2(-(V[3]*t[0] + V[4]*t[1] + V[5]*t[2]), V[0]*t[0] + V[1]*t[1] + V[2]*t[2]);
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
    ctx.fillStyle = "#3a3f55"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    ctx.fillStyle = BODY.Moon; ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, Math.abs(2 * lit - 1) * r, r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); ctx.fill(); ctx.restore();
  }

  /* s: {view, fov, F, grid, zodiac (matrix for another year), bodies, extras, figures, names, pair, target, selected, stars} */
  function draw(s) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); CY = s.cy ?? H / 2; lens(s.view, s.fov); boxes = [];
    const F = s.F, hits = [];
    ctx.fillStyle = "#070b1d"; ctx.fillRect(0, 0, W, H);
    if (art && s.art && s.art !== "none") art.draw(ctx, s.art, s.ink, F, V, S, CY, W, H);
    if (s.band) zodiacBand(F, s.bandReal);
    const own = s.art === "hawaiian_starlines" || s.art === "arabic_al-sufi" ? sets[s.art] : null;      // another people's sky has its own lines
    if (s.figures) {
      ctx.strokeStyle = s.art && s.art !== "none" ? "#6fb6c8" : "#5a689c"; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.75;
      if (own) for (const f of own) for (const l of f.lines) path(l.map(u => E.apply(F.j2hor, u)));
      else for (const f of figs) for (const l of f.units) path(l.map(u => E.apply(F.j2hor, u)));
      ctx.globalAlpha = 1;
    }
    if (s.borders) { ctx.strokeStyle = "#c06a72"; ctx.lineWidth = 1; ctx.globalAlpha = 0.6; ctx.setLineDash([3, 4]); for (const l of borders) path(l.map(u => E.apply(F.j2hor, u))); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (!s.band && s.grid !== "tropical" && s.grid !== "sidereal") { ctx.strokeStyle = COLOR.tropical; ctx.globalAlpha = 0.3; ctx.lineWidth = 1; ctx.setLineDash([4, 6]); path(circle(F.ecl2hor, 0)); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (s.both) { grid("sidereal", s.both.sidereal, s.fov, F, { signsOnly: true }); grid("tropical", s.both.tropical, s.fov, F, { signsOnly: true }); }
    else if (s.grid !== "none" && s.grid !== "horizon") grid(s.grid, A.toHorizon(s.grid, F), s.fov, F);

    const M = E.mul(V, F.j2hor), limit = s.fov > 100 ? 4.8 : s.fov > 70 ? 5.4 : 6.1, big = Math.min(1.6, Math.max(0.85, Math.sqrt(60 / s.fov)));
    const label = [], named = s.fov > 100 ? 1.3 : s.fov > 70 ? 2.1 : s.fov > 40 ? 3 : 4.6;
    for (let i = 0; i < data.stars.length; i++) {
      const st = data.stars[i]; if (st[2] > limit) break;
      const a = U[3*i], b = U[3*i+1], c = U[3*i+2], z = M[6]*a + M[7]*b + M[8]*c;
      if (z < 0) continue;
      const k = 2 * S / (1 + z), x = W / 2 + (M[0]*a + M[1]*b + M[2]*c) * k, y = CY - (M[3]*a + M[4]*b + M[5]*c) * k;
      if (x < -5 || x > W + 5 || y < -5 || y > H + 5) continue;
      const r = Math.max(0.55, 4.4 * 10 ** (-0.105 * (st[2] + 1.4))) * big;
      ctx.globalAlpha = st[2] > 4.5 ? 0.6 : 1; ctx.fillStyle = starColor(st[3]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (st[2] < 5.6) hits.push({ x, y, r, mag: st[2], star: i });
      const nm = s.alias && s.alias.get(i) || st[5]; if (s.names && nm && st[2] < named) label.push([nm, x + r + 4, y + 4, st[2]]);
    }
    ctx.globalAlpha = 1;
    for (const o of s.extras) {
      const p = project(o.v); if (!on(p)) continue;
      ctx.strokeStyle = "#7f8bb5"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, 7); ctx.stroke();
      hits.push({ x: p[0], y: p[1], r: 9, mag: 2.5, obj: o });
      if (s.fov <= 80) label.push([o.name, p[0] + 12, p[1] + 4]);
    }
    const sun = s.bodies.find(o => o.name === "Sun"), marks = [];
    for (const o of s.bodies) {
      const p = project(o.v); if (!on(p, 10)) continue;
      const r = o.name === "Sun" ? 13 : o.name === "Moon" ? Math.max(10, 0.26 * D * S) : Math.max(3, 7.5 - (o.mag + 4) * 0.55);
      if (o.name === "Moon") moon(p, r, F, o.v, sun.v, s.lit);
      else {
        const g = ctx.createRadialGradient(p[0], p[1], r * 0.4, p[0], p[1], r * 2.6); g.addColorStop(0, BODY[o.name] + "88"); g.addColorStop(1, BODY[o.name] + "00");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], r * 2.6, 0, 7); ctx.fill();
        ctx.fillStyle = BODY[o.name]; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill();
      }
      hits.push({ x: p[0], y: p[1], r, mag: -5, obj: o }); marks.push([o.name, p[0] + r + 5, p[1] + 5, BODY[o.name]]);
    }
    if (s.hills) { ground(0.8); skyline(); } else ground(0.62);
    if (s.grid === "horizon" && !s.both) grid("horizon", [1, 0, 0, 0, 1, 0, 0, 0, 1], s.fov, F);
    ctx.strokeStyle = COLOR.horizon; ctx.lineWidth = 2; ctx.globalAlpha = 0.8; path(circle([1, 0, 0, 0, 1, 0, 0, 0, 1], 0)); ctx.globalAlpha = 1;
    ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].forEach((n, i) => {
      const p = project(E.unit(-45 * i, 0)); if (on(p)) text(n, p[0], p[1] + 20, { color: "#cfe8de", size: n.length > 1 ? 13 : 18, align: "center", bold: true, force: true });
    });
    for (const m of marks) text(m[0], m[1], m[2], { color: m[3], size: 14, bold: true, force: true });
    const names = (some) => { for (const l of label) if (some(l[3] ?? 2.5)) text(l[0], l[1], l[2], { color: "#c8d0ea", size: 12 }); };
    names(m => m < 1.8);                                      // bright stars first, then figures, then the rest
    if (s.names) for (const f of own ? own.filter(q => q.mid).map(q => ({ name: q.name, v: E.apply(F.j2hor, q.mid) })) : s.figCentres) {
      const p = project(f.v); if (!on(p, -10)) continue;
      if ([0, 20, -20, 40, -40].some(dy => text(f.name, p[0], p[1] + dy, { color: "#8fc3d6", size: 15, align: "center", font: "Georgia, serif" })) && f.o) hits.push({ x: p[0], y: p[1] - 5, r: 12, mag: 4, obj: f.o });
    }
    names(m => m >= 1.8);
    if (s.pair) {
      const [a, b] = s.pair, w = Math.acos(Math.max(-1, Math.min(1, a[0]*b[0] + a[1]*b[1] + a[2]*b[2]))), pts = [];
      for (let i = 0; i <= 40; i++) { const t = i / 40, p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w); pts.push(a.map((x, k) => p * x + q * b[k])); }
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); path(pts); ctx.setLineDash([]);
    }
    if (s.selected) { const p = project(s.selected); if (on(p, 20)) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], 17, 0, 7); ctx.stroke(); } }
    const cx = W / 2, cy = CY;
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(cx + x * 7, cy + y * 7); ctx.lineTo(cx + x * 17, cy + y * 17); } ctx.stroke();
    if (s.target) {
      const t = s.target, f = V[6]*t[0] + V[7]*t[1] + V[8]*t[2], ang = Math.acos(Math.max(-1, Math.min(1, f))) / D;
      if (ang > 3) {
        const a = Math.atan2(-(V[3]*t[0] + V[4]*t[1] + V[5]*t[2]), V[0]*t[0] + V[1]*t[1] + V[2]*t[2]), R = Math.min(W, H) * 0.3;
        ctx.save(); ctx.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.rotate(a); ctx.fillStyle = "#ffd479";
        ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.fill(); ctx.restore();
        const q = R - 34; text(`${Math.round(ang)}°`, cx + Math.cos(a) * q, cy + Math.sin(a) * q + 5, { color: "#ffd479", size: 15, align: "center", bold: true, force: true });
      } else { ctx.strokeStyle = "#ffd479"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.stroke(); }
    }
    return hits;
  }
  /* What a finger at (x, y) meant: near wins, and brighter things reach further. */
  function pick(hits, x, y) {
    let best = null, score = Infinity;
    for (const h of hits) {
      const d = Math.max(0, Math.hypot(h.x - x, h.y - y) - h.r); if (d > 30) continue;
      const q = d + 5 * Math.max(-1, h.mag); if (q < score) { score = q; best = h; }
    }
    return best;
  }
  return { art, resize, draw, pick, project, unproject, lens, scale: () => S, size: () => [W, H], centre: () => [W / 2, CY] };
}
root.SkyRender = { Renderer, COLOR, BODY, starColor };
})(self);
