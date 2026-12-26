/* sky_ephemeris.js -- the astronomy behind Sky Band, small enough to run in a phone.
 *
 * Everything returns ecliptic coordinates of date (tropical), because that is the
 * frame the zodiac lives in; the viewer rotates them into equatorial or horizon
 * frames with the matrices at the bottom.
 *
 * Sources, all published algorithms:
 *   Planets  E. M. Standish, "Keplerian Elements for Approximate Positions of the
 *            Major Planets" (JPL), Table 1 -- valid 1800-2050. Heliocentric J2000
 *            ecliptic; made geocentric with the Earth-Moon barycentre.
 *   Moon     P. Schlyter, "How to compute planetary positions" -- mean elements of
 *            date plus the twelve largest longitude perturbations.
 *   Frame    IAU 2006 general precession in longitude (p_A); Laskar (1986)
 *            obliquity, valid +-10,000 years; IAU 1982 sidereal time.
 * Ignored on purpose: nutation (<= 17"), aberration (20"), light time, refraction.
 * test_sky_band.py measures the result against Swiss Ephemeris.
 */
(function (root) {
  "use strict";
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const J2000 = 2451545.0;
  const EPS_J2000 = 23.4392911;
  const norm360 = (x) => ((x % 360) + 360) % 360;

  function julianDay(date) { return date.getTime() / 86400000 + 2440587.5; }
  function centuries(jd) { return (jd - J2000) / 36525; }

  /* General precession in ecliptic longitude since J2000, degrees (IAU 2006). */
  function precessionLongitude(jd) {
    const T = centuries(jd);
    const arcsec = 5028.796195 * T + 1.1054348 * T * T + 0.00007964 * T ** 3
      - 0.000023857 * T ** 4;
    return arcsec / 3600;
  }

  /* Mean obliquity of date, degrees (Laskar 1986; |U| <= 1 means +-10,000 yr). */
  function obliquity(jd) {
    const U = centuries(jd) / 100;
    const c = [-4680.93, -1.55, 1999.25, -51.38, -249.67, -39.05, 7.12, 27.87, 5.79, 2.45];
    let s = 84381.448, p = 1;
    for (const k of c) { p *= U; s += k * p; }
    return s / 3600;
  }

  function gmst(jd) {
    const T = centuries(jd);
    return norm360(280.46061837 + 360.98564736629 * (jd - J2000)
      + 0.000387933 * T * T - (T ** 3) / 38710000);
  }

  // Standish Table 1: [a, e, I, L, varpi, Omega] and rates per Julian century.
  const ELEMENTS = {
    Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593],
              [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
    Venus:   [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
              [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
    EMB:     [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
              [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0]],
    Mars:    [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
              [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
    Jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
              [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
    Saturn:  [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
              [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
    Uranus:  [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503],
              [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
    Neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
              [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
    Pluto:   [[39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
              [-0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482]],
  };
  const PLANET_RANGE = [1800, 2050];

  function kepler(M, e) {
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 12; i++) {
      const dE = (M - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
      E += dE;
      if (Math.abs(dE) < 1e-12) break;
    }
    return E;
  }

  /* Heliocentric ecliptic J2000 position (AU) of a Standish body. */
  function heliocentric(name, jd) {
    const [base, rate] = ELEMENTS[name];
    const T = centuries(jd);
    const [a, e, I, L, varpi, Om] = base.map((v, i) => v + rate[i] * T);
    const w = (varpi - Om) * D2R, O = Om * D2R, inc = I * D2R;
    let M = norm360(L - varpi); if (M > 180) M -= 360;
    const E = kepler(M * D2R, e);
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O);
    const cI = Math.cos(inc), sI = Math.sin(inc);
    return [
      (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      (sw * sI) * xp + (cw * sI) * yp,
    ];
  }

  /* The whole orbit as a closed polyline (heliocentric J2000 ecliptic, AU), with
     the elements of the given date. */
  function orbitPath(name, jd, steps = 180) {
    const [base, rate] = ELEMENTS[name];
    const T = centuries(jd);
    const [a, e, I, , varpi, Om] = base.map((v, i) => v + rate[i] * T);
    const w = (varpi - Om) * D2R, O = Om * D2R, inc = I * D2R;
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O);
    const cI = Math.cos(inc), sI = Math.sin(inc);
    const pts = [];
    for (let k = 0; k <= steps; k++) {
      const E = 2 * Math.PI * k / steps;
      const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
      pts.push([(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
                (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
                (sw * sI) * xp + (cw * sI) * yp]);
    }
    return pts;
  }

  /* Sidereal orbital period in years, from Kepler's third law. */
  function orbitalPeriod(name) { return ELEMENTS[name][0][0] ** 1.5; }

  /* The orbit's elements on a date: size (AU), shape, tilt to the ecliptic, and the
     closest and farthest it gets from the Sun. */
  function orbitElements(name, jd) {
    const [base, rate] = ELEMENTS[name];
    const T = centuries(jd);
    const [a, e, I, , varpi, Om] = base.map((v, i) => v + rate[i] * T);
    return { a, e, inclination: I, perihelionLon: norm360(varpi), nodeLon: norm360(Om),
             perihelion: a * (1 - e), aphelion: a * (1 + e), period: a ** 1.5 };
  }

  function toLonLat(v) {
    const r = Math.hypot(v[0], v[1], v[2]);
    return { lon: norm360(Math.atan2(v[1], v[0]) * R2D), lat: Math.asin(v[2] / r) * R2D, r };
  }

  /* Geocentric Moon, ecliptic of date (Schlyter). Distance in AU. */
  function moon(jd) {
    const d = jd - 2451543.5;
    const N = norm360(125.1228 - 0.0529538083 * d);
    const i = 5.1454, w = norm360(318.0634 + 0.1643573223 * d);
    const a = 60.2666, e = 0.0549, M = norm360(115.3654 + 13.0649929509 * d);
    const E = kepler(M * D2R, e);
    const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv) * R2D;
    let r = Math.hypot(xv, yv);
    const vw = (v + w) * D2R, Nr = N * D2R, ir = i * D2R;
    const xh = r * (Math.cos(Nr) * Math.cos(vw) - Math.sin(Nr) * Math.sin(vw) * Math.cos(ir));
    const yh = r * (Math.sin(Nr) * Math.cos(vw) + Math.cos(Nr) * Math.sin(vw) * Math.cos(ir));
    const zh = r * Math.sin(vw) * Math.sin(ir);
    let lon = Math.atan2(yh, xh) * R2D;
    let lat = Math.atan2(zh, Math.hypot(xh, yh)) * R2D;
    const Ms = norm360(356.0470 + 0.9856002585 * d);
    const ws = 282.9404 + 4.70935e-5 * d;
    const Ls = Ms + ws, Lm = M + w + N;
    const Dm = (Lm - Ls) * D2R, F = (Lm - N) * D2R, Mm = M * D2R, Msr = Ms * D2R;
    const s = Math.sin, c = Math.cos;
    lon += -1.274 * s(Mm - 2 * Dm) + 0.658 * s(2 * Dm) - 0.186 * s(Msr)
      - 0.059 * s(2 * Mm - 2 * Dm) - 0.057 * s(Mm - 2 * Dm + Msr) + 0.053 * s(Mm + 2 * Dm)
      + 0.046 * s(2 * Dm - Msr) + 0.041 * s(Mm - Msr) - 0.035 * s(Dm)
      - 0.031 * s(Mm + Msr) - 0.015 * s(2 * F - 2 * Dm) + 0.011 * s(Mm - 4 * Dm);
    lat += -0.173 * s(F - 2 * Dm) - 0.055 * s(Mm - F - 2 * Dm) - 0.046 * s(Mm + F - 2 * Dm)
      + 0.033 * s(F + 2 * Dm) + 0.017 * s(2 * Mm + F);
    r += -0.58 * c(Mm - 2 * Dm) - 0.46 * c(2 * Dm);
    return { lon: norm360(lon), lat, r: r * 6378.137 / 149597870.7, node: N };
  }

  /* Mean lunar node of date: Rahu (north); Ketu is 180 degrees away. */
  function meanNode(jd) { return moon(jd).node; }

  /* Every body the viewer draws, ecliptic of date. */
  function bodies(jd) {
    const pA = precessionLongitude(jd);
    const earth = heliocentric("EMB", jd);
    const out = {};
    const sunGeo = toLonLat([-earth[0], -earth[1], -earth[2]]);
    out.Sun = { lon: norm360(sunGeo.lon + pA), lat: sunGeo.lat, r: sunGeo.r, helio: 0 };
    for (const name of ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
      const h = heliocentric(name, jd);
      const g = toLonLat([h[0] - earth[0], h[1] - earth[1], h[2] - earth[2]]);
      out[name] = { lon: norm360(g.lon + pA), lat: g.lat, r: g.r, helio: Math.hypot(...h) };
    }
    const m = moon(jd);
    out.Moon = { lon: m.lon, lat: m.lat, r: m.r, helio: sunGeo.r };
    return out;
  }

  /* Phase angle (Sun-body-Earth) from the three distances by the law of cosines. */
  function phase(body, sun) {
    if (body.helio === 0) return null;
    const r = body.helio, D = body.r, R = sun.r;
    const cosI = Math.max(-1, Math.min(1, (r * r + D * D - R * R) / (2 * r * D)));
    return { angle: Math.acos(cosI) * R2D, illuminated: (1 + cosI) / 2 };
  }

  /* True angular separation on the sphere, degrees -- haversine form, stable at small angles. */
  function separation(lon1, lat1, lon2, lat2) {
    const p1 = lat1 * D2R, p2 = lat2 * D2R;
    const dp = p2 - p1, dl = (lon2 - lon1) * D2R;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * Math.asin(Math.min(1, Math.sqrt(h))) * R2D;
  }

  function longitudeGap(lon1, lon2) {
    const d = Math.abs(norm360(lon1 - lon2));
    return d > 180 ? 360 - d : d;
  }

  /* ---- frames: unit vectors and 3x3 matrices (row-major arrays of 9) ---- */
  function unit(lonDeg, latDeg) {
    const l = lonDeg * D2R, b = latDeg * D2R;
    return [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
  }
  function mul(A, B) {
    const C = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
    return C;
  }
  function apply(M, v) {
    return [M[0] * v[0] + M[1] * v[1] + M[2] * v[2],
            M[3] * v[0] + M[4] * v[1] + M[5] * v[2],
            M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  }
  function transpose(M) { return [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]; }
  /* Frame rotations: rotX(d) re-expresses a vector in axes turned by d about x. */
  const rotX = (d) => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [1, 0, 0, 0, c, s, 0, -s, c]; };
  const rotZ = (d) => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [c, s, 0, -s, c, 0, 0, 0, 1]; };

  /* J2000 equatorial -> ecliptic of date: tilt by the J2000 obliquity, then slide
     the equinox back along the ecliptic by the precession since, so longitudes grow. */
  function j2000ToEclipticOfDate(jd) { return mul(rotZ(-precessionLongitude(jd)), rotX(EPS_J2000)); }
  /* Ecliptic of date -> equatorial of date. */
  function eclipticToEquatorial(jd) { return rotX(-obliquity(jd)); }
  /* Equatorial of date -> horizon frame (x north, y west, z up; lon = -azimuth). */
  function equatorialToHorizon(jd, latDeg, lonEastDeg) {
    const lst = gmst(jd) + lonEastDeg;
    const p = latDeg * D2R, sp = Math.sin(p), cp = Math.cos(p);
    const basis = [-sp, 0, cp, 0, -1, 0, cp, 0, sp];
    return mul(basis, rotZ(lst));
  }

  /* Sidereal zodiac: Lahiri ayanamsa = its J2000 value plus the precession since. */
  function ayanamsa(jd, atJ2000) { return atJ2000 + precessionLongitude(jd); }

  /* The galaxy's frame in J2000 equatorial coordinates (IAU): its north pole and
     its centre, Sagittarius A*. */
  const GALACTIC_POLE = [192.85948, 27.12825];
  const GALACTIC_CENTER = [266.41683, -29.00781];

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function normalize(v) { const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; }

  /* Where the galactic equator crosses the ecliptic of date: two antipodal nodes. */
  function galacticNodes(jd) {
    const M = j2000ToEclipticOfDate(jd);
    const pole = apply(M, unit(GALACTIC_POLE[0], GALACTIC_POLE[1]));
    const node = toLonLat(normalize(cross([0, 0, 1], pole)));
    return [node.lon, norm360(node.lon + 180)];
  }

  /* Which IAU constellation holds a J2000 position. bounds: {id: [ring, ...]},
     each ring a list of [ra, dec] in degrees. Rings that wrap across RA 0 are
     unwrapped; the two that circle a pole (UMi, Oct) are tested as caps. */
  function constellationAt(ra, dec, bounds) {
    for (const id in bounds) {
      let count = 0;
      for (const ring of bounds[id]) if (insideRing(ra, dec, ring)) count++;
      if (count % 2 === 1) return id;
    }
    return null;
  }
  function insideRing(ra, dec, ring) {
    const xs = [ring[0][0]], ys = ring.map((p) => p[1]);
    for (let i = 1; i < ring.length; i++) {
      const d = ((ring[i][0] - ring[i - 1][0] + 540) % 360) - 180;
      xs.push(xs[i - 1] + d);
    }
    const wrap = xs[xs.length - 1] - xs[0];
    if (Math.abs(wrap) > 180) {
      const north = ys.reduce((a, b) => a + b, 0) / ys.length > 0;
      let edge = null;
      for (let i = 1; i < xs.length; i++) {
        const a = norm360(xs[i - 1]), b = a + (xs[i] - xs[i - 1]);
        for (const x of [ra, ra + 360, ra - 360]) {
          if ((x >= Math.min(a, b)) && (x <= Math.max(a, b)) && a !== b) {
            edge = ys[i - 1] + (ys[i] - ys[i - 1]) * (x - a) / (b - a);
          }
        }
      }
      return edge !== null && (north ? dec > edge : dec < edge);
    }
    let inside = false;
    const lo = Math.min(...xs), hi = Math.max(...xs);
    for (const shift of [0, -360, 360]) {
      const x = ra + shift;
      if (x < lo || x > hi) continue;
      let hit = false;
      for (let i = 1; i < xs.length; i++) {
        const [x1, y1, x2, y2] = [xs[i - 1], ys[i - 1], xs[i], ys[i]];
        if ((y1 > dec) !== (y2 > dec) && x < x1 + (dec - y1) * (x2 - x1) / (y2 - y1)) hit = !hit;
      }
      if (hit) { inside = true; break; }
    }
    return inside;
  }

  /* Asteroids: JPL osculating elements (ecliptic J2000) propagated as a two-body
     orbit. Kepler's equation M = E - e sin E is solved by Newton's method; the
     orbit is then rotated by the argument of perihelion, inclination and node.
     Accuracy is best near the elements' epoch and degrades slowly with time as
     the planets' pulls (not modelled) accumulate. */
  function keplerE(M, e) {
    let E = e < 0.8 ? M : Math.PI;
    for (let k = 0; k < 30; k++) {
      const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= d;
      if (Math.abs(d) < 1e-12) break;
    }
    return E;
  }
  /* The element set to propagate from: the nearest stored Horizons epoch when
     the asteroid carries a table of them (see fetch_asteroids.py), otherwise its
     single current set. */
  function nearestElements(ast, jd) {
    if (!ast.epochs || !ast.epochs.length) return ast;
    let best = ast.epochs[0];
    for (const row of ast.epochs) if (Math.abs(row[0] - jd) < Math.abs(best[0] - jd)) best = row;
    const current = Math.abs(ast.epoch_jd - jd) < Math.abs(best[0] - jd);
    if (current) return ast;
    const [epoch_jd, a, e, i, om, w, ma, n] = best;
    return { epoch_jd, a, e, i, om, w, ma, n };
  }
  function asteroidHeliocentric(ast, jd) {
    const el = nearestElements(ast, jd);
    const M = ((el.ma + el.n * (jd - el.epoch_jd)) % 360) * D2R;
    const E = keplerE(M, el.e);
    const xv = el.a * (Math.cos(E) - el.e), yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
    const w = el.w * D2R, i = el.i * D2R, om = el.om * D2R;
    const cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i), co = Math.cos(om), so = Math.sin(om);
    const x1 = xv * cw - yv * sw, y1 = xv * sw + yv * cw;
    return [x1 * co - y1 * ci * so, x1 * so + y1 * ci * co, y1 * si];
  }
  /* One full orbit from the element set nearest jd, for drawing its track. */
  function asteroidOrbit(ast, jd, steps = 180) {
    const el = nearestElements(ast, jd);
    const period = 360 / el.n;
    const out = [];
    for (let k = 0; k <= steps; k++) out.push(asteroidHeliocentric({ ...el, epochs: null }, el.epoch_jd + (period * k) / steps));
    return out;
  }
  /* Geocentric ecliptic longitude of date and latitude, like bodies(). Earth is
     taken as the Earth-Moon barycentre (under 0.001 AU from Earth's centre). */
  function asteroidGeocentric(el, jd) {
    const h = asteroidHeliocentric(el, jd), earth = heliocentric("EMB", jd);
    const g = [h[0] - earth[0], h[1] - earth[1], h[2] - earth[2]];
    const ll = toLonLat(g);
    return { lon: norm360(ll.lon + precessionLongitude(jd)), lat: ll.lat, r: Math.hypot(...h), delta: ll.r };
  }

  /* The constellations the J2000 ecliptic actually passes through, as runs of
     J2000 ecliptic longitude: [{id, start, end}], end > start, the last run may
     pass 360. These are the unequal "star" divisions of the zodiac: Virgo owns
     44 degrees, Scorpius 6.5, and Ophiuchus 18.5. */
  function eclipticConstellations(bounds, step = 0.25) {
    const E2Q = transpose(rotX(EPS_J2000));
    const n = Math.round(360 / step);
    const ids = new Array(n);
    for (let i = 0; i < n; i++) {
      const q = toLonLat(apply(E2Q, unit(i * step, 0)));
      ids[i] = constellationAt(q.lon, q.lat, bounds);
    }
    let first = 0;
    while (first < n && ids[first] === ids[0]) first++;   // start at a boundary
    const runs = [];
    let start = first;
    for (let k = 1; k <= n; k++) {
      const i = (first + k) % n;
      if (k === n || ids[i] !== ids[start % n]) {
        runs.push({ id: ids[start % n], start: start * step, end: (first + k) * step });
        start = first + k;
      }
    }
    return runs;
  }

  /* The heliosphere: where the solar wind stops. Distances are the Voyager
     crossings (Stone et al.; V1 termination shock 94.0 AU in 2004, V2 83.7 AU in
     2007; heliopause V1 121.6 AU in 2012, V2 about 119 AU in 2018). The nose
     faces the interstellar wind, which arrives from ecliptic (J2000) longitude
     255.8, latitude 5.16 at 25.8 km/s (IBEX; McComas et al. 2015). Only the nose
     is measured: the flanks and tail are drawn as a stretched bubble, because
     their true shape is still argued over. */
  const HELIOSPHERE = {
    terminationShock: { v1: 94.0, v2: 83.7 },
    heliopause: { v1: 121.6, v2: 119.0 },
    inflow: { lon: 255.8, lat: 5.16, speedKms: 25.8 },
    stretch: { terminationShock: 0.25, heliopause: 0.35 },
  };
  function heliosphereRadius(surface, thetaDeg) {
    const s = HELIOSPHERE[surface];
    const nose = (s.v1 + s.v2) / 2;
    return nose * (1 + HELIOSPHERE.stretch[surface] * (1 - Math.cos(thetaDeg * D2R)));
  }

  const api = {
    D2R, R2D, J2000, EPS_J2000, PLANET_RANGE, norm360,
    eclipticConstellations, HELIOSPHERE, heliosphereRadius, asteroidHeliocentric, asteroidGeocentric, asteroidOrbit,
    julianDay, centuries, precessionLongitude, obliquity, gmst,
    heliocentric, orbitPath, orbitalPeriod, orbitElements, moon, meanNode, bodies, phase, separation, longitudeGap,
    unit, mul, apply, transpose, rotX, rotZ, toLonLat,
    j2000ToEclipticOfDate, eclipticToEquatorial, equatorialToHorizon, ayanamsa,
    GALACTIC_POLE, GALACTIC_CENTER, galacticNodes, constellationAt, cross, normalize,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SkyEphemeris = api;
})(typeof self !== "undefined" ? self : this);
