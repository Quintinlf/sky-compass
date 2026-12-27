/* The star lab: a star's measured light, that light coming down through the air, and Orion as a moving network with its sigil. */
(function (root) {
"use strict";
const H = root.SkyHamilton, W = root.SkyWaves, $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const SAY = {
  H3: ["Hydrogen, red", 3], H4: ["Hydrogen, blue-green", 4], H5: ["Hydrogen, violet", 5], H6: ["Hydrogen, deep violet", 6],
  He4471: ["Helium", "Helium shows only in very hot stars. It was found in the Sun's light before anyone found it on Earth."], He5876: ["Helium, yellow", "The line that gave helium away in 1868, in sunlight."], He6678: ["Helium, red", "Another helium line."],
  HeII5411: ["Broken helium", "Helium that has lost an electron. Only the very hottest stars can do that."], MgII: ["Magnesium", "Magnesium missing one electron."], SiII: ["Silicon", "Silicon missing one electron: the stuff of sand and rock."], CII: ["Carbon", "Carbon missing one electron."], SiIII: ["Silicon, hotter", "Silicon missing two electrons, so a hotter star."],
  CaK: ["Calcium", "Calcium missing one electron. In stars this hot, some or all of it is cold gas between the stars, not the star."], Na: ["Sodium", "The colour of a yellow street lamp. In the blue stars this is mostly cold gas drifting in space between us and them."],
  O2: ["Our own oxygen", "This isn't the star. It's the air above the telescope: the oxygen you breathe, cutting its shape into starlight."],
  TiO7054: ["Titanium oxide", "A whole molecule. Molecules survive only in cool stars, and this one is what makes Betelgeuse's light so ragged."], TiO6159: ["Titanium oxide, orange", "Another edge of the same molecule."], CaII8542: ["Calcium, infrared", "Just beyond what your eye can see."], CaII8662: ["Calcium, infrared", "Just beyond what your eye can see."],
};
let L = null, frame = 0;
function open(app, data, name, view) {
  L = { app, data, name, view: view || "light", pick: null, turn: 0.5, tilt: 0.28, alt: 45, log: -6.26, star: true, going: !matchMedia("(prefers-reduced-motion: reduce)").matches, years: 0, span: 1, t: 0 };
  const o = app.find(name); if (o) L.alt = Math.max(5, Math.min(90, Math.round(Math.asin(app.vec(o)[2]) * 180 / Math.PI))); L.mag = o && o.mag;
  $("lab").hidden = false; draw();
}
function close() { cancelAnimationFrame(frame); $("lab").hidden = true; $("lab").innerHTML = ""; L = null; }
const star = (n) => L.data.orion.stars.find(s => s.name === n);
function draw() {
  cancelAnimationFrame(frame); const has = L.data.orion.spectra[L.name];
  $("lab").innerHTML = `<div class="in"><header><h2>${esc(L.name)}</h2><button id="labX" class="x" aria-label="Close the star lab">×</button></header>
    <div class="seg">${[["light", "Its light"], ["air", "Through the air"], ["net", "Orion in motion"], ["sigil", "Its sigil"]].map(([k, t]) => `<button data-v="${k}" aria-pressed="${L.view === k}">${t}</button>`).join("")}</div><div id="labIn"></div></div>`;
  $("labX").onclick = close; $("lab").querySelectorAll("[data-v]").forEach(b => b.onclick = () => { L.view = b.dataset.v; L.pick = null; $("lab").scrollTop = 0; draw(); });
  ({ light: has ? light : noLight, air, net, sigil })[L.view]();
}
const stars = () => `<div class="seg">${L.data.orion.stars.map(s => `<button data-s="${s.name}" aria-pressed="${s.name === L.name}">${s.name}</button>`).join("")}</div>`;
const wireStars = () => $("lab").querySelectorAll("[data-s]").forEach(b => b.onclick = () => { L.name = b.dataset.s; const o = L.app.find(L.name); L.mag = o && o.mag; L.pick = null; draw(); });
function noLight() { $("labIn").innerHTML = stars() + `<p>There's no measured spectrum of ${esc(L.name)} in the app. Pick another star.</p>`; wireStars(); }

/* ---- measured light ---- */
function graph(cv, sp, from, to, marks) {
  const dpr = Math.min(2.5, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext("2d"), x = (nm) => (nm - from) / (to - from) * w, band = 62, y = (f) => h - 24 - Math.min(1.12, f) / 1.12 * (h - band - 36); cv.width = w * dpr; cv.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const val = (nm0, nm1) => { let a = Math.max(0, Math.floor((nm0 - sp.from) / sp.step)), b = Math.min(sp.flux.length - 1, Math.ceil((nm1 - sp.from) / sp.step)), m = 9; for (let i = a; i <= b; i++) m = Math.min(m, sp.flux[i] / 1000); return m; };
  for (let i = 0; i < w; i++) { const nm = from + (to - from) * i / w, f = Math.max(0, Math.min(1, val(nm, nm + (to - from) / w))), c = nm > 380 && nm < 760 ? W.rgb(nm) : [96, 40, 44]; g.fillStyle = `rgb(${c.map(v => Math.round(v * f ** 1.6))})`; g.fillRect(i, 0, 1.3, band - 8); }
  g.strokeStyle = "#2a355c"; g.fillStyle = "#aab3cf"; g.font = "12.5px system-ui"; g.textAlign = "center"; const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find(s => (to - from) / s < 6.5); for (let t = Math.ceil(from / step) * step; t < to; t += step) { if (x(t) < 14 || x(t) > w - 14) continue; g.beginPath(); g.moveTo(x(t), band); g.lineTo(x(t), h - 20); g.stroke(); g.fillText(+t.toFixed(1), x(t), h - 6); }
  g.strokeStyle = "#e8ebf5"; g.lineWidth = 1.3; g.beginPath(); const a = Math.max(0, Math.floor((from - sp.from) / sp.step)), b = Math.min(sp.flux.length - 1, Math.ceil((to - sp.from) / sp.step)); for (let i = a; i <= b; i++) { const p = [x(sp.from + i * sp.step), y(sp.flux[i] / 1000)]; i === a ? g.moveTo(...p) : g.lineTo(...p); } g.stroke();
  for (const [nm, c, dash] of marks) { g.strokeStyle = c; g.lineWidth = 2; g.setLineDash(dash ? [5, 4] : []); g.beginPath(); g.moveTo(x(nm), 0); g.lineTo(x(nm), h - 20); g.stroke(); g.setLineDash([]); }
}
function light() {
  const sp = L.data.orion.spectra[L.name], end = sp.from + sp.step * sp.flux.length, cool = L.name === "Betelgeuse", k = L.pick, s = k && SAY[k], n = s && typeof s[1] === "number" ? s[1] : 0, seen = sp.lines && sp.lines[n];
  const theory = n ? H.line(n) : k && sp.seen[k].nm, zoom = k && !(k.startsWith("TiO") || k === "O2") ? 1.6 : 9;
  let say = `<p>This is ${esc(L.name)}'s own light, spread into its colours by a telescope in Chile. Each dark line is a colour that something took out. Tap one.</p>`;
  if (n) say = `<h3>${s[0]}: ${theory.toFixed(2)} nm</h3><p>The electron in a hydrogen atom can only sit on certain steps. The equation <b>H = p²/2m − e²/4πε₀r</b> puts step 2 at ${H.energy(2).toFixed(2)} eV and step ${n} at ${H.energy(n).toFixed(2)} eV. To climb between them an atom must take in light of exactly <b>${theory.toFixed(2)} nm</b>.</p>${ladder(n)}` +
    (seen && Math.abs(seen.kms) < 60 && !(n === 3 && !cool && Math.abs(seen.kms - sp.lines[5].kms) > 8) ? `<p>The dashed gold line is the equation. The green line is where the telescope saw it: <b>${seen.seen.toFixed(2)} nm</b>. The gap means the gas is moving ${Math.abs(seen.kms).toFixed(0)} km/s ${seen.kms > 0 ? "away from" : "toward"} us. In stars with strong winds, part of that is the wind.</p>` : cool ? `<p>In this file the star's own motion was already taken out, so the line falls right on the equation.</p><p>At about 3,800 K very few of Betelgeuse's hydrogen atoms have an electron already on step 2, so this line is narrow. Most of the cutting here is done by molecules, which hot stars like Rigel can't keep.</p>` : `<p>The line's place is spoiled here. Gas blowing off the star glows in this same colour and fills it in.</p>`);
  else if (s) say = `<h3>${s[0]}: ${theory.toFixed(1)} nm</h3><p>${s[1]}</p>`;
  $("labIn").innerHTML = stars() + `<canvas id="spec" style="height:250px" role="img" aria-label="Measured spectrum of ${esc(L.name)}"></canvas><div class="seg">${k ? `<button data-k="">Whole rainbow</button>` : ""}${Object.entries(sp.seen).sort((a, b) => a[1].nm - b[1].nm).map(([id]) => `<button data-k="${id}" aria-pressed="${id === k}">${SAY[id][0]}</button>`).join("")}</div>${say}
    <p class="note">${cool ? "Its true brightness at each colour, scaled so the top is 1. The blue part isn't in this file." : "The star's overall colour has been levelled out so the lines stand out: 1 means nothing missing."} Measured with ${esc(sp.instrument)}${sp.date ? `, ${sp.date}` : ""}. Based on data obtained from the ESO Science Archive Facility, programme ${esc(sp.programme)}, CC BY 4.0, smoothed.</p>`;
  graph($("spec"), sp, k ? theory - zoom : sp.from, k ? theory + zoom : cool ? 900 : Math.min(end, 690), k ? [[theory, "#f2cf7a", true], ...(seen && n && Math.abs(seen.kms) < 60 && !(n === 3 && Math.abs(seen.kms - sp.lines[5].kms) > 8) ? [[seen.seen, "#7fd6a8"]] : [])] : []);
  $("lab").querySelectorAll("[data-k]").forEach(b => b.onclick = () => { L.pick = b.dataset.k || null; light(); }); wireStars();
}
function ladder(n) {
  const y = (e) => 14 + (-e / 3.6) * 104, c = W.rgb(H.line(n)); return `<svg viewBox="0 0 340 132" role="img" aria-label="Hydrogen's steps 2 to 6, with the jump from 2 to ${n}">${[2, 3, 4, 5, 6].map(k => `<line x1="70" x2="270" y1="${y(H.energy(k))}" y2="${y(H.energy(k))}" stroke="${k === 2 || k === n ? "#e8ebf5" : "#46527f"}" stroke-width="2"/>${k < 5 || k === n ? `<text x="62" y="${y(H.energy(k)) + 4}" fill="#aab3cf" font-size="12" text-anchor="end">step ${k}</text>` : ""}`).join("")}
    <line x1="170" x2="170" y1="${y(H.energy(2)) - 2}" y2="${y(H.energy(n)) + 8}" stroke="rgb(${c})" stroke-width="4"/><path d="M162 ${y(H.energy(n)) + 11} L170 ${y(H.energy(n)) + 2} L178 ${y(H.energy(n)) + 11}" fill="rgb(${c})"/><text x="184" y="${(y(H.energy(2)) + y(H.energy(n))) / 2 + 8}" fill="#e8ebf5" font-size="13">${(H.energy(n) - H.energy(2)).toFixed(2)} eV</text></svg>`;
}

/* ---- through the air ---- */
const metres = (m) => m < 1e-9 ? `${+(m * 1e12).toPrecision(2)} pm` : m < 1e-6 ? `${+(m * 1e9).toPrecision(3)} nm` : m < 1e-3 ? `${+(m * 1e6).toPrecision(2)} µm` : m < 1e-2 ? `${+(m * 1e3).toPrecision(2)} mm` : m < 1 ? `${+(m * 100).toPrecision(2)} cm` : `${+m.toPrecision(2)} m`;
const hertz = (f) => { const u = [[1e18, "EHz"], [1e15, "PHz"], [1e12, "THz"], [1e9, "GHz"], [1e6, "MHz"], [1e3, "kHz"]].find(q => f >= q[0]) || [1, "Hz"]; return `${+(f / u[0]).toPrecision(3)} ${u[1]}`; };
const ev = (e) => e >= 1e6 ? `${+(e / 1e6).toPrecision(2)} MeV` : e >= 1e3 ? `${+(e / 1e3).toPrecision(2)} keV` : e >= 0.01 ? `${+e.toPrecision(3)} eV` : `${(e).toExponential(1).replace("e-", " × 10⁻").replace(/⁻(\d+)$/, (_, d) => "⁻" + [...d].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join(""))} eV`;
function air() {
  const pair = ["Rigel", "Betelgeuse"]; if (!pair.includes(L.name)) L.name = "Rigel"; L.mag = L.app.find(L.name).mag;
  $("lab").querySelector("h2").textContent = L.name;
  $("labIn").innerHTML = `<div class="seg">${pair.map(n => `<button data-s="${n}" aria-pressed="${n === L.name}">${n}</button>`).join("")}<button id="go" aria-pressed="${L.going}">${L.going ? "Pause" : "Play"}</button></div><canvas id="air3" style="height:min(56vh,470px);border-radius:14px" role="img" aria-label="Light coming down from ${esc(L.name)} through the layers of the air to you"></canvas><p class="note">Drag to turn it. Not to scale: the waves are drawn millions of times too long, and the layers are squeezed together.</p>
    <div class="seg"><button id="vis" aria-pressed="${L.star}">Starlight you can see</button><button id="any" aria-pressed="${!L.star}">Any wavelength</button></div>
    ${L.star ? "" : `<label class="field">Gamma rays to radio<input id="wl" type="range" min="-13" max="2" step="0.02" value="${L.log}"></label>`}<label class="field"><span>Height of the star: <b id="altv"></b></span><input id="alt" type="range" min="3" max="90" step="1" value="${L.alt}"></label><div id="airSay"></div>`;
  const cv = $("air3"), say = () => {
    $("altv").textContent = `${L.alt}°`; const T = star(L.name).T, m = 10 ** L.log;
    if (L.star) { const p = W.photons(L.mag, T, L.alt), blue = W.through(440, L.alt), red = W.through(650, L.alt), round = (n) => (+n.toPrecision(1)).toLocaleString();
      $("airSay").innerHTML = `<p>About <b>${round(p.here)}</b> grains of its light enter your eye each second. Without air it would be about ${round(p.above)}.</p><p>The air lets through ${Math.round(red * 100)}% of its red light but ${Math.round(blue * 100)}% of its blue, crossing ${W.airmass(L.alt).toFixed(1)} times as much air as straight up. ${L.alt < 15 ? "So low down, any star turns redder and dimmer." : "Lower the star and watch the blue go first."}</p><p class="note">Calculated for a clear night at sea level and a wide-open pupil, treating the star as a plain glowing body. The method matches the extinction measured at ESO's Paranal observatory. Haze and city air take more.</p>`;
    } else { const b = W.band(m); $("airSay").innerHTML = `<h3>${b.name}</h3><dl><div><dt>Wavelength</dt><dd>${metres(m)}</dd></div><div><dt>Frequency</dt><dd>${hertz(299792458 / m)}</dd></div><div><dt>Energy of one grain of it</dt><dd>${ev(1.239842e-6 / m)}</dd></div><div><dt>Where the air stops it</dt><dd>${b.stop ? `about ${b.stop} km up` : "It reaches the ground"}<small>${b.why}</small></dd></div></dl><p class="note">Heights are rough. This shows what the air would do. ${L.name} doesn't shine in every one of these: most of its light is ${T > 7000 ? "ultraviolet and visible" : "near infrared and visible"}.</p>`; }
  };
  let last = performance.now(); const loop = (now) => { if (!L || L.view !== "air") return; if (L.going) L.t += Math.min(0.1, (now - last) / 1000); last = now; W.scene(cv, { turn: L.turn, tilt: L.tilt, alt: L.alt, star: star(L.name), m: L.star ? null : 10 ** L.log, t: L.t }); if (L.going) frame = requestAnimationFrame(loop); }, once = () => { if (!L.going) loop(performance.now()); };
  let grab = null; cv.onpointerdown = (e) => { grab = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = (e) => { if (!grab) return; L.turn += (e.clientX - grab[0]) * 0.008; L.tilt = Math.max(0.03, Math.min(1.2, L.tilt + (e.clientY - grab[1]) * 0.005)); grab = [e.clientX, e.clientY]; once(); }; cv.onpointerup = cv.onpointercancel = () => { grab = null; };
  $("go").onclick = () => { L.going = !L.going; air(); }; $("vis").onclick = () => { L.star = true; air(); }; $("any").onclick = () => { L.star = false; air(); };
  if ($("wl")) $("wl").oninput = (e) => { L.log = +e.target.value; say(); once(); }; $("alt").oninput = (e) => { L.alt = +e.target.value; say(); once(); };
  $("lab").querySelectorAll("[data-s]").forEach(b => b.onclick = () => { L.name = b.dataset.s; cancelAnimationFrame(frame); air(); }); say(); cancelAnimationFrame(frame); loop(last);
}

/* ---- Orion as a network ---- */
const FIG = [["Meissa", "Betelgeuse"], ["Meissa", "Bellatrix"], ["Betelgeuse", "Bellatrix"], ["Betelgeuse", "Alnitak"], ["Bellatrix", "Mintaka"], ["Mintaka", "Alnilam"], ["Alnilam", "Alnitak"], ["Alnitak", "Saiph"], ["Mintaka", "Rigel"], ["Rigel", "Saiph"]];
const sci = (n) => { const e = Math.floor(Math.log10(Math.abs(n))); return e < 6 ? Math.round(n).toLocaleString() : `${(n / 10 ** e).toFixed(1)} × 10${[...String(e)].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")}`; };
function net() {
  const S = L.data.orion.stars.map(H.place), E = H.hamiltonian(S);
  $("lab").querySelector("h2").textContent = "Orion in motion";
  $("labIn").innerHTML = `<svg id="netS" viewBox="-13 -13 26 26" style="background:#070b1c;border-radius:14px" role="img" aria-label="Orion's shape at the chosen time"></svg><label class="field"><span id="yrs"></span><input id="yr2" type="range" min="-1000" max="1000" step="10" value="${L.years / 1000}"></label>
    <p>These stars are not fixed to each other. Each has its own mass, distance and speed, and pulls on all the rest: <b>H = Σ p²/2m − Σ G·mᵢmⱼ/rᵢⱼ</b>. Slide to run that equation and watch the Hunter come apart.</p>
    <dl><div><dt>Energy in their motion</dt><dd>${sci(E.T)}<small>Suns × (km/s)², measured from the group's own centre</small></dd></div><div><dt>Energy in their pull</dt><dd>${sci(E.V)}</dd></div><div><dt>Motion beats pull by</dt><dd>about ${sci(+(E.T / -E.V).toPrecision(2))} times<small>So gravity isn't holding Orion together. It's a shape seen from here, by people alive now.</small></dd></div></dl>
    <p class="note">Left out: the Galaxy's own pull and the gas clouds, which matter more over a million years than these stars' pull on each other. Distances are uncertain, by a seventh for Alnitak. Betelgeuse may well have exploded before the end of the slider.</p>`;
  const go = () => {
    const X = L.years ? H.run(S, L.years, 60).end.map(s => s.x) : S.map(s => s.x), P = Object.fromEntries(S.map((s, i) => [s.name, H.see(X[i])])), N = Object.fromEntries(S.map(s => [s.name, H.see(s.x)]));
    const pair = (Q, st) => FIG.map(([a, b]) => `<line x1="${Q[a][0]}" y1="${-Q[a][1]}" x2="${Q[b][0]}" y2="${-Q[b][1]}" ${st}/>`).join("");
    $("netS").innerHTML = pair(N, 'stroke="#2b3761" stroke-width=".1"') + pair(P, 'stroke="#6fa9bd" stroke-width=".14"') + S.map(s => { const p = P[s.name], c = s.name === "Betelgeuse" ? "#ffb071" : "#cfe0ff", belt = ["Mintaka", "Alnilam", "Alnitak"].indexOf(s.name); return `<circle cx="${p[0]}" cy="${-p[1]}" r="${0.16 + Math.sqrt(s.m) * 0.035}" fill="${c}"/><text x="${p[0] + (belt === 1 ? -0.6 : 0.6)}" y="${-p[1] + [-0.35, 0.3, 0.95][belt] || -p[1] + 0.25}" font-size=".85" fill="#dfe5f5" text-anchor="${belt === 1 ? "end" : "start"}">${s.name}</text>`; }).join("");
    const y = L.years; $("yrs").textContent = y ? `${Math.abs(y).toLocaleString()} years ${y > 0 ? "from now" : "ago"}` : "Today";
  };
  $("yr2").oninput = (e) => { L.years = +e.target.value * 1000; go(); }; go();
}

/* ---- the sigil ---- */
function sigil() {
  const G = H.sigil(L.data.orion.stars, L.data.orion.spectra, L.span * 1e6), pts = G.strokes.flatMap(s => s.pts), x0 = Math.min(...pts.map(p => p[0])) - 1.2, x1 = Math.max(...pts.map(p => p[0])) + 1.2, y0 = Math.min(...pts.map(p => p[1])) - 1.2, y1 = Math.max(...pts.map(p => p[1])) + 1.2;
  const d = (P) => "M" + P.map(p => `${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`).join("L"), top = G.links[0].bind;
  $("lab").querySelector("h2").textContent = "Orion's sigil";
  $("labIn").innerHTML = `<svg id="sig" viewBox="${x0} ${-y1} ${x1 - x0} ${y1 - y0}" style="background:#070b1c;border-radius:14px;max-height:64vh" role="img" aria-label="A drawing made of eight star paths, rippled by their hydrogen lines">
    ${G.strokes.map(s => s.ghosts.map(g => `<path d="${d(g)}" fill="none" stroke="#8fa8ff" stroke-opacity=".13" stroke-width=".1"/>`).join("")).join("")}
    ${G.links.map((l, i) => `<g data-t="l${i}"><path d="${d([l.from, l.to])}" stroke="transparent" stroke-width=".7"/><path d="${d([l.from, l.to])}" stroke="#7fd6a8" stroke-opacity=".75" stroke-width="${(0.03 + 0.13 * Math.sqrt(l.bind / top)).toFixed(3)}"/></g>`).join("")}
    ${G.strokes.map((s, i) => `<g data-t="s${i}"><path d="${d(s.pts)}" fill="none" stroke="transparent" stroke-width="1.1"/><path d="${d(s.pts)}" fill="none" stroke="${s.name === "Betelgeuse" ? "#ffb071" : "#f2cf7a"}" stroke-width=".17" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${s.now[0]}" cy="${-s.now[1]}" r=".2" fill="#fff"/></g>`).join("")}</svg>
    <div id="sigSay"><p>Tap any stroke to see the measurement that made it.</p></div><label class="field"><span>Time drawn: ${L.span.toFixed(1)} million years each way</span><input id="span" type="range" min="0.2" max="2" step="0.1" value="${L.span}"></label>
    <h3>How it's made</h3><p><b>Gold strokes</b> are the paths these stars take across our sky, from the network's equation. <b>The dip in each</b> is the star's measured hydrogen line, from the atom's equation: a deeper line bends the stroke further. <b>Green lines</b> join the seven pairs that pull on each other hardest. <b>The faint blue</b> is how unsure the measurements are. No letters and no squares. Chosen by hand: the scale, the time span, which hydrogen line to use, and stopping at seven pairs.</p>
    <h3>What that does and doesn't mean</h3><p>The inputs and both equations are real physics. Joining them into one drawing was a choice, made by us. Physics gives the drawing no power or meaning. If it has one, it comes from what you do with it.</p><div class="acts"><button id="save">Save the drawing</button></div>`;
  const tell = (t) => { if (t[0] === "l") { const l = G.links[+t.slice(1)]; return `<p><b>${l.a} and ${l.b}.</b> About ${Math.round(l.pc * 3.2616).toLocaleString()} light-years apart. Their pull is worth ${l.bind.toPrecision(2)} Suns × (km/s)².</p>`; }
    const s = G.strokes[+t.slice(1)], m = star(s.name); return `<p><b>${s.name}.</b> Moves ${Math.hypot(...m.pm).toFixed(1)} thousandths of an arcsecond a year across our sky and ${m.rv.toFixed(0)} km/s away from us. About ${Math.round(m.pc * 3.2616).toLocaleString()} light-years off, ${m.mass} Suns. ${s.ripple ? `Its ${s.name === "Betelgeuse" ? "red" : "violet"} hydrogen line takes out ${Math.round(s.depth * 100)}% of the light there.` : "No measured spectrum in the app, so its stroke has no dip."}</p><p class="note">${esc(m.from)}.</p>`; };
  $("sig").querySelectorAll("[data-t]").forEach(g => { g.style.cursor = "pointer"; g.onclick = () => { $("sigSay").innerHTML = tell(g.dataset.t); }; });
  $("span").onchange = (e) => { L.span = +e.target.value; sigil(); };
  $("save").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString($("sig"))], { type: "image/svg+xml" })); a.download = "orion-sigil.svg"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
}
root.SkyLab = { open, close, SAY };
})(self);
