(function () {
"use strict";
const E = SkyEphemeris, C = SkyCore, A = Astro, O = Orient, G = SkyGeometry, { LESSONS, compass, fists } = SkyLessons;
const $ = (id) => document.getElementById(id), D = Math.PI / 180;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("skycompass." + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("skycompass." + k, JSON.stringify(v)); } catch {} } };
const jdNow = () => Date.now() / 864e5 + 2440587.5, dateOf = (jd) => new Date((jd - 2440587.5) * 864e5);
const clock = (jd) => dateOf(jd).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dist = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0]*b[0] + a[1]*b[1] + a[2]*b[2]))) / D;

let data, R, F, bodies = [], hits = [], figs = {}, dirty = true;
const S = { mode: "drag", view: O.viewFromAltAz(30, 180), fov: 60, grid: "horizon", offset: 0, figures: true, names: true, red: false, target: null, selected: null, tab: "where",
  place: store.get("place", null), fix: store.get("fix", { az: 0, alt: 0 }), year: null, both: false, playing: false, measure: null, pair: null, lesson: null, sideTurn: 0 };
const sensor = { raw: null, kind: null, at: 0 };
let declination = 0;

/* ---- things in the sky ---- */
const GRIDS = {
  horizon: { name: "Horizon", from: "Measured from you", why: "<b>Azimuth</b> is the compass direction and <b>altitude</b> the height above the horizon. Best for finding things tonight. The numbers change by the minute and with every place, because they turn with you." },
  equatorial: { name: "Equator", from: "Measured from Earth's spin", why: "<b>Declination</b> is Earth's latitude thrown onto the sky, and <b>right ascension</b> its longitude, in hours. A star keeps these numbers all night, so star charts use them. Zero hours is where the Sun crosses the equator in March." },
  tropical: { name: "Tropical", from: "Measured from Earth's orbit and the equinox", why: "<b>Zodiac longitude</b> runs along the Sun's yearly path. It starts at 0° Aries, the March equinox, where Earth's equator meets Earth's orbit. The signs are 30° of that circle each. No star sets where they begin." },
  sidereal: { name: "Sidereal", from: "Measured from the stars", why: "The same path, but pinned to the stars instead of the equinox. The two starts have drifted about 24° apart because Earth's axis slowly wobbles. This uses the Lahiri measure, common in India." },
  galactic: { name: "Galaxy", from: "Measured from the Milky Way", why: "<b>Galactic latitude</b> 0° is the plane of the Milky Way, and longitude 0° points at its centre, near the end of Sagittarius. This one tells you which way our own galaxy lies." },
  none: { name: "No grid", from: "Just the sky", why: "" } };
const starObj = (i) => { const s = data.stars[i], con = figs[s[7]];
  return { kind: "star", i, name: s[5] || (s[6] ? `${s[6]} in ${con ? con.name : s[7]}` : `Star HIP ${s[9]}`), ra: s[0], dec: s[1], mag: s[2], bv: s[3], ly: s[4], con: s[7], type: s[8] }; };
const POINTS = [["0° Aries", "tropical", 0, 0, "The March equinox: the start of the tropical zodiac"], ["0° Cancer", "tropical", 90, 0, "The June solstice point"], ["0° Libra", "tropical", 180, 0, "The September equinox point"], ["0° Capricorn", "tropical", 270, 0, "The December solstice point"],
  ["North celestial pole", "equatorial", 0, 90, "Where Earth's axis points"], ["South celestial pole", "equatorial", 0, -90, "Where the other end of Earth's axis points"]];
let extras = [], points = [];
function moonVec(FF, b) { const v = C.eclHor(FF, b.lon, b.lat), km = b.r > 1000 ? b.r : b.r * 149597870.7; return E.normalize([v[0], v[1], v[2] - 6371 / km]); }   // seen from the ground, not Earth's centre
function vecAt(o, FF, B) {
  if (o.kind === "body") return o.name === "Moon" ? moonVec(FF, B.Moon) : C.eclHor(FF, B[o.name].lon, B[o.name].lat);
  if (o.kind === "figure") return E.apply(FF.j2hor, o.mid);
  if (o.kind === "node") return C.eclHor(FF, C.trueNode(FF.jd) + o.add, 0);
  if (o.kind === "point") return E.apply(A.toHorizon(o.grid, FF), E.unit(o.lon, o.lat));
  return C.starHor(FF, o.ra, o.dec);
}
const vec = (o) => vecAt(o, F, F.B);
const ecl = (o) => { if (o.kind === "body") return { lon: F.B[o.name].lon, lat: F.B[o.name].lat }; return A.inGrid("tropical", F, vec(o)); };
function find(name) {
  const n = name.toLowerCase();
  return bodies.find(o => o.name.toLowerCase() === n) || extras.find(o => o.name.toLowerCase() === n) || points.find(o => o.name.toLowerCase() === n)
    || (() => { const i = data.stars.findIndex(s => s[5].toLowerCase() === n); return i >= 0 ? starObj(i) : null; })() || Object.values(figs).find(o => o.name.toLowerCase() === n) || null;
}
function tick(jd) {
  F = C.frame(jd, S.place); F.B = E.bodies(jd);
  bodies = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"].map((name) => ({ kind: "body", name, mag: name === "Sun" ? -26.7 : C.magnitude(name, F.B[name], F.B.Sun) }));
  dirty = true;
}
const nowJd = () => jdNow() + S.offset;

/* ---- where we're looking ---- */
const centre = () => S.view.slice(6);
function readout(kind, v) {
  if (kind === "none") kind = "horizon";
  const g = kind === "tropical" && S.year != null ? E.toLonLat(E.apply(E.transpose(A.zodiacOfYear(F, S.year)), v)) : A.inGrid(kind, F, v), n = Math.abs(g.lat).toFixed(0);
  if (kind === "horizon") return `${compass(g.lon)} ${Math.round(g.lon) % 360}° · ${g.lat >= 0 ? `${n}° up (${fists(g.lat)})` : `${n}° below the horizon`}`;
  if (kind === "equatorial") { const m = Math.round(g.lon * 4) % 1440; return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m · ${n}° ${g.lat >= 0 ? "north" : "south"}`; }
  if (kind === "galactic") return `${Math.round(g.lon) % 360}° along · ${n}° ${g.lat >= 0 ? "north" : "south"} of the plane`;
  return `${C.zodiac(g.lon)} · ${n}° ${g.lat >= 0 ? "north" : "south"} of the Sun's path`;
}
function measured() { return sensor.raw && O.correct(sensor.raw, sensor.kind === "true" ? 0 : declination); }
function aim(v, quick) {
  const a = C.altAz(v); if (S.mode === "sensor") { S.target = v; return; }
  const from = O.altAzOf(S.view), t0 = performance.now(), dz = C.wrap180(a.az - from.az);
  aim.job = (now) => { const k = quick ? 1 : Math.min(1, (now - t0) / 700), e = k * k * (3 - 2 * k); S.view = O.viewFromAltAz(from.alt + (a.alt - from.alt) * e, from.az + dz * e); dirty = true; if (k >= 1) aim.job = null; };
}

let lastFrame = 0, lastTick = 0, lastText = 0, lastPlay = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = now - lastFrame; lastFrame = now;
  if (!F) return;
  if (S.playing) { S.offset += Math.min(0.1, (now - lastPlay) / 1000) * 20 / 1440; lastPlay = now; tick(nowJd()); }
  else if (now - lastTick > 1000) { lastTick = now; tick(nowJd()); }
  if (aim.job) aim.job(now);
  if (S.mode === "sensor" && sensor.raw) {
    const want = O.correct(measured(), S.fix.az, S.fix.alt), a = O.angleBetween(S.view, want);
    if (a > 0.02) { S.view = O.blend(S.view, want, 1 - Math.exp(-dt / (a > 12 ? 25 : a > 2 ? 60 : 160))); dirty = true; }
  }
  if (!dirty) return;
  dirty = false;
  const target = S.target && (Array.isArray(S.target) ? S.target : vec(S.target));
  // keep the centre of the sky in the part of the screen no card is covering
  const card = ["sheet", "lesson"].map($).filter(e => !e.hidden).map(e => e.offsetTop), low = Math.min(R.size()[1], ...card), cy = card.length ? Math.max(170, (low + 110) / 2) : R.size()[1] / 2;
  S.cy = S.cy == null || Math.abs(cy - S.cy) < 1 ? cy : S.cy + (cy - S.cy) * (1 - Math.exp(-dt / 90)); if (S.cy !== cy) dirty = true;
  const t0 = performance.now();
  hits = R.draw({ cy: S.cy, view: S.view, fov: S.fov, F, grid: S.grid, figures: S.figures, names: S.names, lit: C.moonLit(F.B), bodies: bodies.map(o => Object.assign(o, { v: vec(o) })),
    extras: extras.map(o => Object.assign(o, { v: vec(o) })), figCentres: Object.values(figs).map(o => ({ name: o.name, v: vec(o) })),
    both: S.both ? { tropical: S.year == null ? F.ecl2hor : A.zodiacOfYear(F, S.year), sidereal: A.toHorizon("sidereal", F) } : null, pair: S.pair && S.pair.map(vec), target, selected: S.selected && vec(S.selected) });
  S.ms = performance.now() - t0;
  if (now - lastText > 120) {
    lastText = now; $("coords").textContent = readout(S.grid, centre());
    const c = centre(), n = R.pick(hits, ...R.centre());
    const o = n && (n.obj || starObj(n.star)); $("over").textContent = o ? o.name : ""; $("over").hidden = !o;
    $("when").textContent = Math.abs(S.offset) < 1 / 2880 ? "Now" : dateOf(F.jd).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    if (S.target && target && dist(c, target) < 3 && S.arrived !== true) { S.arrived = true; navigator.vibrate?.(40); if (!S.lesson && !Array.isArray(S.target)) { const t = S.target; S.target = null; S.arrived = false; show(t); } }
    checkLesson();
  } else dirty = true;
}

/* ---- sensors ---- */
function onOrient(e) {
  if (e.alpha == null || e.beta == null) return;
  const abs = e.type === "deviceorientationabsolute" || e.absolute;
  if (!abs && sensor.kind === "magnetic" && Date.now() - sensor.at < 2000) return;
  let alpha = e.alpha, kind = abs ? "magnetic" : "relative";
  if (e.webkitCompassHeading != null) { alpha = 360 - e.webkitCompassHeading; kind = "magnetic"; }   // iPhone
  sensor.raw = O.viewFromSensors(alpha, e.beta, e.gamma, screen.orientation ? screen.orientation.angle : 0);
  if (sensor.kind !== kind) { sensor.kind = kind; if (kind === "relative" && S.mode === "sensor") toast("No compass reading, only tilt. Use Line up on something you know."); }
  sensor.at = Date.now();
}
async function follow() {
  let refused = false;                       // still listen after a no: some browsers refuse and send readings anyway
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) refused = await DeviceOrientationEvent.requestPermission(true) !== "granted"; } catch { refused = true; }
  if (!follow.on) { follow.on = true; addEventListener("deviceorientationabsolute", onOrient); addEventListener("deviceorientation", onOrient); }
  setMode("sensor");
  setTimeout(() => { if (!sensor.raw && S.mode === "sensor") { setMode("drag"); toast(refused ? "Motion access is off for this page. Allow motion sensors in Chrome's site settings, or drag the sky." : "This device isn't sending compass readings, so drag the sky to look around."); } }, 1800);
  try { if (!wake || wake.released) wake = await navigator.wakeLock.request("screen"); } catch {}
}
let wake = null;
document.addEventListener("visibilitychange", async () => { if (document.visibilityState === "visible" && S.mode === "sensor") { try { wake = await navigator.wakeLock.request("screen"); } catch {} } });
function setMode(m) { S.mode = m; $("follow").setAttribute("aria-pressed", m === "sensor"); $("follow").textContent = m === "sensor" ? "Following phone" : "Follow phone"; dirty = true; }

function setPlace(p, guess) {
  S.place = { lat: +p.lat.toFixed(3), lon: +p.lon.toFixed(3) }; S.guess = !!guess; if (!guess) store.set("place", S.place);
  const y = new Date(); declination = O.declination(data.wmm, y.getUTCFullYear() + y.getUTCMonth() / 12, S.place.lat, S.place.lon); tick(nowJd());
}
const locate = () => new Promise((ok) => {
  if (!navigator.geolocation) return ok(false);
  navigator.geolocation.getCurrentPosition((p) => { setPlace({ lat: p.coords.latitude, lon: p.coords.longitude }); ok(true); }, () => ok(false), { timeout: 12000, maximumAge: 6e5 });
});

/* ---- fingers ---- */
const touches = new Map(); let moved = 0, pinch = 0;
function wire(cv) {
  cv.addEventListener("pointerdown", (e) => { try { cv.setPointerCapture(e.pointerId); } catch {} touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 1) moved = 0; pinch = 0; });
  cv.addEventListener("pointermove", (e) => {
    const t = touches.get(e.pointerId); if (!t) return;
    const dx = e.clientX - t[0], dy = e.clientY - t[1]; moved += Math.hypot(dx, dy); touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
    if (moved < 8) return;
    if (S.mode === "sensor") { if (moved < 40) return; setMode("drag"); toast("Now dragging. Tap Follow phone to go back."); }
    aim.job = null; const a = O.altAzOf(S.view), k = 1 / R.scale() / D;
    S.view = O.viewFromAltAz(Math.max(-89, Math.min(89, a.alt + dy * k)), a.az - dx * k / Math.max(0.2, Math.cos(a.alt * D))); dirty = true;
  });
  const end = (e) => { if (!touches.delete(e.pointerId)) return; pinch = 0; if (e.type === "pointerup" && moved < 8 && !touches.size) { const h = R.pick(hits, e.clientX, e.clientY); if (h) tapped(h.obj || starObj(h.star)); else closeSheet(); } };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const m = { ArrowLeft: [0, -5], ArrowRight: [0, 5], ArrowUp: [5, 0], ArrowDown: [-5, 0] }[e.key];
    if (m) { setMode("drag"); const a = O.altAzOf(S.view); S.view = O.viewFromAltAz(Math.max(-89, Math.min(89, a.alt + m[0])), a.az + m[1]); dirty = true; e.preventDefault(); }
    if (e.key === "+" || e.key === "=") zoom(0.85); if (e.key === "-") zoom(1.18); if (e.key === "Escape") closeSheet();
  });
}
function zoom(k) { S.fov = Math.max(12, Math.min(150, S.fov * k)); dirty = true; }
function tapped(o) { if (S.measure) { const a = S.measure; S.measure = null; if (a.name !== o.name) return showPair(a, o); } show(o); }

/* ---- sheet ---- */
let sheetKind = null;
function sheet(kind, title, html, sub = "") {
  sheetKind = kind; $("sheet").hidden = false; $("sheetTitle").textContent = title; $("sheetSub").textContent = sub; $("sheetSub").hidden = !sub; $("sheetBody").innerHTML = html; $("sheetBody").scrollTop = 0; $("tabs").hidden = kind !== "object";
}
function closeSheet() { $("sheet").hidden = true; sheetKind = null; S.selected = null; S.pair = null; dirty = true; }
const on = (sel, f, ev = "click") => $("sheetBody").querySelectorAll(sel).forEach(b => b.addEventListener(ev, (e) => f(b, e)));
let toastT; function toast(t, action) { $("toast").textContent = t; $("toast").onclick = action || null; $("toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $("toast").hidden = true; }, action ? 15000 : 5000); }
const rows = (list) => `<dl>${list.filter(Boolean).map(([k, v, w]) => `<div><dt>${k}</dt><dd>${v}${w ? `<small>${w}</small>` : ""}</dd></div>`).join("")}</dl>`;

const what = (o) => {
  if (o.kind === "star") return `Star in ${figs[o.con] ? figs[o.con].name : "the sky"}`;
  if (o.kind === "body") return o.name === "Sun" ? "Our star" : o.name === "Moon" ? `The Moon, ${Math.round(C.moonLit(F.B) * 100)}% lit` : "Planet";
  if (o.kind === "figure") return `Constellation: ${o.en}`; return o.what || "";
};
function show(o, tab) {
  S.selected = o; S.pair = null; if (tab) S.tab = tab; dirty = true;
  sheet("object", o.name, "", what(o)); renderTab();
}
function renderTab() {
  const o = S.selected; if (!o) return;
  document.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  $("sheetBody").innerHTML = TABS[S.tab](o); $("sheetBody").scrollTop = 0;
  on("[data-go]", () => { S.target = o; S.arrived = false; aim(vec(o)); if (S.mode === "sensor") { $("sheet").hidden = true; S.target = o; } });
  on("[data-measure]", () => { S.measure = o; $("sheet").hidden = true; toast(`Now tap a second thing to measure from ${o.name}.`); });
  on("[data-side]", (b) => openSide(b.dataset.side));
  const y = $("sheetBody").querySelector("#year"); if (y) G.yearPlot(y, F.jd, o.ra, o.dec, esc(o.name));
}
function riseSet(o) {
  const alt = (t) => { const FF = C.frame(t, S.place); return C.altAz(vecAt(o, FF, o.kind === "body" ? E.bodies(t) : null)).alt; };
  const h = o.name === "Sun" || o.name === "Moon" ? -0.83 : -0.57, a = alt(F.jd), rise = A.crossing(alt, F.jd, h, true, 1.05), set = A.crossing(alt, F.jd, h, false, 1.05);
  let best = [-99, 0]; for (let t = F.jd; t <= F.jd + 1; t += 1 / 144) { const q = alt(t); if (q > best[0]) best = [q, t]; }
  if (!rise && !set) return [["Rises and sets", a > h ? "Never sets here. It circles the pole." : "Never rises here."]].concat(a > h ? [["Highest", `${clock(best[1])}, ${Math.round(best[0])}° up`]] : []);
  const list = [rise && [rise, "Rises"], [best[1], "Highest"], set && [set, "Sets"]].filter(Boolean).sort((p, q) => p[0] - q[0]);
  return list.map(([t, n]) => [n, n === "Highest" ? `${clock(t)}, ${Math.round(best[0])}° up` : clock(t)]);
}
const TABS = {
  where(o) {
    const v = vec(o), sunWarn = o.name === "Sun" ? `<p class="warn">Never look at the Sun, with or without the phone in the way.</p>` : "";
    return sunWarn + `<div class="acts"><button data-go>Take me there</button><button data-measure>Measure from here</button></div>` + rows(["horizon", "equatorial", "tropical", "sidereal", "galactic"].map(k => [GRIDS[k].name, S.year != null && k === "tropical" ? C.zodiac(ecl(o).lon) : readout(k, v), GRIDS[k].from]))
      + `<p class="note">Five addresses for one thing. Only the starting line changes.</p>`;
  },
  lore(o) {
    const c = data.lore.find(q => q.objects.includes(o.name)) || (o.kind === "figure" && data.lore.find(q => q.name === o.name));
    if (!c) return `<p>No card for this one yet. So far there are cards for ${data.lore.map(q => q.name).join(", ")}.</p>`;
    const src = (s) => /^https?:/.test(s) ? `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(new URL(s).hostname.replace(/^www\./, ""))}</a>` : esc(s);
    return `<p class="lead">${esc(c.short)}</p>` + [["myth", "Myth and people"], ["name", "The name"], ["astrology", "What astrologers wrote"], ["science", "Science"]].map(([k, t]) => { const q = c.claims.filter(x => x.kind === k);
      return q.length ? `<h3>${t}</h3>` + q.map(x => `<p>${x.culture ? `<b>${esc(x.culture)}.</b> ` : ""}${esc(x.text)}<small>${x.sources.map(src).join(" · ")}</small></p>`).join("") : ""; }).join("");
  },
  astro(o) {
    const p = ecl(o), sid = E.norm360(p.lon - A.ayanamsa(F.jd)), d = A.decan(p.lon), m = A.mansion(p.lon), asc = C.ascendant(F.jd, S.place), h = A.planetaryHour(F.jd, S.place);
    const sp = o.kind === "body" && !["Sun", "Moon"].includes(o.name) ? C.speed(o.name, F.jd) : null;
    const f = o.kind === "figure" ? `<p class="note">This is the middle of the figure. A constellation and the sign with its name are different things: the sign is an equal 30° measured from the equinox.</p>` : "";
    return f + rows([["Tropical", C.zodiac(p.lon)], ["Sidereal", C.zodiac(sid), `Lahiri, ${A.ayanamsa(F.jd).toFixed(1)}° behind`], sp != null && ["Motion", sp < 0 ? "Retrograde" : "Direct", `${Math.abs(sp).toFixed(2)}° a day along the zodiac`],
      ["Decan", `${["First", "Second", "Third"][d.n - 1]}, ruled by ${d.ruler}`, `Chaldean order. By triplicity: ${d.triplicity}`], ["Mansion of the Moon", `${m.n}, ${m.name}`, "28 equal parts from 0° Aries, names as in the Picatrix"],
      ["House right now", `${A.house(p.lon, asc)}`, `Whole signs, ${C.zodiac(asc)} rising`], h ? ["Planetary day and hour", `Day of ${h.dayLord}, hour of ${h.hourLord}`, `Hour ${h.hour} of 24, counted from sunrise`] : ["Planetary hour", "None: the Sun doesn't rise and set here today"]])
      + (Math.abs(p.lat) > 10 && o.kind !== "point" ? `<p class="note">It stands ${Math.abs(p.lat).toFixed(0)}° ${p.lat > 0 ? "north" : "south"} of the zodiac line, so its degree is where it drops onto that line.</p>` : "");
  },
  science(o) {
    if (o.kind === "point" || o.kind === "node") return `<p>Nothing is there to see. It's a place defined by geometry.</p>` + rows(riseSet(o));
    if (o.kind === "figure") return rows(riseSet(o)) + `<p class="note">Times are for the middle of the figure.</p><div class="acts"><button data-side="${o.id}">See it from the side</button></div>`;
    if (o.kind === "extra") return rows([["Distance", `about ${o.ly.toLocaleString()} light-years`], o.mag != null && ["Brightness", `magnitude ${o.mag}`, "Lower is brighter"], ...riseSet(o)]);
    if (o.kind === "body") { const b = F.B[o.name], km = o.name === "Moon" ? (b.r > 1000 ? b.r : b.r * 149597870.7) : 0;
      return rows([["Distance", km ? `${(Math.round(km / 1000) * 1000).toLocaleString()} km` : `${b.r.toFixed(2)} times the Sun's distance`, km ? `Light takes ${(km / 299792.458).toFixed(1)} seconds` : `Light takes ${Math.round(b.r * 499.005 / 60)} minutes`],
        o.name !== "Sun" && ["Angle from the Sun", `${Math.round(E.separation(b.lon, b.lat, F.B.Sun.lon, F.B.Sun.lat))}°`], o.name !== "Sun" && ["Brightness", `magnitude ${o.mag.toFixed(1)}`, "Lower is brighter"], ...riseSet(o)]); }
    const T = o.bv == null ? null : A.temperature(o.bv), cls = { O: "blue, extremely hot", B: "blue-white, very hot", A: "white", F: "yellow-white", G: "yellow, like the Sun", K: "orange", M: "red-orange, cool" }[(o.type || "")[0]];
    const giant = /I/.test(o.type || "") ? (/Ia|Ib|Iab/.test(o.type) ? "supergiant" : /III/.test(o.type) ? "giant" : /IV/.test(o.type) ? "slightly evolved" : "") : /V/.test(o.type || "") ? "ordinary, steady star" : "";
    return rows([["Distance", o.ly ? `about ${o.ly.toLocaleString()} light-years` : "not known well"], ["Brightness", `magnitude ${o.mag.toFixed(1)}`, "Lower is brighter. About 6 is the faintest you can see from a dark place"], T && ["Surface", `about ${(Math.round(T / 100) * 100).toLocaleString()} K`, "Estimated from its colour"], o.type && ["Type", esc(o.type), [cls, giant].filter(Boolean).join("; ")], ...riseSet(o)]);
  },
  us(o) {
    if (o.kind === "figure") return `<p>This shape exists only from here. Its stars lie at very different distances.</p><div class="acts"><button data-side="${o.id}">See it from the side</button></div>`;
    if (o.kind === "body") { const b = F.B[o.name], s = Math.abs(C.wrap180(b.lon - F.B.Sun.lon)), near = A.triangle({ v: vec(o), lon: b.lon }, { v: vec(bodies[0]), lon: F.B.Sun.lon });
      if (o.name === "Sun") return `<p class="lead">The Sun's place in the zodiac is really Earth's place in its orbit, seen from the other end.</p><p>When the Sun is at ${C.zodiac(b.lon)}, someone on the Sun would see Earth at ${C.zodiac(b.lon + 180)}. The season, the sign and the angle of our tilted axis are one fact.</p>`;
      return `<p class="lead">The Sun, us and ${o.name} make an angle of ${Math.round(s)}° along the zodiac right now${near.aspect ? `, near a ${near.aspect.name}` : ""}.</p><p>${o.name === "Moon" ? "That angle is the Moon's phase. At 90° we see it half lit, because we look at it side-on to the sunlight." : ["Mercury", "Venus"].includes(o.name) ? `${o.name} orbits inside our orbit, so it can never stray far from the Sun in our sky: at most about ${o.name === "Venus" ? 47 : 28}°.` : "At an opposition we pass between it and the Sun. It's closest, brightest, up all night, and in the middle of its retrograde."}</p>`; }
    if (o.kind === "point" || o.kind === "node") return `<p>${esc(o.what)}. It's a direction, set by how Earth and its neighbours move, with no distance at all.</p>`;
    if (o.kind === "extra") return `<p class="lead">The light reaching you left about ${o.ly.toLocaleString()} years ago.</p>`;
    const T = o.bv == null ? null : A.temperature(o.bv), y = dateOf(F.jd).getFullYear() - Math.round(o.ly || 0), k = A.earthToward(F.jd, A.eclJ2000(o.ra, o.dec)), e = ecl(o), px = o.ly && A.parallaxMas(o.ly);
    return `<h3>How far, how long ago</h3>${o.ly ? `<p class="lead">This light left around ${y > 0 ? (o.ly > 150 ? `the year ${Math.round(y / 10) * 10}` : y) : `${Math.abs(Math.round(y / 10) * 10)} BCE`}.</p><p>It's about ${o.ly.toLocaleString()} light-years away.${o.ly > 400 ? " Distances this big are uncertain, often by 10% or more." : ""} As we circle the Sun it shifts against the background by ${px >= 1000 ? (px / 1000).toFixed(1) + " arcseconds" : px.toFixed(px < 10 ? 1 : 0) + " thousandths of an arcsecond"} each way. That's how its distance is measured.</p>` : "<p>Its distance isn't known well.</p>"}
      ${figs[o.con] ? `<div class="acts"><button data-side="${o.con}">See ${figs[o.con].name} from the side</button></div>` : ""}
      ${T ? `<h3>Its light</h3>${G.lightCurve(T)}<p class="note"><b>Calculated, not measured:</b> how a plain glowing body at about ${(Math.round(T / 100) * 100).toLocaleString()} K would shine. The real star has dark lines cut into this by its gases.</p>` : ""}
      <h3>Our motion, written in it</h3><p>Right now Earth is moving <b>${Math.abs(k).toFixed(1)} km/s ${k >= 0 ? "toward" : "away from"}</b> it. That shifts its red hydrogen line by ${Math.abs(A.lineShiftNm(k)).toFixed(3)} nm, ${k >= 0 ? "bluer" : "redder"}. The star's own motion adds to this and isn't included.</p><div id="year"></div>
      <p>${Math.abs(e.lat) < 12 ? "It lies close to the Sun's path, so the shift is greatest when it <b>squares</b> the Sun and disappears at the conjunction and opposition." : `It still peaks near the <b>square</b> to the Sun. But the star is ${Math.abs(e.lat).toFixed(0)}° off the Sun's path, so we never head straight for it.`}</p><p class="note">This is geometry you can measure. It doesn't show what an aspect means in a chart.</p>`;
  },
};
function showPair(a, b) {
  const q = (o) => ({ v: vec(o), lon: ecl(o).lon, ly: o.ly || (o.kind === "body" ? (o.name === "Moon" ? 4e-8 : F.B[o.name].r / A.AU_PER_LY) : null) }), t = A.triangle(q(a), q(b)); S.pair = [a, b]; S.selected = null; dirty = true;
  const near = a.kind === "body" && b.kind === "body", ly = t.ly == null ? null : near ? `${(t.ly * A.AU_PER_LY).toFixed(2)} times the Sun's distance` : `about ${t.ly < 100 ? t.ly.toFixed(1) : Math.round(t.ly).toLocaleString()} light-years`;
  sheet("pair", `${a.name} and ${b.name}`, rows([["Across the sky", `${t.sky.toFixed(1)}°`, `About ${fists(t.sky)}, measured straight across`], ["Along the zodiac", `${t.along.toFixed(1)}°`, t.aspect ? `Within ${t.aspect.orb.toFixed(1)}° of a ${t.aspect.name}` : "No major aspect within 6°"], ly && ["Between them in space", ly]])
    + `<p>${Math.abs(t.sky - t.along) < 2 ? "The two angles nearly agree, because both lie close to the zodiac line." : "The two angles differ because an aspect only counts distance <b>along</b> the zodiac line. The straight angle also counts how far each stands off it."}</p>`, "The triangle with you at the corner");
}

/* ---- the other sheets ---- */
function openSearch() {
  sheet("search", "Find", `<input id="q" type="search" placeholder="Mars, Orion, Regulus, 0° Aries…" autocomplete="off" aria-label="Find something in the sky"><ul id="found" class="list"></ul>`);
  const all = [...bodies, ...points, ...extras, ...Object.values(figs), ...data.stars.map((s, i) => s[5] ? starObj(i) : null).filter(Boolean)], q = $("q");
  const list = () => {
    const n = q.value.trim().toLowerCase(), hit = (n ? all.filter(o => o.name.toLowerCase().includes(n) || (o.en || "").toLowerCase().includes(n)).sort((a, b) => (b.name.toLowerCase().startsWith(n) - a.name.toLowerCase().startsWith(n))) : bodies.slice(1, 7)).slice(0, 14);
    $("found").innerHTML = hit.map((o, i) => { const a = C.altAz(vec(o)); return `<li><button data-i="${i}"><b>${esc(o.name)}</b><span>${esc(o.kind === "figure" ? o.en : what(o))} · ${a.alt > 0 ? `${Math.round(a.alt)}° up, ${compass(a.az)}` : "below the horizon"}</span></button></li>`; }).join("") || `<li>Nothing by that name.</li>`;
    on("#found button", (b) => { const o = hit[b.dataset.i]; S.selected = o; S.arrived = false; if (S.mode === "sensor") { S.target = o; $("sheet").hidden = true; } else { aim(vec(o)); show(o); } });
  };
  q.addEventListener("input", list); list(); if (matchMedia("(pointer: fine)").matches) q.focus();
}
const localInput = (jd) => { const d = dateOf(jd); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
function openTime() {
  sheet("time", "Time", `<div class="acts"><button data-t="now">Now</button><button data-t="ten">10 pm tonight</button><button data-t="play">${S.playing ? "Pause" : "Watch it turn"}</button></div>
    <div class="acts">${[[-1, "−1 day"], [-1 / 24, "−1 hour"], [1 / 24, "+1 hour"], [1, "+1 day"], [-30, "−30 days"], [30, "+30 days"]].map(([d, n]) => `<button data-d="${d}">${n}</button>`).join("")}</div>
    <label class="field">Date and time<input id="dt" type="datetime-local" min="1800-01-01T00:00" max="2050-12-31T23:59" value="${localInput(nowJd())}"></label><p class="note">Planets are reliable from 1800 to 2050.</p>`);
  const upd = () => { tick(nowJd()); $("dt").value = localInput(nowJd()); };
  on("[data-t]", (b) => { const t = b.dataset.t; if (t === "play") { S.playing ? stop() : play(); b.textContent = S.playing ? "Pause" : "Watch it turn"; return; } stop();
    if (t === "now") S.offset = 0; else { const d = new Date(); d.setHours(22, 0, 0, 0); S.offset = d / 864e5 + 2440587.5 - jdNow(); } upd(); });
  on("[data-d]", (b) => { stop(); S.offset += +b.dataset.d; clampTime(); upd(); });
  $("dt").addEventListener("change", (e) => { const d = new Date(e.target.value); if (!isNaN(d)) { stop(); S.offset = d / 864e5 + 2440587.5 - jdNow(); clampTime(); upd(); } });
}
const clampTime = () => { S.offset = Math.max(2378497 - jdNow(), Math.min(2470172 - jdNow(), S.offset)); };
const play = () => { S.playing = true; lastPlay = performance.now(); }, stop = () => { S.playing = false; };
function brightUp() {
  const named = data.stars.slice(0, 60).map((s, i) => i).filter(i => data.stars[i][5] && data.stars[i][2] < 1.3).map(starObj);
  return [...bodies.filter(o => ["Moon", "Venus", "Mars", "Jupiter", "Saturn"].includes(o.name)), ...named].filter(o => { const a = C.altAz(vec(o)).alt; return a > 10 && a < 75; }).sort((a, b) => a.mag - b.mag);
}
function openLine() {
  if (S.mode !== "sensor") return toast("Tap Follow phone first. Lining up corrects the phone's compass.");
  const list = brightUp().slice(0, 8);
  sheet("line", "Line up", list.length ? `<p>Phone compasses are often several degrees off. Pick something you can <b>really see</b>.</p><select id="lineTo" aria-label="What you can see">${list.map((o, i) => `<option value="${i}">${esc(o.name)}, ${compass(C.altAz(vec(o)).az)}</option>`).join("")}</select>
    <p>Hold the phone up so the middle of its back covers the real one, and keep still.</p><div class="acts"><button id="lineOk" class="main">It's covered</button><button id="lineNo">Undo correction</button></div><p class="note">${S.fix.az || S.fix.alt ? `Correction now: ${S.fix.az.toFixed(1)}° sideways, ${S.fix.alt.toFixed(1)}° up or down.` : "No correction yet."} Stay clear of cars, magnets and magnetic phone cases.</p>` : `<p>Nothing bright enough is well placed right now. Try again when the Moon, a bright planet or a bright star is up.</p>`);
  if (!list.length) return;
  $("lineOk").onclick = () => {
    const o = list[$("lineTo").value], want = C.altAz(vec(o)), got = O.altAzOf(measured()), az = C.wrap180(want.az - got.az), alt = want.alt - got.alt;
    if (Math.abs(az) > 60 && sensor.kind !== "relative" || Math.abs(alt) > 20) return toast(`That's ${Math.round(Math.hypot(az, alt))}° from where ${o.name} should be. Check it's the right one, then try again.`);
    S.fix = { az, alt }; store.set("fix", S.fix); closeSheet(); toast(`Lined up on ${o.name === "Moon" ? "the Moon" : o.name}: moved ${Math.abs(az).toFixed(1)}° sideways, ${Math.abs(alt).toFixed(1)}° in height.`);
  };
  $("lineNo").onclick = () => { S.fix = { az: 0, alt: 0 }; store.set("fix", S.fix); closeSheet(); toast("Back to the plain compass."); };
}
function openMore() {
  sheet("more", "More", `<div class="acts"><button id="mLine">Line up the compass</button><button id="mSide">Constellations in 3D</button></div>
    ${[["red", "Red night light", "Keeps your eyes used to the dark"], ["figures", "Constellation lines", ""], ["names", "Star names", ""]].map(([k, t, s]) => `<label class="switch"><input type="checkbox" data-k="${k}" ${S[k] ? "checked" : ""}><span>${t}${s ? `<small>${s}</small>` : ""}</span></label>`).join("")}
    <h3>Where you are</h3><p>${S.place.lat.toFixed(2)}, ${S.place.lon.toFixed(2)}${S.guess ? ". A rough guess from your clock" : ""}. This stays on your phone.</p><div class="acts"><button id="mLoc">Use my location</button></div>
    <div class="two"><label class="field">Latitude<input id="la" type="number" step="any" min="-90" max="90" value="${S.place.lat}"></label><label class="field">Longitude, east is plus<input id="lo" type="number" step="any" min="-180" max="180" value="${S.place.lon}"></label></div>
    <h3>Install</h3><p>${install ? `<button id="mIns" class="main">Install on this phone</button>` : "In Chrome, open the ⋮ menu and choose <b>Add to Home screen</b>, then <b>Install</b>. It then works without signal."}</p>
    <h3>About</h3><p class="note">Planets are within about 0.3° between 1800 and 2050. Bending of light near the horizon isn't included, so things there look up to half a degree higher than shown. Magnetic north here is ${Math.abs(declination).toFixed(1)}° ${declination >= 0 ? "east" : "west"} of true north, corrected with NOAA's World Magnetic Model 2025. Stars: Hipparcos. Figures and star names: d3-celestial.</p>`);
  $("mLine").onclick = openLine; $("mSide").onclick = () => openSide((S.selected && S.selected.con) || "Ori"); $("mLoc").onclick = async () => { const ok = await locate(); toast(ok ? "Location set." : "Location wasn't available. You can type it in below."); if (ok) openMore(); };
  on("[data-k]", (b) => { S[b.dataset.k] = b.checked; store.set(b.dataset.k, b.checked); document.documentElement.classList.toggle("red", S.red); dirty = true; }, "change");
  const set = () => { const la = parseFloat($("la").value), lo = parseFloat($("lo").value); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) { setPlace({ lat: la, lon: lo }); toast("Place set."); } };
  $("la").onchange = set; $("lo").onchange = set; if ($("mIns")) $("mIns").onclick = async () => { install.prompt(); await install.userChoice; install = null; openMore(); };
}

/* ---- from the side ---- */
let sol = null;
function openSide(id) {
  $("side").hidden = false; $("sidePick").value = id; setSide(id);
}
function setSide(id) { sol = G.solid(data.figures.find(f => f.id === id), data.stars); $("turn").value = 0; turned(); }
function turned() {
  const t = +$("turn").value; S.sideTurn = t; if (!sol || !sol.pts.length) return; G.drawSide($("sideSky"), sol, t);
  const d = sol.pts.map(p => p.ly), a = sol.pts[d.indexOf(Math.min(...d))], b = sol.pts[d.indexOf(Math.max(...d))], f = (p) => `${esc(p.name || "an unnamed star")} at about ${Math.round(p.ly).toLocaleString()}`;
  $("sideSay").innerHTML = t < 2 ? "As you see it from Earth. Drag the slider to leave." : `Turned ${t}°. Thin blue lines are your lines of sight. Nearest: ${f(a)} light-years. Farthest: ${f(b)}.`;
  checkLesson();
}

/* ---- lessons ---- */
let done = store.get("done", {});
function openLearn() {
  sheet("learn", "Learn the sky's addresses", `<ol class="lessons">${LESSONS.map((l, i) => `<li><button data-l="${i}"><span class="n">${done[i] ? "✓" : i + 1}</span><b>${l.title}</b><span>${l.sub}</span></button></li>`).join("")}</ol>`, `${Object.keys(done).length} of ${LESSONS.length} done`);
  on("[data-l]", (b) => startLesson(+b.dataset.l));
}
function startLesson(i) { closeSheet(); S.lesson = { i, step: 0, m: {}, ok: false, since: 0 }; S.both = !!LESSONS[i].both; setGrid(LESSONS[i].grid); beginStep(); }
function beginStep() { const L = S.lesson, s = LESSONS[L.i].steps[L.step]; L.ok = false; L.since = 0; S.target = null; if (s.begin) s.begin(app, L.m); refreshLesson(); }
function refreshLesson() {
  const L = S.lesson; if (!L) return; const l = LESSONS[L.i], s = l.steps[L.step], last = L.step === l.steps.length - 1;
  $("lesson").hidden = false; document.body.classList.add("learning");
  $("lesson").innerHTML = `<div class="lh"><span>Lesson ${L.i + 1}, ${L.step + 1} of ${l.steps.length}</span><button id="lx" aria-label="Leave the lesson">×</button></div><h2>${L.ok ? "Found it" : s.h}</h2><div class="lb">${L.ok ? s.done(app, L.m) : s.p(app, L.m)}</div>
    ${s.slider && !L.ok ? `<label class="field"><output id="yo"></output><input id="yr" type="range" min="-500" max="2100" step="5" value="${S.year ?? 2025}"></label>` : ""}
    <div class="acts">${s.act && !L.ok ? `<button id="la1">${s.act[0]}</button>` : ""}${s.task && !L.ok ? (s.target ? `<button id="lt">Show me the way</button>` : "") + `<button id="ls">Skip</button>` : `${L.step ? `<button id="lb">Back</button>` : ""}<button id="ln" class="main">${last ? (L.i < LESSONS.length - 1 ? "Next lesson" : "Finish") : "Next"}</button>`}</div>`;
  $("lx").onclick = leaveLesson; if ($("la1")) $("la1").onclick = () => s.act[1](app);
  const next = () => { if (!last) { L.step++; return beginStep(); } const n = L.i + 1; leaveLesson(); n < LESSONS.length ? startLesson(n) : openLearn(); };
  if ($("ln")) $("ln").onclick = next; if ($("ls")) $("ls").onclick = next; if ($("lb")) $("lb").onclick = () => { L.step--; beginStep(); };
  if ($("lt")) $("lt").onclick = () => { const v = s.target(app, L.m); if (v) S.mode === "sensor" ? (S.target = v) : aim(v); dirty = true; };
  if ($("yr")) { const say = () => { const y = +$("yr").value; $("yo").textContent = y > 0 ? `${y} CE` : `${1 - y} BCE`; }; say(); $("yr").oninput = () => { setYear(+$("yr").value); say(); }; }
}
function checkLesson() {
  const L = S.lesson; if (!L || L.ok) return; const s = LESSONS[L.i].steps[L.step]; if (!s.task) return;
  if (!s.check(app, L.m)) { L.since = 0; if (S.lesson !== L) return; if (Array.isArray(S.target) && s.target) { const v = s.target(app, L.m); if (v) S.target = v; } return; }
  if (!L.since) { L.since = performance.now(); setTimeout(() => { dirty = true; checkLesson(); }, 750); return; }
  if (performance.now() - L.since < 700) return;
  L.ok = true; S.target = null; done[L.i] = 1; store.set("done", done); navigator.vibrate?.([40, 60, 40]); refreshLesson();
}
function leaveLesson() { const L = S.lesson; if (!L) return; S.lesson = null; stop(); S.target = null; S.both = false; setYear(null); $("lesson").hidden = true; document.body.classList.remove("learning"); dirty = true; }
function setYear(y) { S.year = y; dirty = true; }
const app = { F: () => F, bodies: () => bodies, vec, find, esc, brightUp, aim, play, stop, openSide, setYear, refreshLesson, lon: (o) => ecl(o).lon, sunLon: () => F.B.Sun.lon, year: () => S.year ?? dateOf(F.jd).getFullYear(), sideTurn: () => S.sideTurn, off: (v) => dist(centre(), v), markSun() {} };

/* ---- start ---- */
function setGrid(k) { S.grid = k; store.set("grid", k); document.querySelectorAll("#grids button").forEach(b => b.setAttribute("aria-pressed", b.dataset.g === k)); $("coords").style.color = SkyRender.COLOR[k] || ""; dirty = true; }
let install = null; addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); install = e; });

async function main() {
  data = await (await fetch("data.json")).json();
  for (const f of data.figures) if (!figs[f.id]) figs[f.id] = { kind: "figure", id: f.id, con: f.id, name: f.name, en: f.en, mid: E.normalize(f.lines.flat().map(([a, b]) => E.unit(a, b)).reduce((p, q) => p.map((x, i) => x + q[i]), [0, 0, 0])) };
  extras = data.extras.map(([name, ra, dec, mag, ly, w]) => ({ kind: "extra", name, ra, dec, mag, ly, what: w }));
  points = [...POINTS.map(([name, grid, lon, lat, w]) => ({ kind: "point", name, grid, lon, lat, what: w })), { kind: "node", name: "North Node", add: 0, what: "Where the Moon's path crosses the Sun's, going north" }, { kind: "node", name: "South Node", add: 180, what: "Where the Moon's path crosses the Sun's, going south" }];
  for (const k of ["figures", "names", "red"]) S[k] = store.get(k, S[k]); document.documentElement.classList.toggle("red", S.red);
  R = SkyRender.Renderer($("sky"), data); const size = () => { R.resize(); dirty = true; if (!$("side").hidden) turned(); }; size(); addEventListener("resize", size); new ResizeObserver(size).observe($("sky"));
  if (S.place) setPlace(S.place); else setPlace({ lat: 35, lon: -new Date(2026, 0, 1).getTimezoneOffset() / 4 }, true);
  wire($("sky"));
  $("grids").innerHTML = Object.entries(GRIDS).map(([k, g]) => `<button data-g="${k}">${g.name}</button>`).join(""); $("grids").querySelectorAll("button").forEach(b => b.onclick = () => { if (S.grid === b.dataset.g && GRIDS[S.grid].why) sheet("grid", GRIDS[S.grid].name, `<p class="lead">${GRIDS[S.grid].from}.</p><p>${GRIDS[S.grid].why}</p>`); setGrid(b.dataset.g); });
  $("readout").onclick = () => { const g = GRIDS[S.grid]; if (g.why) sheet("grid", g.name, `<p class="lead">${g.from}.</p><p>${g.why}</p>`); };
  setGrid(store.get("grid", "horizon"));
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderTab(); });
  $("close").onclick = closeSheet; $("bFind").onclick = openSearch; $("bTime").onclick = openTime; $("bLearn").onclick = openLearn; $("bMore").onclick = openMore;
  $("follow").onclick = () => S.mode === "sensor" ? setMode("drag") : follow();
  $("sidePick").innerHTML = Object.values(figs).sort((a, b) => a.name.localeCompare(b.name)).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join("");
  $("sidePick").onchange = (e) => setSide(e.target.value); $("turn").oninput = turned; $("sideX").onclick = () => { $("side").hidden = true; };
  $("go").onclick = async () => { $("start").hidden = true; follow(); if (!store.get("place", null)) { const ok = await locate(); if (!ok) toast("Location wasn't available, so your place is a guess. Set it under More."); } else locate(); };
  $("look").onclick = () => { $("start").hidden = true; if (S.guess) toast("Your place is a guess from your clock. Set it under More."); };
  $("go").disabled = $("look").disabled = false;
  requestAnimationFrame(loop);
  if ("serviceWorker" in navigator) { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register("sw.js").catch(() => {}); navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) toast("A new version is ready. Tap here to load it.", () => location.reload()); }); }
  window.SkyCompass = { S, sensor, app, show, showPair, startLesson, openSide, setPlace, draw: () => { dirty = true; } };
}
main().catch((e) => { $("startMsg").textContent = "Couldn't load the star data. Check your connection and reload."; console.error(e); });
})();
