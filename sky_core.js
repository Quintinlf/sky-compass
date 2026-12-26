/* Shared sky maths. */
(function (root) {
"use strict";
const E = typeof module !== "undefined" && module.exports ? require("./sky_ephemeris.js") : root.SkyEphemeris;
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const CITY_LIMIT = 4.0, MIN_ALT = 3;
const HUE = { Mars: "orange", Saturn: "yellow" };
const CLASS_HUE = { O: "blue", B: "blue", A: "white", F: "white", G: "yellow", K: "orange", M: "orange" };
const wrap180 = (d) => ((d + 180) % 360 + 360) % 360 - 180;
const clamp = (x) => Math.max(-1, Math.min(1, x));
const sin = (d) => Math.sin(d * D2R), cos = (d) => Math.cos(d * D2R);

function zodiac(lon) {
  const m = Math.round(E.norm360(lon) * 60) % 21600;
  return `${Math.floor(m / 60) % 30}°${String(m % 60).padStart(2, "0")}′ ${SIGNS[Math.floor(m / 1800)]}`;
}
/* Frames for one moment and place: J2000 or ecliptic-of-date -> horizon (x north, y west, z up). */
function frame(jd, place) {
  const eq2hor = E.equatorialToHorizon(jd, place.lat, place.lon), ecl2eq = E.eclipticToEquatorial(jd);
  const ecl2hor = E.mul(eq2hor, ecl2eq), j2ecl = E.j2000ToEclipticOfDate(jd);
  return { jd, place, ecl2hor, j2hor: E.mul(ecl2hor, j2ecl), j2ecl, j2eq: E.mul(ecl2eq, j2ecl) };
}
const starHor = (F, ra, dec) => E.apply(F.j2hor, E.unit(ra, dec));
const eclHor = (F, lon, lat) => E.apply(F.ecl2hor, E.unit(lon, lat || 0));
const altAz = (v) => ({ alt: Math.asin(clamp(v[2])) * R2D, az: E.norm360(Math.atan2(-v[1], v[0]) * R2D) });
const starLon = (F, ra, dec) => E.toLonLat(E.apply(F.j2ecl, E.unit(ra, dec))).lon;

function moonLit(B) {
  return (1 - cos(E.separation(B.Moon.lon, B.Moon.lat, B.Sun.lon, B.Sun.lat))) / 2;
}
/* Magnitudes: Meeus ch. 41 (Astronomical Almanac), Saturn without its rings' extra light. */
function magnitude(name, b, sun) {
  if (name === "Moon") return -12.7;
  const i = E.phase(b, sun).angle, d = 5 * Math.log10(b.helio * b.r);
  return d + { Mercury: -0.42 + 0.0380 * i - 0.000273 * i * i + 2e-6 * i ** 3,
    Venus: -4.40 + 0.0009 * i + 0.000239 * i * i - 6.5e-7 * i ** 3, Mars: -1.52 + 0.016 * i,
    Jupiter: -9.40 + 0.005 * i, Saturn: -8.88 + 0.044 * i, Uranus: -7.19, Neptune: -6.87 }[name];
}
const speed = (name, jd) => wrap180(E.bodies(jd + 0.5)[name].lon - E.bodies(jd - 0.5)[name].lon);

/* True lunar node: mean node plus the main periodic terms (Meeus ch. 47). */
function trueNode(jd) {
  const T = (jd - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T;
  const Mm = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  const mean = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T;
  return E.norm360(mean - 1.4979 * sin(2 * (D - F)) - 0.15 * sin(M) - 0.1226 * sin(2 * D) + 0.1176 * sin(2 * F) - 0.0801 * sin(2 * (Mm - F)));
}
function ascendant(jd, place) {
  const t = E.gmst(jd) + place.lon, e = E.obliquity(jd);
  return E.norm360(Math.atan2(cos(t), -(sin(t) * cos(e) + Math.tan(place.lat * D2R) * sin(e))) * R2D);
}

const airmassLoss = (alt) => 0.25 * (1 / sin(Math.max(alt, 3)) - 1);
const faintest = (alt, lit, moonUp, city = CITY_LIMIT) => city - (moonUp ? 1.2 * lit * lit : 0) - airmassLoss(alt);

function score(mag, alt, az, hue, facing, height, colour) {
  let s = 10 ** (-0.2 * (mag + airmassLoss(alt)));
  if (facing != null) s *= Math.exp(-0.5 * (wrap180(az - facing) / 30) ** 2);
  if (height != null) s *= Math.exp(-0.5 * ((alt - height) / 10) ** 2);
  if (colour) {
    const near = { yellow: ["yellow","orange","white"], orange: ["orange","yellow"], white: ["white","yellow","blue"], blue: ["blue","white"] }[colour];
    s *= hue === near[0] ? 1.5 : near.includes(hue) ? 1 : 0.5;
  }
  return s;
}
/* What was really there, likeliest first. stars: [{name, ra, dec, mag, cls, con}] */
function identify(jd, place, stars, { facing = null, height = null, colour = null } = {}) {
  const F = frame(jd, place), B = E.bodies(jd), lit = moonLit(B);
  const moonUp = altAz(eclHor(F, B.Moon.lon, B.Moon.lat)).alt > 0;
  const rows = ["Mercury","Venus","Mars","Jupiter","Saturn"].map((name) => ({
    name, kind: "planet", mag: magnitude(name, B[name], B.Sun), hue: HUE[name] || "white",
    zodiac: zodiac(B[name].lon), retrograde: speed(name, jd) < 0, ...altAz(eclHor(F, B[name].lon, B[name].lat)) }));
  for (const s of stars) if (s.name && s.mag <= 4) rows.push({ name: s.name, kind: "star", mag: s.mag, con: s.con,
    hue: CLASS_HUE[s.cls] || "white", zodiac: zodiac(starLon(F, s.ra, s.dec)), ...altAz(starHor(F, s.ra, s.dec)) });
  const seen = rows.filter(r => r.alt > 3 && r.mag <= faintest(r.alt, lit, moonUp));
  seen.forEach(r => { r.share = score(r.mag, r.alt, r.az, r.hue, facing, height, colour); });
  const total = seen.reduce((t, r) => t + r.share, 0) || 1;
  seen.forEach(r => { r.share /= total; });
  seen.sort((a, b) => b.share - a.share);
  const node = E.norm360(trueNode(jd) + 180);
  const top = seen.length ? seen[0].share : 0;
  return { candidates: seen.slice(0, 8), lit, moonUp,
    sure: !seen.length ? "nothing bright there" : top > 0.7 ? "confident" : top > 0.4 ? "probable" : "one of several",
    southNode: { zodiac: zodiac(node), lon: node, ...altAz(eclHor(F, node, 0)) } };
}

/* Which constellations are up and which could be made out. figures carry vert:[{ra,dec,mag}] */
function constellationsAt(jd, place, figures) {
  const F = frame(jd, place), F2 = frame(jd + 1 / 96, place), B = E.bodies(jd), lit = moonLit(B);
  const moonUp = altAz(eclHor(F, B.Moon.lon, B.Moon.lat)).alt > 0;
  const out = [];
  for (const c of figures) {
    const alts = c.vert.map(p => altAz(starHor(F, p.ra, p.dec)).alt);
    if (!alts.some(a => a > 0)) continue;
    const mid = E.normalize(c.vert.map(p => E.unit(p.ra, p.dec)).reduce((a, b) => a.map((x, i) => x + b[i]), [0, 0, 0]));
    const here = altAz(E.apply(F.j2hor, mid));
    const seen = c.vert.filter((p, i) => alts[i] > 5 && p.mag <= faintest(alts[i], lit, moonUp)).length;
    out.push({ id: c.id, name: c.name, en: c.en, ...here, seen, of: alts.length,
      status: alts.every(a => a > 0) ? "up" : altAz(E.apply(F2.j2hor, mid)).alt > here.alt ? "rising" : "setting",
      see: seen >= 5 || seen >= Math.max(3, 0.6 * alts.length) ? "clear" : seen >= 2 ? "part" : seen ? "one star" : "washed out" });
  }
  return out.sort((a, b) => b.alt - a.alt);
}
/* Give each figure its distinct corners, with the magnitude of the star at each. */
function prepareFigures(constellations, stars) {
  const units = stars.map(s => [E.unit(s.ra, s.dec), s.mag]);
  for (const c of constellations) {
    const seen = new Map();
    for (const line of c.lines) for (const [ra, dec] of line) seen.set(`${ra},${dec}`, { ra, dec });
    c.vert = [...seen.values()];
    for (const p of c.vert) {
      const u = E.unit(p.ra, p.dec);
      let best = [Math.cos(0.12 * D2R), 6.5];
      for (const [v, m] of units) { const d = u[0]*v[0] + u[1]*v[1] + u[2]*v[2]; if (d > best[0]) best = [d, m]; }
      p.mag = best[1];
    }
  }
  return constellations;
}

/* A year of each tracked star: strip codes n night, e evening, m morning, . lost, x never. */
function yearOf(year, place, tracked) {
  const days = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5);
  const noon = (i) => E.julianDay(new Date(Date.UTC(year, 0, 1 + i))) + 0.5 - place.lon / 360;
  const sun = [];
  for (let i = -2; i <= days + 3; i++) {
    const jd = noon(i), v = E.toLonLat(E.apply(E.eclipticToEquatorial(jd), E.unit(E.bodies(jd).Sun.lon, 0)));
    sun.push([v.lon, v.lat]);
  }
  const phi = place.lat, rate = 360.98564736629;
  const sunAt = (i, f) => { const a = sun[i + 2], b = sun[i + 3]; return [a[0] + wrap180(b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  const twilight = (i, dep, sign) => {
    const base = noon(i), g = E.gmst(base) + place.lon;
    let t = sign > 0 ? 0.25 : 0.75;
    for (let k = 0; k < 5; k++) {
      const [ra, dec] = sunAt(i, t), c = (sin(-dep) - sin(phi) * sin(dec)) / (cos(phi) * cos(dec));
      if (Math.abs(c) > 1) return null;
      t += wrap180(sign * Math.acos(c) * R2D - (g + rate * t - ra)) / rate;
    }
    return base + t;
  };
  const out = {};
  const mid = E.julianDay(new Date(Date.UTC(year, 6, 1)));
  const toEq = frame(mid, place).j2eq;
  for (const s of tracked) {
    const q = E.toLonLat(E.apply(toEq, E.unit(s.ra, s.dec)));
    const alt = (jd) => jd == null ? -90 : Math.asin(clamp(sin(phi) * sin(q.lat) + cos(phi) * cos(q.lat) * cos(E.gmst(jd) + place.lon - q.lon))) * R2D;
    let strip = "";
    const never = 90 - Math.abs(phi - q.lat) < MIN_ALT + 2;
    for (let i = -1; i < days; i++) {
      if (never) { strip += "x"; continue; }
      const e = alt(twilight(i, s.arcus, 1)) >= MIN_ALT, m = alt(twilight(i, s.arcus, -1)) >= MIN_ALT;
      strip += e && m ? "n" : e ? "e" : m ? "m" : alt(noon(i) + 0.5) >= MIN_ALT ? "n" : ".";
    }
    const day = (k) => k < 0 ? null : new Date(Date.UTC(year, 0, k)).toISOString().slice(0, 10);
    let back = -1, gone = -1;
    for (let k = 1; k < strip.length; k++) {
      if (back < 0 && strip[k - 1] === "." && "enm".includes(strip[k])) back = k;
      if (gone < 0 && "enm".includes(strip[k - 1]) && strip[k] === ".") gone = k - 1;
    }
    out[s.name] = { strip: strip.slice(1), back: day(back), gone: day(gone) };
  }
  return out;
}

/* Rise, set and best moment between two instants, by 10-minute steps. pos(F,B) -> horizon vector */
function track(jd0, jd1, place, pos) {
  const spans = [];
  let open = null, best = null;
  for (let t = jd0; t <= jd1 + 1e-9; t += 1 / 144) {
    const a = altAz(pos(frame(t, place), t));
    if (a.alt > 0 && open == null) open = t;
    if (a.alt <= 0 && open != null) { spans.push([open, t]); open = null; }
    if (!best || a.alt > best.alt) best = { jd: t, ...a };
  }
  if (open != null) spans.push([open, jd1]);
  return { spans, best };
}

/* Photo: two known dots fix the frame. Pixel y grows downward; facing the sky, azimuth grows rightward. */
function fitPhoto(a, b) {              // each {v: horizon unit vector, x, y}
  const d = E.normalize(a.v.map((x, i) => x + b.v[i]));
  const right = E.normalize(E.cross(d, [0, 0, 1])), up = E.cross(right, d);
  const dot = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2];
  const plane = (v) => { const z = dot(v, d); return z > 0.2 ? [dot(v, right) / z, -dot(v, up) / z] : null; };
  const A = plane(a.v), C = plane(b.v), q = [C[0] - A[0], C[1] - A[1]], p = [b.x - a.x, b.y - a.y];
  const n = q[0] ** 2 + q[1] ** 2;
  if (n < 1e-6) return null;
  const m = [(p[0] * q[0] + p[1] * q[1]) / n, (p[1] * q[0] - p[0] * q[1]) / n];     // complex p/q: turn and scale
  return { pxPerDeg: Math.hypot(...m) * D2R, roll: Math.atan2(m[1], m[0]) * R2D,
    toPixel: (v) => { const w = plane(v); if (!w) return null; const u = [w[0] - A[0], w[1] - A[1]];
      return [a.x + m[0] * u[0] - m[1] * u[1], a.y + m[1] * u[0] + m[0] * u[1]]; } };
}

const api = { SIGNS, zodiac, frame, starHor, eclHor, altAz, starLon, moonLit, magnitude, speed, trueNode, ascendant, faintest,
  identify, constellationsAt, prepareFigures, yearOf, track, fitPhoto, wrap180 };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SkyCore = api;
})(typeof self !== "undefined" ? self : this);
