/* Tonight's report, worked out on the phone for wherever it is. No drawing in here. */
(function (root) {
"use strict";
const node = typeof module !== "undefined" && module.exports;
const E = node ? require("./sky_ephemeris.js") : root.SkyEphemeris, C = node ? require("./sky_core.js") : root.SkyCore, A = node ? require("./astro.js") : root.Astro;
const D = Math.PI / 180, ALNILAM = [84.0534, -1.2019], EYE = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const ASPECTS = [[0, "conjunct"], [60, "sextile"], [90, "square"], [120, "trine"], [180, "opposite"]];
const DIRS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"], dir = (az) => DIRS[Math.round(az / 45) % 8];

const bodyHor = (n, F, B) => {
  const v = C.eclHor(F, B[n].lon, B[n].lat); if (n !== "Moon") return C.altAz(v);
  const km = B.Moon.r > 1000 ? B.Moon.r : B.Moon.r * 149597870.7; return C.altAz(E.normalize([v[0], v[1], v[2] - 6371 / km]));
};
/* noon: Julian date of local noon on the day the evening belongs to. ten: 10 pm. */
function report(noon, ten, place, { showers = [], figures = [] } = {}) {
  const at = (n) => (t) => bodyHor(n, C.frame(t, place), E.bodies(t)).alt, sun = at("Sun"), moon = at("Moon"), out = {};
  const sunset = A.crossing(sun, noon, -0.833, false, 1), sunrise = sunset && A.crossing(sun, sunset + 0.01, -0.833, true, 1);
  const dusk = sunset && A.crossing(sun, sunset, -18, false, 0.5), dawn = sunset && A.crossing(sun, dusk || sunset, -18, true, 1);
  out.sun = { set: sunset, dark: dusk, dawn: dusk && dawn, rise: sunrise, up: !sunset && sun(noon + 0.5) > 0 };
  const a = sunset || noon + 0.25, b = sunrise || noon + 0.75, B = E.bodies(ten), lit = C.moonLit(B), el = E.norm360(B.Moon.lon - B.Sun.lon);
  // Moon
  const mr = A.crossing(moon, noon - 0.25, -0.833, true, 1.1), ms = A.crossing(moon, noon - 0.25, -0.833, false, 1.35), m10 = bodyHor("Moon", C.frame(ten, place), B);
  out.moon = { rise: mr, set: ms, lit, lon: B.Moon.lon, waxing: el < 180, alt: m10.alt, dir: dir(m10.az),
    name: lit < 0.03 ? "new" : lit > 0.97 ? "full" : Math.abs(lit - 0.5) < 0.06 ? (el < 180 ? "first quarter" : "last quarter") : (el < 180 ? "waxing " : "waning ") + (lit < 0.5 ? "crescent" : "gibbous"), mansion: A.mansion(B.Moon.lon) };
  // planets, from half an hour after sunset to half an hour before sunrise
  const N = 60, lo = a + 1 / 48, hi = b - 1 / 48, best = {}, up = {};
  for (let i = 0; i <= N; i++) { const t = lo + (hi - lo) * i / N, F = C.frame(t, place), Q = E.bodies(t); for (const n of EYE) { const h = bodyHor(n, F, Q); if (!best[n] || h.alt > best[n].alt) best[n] = { ...h, t }; if (h.alt > 10) (up[n] ||= []).push(t); } }
  out.planets = EYE.map(n => ({ name: n, lon: B[n].lon, mag: C.magnitude(n, B[n], B.Sun), retro: C.speed(n, ten) < 0, seen: !!up[n], from: up[n] && up[n][0], to: up[n] && up[n][up[n].length - 1], best: best[n].t, alt: best[n].alt, dir: dir(best[n].az), allNight: !!up[n] && up[n].length > N - 3 }));
  // Orion's belt
  const belt = (t) => C.altAz(C.starHor(C.frame(t, place), ...ALNILAM)), top = { alt: -99 };
  for (let t = noon - 0.02; t <= noon + 1; t += 1 / 288) { const h = belt(t); if (h.alt > top.alt) Object.assign(top, h, { t }); }
  const sunTop = sun(top.t), beltDark = []; for (let t = lo; t <= hi; t += 1 / 96) if (belt(t).alt > 15) beltDark.push(t);
  out.orion = { rise: A.crossing(t => belt(t).alt, top.t - 0.55, -0.57, true, 0.6), top: top.t, alt: top.alt, dir: dir(top.az), set: A.crossing(t => belt(t).alt, top.t, -0.57, false, 0.6), dark: sunTop < -6, from: beltDark[0], to: beltDark[beltDark.length - 1], lost: beltDark.length < 3 };
  // what's up at ten
  const F10 = C.frame(ten, place);
  out.up = figures.map(f => ({ id: f.id, name: f.name, ...C.altAz(E.apply(F10.j2hor, f.mid)) })).filter(f => f.alt > 25).map(f => ({ ...f, dir: f.alt > 75 ? "overhead" : dir(f.az) })).sort((p, q) => q.alt - p.alt);
  // meteor showers near their peak
  out.showers = showers.map(s => ({ ...s, days: C.wrap180(s.sun - B.Sun.lon) / 0.9856 })).filter(s => s.days >= -2 && s.days <= 7).map(s => { let h = { alt: -99 }; for (let t = lo; t <= hi; t += 1 / 48) { const q = C.altAz(C.starHor(C.frame(t, place), s.ra, s.dec)); if (q.alt > h.alt) h = { ...q, t }; } return { ...s, best: h.t, alt: h.alt, dir: dir(h.az) }; }).filter(s => s.alt > 10).sort((p, q) => Math.abs(p.days) - Math.abs(q.days));
  // aspects exact within three days, and sign changes within a week
  const names = ["Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"], days = []; for (let t = ten - 3; t <= ten + 7.01; t += 0.25) days.push([t, E.bodies(t)]);
  const gap = (Q, p, q, w) => { const d = E.norm360(Q[p].lon - Q[q].lon), x = C.wrap180(d - w), y = C.wrap180(d + w); return Math.abs(x) < Math.abs(y) ? x : y; };
  const root0 = (f, l, h) => { let s = f(l); for (let i = 0; i < 24; i++) { const m = (l + h) / 2, v = f(m); if (s * v <= 0) h = m; else { l = m; s = v; } } return (l + h) / 2; };
  out.aspects = []; out.signs = [];
  for (let i = 1; i < days.length; i++) {
    const [t0, P] = days[i - 1], [t1, Q] = days[i];
    if (t1 <= ten + 3.01) names.forEach((p, x) => names.slice(x + 1).forEach(q => ASPECTS.forEach(([w, n]) => { if (p === "Sun" && w && (q === "Mercury" || q === "Venus")) return; const g = gap(P, p, q, w), h = gap(Q, p, q, w); if (g * h < 0 && Math.abs(g - h) < 20) out.aspects.push({ a: p, b: q, name: n, t: root0(t => gap(E.bodies(t), p, q, w), t0, t1) }); })));
    if (t1 >= ten - 1) for (const n of names) { const s = Math.floor(P[n].lon / 30), u = Math.floor(Q[n].lon / 30); if (s !== u) { const fwd = (u - s + 12) % 12 === 1, edge = (fwd ? u : s) * 30; out.signs.push({ body: n, sign: u, back: !fwd, t: root0(t => C.wrap180(E.bodies(t)[n].lon - edge), t0, t1) }); } }
  }
  // zodiacal light: wants a steep zodiac, true dark and no Moon
  out.glow = null;
  for (const [t, w] of [[dusk, "evening"], [dawn, "morning"]]) {
    if (!t || !dusk) continue; const tt = t + (w === "evening" ? 1 : -1) / 72, F = C.frame(tt, place), pole = E.apply(F.ecl2hor, [0, 0, 1]), steep = Math.acos(Math.min(1, Math.abs(pole[2]))) / D, Q = E.bodies(tt), mh = bodyHor("Moon", F, Q).alt;
    const s = C.altAz(C.eclHor(F, Q.Sun.lon + (w === "evening" ? 40 : -40), 0));
    if (steep >= 60 && (mh < 0 || lit < 0.08) && s.alt > 15) out.glow = { when: w, t: tt, steep, dir: dir(s.az), lon: Q.Sun.lon + (w === "evening" ? 40 : -40) };
  }
  return out;
}
/* One thing a day worth going out for. need: "dark" when moonlight would drown it. */
const QUESTS = [["Orion Nebula", "", "The fuzzy middle of Orion's sword is a cloud where stars are being born. Look slightly to the side of it, not straight at it."], ["Pleiades", "", "Count them. Most people see six. The rest need dark and patience."],
  ["Betelgeuse", "", "Compare its orange with Rigel's blue-white. That colour difference is a temperature difference."], ["Andromeda Galaxy", "dark", "The farthest thing you can see with your own eyes: 2.5 million years old, as light."], ["Mizar", "", "Look for the faint star right beside it, Alcor. Arab writers mention it as an eyesight test."],
  ["Algol", "", "It dims by more than half for a few hours every 2.87 days. Compare it with its neighbours tonight and again tomorrow."], ["Capella", "", "Low down, it flashes red and green. That's our air, not the star."], ["Aldebaran", "", "It sits in front of the Hyades without belonging to them: it's less than half as far away."],
  ["Vega", "", "Around 12,000 BCE this was near the pole, and it will be again."], ["Arcturus", "", "Follow the arc of the Big Dipper's handle to it. It's crossing our part of the galaxy at high speed."], ["Antares", "", "Its Greek name means rival of Mars. Compare the colours if both are up."], ["Regulus", "", "It lies almost exactly on the Sun's road. The Moon sometimes covers it."],
  ["Spica", "", "Hipparchus is said to have found precession by comparing old and new positions of stars like this one."], ["Sirius", "", "The brightest star of all, and one of the nearest: 8.6 light-years."], ["Altair", "", "It spins so fast that it's wider than it is tall."], ["Deneb", "", "It looks fainter than Vega only because it's many times farther."], ["Polaris", "", "Measure its height in fists. Times ten, that's roughly your latitude."], ["Alphard", "", "Its Arabic name means the solitary one. Look at how empty the sky around it is."]];
function quest(day, isUp, moonUp) { const n = QUESTS.length; for (let i = 0; i < n; i++) { const q = QUESTS[((day + i) * 7) % n | 0]; if (q[1] === "dark" && moonUp) continue; if (isUp(q[0])) return { name: q[0], say: q[2] }; } return null; }
const api = { report, quest, QUESTS, dir };
if (node) module.exports = api; else root.SkyTonight = api;
})(typeof self !== "undefined" ? self : this);
