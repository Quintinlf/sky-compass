/* "Us and it": a constellation from the side, a star's light, and Earth's speed toward it. */
(function (root) {
"use strict";
const E = root.SkyEphemeris, A = root.Astro, D = Math.PI / 180;
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

/* Figure corners matched to catalogue stars: [{name, ly, u, bv, mag}], and lines as index pairs. */
function solid(fig, stars) {
  const pts = [], key = new Map(), lines = [];
  const near = (ra, dec) => {
    const u = E.unit(ra, dec); let best = Math.cos(0.15 * D), hit = null;
    for (const s of stars) { if (Math.abs(s[1] - dec) > 0.2) continue; const d = dot(u, E.unit(s[0], s[1])); if (d > best) { best = d; hit = s; } }
    return hit;
  };
  for (const l of fig.lines) {
    let last = null;
    for (const [ra, dec] of l) {
      const id = `${ra},${dec}`;
      if (!key.has(id)) { const s = near(ra, dec); key.set(id, s && s[4] ? pts.push({ name: s[5], ly: s[4], u: E.unit(s[0], s[1]), bv: s[3], mag: s[2] }) - 1 : -1); }
      const i = key.get(id); if (i >= 0 && last != null && last >= 0) lines.push([last, i]); last = i;
    }
  }
  return { pts, lines, missing: [...key.values()].filter(i => i < 0).length };
}
/* Camera leaves Earth and swings round the figure by `turn` degrees (0 = the view from here). */
function sideView(sol, turn) {
  const ds = sol.pts.map(p => p.ly).sort((a, b) => a - b), dist = ds[Math.floor(ds.length / 2)];
  const c = E.normalize(sol.pts.reduce((a, p) => a.map((x, i) => x + p.u[i]), [0, 0, 0]));
  const east = E.normalize(E.cross([0, 0, 1], c)), north = E.cross(c, east), right0 = east.map(x => -x);   // north up, west to the right
  const t = turn * D, far = dist * (1 + 2.5 * Math.sin(t)), f = c.map((x, i) => x * Math.cos(t) + right0[i] * Math.sin(t));
  const right = right0.map((x, i) => x * Math.cos(t) - c[i] * Math.sin(t)), cam = c.map((x, i) => x * dist - f[i] * far);
  const see = (p) => { const q = p.map((x, i) => x - cam[i]), z = Math.max(dist * 0.05, dot(q, f)); return [dot(q, right) / z, dot(q, north) / z]; };
  return { stars: sol.pts.map(p => see(p.u.map(x => x * p.ly))), earth: turn > 1 ? see([0, 0, 0]) : null, dist };
}
function drawSide(canvas, sol, turn) {
  const dpr = Math.min(2.5, root.devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight, g = canvas.getContext("2d");
  if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const v = sideView(sol, turn), roll = H > W ? -turn * D : 0, box = (ps) => [Math.min(...ps.map(p => p[0])), Math.min(...ps.map(p => p[1])), Math.max(...ps.map(p => p[0])), Math.max(...ps.map(p => p[1]))];
  const spin = ([x, y]) => [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];   // on a tall screen, end with Earth at the foot
  v.stars = v.stars.map(spin); if (v.earth) v.earth = spin(v.earth);
  let b = box(v.stars);
  if (v.earth) { const w = Math.min(1, Math.max(0, (turn - 1) / 25)), e = box([...v.stars, v.earth]); b = b.map((x, i) => x + (e[i] - x) * w); }
  const pad = 44, s = Math.min((W - 2 * pad) / (b[2] - b[0] || 1), (H - 2 * pad) / (b[3] - b[1] || 1));
  const at = (p) => [W / 2 + (p[0] - (b[0] + b[2]) / 2) * s, H / 2 - (p[1] - (b[1] + b[3]) / 2) * s];
  const P = v.stars.map(at), earth = v.earth && at(v.earth);
  if (earth) { g.strokeStyle = "rgba(156,194,255,.22)"; g.lineWidth = 1; for (const p of P) { g.beginPath(); g.moveTo(...earth); g.lineTo(...p); g.stroke(); } }
  g.strokeStyle = "#7886bd"; g.lineWidth = 1.5; for (const [i, j] of sol.lines) { g.beginPath(); g.moveTo(...P[i]); g.lineTo(...P[j]); g.stroke(); }
  const boxes = [], put = (str, x, y, color) => {
    g.font = "12px system-ui, sans-serif"; const w = g.measureText(str).width; if (x + w > W - 4) x -= w + 18;
    const q = [x - 2, y - 11, x + w + 2, y + 4]; if (boxes.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1])) return;
    boxes.push(q); g.fillStyle = color; g.fillText(str, x, y); };
  if (earth) { g.fillStyle = "#7fb8a4"; g.beginPath(); g.arc(...earth, 6, 0, 7); g.fill(); put("You are here", earth[0] - 14, earth[1] + 22, "#bfe3d6"); }
  sol.pts.map((p, i) => i).sort((i, j) => sol.pts[i].mag - sol.pts[j].mag).forEach(i => {
    const p = sol.pts[i]; g.fillStyle = root.SkyRender.starColor(p.bv); g.beginPath(); g.arc(...P[i], Math.max(2, 5.5 - p.mag * 0.9), 0, 7); g.fill();
    if (p.name) put(`${p.name} ${Math.round(p.ly).toLocaleString()}`, P[i][0] + 9, P[i][1] + 4, "#dfe4f5");
  });
}

const rainbow = [[380, "#6a00c8"], [440, "#2a3cff"], [490, "#00c8e0"], [530, "#2adf4a"], [580, "#ffe600"], [620, "#ff8a00"], [700, "#e00000"]];
function lightCurve(T) {
  const W = 320, H = 130, x = (nm) => (nm - 300) / 800 * W, pts = []; let top = 0;
  for (let nm = 300; nm <= 1100; nm += 10) { const b = A.planck(nm, T); pts.push([nm, b]); top = Math.max(top, b); }
  const peak = A.peakNm(T), d = pts.map(([n, b], i) => `${i ? "L" : "M"}${x(n).toFixed(1)} ${(104 - b / top * 92).toFixed(1)}`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calculated brightness by colour for ${Math.round(T)} kelvin"><defs><linearGradient id="vis" x1="${x(380)}" x2="${x(700)}" y1="0" y2="0" gradientUnits="userSpaceOnUse">
    ${rainbow.map(([n, c]) => `<stop offset="${(n - 380) / 320}" stop-color="${c}"/>`).join("")}</linearGradient></defs>
    <rect x="${x(380)}" y="8" width="${x(700) - x(380)}" height="96" fill="url(#vis)" opacity=".28"/><path d="${d}" fill="none" stroke="#e8ebf5" stroke-width="2"/>
    <line x1="0" x2="${W}" y1="104" y2="104" stroke="#3a4468"/>
    ${peak > 310 && peak < 1090 ? `<line x1="${x(peak)}" x2="${x(peak)}" y1="8" y2="104" stroke="#e8ebf5" stroke-dasharray="3 4"/>` : ""}
    <g fill="#9aa3c2" font-size="11"><text x="0" y="119">ultraviolet</text><text x="${(x(380) + x(700)) / 2}" y="119" text-anchor="middle">visible</text><text x="${W}" y="119" text-anchor="end">infrared</text></g></svg>`;
}
/* Earth's speed toward a star over the coming year; touch it to read any day. */
function yearPlot(host, jd, ra, dec, name) {
  const Y = A.yearOfMotion(jd, ra, dec), W = 320, H = 158, m = Math.max(...Y.map(p => Math.abs(p.kms)), 1), x = (i) => i / 365 * W, y = (k) => 72 - k / m * 52;
  const marks = [];
  for (let i = 1; i < Y.length; i++) for (const [a, n] of [[0, "conjunct"], [90, "square"], [-90, "square"], [180, "opposite"]]) {
    const p = C180(Y[i-1].elong - a), q = C180(Y[i].elong - a); if (p < 0 && q >= 0 && q - p < 20) marks.push([i, n]);
  }
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Earth's speed toward ${name} through the next year">
    <line x1="0" x2="${W}" y1="72" y2="72" stroke="#3a4468"/><text x="0" y="10" fill="#9aa3c2" font-size="11">moving toward it (light bluer)</text><text x="0" y="138" fill="#9aa3c2" font-size="11">moving away (light redder)</text>
    ${marks.map(([i, n]) => `<line x1="${x(i)}" x2="${x(i)}" y1="16" y2="126" stroke="#f2cf7a" stroke-dasharray="2 4" opacity=".7"/><text x="${Math.min(W - 22, Math.max(22, x(i)))}" y="${H - 5}" fill="#f2cf7a" font-size="11" text-anchor="middle">${n}</text>`).join("")}
    <path d="${Y.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.kms).toFixed(1)}`).join("")}" fill="none" stroke="#9cc2ff" stroke-width="2"/><line class="cur" y1="16" y2="126" stroke="#e8ebf5"/><circle class="dot" r="4.5" fill="#e8ebf5"/></svg><p class="read" aria-live="polite"></p>`;
  const cur = host.querySelector(".cur"), dt = host.querySelector(".dot"), read = host.querySelector(".read"), svg = host.querySelector("svg");
  const show = (i) => {
    const p = Y[i], day = new Date((p.jd - 2440587.5) * 864e5).toLocaleDateString([], { month: "short", day: "numeric" });
    cur.setAttribute("x1", x(i)); cur.setAttribute("x2", x(i)); dt.setAttribute("cx", x(i)); dt.setAttribute("cy", y(p.kms));
    read.textContent = `${i ? day : "Today"}: ${Math.abs(p.kms).toFixed(1)} km/s ${p.kms >= 0 ? "toward" : "away"}, Sun ${Math.round(Math.abs(p.elong))}° from it along the zodiac.`;
  };
  const move = (e) => { const r = svg.getBoundingClientRect(); show(Math.max(0, Math.min(365, Math.round((e.clientX - r.left) / r.width * 365)))); };
  svg.style.touchAction = "pan-y"; svg.addEventListener("pointerdown", move); svg.addEventListener("pointermove", move); show(0);
}
const C180 = root.SkyCore.wrap180;
root.SkyGeometry = { solid, sideView, drawSide, lightCurve, yearPlot };
})(self);
