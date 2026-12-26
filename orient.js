/* Sensor angles -> where the phone is looking, and magnetic north -> true north.
   Horizon frame everywhere: x north, y west, z up. A "view" is a row-major 3x3 whose
   rows are screen-right, screen-up and forward (out of the back of the phone). */
(function (root) {
"use strict";
const D = Math.PI / 180, R = 180 / Math.PI;
const unitOf = (v) => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

/* W3C deviceorientation: R = Rz(alpha) Rx(beta) Ry(gamma), device axes -> east, north, up.
   screenAngle is screen.orientation.angle. */
function viewFromSensors(alpha, beta, gamma, screenAngle = 0) {
  const ca = Math.cos(alpha*D), sa = Math.sin(alpha*D), cb = Math.cos(beta*D), sb = Math.sin(beta*D), cg = Math.cos(gamma*D), sg = Math.sin(gamma*D);
  const x = [ca*cg - sa*sb*sg, sa*cg + ca*sb*sg, -cb*sg];      // device x, y, z in east-north-up
  const y = [-sa*cb, ca*cb, sb];
  const z = [ca*sg + sa*sb*cg, sa*sg - ca*sb*cg, cb*cg];
  const c = Math.cos(screenAngle*D), s = Math.sin(screenAngle*D);
  const enu = (v) => [v[1], -v[0], v[2]];
  return [...enu(x.map((q, i) => c*q - s*y[i])), ...enu(x.map((q, i) => s*q + c*y[i])), ...enu(z.map(q => -q))];
}
/* A level view toward an azimuth and altitude: what dragging uses. */
function viewFromAltAz(alt, az) {
  const ca = Math.cos(alt*D), sa = Math.sin(alt*D), n = Math.cos(az*D), e = Math.sin(az*D);
  return [-e, -n, 0,  -sa*n, sa*e, ca,  ca*n, -ca*e, sa];
}
function altAzOf(view) {
  return { alt: Math.asin(Math.max(-1, Math.min(1, view[8]))) * R, az: ((Math.atan2(-view[7], view[6]) * R) % 360 + 360) % 360 };
}
/* Turn the view toward the east by daz degrees, and tip it up by dalt. */
function correct(view, daz, dalt = 0) {
  const c = Math.cos(daz*D), s = Math.sin(daz*D), out = [];
  for (let i = 0; i < 9; i += 3) out.push(c*view[i] + s*view[i+1], -s*view[i] + c*view[i+1], view[i+2]);
  if (!dalt) return out;
  const f = out.slice(6), side = cross(f, [0, 0, 1]), n = Math.hypot(...side);
  if (n < 0.05) return out;                                   // straight up or down: no sideways axis
  const k = side.map(q => q / n), ct = Math.cos(dalt*D), st = Math.sin(dalt*D), res = [];
  for (let i = 0; i < 9; i += 3) {
    const v = out.slice(i, i + 3), kv = cross(k, v), kd = dot(k, v) * (1 - ct);
    res.push(...v.map((q, j) => q*ct + kv[j]*st + k[j]*kd));
  }
  return res;
}
/* Move from a toward b by t (0..1) and square the axes up again. */
function blend(a, b, t) {
  const m = a.map((q, i) => q + (b[i] - q) * t);
  let f = m.slice(6), u = m.slice(3, 6);
  if (Math.hypot(...f) < 0.1 || Math.hypot(...u) < 0.1) return b;
  f = unitOf(f); u = unitOf(u.map((q, i) => q - dot(u, f) * f[i]));
  return [...cross(f, u), ...u, ...f];
}
function angleBetween(a, b) {
  let tr = 0; for (let i = 0; i < 9; i++) tr += a[i] * b[i];
  return Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))) * R;
}

/* World Magnetic Model: degrees that magnetic north lies east of true north.
   wmm = {epoch, c: [[n, m, g, h, gdot, hdot], ...]} */
function declination(wmm, year, lat, lon, km = 0) {
  const A = 6378.137, F = 1 / 298.257223563, e2 = F * (2 - F), re = 6371.2, dt = year - wmm.epoch;
  const la = Math.max(-89.999, Math.min(89.999, lat)) * D, lo = lon * D;
  const N = A / Math.sqrt(1 - e2 * Math.sin(la) ** 2), px = (N + km) * Math.cos(la), pz = (N * (1 - e2) + km) * Math.sin(la);
  const r = Math.hypot(px, pz), gc = Math.asin(pz / r), ct = Math.sin(gc), st = Math.cos(gc), max = 12;
  const P = [], dP = [];                                      // Schmidt semi-normalised, in colatitude
  for (let n = 0; n <= max; n++) { P.push(new Array(n + 1).fill(0)); dP.push(new Array(n + 1).fill(0)); }
  P[0][0] = 1;
  for (let n = 1; n <= max; n++) for (let m = 0; m <= n; m++) {
    if (n === m) {
      const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
      P[n][n] = k * st * P[n-1][n-1]; dP[n][n] = k * (st * dP[n-1][n-1] + ct * P[n-1][n-1]);
    } else {
      const k = Math.sqrt(n * n - m * m), a = (2 * n - 1) / k, b = n - 2 >= m ? Math.sqrt((n - 1) ** 2 - m * m) / k : 0;
      P[n][m] = a * ct * P[n-1][m] - (b ? b * P[n-2][m] : 0);
      dP[n][m] = a * (ct * dP[n-1][m] - st * P[n-1][m]) - (b ? b * dP[n-2][m] : 0);
    }
  }
  let X = 0, Y = 0, Z = 0;
  for (const [n, m, g0, h0, gd, hd] of wmm.c) {
    const g = g0 + dt * gd, h = h0 + dt * hd, q = (re / r) ** (n + 2), c = Math.cos(m * lo), s = Math.sin(m * lo);
    X += q * (g * c + h * s) * dP[n][m];
    Y += q * m * (g * s - h * c) * P[n][m] / st;
    Z -= q * (n + 1) * (g * c + h * s) * P[n][m];
  }
  const psi = gc - la, Xg = X * Math.cos(psi) - Z * Math.sin(psi);
  return Math.atan2(Y, Xg) * R;
}
const api = { viewFromSensors, viewFromAltAz, altAzOf, correct, blend, angleBetween, declination };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Orient = api;
})(typeof self !== "undefined" ? self : this);
