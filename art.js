/* Constellation drawings laid over their stars. Each is pinned to three real stars: a flat
   picture is placed through those three points in space, then bent with the sky by the
   graphics chip, using the same stereographic view as the rest of the map. */
(function (root) {
"use strict";
const E = root.SkyEphemeris, N = 14;                         // cells along each side
const SETS = {
  western: { name: "Greek and Western", gain: 1.25, by: "Johan Meuris, from Stellarium. Free Art License 1.3" },
  "arabic_al-sufi": { name: "al-Sufi's book, 10th century", gain: 0.62, by: "From a manuscript of al-Sufi, prepared by Khalid al-Ajaji for Stellarium. Public domain" },
  hawaiian_starlines: { name: "Hawaiian star lines", gain: 0.9, by: "Kealoha Kaneakua and the Celestial Navigation class at Kamehameha Schools Kapalama, from Stellarium. CC BY-SA" },
};
const VERT = `attribute vec2 p; uniform mat3 X, M; uniform vec4 view; varying vec2 uv; varying float depth;
void main(){ uv = p; vec3 v = M * normalize(X * vec3(p, 1.0)); depth = v.z; float k = 2.0 * view.x / max(0.05, 1.0 + v.z);
  gl_Position = vec4(v.x * k * view.y, v.y * k * view.z + view.w, 0.0, 1.0); }`;
const FRAG = `precision mediump float; uniform sampler2D t; uniform float a; varying vec2 uv; varying float depth;
void main(){ if (depth < -0.55) discard; gl_FragColor = vec4(texture2D(t, uv).rgb * a, 1.0); }`;
const t3 = (m) => new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);      // rows to columns

function Art(data, changed) {
  const ready = {}, off = document.createElement("canvas"), gl = off.getContext("webgl", { alpha: false, antialias: true, depth: false });
  let U = {}, count = 0;
  if (gl) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(P); gl.useProgram(P);
    for (const n of ["X", "M", "view", "t", "a"]) U[n] = gl.getUniformLocation(P, n);
    const q = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 1], [1, 0]]) q.push((i + x) / N, (j + y) / N);
    count = q.length / 2; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(P, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0, 0, 0, 1);
  }
  function load(set) {
    if (ready[set]) return ready[set];
    return ready[set] = (data.art[set] || []).filter(f => f.file).map(f => {
      const [w, h] = f.size, m = f.m, X = [m[0]*w, m[1]*h, m[2], m[3]*w, m[4]*h, m[5], m[6]*w, m[7]*h, m[8]];        // now from 0..1 across the picture
      const at = (x, y) => E.normalize([X[0]*x + X[1]*y + X[2], X[3]*x + X[4]*y + X[5], X[6]*x + X[7]*y + X[8]]), mid = at(0.5, 0.5);
      const o = { name: f.name, X: t3(X), at, mid, tex: null, reach: Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => { const v = at(x, y); return Math.acos(Math.min(1, v[0]*mid[0] + v[1]*mid[1] + v[2]*mid[2])); })) };
      const img = new Image(); img.onload = () => {
        if (!gl) return; o.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        const two = (n) => (n & (n - 1)) === 0; if (two(img.width) && two(img.height)) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); changed();
      };
      img.src = `art/${set}/${f.file}`; return o;
    });
  }
  /* ctx is the sky's canvas; S and CY are its scale and centre height in pixels. */
  function draw(ctx, set, strength, F, view, S, CY, W, H) {
    if (!gl || !SETS[set]) return;
    const list = load(set), k = Math.min(1.5, root.devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k);
    if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix3fv(U.M, false, t3(E.mul(view, F.j2hor))); gl.uniform4f(U.view, S, 2 / W, 2 / H, 1 - 2 * CY / H); gl.uniform1i(U.t, 0);
    const half = 2 * Math.atan(Math.hypot(W / 2, Math.max(CY, H - CY)) / (2 * S)); let any = false;
    for (const o of list) {
      if (!o.tex) continue;
      const c = E.apply(F.j2hor, o.mid), away = Math.acos(Math.max(-1, Math.min(1, c[0]*view[6] + c[1]*view[7] + c[2]*view[8])));
      if (away > half + o.reach || away > 2) continue;
      any = true; gl.uniform1f(U.a, Math.max(0.35, Math.min(1, 1.3 - 0.55 * away / Math.max(0.35, o.reach))));          // brightest where you point
      gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.uniformMatrix3fv(U.X, false, o.X); gl.drawArrays(gl.TRIANGLES, 0, count);
    }
    if (!any) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(1, strength * SETS[set].gain); ctx.drawImage(off, 0, 0, W, H); ctx.restore();
  }
  return { load, draw };
}
root.SkyArt = { Art, SETS };
})(self);
