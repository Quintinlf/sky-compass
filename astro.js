/* The astrology and the geometry: everything that can be worked out without drawing. */
(function (root) {
"use strict";
const node = typeof module !== "undefined" && module.exports;
const E = node ? require("./sky_ephemeris.js") : root.SkyEphemeris, C = node ? require("./sky_core.js") : root.SkyCore;
const D = Math.PI / 180, R = 180 / Math.PI;
const LAHIRI_J2000 = 23.856111, KM_S_PER_AU_DAY = 1731.45684, C_KM_S = 299792.458, LY_PER_PC = 3.261564, AU_PER_LY = 63241.077;
const CHALDEAN = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
const SIGN_LORDS = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const DAY_LORDS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const MANSIONS = ["Alnath","Albotain","Azoraya","Aldebaran","Almices","Athaya","Aldirah","Annathra","Atarf","Algebha","Azobra","Acarfa","Alahue","Azimech","Algarfa","Azubene","Alichil","Alcalb","Exaula","Nahaym","Elbelda","Caadaldeba","Caaddebolach","Caadacohot","Caaddalhacbia","Almiquedam","Algarf","Arrexhe"];
const wrap = C.wrap180, dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

/* ---- frames: matrices from each grid's own axes to the horizon ---- */
/* Zero of galactic longitude is a defined point, 0.06 degrees from the real centre. */
const GAL = (() => { const p = E.unit(...E.GALACTIC_POLE), c = E.unit(266.40499, -28.93617), x = E.normalize(c.map((q, i) => q - dot(c, p) * p[i])); return E.transpose([...x, ...E.cross(p, x), ...p]); })();
function toHorizon(kind, F) {
  if (kind === "horizon") return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (kind === "equatorial") return E.equatorialToHorizon(F.jd, F.place.lat, F.place.lon);
  if (kind === "tropical") return F.ecl2hor;
  if (kind === "sidereal") return E.mul(F.ecl2hor, E.rotZ(-ayanamsa(F.jd)));
  return E.mul(F.j2hor, GAL);
}
const ayanamsa = (jd) => E.ayanamsa(jd, LAHIRI_J2000);
/* Longitude and latitude of a horizon vector in a grid (azimuth and altitude for "horizon"). */
function inGrid(kind, F, v) {
  const p = E.toLonLat(E.apply(E.transpose(toHorizon(kind, F)), v));
  return { lon: kind === "horizon" ? E.norm360(-p.lon) : p.lon, lat: p.lat };
}
/* The zodiac of another year, still tied to today's stars. */
function zodiacOfYear(F, year) { return E.mul(F.j2hor, E.transpose(E.j2000ToEclipticOfDate(E.J2000 + (year - 2000) * 365.25))); }

/* ---- astrology of a longitude ---- */
function decan(lon) { const k = Math.floor(E.norm360(lon) / 10); return { n: k % 3 + 1, ruler: CHALDEAN[(k + 2) % 7], triplicity: SIGN_LORDS[(Math.floor(k / 3) + 4 * (k % 3)) % 12] }; }
function mansion(lon) { const k = Math.floor(E.norm360(lon) / (360 / 28)); return { n: k + 1, name: MANSIONS[k] }; }
function house(lon, asc) { return (Math.floor(E.norm360(lon) / 30) - Math.floor(E.norm360(asc) / 30) + 12) % 12 + 1; }

function sunAlt(jd, place) { const B = E.bodies(jd); return C.altAz(C.eclHor(C.frame(jd, place), B.Sun.lon, 0)).alt; }
/* Next time the altitude function crosses h in the asked direction, or null within `span` days. */
function crossing(f, jd, h, up, span = 1.1) {
  const step = 1 / 96; let a = f(jd) - h;
  for (let t = jd + step; t <= jd + span; t += step) {
    const b = f(t) - h;
    if (up ? a < 0 && b >= 0 : a >= 0 && b < 0) {
      let lo = t - step, hi = t;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; (f(m) - h >= 0) === up ? hi = m : lo = m; }
      return hi;
    }
    a = b;
  }
  return null;
}
/* Planetary day and hour: day from sunrise, 12 equal parts of the daylight and of the dark. */
function planetaryHour(jd, place) {
  const f = (t) => sunAlt(t, place), H = -0.8333;
  const day = f(jd) >= H;
  let rise = null, start = jd - 1.1;
  for (let t = crossing(f, start, H, true); t != null && t <= jd; t = crossing(f, t + 0.05, H, true)) rise = t;
  if (rise == null) return null;                              // polar day or night
  const set = crossing(f, rise + 0.01, H, false), next = set && crossing(f, set, H, true);
  if (!set || !next) return null;
  const weekday = (Math.floor(rise + place.lon / 360 + 1.5) % 7 + 7) % 7, lord = DAY_LORDS[weekday];
  const k = day ? Math.min(11, Math.floor((jd - rise) / (set - rise) * 12)) : 12 + Math.min(11, Math.floor((jd - set) / (next - set) * 12));
  return { dayLord: lord, hour: k + 1, hourLord: CHALDEAN[(CHALDEAN.indexOf(lord) + k) % 7], day };
}

/* ---- us and the star ---- */
/* Colour index -> temperature (Ballesteros 2012). Good to a few percent for Sun-like stars, rougher for the hottest. */
const temperature = (bv) => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
const planck = (nm, T) => 1 / (nm ** 5 * (Math.exp(1.438777e7 / (nm * T)) - 1));
const peakNm = (T) => 2.897772e6 / T;
const parallaxMas = (ly) => 1000 * LY_PER_PC / ly;

/* Earth's own speed toward a J2000 ecliptic direction, km/s. Plus means we are closing in. */
function earthToward(jd, u) {
  const h = 0.5, a = E.heliocentric("EMB", jd - h), b = E.heliocentric("EMB", jd + h);
  return dot([b[0]-a[0], b[1]-a[1], b[2]-a[2]], u) / (2 * h) * KM_S_PER_AU_DAY;
}
const eclJ2000 = (ra, dec) => E.apply(E.rotX(E.EPS_J2000), E.unit(ra, dec));
const lineShiftNm = (kms, nm = 656.281) => -nm * kms / C_KM_S;  // closing in = bluer = shorter
/* One year of that speed, with the Sun's distance from the star in longitude. */
function yearOfMotion(jd, ra, dec) {
  const u = eclJ2000(ra, dec), lon = E.toLonLat(u).lon, out = [];
  for (let i = 0; i <= 365; i++) {
    const t = jd + i, B = E.bodies(t);
    out.push({ jd: t, kms: earthToward(t, u), elong: wrap(B.Sun.lon - E.precessionLongitude(t) - lon) });
  }
  return out;
}

const ASPECTS = [[0, "conjunction"], [60, "sextile"], [90, "square"], [120, "trine"], [180, "opposition"]];
/* a, b: {v: horizon vector, lon: tropical longitude, ly: distance or null} */
function triangle(a, b) {
  const sky = Math.atan2(Math.hypot(...E.cross(a.v, b.v)), dot(a.v, b.v)) * R, along = Math.abs(wrap(a.lon - b.lon));
  const near = ASPECTS.map(([d, n]) => ({ name: n, orb: Math.abs(along - d) })).sort((p, q) => p.orb - q.orb)[0];
  const ly = a.ly && b.ly ? Math.sqrt(Math.max(0, a.ly ** 2 + b.ly ** 2 - 2 * a.ly * b.ly * Math.cos(sky * D))) : null;
  return { sky, along, aspect: near.orb <= 6 ? near : null, ly };
}
const api = { LAHIRI_J2000, AU_PER_LY, CHALDEAN, MANSIONS, toHorizon, ayanamsa, inGrid, zodiacOfYear, decan, mansion, house, sunAlt, crossing, planetaryHour,
  temperature, planck, peakNm, parallaxMas, earthToward, eclJ2000, lineShiftNm, yearOfMotion, triangle };
if (node) module.exports = api; else root.Astro = api;
})(typeof self !== "undefined" ? self : this);
