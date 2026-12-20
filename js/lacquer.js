/**
 * lacquer.js — the line, with volume where the story asks for it. It leaves the logo flat and black, like the logo
 * itself; it lifts off the wall a little through the story, and turns into a full, satin body when it starts to flow.
 * One light follows the pointer. WebGL2, no dependencies; without it main.js keeps its own flat drawing.
 *
 *   const L = Lacquer.create(canvas)            → null when WebGL2 is missing
 *   L.setLine({ pts, half, col, col2, depth, w, u })   half = half width per point; col / col2 [r,g,b] 0–1; depth 0 flat – 1 full
 *   L.render({ W, H, dpr, cam, camY, head, light: {x, y}, show })   show: 0–1, how much the light reveals the line's volume around it
 *   L.ready (promise) · L.destroy()
 *
 * The soft reflections and shading are a studio rendered in Blender (a lit black sphere and a lit white one).
 */
(() => {
const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes, uCam, uLight; uniform float uDpr, uShow, uSpray;
// the pointer reveals the line's volume: around the light even the flat line lifts off the wall and takes on shade
float reveal(float depth, vec2 p) { vec2 d = (uLight - p) / (max(uRes.x, uRes.y) * 0.24); return mix(depth, 1.0, uShow * exp(-dot(d, d))); }
// the airbrush's grain: one fixed speck per screen pixel (two independent ones)
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
`;
const LOOK = `
uniform sampler2D uSpec, uDiff;
// the surface facing n (screen space, y down) at p: base colour lit by the soft light + the studio's reflections
// airbrushed, not glossy: matte colour sprayed in soft bands — rich and deep on the side turned away, the colour itself
// across the middle, a pale tint of it towards the light — every band dithered with grain, like spray paint
vec3 airbrush(vec3 n, vec2 p, vec3 base, vec3 tint, float occ, float D) {
  // a crisp tube in three hues, like an airbrushed poster: the side turned away sinks into a deeper, cooler shade of the
  // colour, the middle is the colour itself, the side facing the light turns towards its warm neighbour (tint).
  // The grain is fine (one speck per device pixel) and lives only where one hue melts into the next.
  vec2 d = (uLight - p) / max(uRes.x, uRes.y);
  float near = exp(-dot(d, d) * 9.0);
  float up = dot(n.xy, normalize(d * 1.4 + vec2(0.0, -0.5))); // 1 facing the light, -1 turned away
  float g = hash(gl_FragCoord.xy) - 0.5;
  vec3 deep = base * vec3(0.66, 0.56, 0.74);  // the same hue, deeper and a touch richer
  float t1 = smoothstep(-0.95, 0.1, up), t2 = smoothstep(-0.3, 0.9, up);
  float w1 = t1 * (1.0 - t1) * 4.0, w2 = t2 * (1.0 - t2) * 4.0;              // 1 in the middle of each melt, 0 elsewhere
  t1 = clamp(t1 + g * 0.55 * w1 * D, 0.0, 1.0); t2 = clamp(t2 + g * 0.55 * w2 * D, 0.0, 1.0);
  vec3 c = mix(deep, base, t1);
  c = mix(c, tint, t2 * 0.85);
  c = mix(c, vec3(1.0), smoothstep(0.8, 1.0, up) * 0.12 * near);
  return c * (1.0 - occ);
}`;
const LINE_V = COMMON + `
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aNrm; layout(location=2) in vec4 aA; // hw, v, len, lift
layout(location=3) in vec4 aB; // dlift, occ, occLen, -
layout(location=4) in vec3 aCol; layout(location=5) in vec3 aCol2;
uniform float uBlur, uOff, uPass; uniform vec2 uDir;
out vec2 vP, vN; out vec4 vA, vB; out vec3 vC, vC2;
void main() {
  float D = reveal(aB.w, aPos - uCam), lift = aA.w * D;
  float pad = uPass > 0.5 ? 1.5 : uBlur * (0.55 + lift * 0.028) + 1.0;
  float hw = aA.x, off = aA.y * (hw + pad);
  vec2 p = aPos + aNrm * off - uCam;
  if (uPass < 0.5) p += uDir * lift * uOff;
  vP = p; vN = aNrm; vA = vec4(hw, off, aA.z, lift); vB = vec4(aB.x * D, aB.yz, D); vC = aCol; vC2 = aCol2;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;
const LINE_F = COMMON + LOOK + `
in vec2 vP, vN; in vec4 vA, vB; in vec3 vC, vC2;
uniform float uHead, uPass, uBlur, uAlpha;
out vec4 o;
void main() {
  float D = vB.w, hw = vA.x, side = hw - abs(vA.y), tip = uHead - vA.z, tail = vA.z;
  if (uPass < 0.5) { // the shadow on the wall
    float b = uBlur * (0.55 + vA.w * 0.028);
    float a = smoothstep(-b, b, side) * smoothstep(-b, b, tip) * smoothstep(-b * 0.4, b, tail);
    a *= uAlpha * D / (1.0 + vA.w * 0.012);
    float c = max(max(vC.r, vC.g), vC.b);
    a *= 0.86 + 0.28 * hash(gl_FragCoord.xy + 3.0); // (a grainy shadow too)
    o = vec4(mix(vec3(0.05), vC * 0.42, smoothstep(0.15, 0.8, c) * 0.5) * a, a); return;
  }
  // the body: a rounded bar, its cut ends softly rounded too
  float e = min(tip, tail), r = hw * 0.45 * D + 0.01, sd = min(side, e);
  if (side < r && e < r) sd = r - length(vec2(r - side, r - e));
  float a = clamp(sd * uDpr + 0.5, 0.0, 1.0); // a clean, sharp edge
  if (a <= 0.0) discard;
  float v = clamp(vA.y / hw, -1.0, 1.0), k = sign(v) * pow(abs(v), 1.12) * 0.97;
  vec2 n2 = normalize(vN), t = vec2(n2.y, -n2.x);
  float end = 1.0 - clamp(e / (hw * 0.8), 0.0, 1.0); end *= end; float dir = tip < tail ? 1.0 : -1.0;
  vec2 xy = n2 * k * (1.0 - 0.4 * end) + t * (end * 0.85 * dir - vB.x);
  float l = length(xy); if (l > 0.98) xy *= 0.98 / l;
  vec3 n = vec3(xy, sqrt(1.0 - dot(xy, xy)));
  float occ = vB.y * smoothstep(0.0, 60.0, uHead - vB.z) * 0.26;
  // the pointer on the black line leaves a soft, grainy hint of colour (blue melting into coral), only on the ink
  float ink = 1.0 - smoothstep(0.15, 0.5, max(max(vC.r, vC.g), vC.b));
  vec2 dq = (vP - uLight) / (max(uRes.x, uRes.y) * 0.075);
  float ws = exp(-dot(dq, dq)) * uSpray * ink, hs = hash(gl_FragCoord.xy + 11.0);
  vec3 sc = mix(vec3(0.365, 0.56, 0.89), vec3(0.91, 0.28, 0.235), 0.5 + 0.5 * sin(vA.z * 0.0045));
  float sp = max(ws * 0.5, step(hs, ws * 0.9) * 0.8);
  vec3 cb = mix(vC, sc, sp), cb2 = mix(vC2, sc, sp);
  o = vec4(mix(cb, airbrush(n, vP, cb, cb2, occ, D), D) * a, a);
}`;
function create(cv) {
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const prog = (v, f) => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  let line;
  try { line = prog(LINE_V, LINE_F); } catch (e) { console.warn('lacquer:', e.message); return null; }
  const A = window.LACQUER_ASSETS, tex = {};
  const put = (src) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    return t;
  };
  const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const self = { ok: false };
  self.ready = Promise.all(['spec', 'diff'].map((k) => img(A[k]))).then(([s, d]) => { tex.spec = put(s); tex.diff = put(d); self.ok = true; });

  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), F = 18, ROW = 3;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 4, 8], [4, 3, 12], [5, 3, 15]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, F * 4, o * 4); });
  gl.bindVertexArray(null);

  let N = 0, pts = [], blocks = [];
  const BL = 48;
  self.setLine = ({ pts: P, half: hw, col, col2, depth, w, u }) => {
    pts = P; N = P.length;
    const nx = new Float32Array(N), ny = new Float32Array(N), lift = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const p = P[Math.max(0, k - 2)], q = P[Math.min(N - 1, k + 2)], d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      nx[k] = -(q.y - p.y) / d; ny[k] = (q.x - p.x) / d;
      // how far it floats off the wall: it rises and sinks in long, calm swells
      const s = P[k].len / u, in0 = Math.min(1, s / 0.5);
      lift[k] = w * (0.35 + in0 * (0.85 + 0.65 * Math.sin(s * 3.1 - 0.9) + 0.25 * Math.sin(s * 1.27 + 2)));
    }
    // where a later stretch passes over an earlier one, it shades it
    const cell = Math.max(24, w * 2), grid = new Map(), key = (x, y) => x * 100003 + y;
    for (let k = 0; k < N; k += 2) { const g = key(Math.floor(P[k].x / cell), Math.floor(P[k].y / cell)); (grid.get(g) || grid.set(g, []).get(g)).push(k); }
    const occ = (x, y, len) => {
      let b = 1e9, at = 0; const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const g = grid.get(key(cx + i, cy + j)); if (g) for (const k of g) { if (P[k].len - len < w * 6) continue; const d = Math.hypot(P[k].x - x, P[k].y + w * 0.22 - y) - hw[k]; if (d < b) { b = d; at = P[k].len; } } }
      const t = Math.min(1, Math.max(0, 1 - b / (w * 1.1))); return [t * t * (3 - 2 * t), at];
    };
    const V = new Float32Array(N * ROW * F), I = new Uint32Array((N - 1) * (ROW - 1) * 6);
    for (let k = 0, o = 0; k < N; k++) {
      const a = Math.max(0, k - 3), b = Math.min(N - 1, k + 3), dl = (lift[b] - lift[a]) / Math.max(1, P[b].len - P[a].len);
      for (let r = 0; r < ROW; r++) {
        const v = r - 1, [oc, ol] = occ(P[k].x + nx[k] * hw[k] * v, P[k].y + ny[k] * hw[k] * v, P[k].len);
        V.set([P[k].x, P[k].y, nx[k], ny[k], hw[k], v, P[k].len, lift[k], dl * 1.6, oc, ol, depth[k], ...col[k], ...col2[k]], o); o += F;
      }
    }
    for (let k = 0, o = 0; k < N - 1; k++) for (let r = 0; r < ROW - 1; r++) { const a = k * ROW + r, b = a + 1, c = a + ROW, d = c + 1; I.set([a, b, c, b, d, c], o); o += 6; }
    blocks = [];
    for (let k = 0; k < N - 1; k += BL) { const e = Math.min(N - 1, k + BL); let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (let i = k; i <= e; i++) { l = Math.min(l, P[i].x); r = Math.max(r, P[i].x); t = Math.min(t, P[i].y); b = Math.max(b, P[i].y); } blocks.push({ k, e, l, t, r, b }); }
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); gl.bindVertexArray(null);
  };
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
  self.render = ({ W, H, dpr, cam, camY, head, light, show = 0, spray = 0 }) => {
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!self.ok) return;
    gl.enable(gl.BLEND);
    const shade = { x: (0.5 - light.x / W) * 1.5, y: 0.95 + (0.5 - light.y / H) * 0.9 }; // shadows fall away from the light
    const frameU = ({ u }) => { gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uCam, cam, camY); gl.uniform2f(u.uLight, light.x, light.y); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uShow, show); gl.uniform1f(u.uSpray, spray); bind(0, tex.spec, u.uSpec); bind(1, tex.diff, u.uDiff); };
    // the line
    if (N < 2 || head < 0.5) { gl.bindVertexArray(null); return; }
    const hi = Math.min(N - 1, Math.floor(head)), f = head - hi, hl = pts[hi].len + (hi < N - 1 ? (pts[hi + 1].len - pts[hi].len) * f : 0);
    const M = 140, runs = [];
    for (const b of blocks) { if (b.k > hi + 12) break; if (b.r - cam < -M || b.l - cam > W + M || b.b - camY < -M || b.t - camY > H + M) continue; const l = runs[runs.length - 1]; if (l && l[1] === b.k) l[1] = b.e; else runs.push([b.k, b.e]); }
    gl.useProgram(line.p); frameU(line); gl.bindVertexArray(vao); const u = line.u, S = (ROW - 1) * 6;
    gl.uniform1f(u.uHead, hl); gl.uniform2f(u.uDir, shade.x, shade.y);
    const pass = (p, off, blur, al) => { gl.uniform1f(u.uPass, p); gl.uniform1f(u.uOff, off); gl.uniform1f(u.uBlur, blur); gl.uniform1f(u.uAlpha, al); runs.forEach(([a, e]) => gl.drawElements(gl.TRIANGLES, (e - a) * S, gl.UNSIGNED_INT, a * S * 4)); };
    gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    // (no drop shadow in this version: the line sits flat on the poster)
    gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pass(1, 0, 0, 1);
    gl.bindVertexArray(null);
  };
  self.destroy = () => { gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  return self;
}
window.Lacquer = { create };
})();
