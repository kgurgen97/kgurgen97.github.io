const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Double helix on the first screen ----------
   B-DNA proportions: right-handed, 10.5 base pairs per turn, unequal grooves.
   The bases spell CATGCCTAT over and over. */
function helix(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return;
  // The system can take the graphics away: start again on a fresh canvas when it comes back
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { const fresh = canvas.cloneNode(); canvas.replaceWith(fresh); helix(fresh); });

  const SEQUENCE = "CATGCCTAT", PAIR = { A: "T", T: "A", G: "C", C: "G" };
  const TINT = { A: [.36, .95, .90], T: [.36, .62, 1], G: [.60, .48, 1], C: [.50, .93, .74] };
  const PAIRS = 54, RISE = .34, TWIST = 2 * Math.PI / 10.5, GROOVE = 2.5, HALF = PAIRS * RISE / 2;

  /* Geometry: position, normal, colour, own light */
  const vert = [], index = [];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  function tube(rings, sides) {
    const first = vert.length / 10;
    for (const r of rings) for (let s = 0; s < sides; s++) {
      const a = s / sides * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a);
      const n = unit([0, 1, 2].map(k => (r.u[k] * c / r.ru + r.w[k] * d / r.rw) * (1 - Math.abs(r.cap)) * r.ru + r.t[k] * r.cap));
      for (let k = 0; k < 3; k++) vert.push(r.c[k] + r.u[k] * c * r.ru * r.k + r.w[k] * d * r.rw * r.k);
      vert.push(...n, ...r.tint, r.glow);
    }
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) {
      const a = first + i * sides + s, b = first + i * sides + (s + 1) % sides;
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const strandAt = (y, phase) => { const a = y / RISE * TWIST + phase; return [Math.sin(a), y, Math.cos(a)]; };

  for (const phase of [0, GROOVE]) {
    const rings = [];
    for (let i = 0; i <= PAIRS * 8; i++) {
      const y = -HALF + i / (PAIRS * 8) * 2 * HALF, c = strandAt(y, phase), u = [c[0], 0, c[2]], k = TWIST / RISE;
      const t = unit([c[2] * k, 1, -c[0] * k]);
      rings.push({ c, u, w: cross(t, u), t, ru: .1, rw: .1, k: 1, cap: 0, tint: [.30, .50, .95], glow: 0 });
    }
    tube(rings, 16);
  }
  for (let i = 0; i < PAIRS; i++) {
    const y = -HALF + (i + .5) * RISE, a = strandAt(y, 0), b = strandAt(y, GROOVE);
    const span = Math.hypot(b[0] - a[0], b[2] - a[2]), t = [(b[0] - a[0]) / span, 0, (b[2] - a[2]) / span];
    const base = SEQUENCE[i % SEQUENCE.length], big = "AG".includes(base) ? .57 : .43;   // purines are the longer half
    for (const [from, to, letter] of [[.02, big - .012, base], [big + .012, .98, PAIR[base]]]) {
      const at = q => { const m = (from + (to - from) * q) * span; return [a[0] + t[0] * m, y, a[2] + t[2] * m]; };
      tube([[0, .05, -1], [.02, .75, -.6], [.06, 1, 0], [.94, 1, 0], [.98, .75, .6], [1, .05, 1]].map(([q, k, cap]) =>
        ({ c: at(q), u: [0, 1, 0], w: [-t[2], 0, t[0]], t, ru: .042, rw: .115, k, cap, tint: TINT[letter], glow: 1 })), 12);
    }
  }

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, "precision highp float;" + fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };

  const solid = program(`
    attribute vec3 pos, nor, tint; attribute float glow;
    uniform mat3 view; uniform float spin, aspect, zoom, dist; uniform vec2 shift;
    varying vec3 P, N, C; varying float G, Y;
    void main() {
      float s = sin(spin), c = cos(spin);
      mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
      P = view * (turn * pos); N = view * (turn * nor); C = tint; G = glow; Y = pos.y;
      P.xy += shift;
      float w = dist - P.z;
      gl_Position = vec4(P.x * zoom / aspect, P.y * zoom, ((w - 1.) / 30. * 2. - 1.) * w, w);
    }`, `
    varying vec3 P, N, C; varying float G, Y;
    uniform float dist, reach, bloom;
    void main() {
      if (Y > reach) discard;
      vec3 n = normalize(N), v = normalize(vec3(0., 0., dist) - P);
      vec3 cyan = vec3(.34, .95, .92), blue = vec3(.30, .55, 1.), violet = vec3(.56, .42, 1.);
      float rim = pow(1. - max(dot(n, v), 0.), 2.2);
      float key = max(dot(n, normalize(vec3(-.55, .65, .55))), 0.);
      float back = max(dot(n, normalize(vec3(.85, -.35, .1))), 0.);
      float shine = pow(max(dot(n, normalize(normalize(vec3(-.55, .65, .55)) + v)), 0.), 48.);
      vec3 edge = mix(violet, cyan, clamp(.5 - n.x * .55 + n.y * .35, 0., 1.));
      vec3 strand = C * (.10 + .42 * key) + edge * rim * 1.15 + violet * back * .32 + vec3(.85, .97, 1.) * shine * .75;
      vec3 base = C * (.26 + .62 * key) + C * rim * .55 + violet * back * .16 + vec3(1.) * shine * .3;
      vec3 col = mix(strand, base, G);
      float near = smoothstep(-2.3, 1.5, P.z);
      col *= mix(.16, 1.08, near);
      col += cyan * smoothstep(.5, 0., reach - Y) * .9;
      float a = mix(.55, 1., near);
      if (bloom > .5) gl_FragColor = vec4(pow(col, vec3(1.35)), 1.);
      else gl_FragColor = vec4(col * a, a);
    }`);

  const quadVs = "attribute vec2 pos; varying vec2 uv; void main() { uv = pos * .5 + .5; gl_Position = vec4(pos, 0., 1.); }";
  const blur = program(quadVs, `
    varying vec2 uv; uniform sampler2D tex; uniform vec2 step;
    void main() {
      vec3 c = texture2D(tex, uv).rgb * .227;
      c += (texture2D(tex, uv + step * 1.385).rgb + texture2D(tex, uv - step * 1.385).rgb) * .316;
      c += (texture2D(tex, uv + step * 3.231).rgb + texture2D(tex, uv - step * 3.231).rgb) * .0703;
      gl_FragColor = vec4(c, 1.);
    }`);
  const add = program(quadVs, "varying vec2 uv; uniform sampler2D tex; uniform float gain; void main() { vec3 c = texture2D(tex, uv).rgb * gain; gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); }");

  const dust = program(`
    attribute vec4 seed; uniform float time, aspect, zoom, dist, px; varying float A; varying vec3 C;
    void main() {
      vec3 q = seed.xyz;
      q.y = mod(q.y + time * (.03 + .07 * seed.w) + 5., 10.) - 5.;
      q.x += sin(time * .23 + seed.w * 50.) * .22;
      float w = dist - q.z, far = abs(q.z) / 4.;
      gl_Position = vec4(q.x * zoom / aspect, q.y * zoom, ((w - 1.) / 30. * 2. - 1.) * w, w);
      gl_PointSize = px * (.24 + far * far * 1.7) * (.55 + seed.w) / w * 9.;
      A = mix(.95, .055, clamp(far * 1.3, 0., 1.)) * (.65 + .35 * sin(time * .8 + seed.w * 90.));
      C = seed.w < .4 ? vec3(.36, .95, .90) : seed.w < .75 ? vec3(.42, .66, 1.) : vec3(.62, .52, 1.);
    }`, `
    varying float A; varying vec3 C;
    void main() { float d = length(gl_PointCoord - .5) * 2.; float a = A * smoothstep(1., .25, d); gl_FragColor = vec4(C * a, a); }`);

  const buffer = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
  const vb = buffer(gl.ARRAY_BUFFER, new Float32Array(vert)), ib = buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index));
  const qb = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]));
  const motes = 110, db = buffer(gl.ARRAY_BUFFER, new Float32Array(motes * 4).map((_, i) =>
    i % 4 === 3 ? Math.random() : (Math.random() - .5) * [9, 10, 7.5][i % 4]));
  const attributes = (prog, buf, stride, list) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    let offset = 0;
    for (const [name, size] of list) {
      const l = gl.getAttribLocation(prog.p, name);
      if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, offset * 4); }
      offset += size;
    }
  };

  let W, H, small = [];
  function target(w, h, depth) {
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    return { tex, fb, rb, w, h };
  }
  function resize() {
    const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
    if (!w || !h || (w === W && h === H)) return;
    canvas.width = W = w; canvas.height = H = h;
    for (const t of small) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb); }
    const k = Math.max(1, Math.round(Math.max(w, h) / 300));
    small = [target(Math.ceil(w / k), Math.ceil(h / k), true), target(Math.ceil(w / k), Math.ceil(h / k))];
  }

  const aim = { x: 0, y: 0 }, now = { x: 0, y: 0 };
  if (!calm) addEventListener("pointermove", e => { aim.x = e.clientX / innerWidth - .5; aim.y = e.clientY / innerHeight - .5; }, { passive: true });

  const born = performance.now();
  function draw(ms) {
    resize();
    if (!W) return;
    const time = calm ? 6 : (ms - born) / 1000, lying = innerWidth <= 760;
    now.x += (aim.x - now.x) * .05; now.y += (aim.y - now.y) * .05;
    const lean = lying ? -1.12 : -.42, nod = lying ? .12 : .30;
    const z = lean + now.x * .10, x = nod + now.y * .16, cz = Math.cos(z), sz = Math.sin(z), cx = Math.cos(x), sx = Math.sin(x);
    const view = [cz, sz * cx, sz * sx, -sz, cz * cx, cz * sx, 0, -sx, cx];   // tilt sideways, then towards the viewer
    const dist = 9, tall = lying ? 4.3 : 6.7, zoom = 2 * dist / tall, aspect = W / H;
    const p = Math.min(time / 2.2, 1), reach = calm || p >= 1 ? 99 : -5 + 10.5 * (1 - Math.pow(1 - p, 2.4));

    const scene = bloom => {
      gl.useProgram(solid.p);
      attributes(solid, vb, 10, [["pos", 3], ["nor", 3], ["tint", 3], ["glow", 1]]);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.uniformMatrix3fv(solid.u.view, false, view);
      gl.uniform2f(solid.u.shift, lying ? 0 : .35, 0);
      for (const [k, v] of Object.entries({ spin: time * .22 + scrollY * .0016, aspect, zoom, dist, reach, bloom })) gl.uniform1f(solid.u[k], v);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    };
    const pass = (prog, tex, set) => {
      gl.useProgram(prog.p); attributes(prog, qb, 2, [["pos", 2]]);
      gl.bindTexture(gl.TEXTURE_2D, tex); set(prog.u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // Small copy, blurred, becomes the glow
    const [a, b] = small;
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); gl.viewport(0, 0, a.w, a.h);
    scene(1);
    gl.disable(gl.DEPTH_TEST);
    for (const s of [1, 2.4, 4.6]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); pass(blur, a.tex, u => gl.uniform2f(u.step, s / a.w, 0));
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); pass(blur, b.tex, u => gl.uniform2f(u.step, 0, s / a.h));
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    scene(0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(dust.p); attributes(dust, db, 4, [["seed", 4]]);
    for (const [k, v] of Object.entries({ time, aspect, zoom, dist, px: H / 95 })) gl.uniform1f(dust.u[k], v);
    gl.drawArrays(gl.POINTS, 0, motes);
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    pass(add, a.tex, u => gl.uniform1f(u.gain, .8));
  }

  let visible = true, frame = 0;
  const loop = ms => { draw(ms); frame = visible && !calm ? requestAnimationFrame(loop) : 0; };
  new IntersectionObserver(all => { visible = all[all.length - 1].isIntersecting; if (visible && !frame && !calm) frame = requestAnimationFrame(loop); }).observe(canvas);
  new ResizeObserver(() => draw(performance.now())).observe(canvas);
  loop(performance.now());
}

/* ---------- Drawings for the three fields ---------- */
const svg = body => `<svg viewBox="0 0 380 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

const drawings = {
  /* Rod-shaped bacteria under a microscope, some out of focus, one dividing */
  microscope() {
    const wave = (l, side) => {
      let d = `M${side * l} 0`;
      for (let i = 1; i <= 26; i++) d += `L${(side * (l + i * 2.1)).toFixed(1)} ${(Math.sin(i * .62) * Math.min(i * .55, 5.5)).toFixed(1)}`;
      return `<path class="tail" d="${d}" fill="none" stroke="#7af0ea" stroke-opacity=".55" stroke-width="1.3" stroke-linecap="round"/>`;
    };
    const cell = ([x, y, angle, l, w, blur, tail, split], i) => {
      const r = w / 2, h = l / 2, core = (cx, rx) => `<ellipse cx="${cx}" rx="${rx}" ry="${w * .17}" fill="#b8ffe0" fill-opacity=".8" filter="url(#soft)"/>`;
      const body = split
        ? `<path d="M${-h + r} ${-r}H${-r * .55}Q0 ${-r * .45} ${r * .55} ${-r}H${h - r}A${r} ${r} 0 0 1 ${h - r} ${r}H${r * .55}Q0 ${r * .45} ${-r * .55} ${r}H${-h + r}A${r} ${r} 0 0 1 ${-h + r} ${-r}Z" fill="url(#cell)" stroke="url(#wall)" stroke-width="1.5"/>${core(-h * .5, l * .13)}${core(h * .5, l * .13)}`
        : `<rect x="${-h}" y="${-r}" width="${l}" height="${w}" rx="${r}" fill="url(#cell)" stroke="url(#wall)" stroke-width="1.5"/>${core(-l * .06, l * .24)}`;
      return `<g transform="translate(${x} ${y}) rotate(${angle})"${blur ? ` filter="url(#far${blur})" opacity="${blur > 1 ? .42 : .5}"` : ""}><g class="cell" style="--dx:${6 + i % 4 * 2}px;--dy:${4 + i % 3 * 3}px;--t:${8 + i * 1.7 % 7}s">${tail ? wave(h, tail) : ""}${body}</g></g>`;
    };
    return svg(`<defs>
      <linearGradient id="cell" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#6ff5ea" stop-opacity=".5"/><stop offset=".55" stop-color="#3aa7d8" stop-opacity=".2"/><stop offset="1" stop-color="#5cf2e6" stop-opacity=".3"/></linearGradient>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c9fffa"/><stop offset="1" stop-color="#4cc7e6" stop-opacity=".55"/></linearGradient>
      <radialGradient id="lamp" cx=".5" cy=".42" r=".62"><stop stop-color="#38d6d0" stop-opacity=".26"/><stop offset="1" stop-color="#38d6d0" stop-opacity="0"/></radialGradient>
      <filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="2.2"/></filter>
      <filter id="far1" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="2.6"/></filter>
      <filter id="far2" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="7"/></filter></defs>
      <rect width="380" height="250" fill="url(#lamp)"/>` + [
        [330, 34, 24, 120, 44, 2], [28, 214, -34, 130, 48, 2], [60, 44, 58, 62, 21, 1], [342, 176, -62, 66, 22, 1], [196, 222, 8, 64, 21, 1],
        [128, 92, -20, 84, 27, 0, 1], [236, 146, 16, 100, 28, 0, 0, 1], [282, 60, -34, 72, 24, 0, -1], [128, 176, 30, 72, 25, 0], [44, 118, 80, 60, 22, 0]
      ].map(cell).join(""));
  }
};

/* A canvas that fills its card, draws only while it is on screen, and holds a finished still when motion is unwanted */
function stage(el, make) {
  const canvas = el.appendChild(document.createElement("canvas")), g = canvas.getContext("2d");
  let scene, w = 0, h = 0, last = 0, frame = 0, visible = false, ratio = 0;
  const draw = dt => { g.clearRect(0, 0, w, h); g.save(); scene(dt); g.restore(); };
  const fit = () => {
    const r = Math.min(devicePixelRatio || 1, 2), same = el.clientWidth === w && el.clientHeight === h;
    if (same && r === ratio || !el.clientWidth) return;
    w = el.clientWidth; h = el.clientHeight; ratio = r;
    canvas.width = w * r; canvas.height = h * r;
    g.scale(r, r);
    if (!same) scene = make(g, w, h);
    draw(0);
  };
  const loop = ms => {
    if (Math.min(devicePixelRatio || 1, 2) !== ratio) fit();   // moved to a sharper screen
    draw(Math.min((ms - last) / 1000, .05));
    last = ms;
    frame = visible ? requestAnimationFrame(loop) : 0;
  };
  new ResizeObserver(fit).observe(el);
  if (!calm) new IntersectionObserver(all => {
    visible = all[all.length - 1].isIntersecting;   // several entries can arrive together, only the last is current
    if (visible && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }, { threshold: .2 }).observe(el);
}
const clamp = v => Math.min(1, Math.max(0, v));
const smooth = (from, to, v) => { const q = clamp((v - from) / (to - from)); return q * q * (3 - 2 * q); };

/* PCR genotyping on a gel. Samples go into the wells, the current pulls the bands down (short
   fragments run faster), the UV lamp passes over and lights them, then the next set of samples follows.
   Lanes: size ladder, six samples (one or both alleles), a control without DNA. */
function gel(g, w, h) {
  const WELL = 26, LONG = 104, SHORT = 152, FRONT = 208, LADDER = [48, 60, 73, 87, 104, 126, 152, 182];
  const LOADED = 1.7, RUN = 7.4, LAMP = 8.8, HOLD = 14.2, END = 15.6;
  const lane = Math.min(w / 8.6, 48), wide = Math.min(28, lane * .66), at = i => w / 2 + (i - 3.5) * lane;

  // One band with its glow, painted once and then only moved around
  const sprite = (width, height, core, halo) => {
    const c = document.createElement("canvas"), p = 22, k = 3;
    c.width = (width + p * 2) * k; c.height = (height + p * 2) * k;
    const s = c.getContext("2d");
    s.scale(k, k); s.lineCap = "round"; s.lineWidth = height;
    s.shadowColor = halo; s.shadowBlur = 12 * k;
    const tone = s.createLinearGradient(p, 0, p + width, 0);
    core.forEach((v, i) => tone.addColorStop(i / (core.length - 1), v));
    s.strokeStyle = tone;
    s.beginPath(); s.moveTo(p + height / 2, p + height / 2); s.lineTo(p + width - height / 2, p + height / 2 + .01); s.stroke();
    return (x, y, alpha) => { g.globalAlpha = clamp(alpha); g.drawImage(c, x - width / 2 - p, y - height / 2 - p, width + p * 2, height + p * 2); g.globalAlpha = 1; };
  };
  const lit = ["#8fc0ff", "#eaf5ff", "#8fc0ff"], halo = "rgb(91 140 255)";
  const strong = sprite(wide, 7, lit, halo), half = sprite(wide, 5.5, lit, halo), rung = sprite(wide * .86, 2.8, lit, halo), mark = sprite(wide * .86, 4.5, lit, halo);
  const dye = sprite(wide * .8, 5, ["#3f74e8", "#5f95ff", "#3f74e8"], "rgb(60 110 255)");
  const smear = g.createLinearGradient(0, WELL, 0, FRONT + 24);
  smear.addColorStop(0, "rgb(111 157 255 / .12)"); smear.addColorStop(1, "rgb(111 157 255 / 0)");

  const LL = [LONG], LS = [LONG, SHORT], SS = [SHORT];
  let time = calm ? 11 : 0, samples = [LL, LS, SS, LS, LL, SS];
  const next = () => {   // every set keeps both homozygotes and a heterozygote
    const pool = [LL, LS, SS, LS, ...Array.from({ length: 2 }, () => [LL, LS, SS][Math.random() * 3 | 0])];
    return pool.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  };

  return dt => {
    g.scale(1, h / 250);
    time += dt;
    if (time > END) { time = 0; samples = next(); }
    const run = clamp((time - LOADED) / (RUN - LOADED)), gone = smooth(HOLD, END - .3, time);
    const lamp = WELL + (FRONT + 40 - WELL) * clamp((time - RUN) / (LAMP - RUN));
    for (let i = 0; i < 8; i++) {
      const x = at(i), filled = smooth(.12 + i * .15, .5 + i * .15, time), show = filled * (1 - gone);
      g.fillStyle = smear; g.fillRect(x - wide / 2, WELL + 3, wide, FRONT - WELL + 20);
      g.fillStyle = "#0a1433"; g.strokeStyle = "rgb(143 180 255 / .5)"; g.lineWidth = 1;
      g.beginPath(); g.rect(x - wide / 2 + .5, WELL - 4, wide - 1, 7); g.fill(); g.stroke();
      // the drop slides into the well, then the dye runs ahead of the DNA
      const front = run ? WELL + (FRONT - WELL) * run : WELL - 12 * (1 - filled);
      dye(x, front, show * (run ? .8 - .55 * smooth(.75, 1, run) : .95));
      const bands = i === 0 ? LADDER : i === 7 ? [] : samples[i - 1];
      bands.forEach((goal, k) => {
        const y = WELL + (goal - WELL) * run, passed = smooth(goal - 16, goal + 10, lamp) * (time > RUN);
        const flash = passed * (1 - smooth(LAMP - .2, LAMP + 1.3, time)) * .35;
        const breath = 1 - .1 * passed * (1 + Math.sin(time * 2.1 + i * 1.3 + k)) / 2;
        const glow = show * smooth(0, .12, run) * (.2 + .8 * passed) * breath;
        const paint = i ? (bands.length > 1 ? half : strong) : goal === LONG ? mark : rung;
        paint(x, y, glow * (i || goal === LONG ? 1 : .68));
        if (flash > .01) paint(x, y, flash * show);
      });
    }
    if (time > RUN && time < LAMP) {   // the lamp itself
      const beam = g.createLinearGradient(0, lamp - 34, 0, lamp + 8), a = Math.sin(Math.PI * (time - RUN) / (LAMP - RUN));
      beam.addColorStop(0, "rgb(140 180 255 / 0)"); beam.addColorStop(.8, `rgb(160 200 255 / ${.22 * a})`); beam.addColorStop(1, "rgb(160 200 255 / 0)");
      g.fillStyle = beam; g.fillRect(0, lamp - 34, w, 42);
    }
  };
}

/* Sequencing reads finding their place on a genome. The view moves along, coverage grows with every
   read that lands, and a position lights up once enough reads agree on a variant there. */
function reads(g, w, h) {
  const ROWS = 11, SPEED = 20, BIN = 4, next = random(29);
  const rowY = r => 90 + r * 14.5, ends = Array.from({ length: ROWS }, () => -50 + next() * 46);
  let list = [], sites = [], lastSite = -120, view = 0, time = 0;
  const cover = g.createLinearGradient(0, 18, 0, 72), beam = g.createLinearGradient(0, 14, 0, h);
  cover.addColorStop(0, "rgb(165 150 255 / .78)"); cover.addColorStop(1, "rgb(91 156 255 / .12)");
  beam.addColorStop(0, "rgb(148 247 192 / .34)"); beam.addColorStop(1, "rgb(148 247 192 / 0)");

  function grow() {
    while (lastSite < view + w + 300) sites.push({ x: Math.round((lastSite += 190 + next() * 170) / BIN) * BIN, turn: 0 });
    for (let row = 0; row < ROWS; row++) while (ends[row] < view + w + 60) {
      const x = ends[row], l = 56 + next() * 40, read = { row, x, l, back: next() < .5, spot: w * (.4 + .54 * next()), born: null, alt: [] };
      for (const s of sites) if (s.x > x + 5 && s.x < x + l - 5 && s.turn++ % 2 === 0) read.alt.push(s);
      if (next() < .14) read.slip = 8 + next() * (l - 16);   // a lone sequencing error
      read.from = [40 + next() * 70, 50 + next() * 80, (next() - .5) * 1.5];
      if (time < .1) read.born = calm ? -9 : .15 + next() * 1.9;   // the first screenful gathers at once
      list.push(read);
      ends[row] = x + l + 9 + next() * 34;
    }
    list = list.filter(r => r.x + r.l > view - 20);
    sites = sites.filter(s => s.x > view - 40);
  }

  return dt => {
    time += dt; view += SPEED * dt;
    grow();
    const depth = new Float32Array(Math.ceil(w / BIN) + 2), first = Math.floor(view / BIN);
    for (const s of sites) s.votes = 0;
    for (const r of list) {
      if (r.born === null && r.x - view < r.spot) r.born = time;
      const age = r.born === null ? -1 : (time - r.born) / 1.6;
      r.way = age < 0 ? 0 : 1 - Math.pow(1 - clamp(age), 3);
      r.flash = age < .8 ? 0 : 1 - smooth(.8, 1.9, age);
      const landed = smooth(.93, 1, r.way);
      if (!landed) continue;
      for (let b = Math.max(0, Math.ceil(r.x / BIN) - first); b < depth.length && (b + first) * BIN <= r.x + r.l; b++) depth[b] += landed;
      for (const s of r.alt) s.votes += landed;
    }

    const shift = first * BIN - view;
    g.fillStyle = cover; g.beginPath(); g.moveTo(shift, 72);
    depth.forEach((v, i) => { const y = 70 - v * 4.4; g.lineTo(shift + i * BIN, y); g.lineTo(shift + (i + 1) * BIN, y); });
    g.lineTo(shift + depth.length * BIN, 72); g.fill();

    for (const s of sites) {
      const sure = smooth(1.4, 3, s.votes);
      if (sure) { g.globalAlpha = sure; g.fillStyle = beam; g.fillRect(s.x - view - 4, 14, 12, h - 14); g.globalAlpha = 1; }
    }

    g.lineCap = "round";
    for (const r of list) {
      if (!r.way) continue;
      const away = 1 - r.way, x = r.x - view + r.from[0] * away, y = rowY(r.row) + r.from[1] * away;
      g.save();
      g.translate(x + r.l / 2, y); g.rotate(r.from[2] * away);
      g.globalAlpha = smooth(0, .5, r.way);
      const line = (from, to, width, color) => { g.lineWidth = width; g.strokeStyle = color; g.beginPath(); g.moveTo(from - r.l / 2, 0); g.lineTo(to - r.l / 2, 0); g.stroke(); };
      line(4, r.l - 4, 8, r.back ? `rgb(143 121 255 / ${.5 + r.flash * .35})` : `rgb(91 156 255 / ${.46 + r.flash * .4})`);
      if (r.slip) line(r.slip, r.slip + .01, 4, "rgb(206 194 255 / .6)");
      for (const s of r.alt) line(s.x - r.x + 2, s.x - r.x + 2.01, 7, "#a6ffd2");
      g.restore();
    }
  };
}

for (const el of document.querySelectorAll("[data-art]")) {
  const kind = el.dataset.art;
  if (kind === "microscope") el.innerHTML = drawings.microscope(); else stage(el, { gel, reads }[kind]);
}
const canvas = document.getElementById("dna");
if (canvas) helix(canvas);

/* ---------- Publications, straight from the public ORCID record ----------
   Every work set to "Everyone" on ORCID appears here by itself, newest first. */
async function publications(list) {
  const FIRST = 8, id = list.dataset.orcid;
  const make = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
  const say = text => { const li = make("li", ""); li.append(make("p", text)); list.replaceChildren(li); };
  const words = JSON.parse(list.dataset.words);
  const built = list.children.length > 0;   // the copy written into the page stays until a fresh one arrives
  if (!built) { list.classList.add("wait"); say(words.loading); }
  try {
    const answer = await fetch(`https://pub.orcid.org/v3.0/${id}/works`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout?.(12000) });
    if (!answer.ok) throw new Error("ORCID answered " + answer.status);
    const works = (await answer.json()).group.map(({ "work-summary": versions }) => {
      // One work can be on the record twice (added by hand and by Crossref): take the preferred one, fill its gaps from the other
      versions.sort((a, b) => b["display-index"] - a["display-index"]);
      const pick = get => versions.map(get).find(Boolean) || "";
      const date = pick(v => v["publication-date"]?.year && v["publication-date"]) || {};
      const doi = pick(v => v["external-ids"]?.["external-id"].find(e => e["external-id-type"] === "doi" && e["external-id-relationship"] === "self")?.["external-id-value"]);
      const url = pick(v => /^https?:/.test(v.url?.value) && v.url.value);
      const type = versions[0].type;
      return {
        title: versions[0].title.title.value.replace(/<\/?[a-z][^>]*>/gi, ""),
        href: doi ? "https://doi.org/" + doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "") : url || "https://orcid.org/" + id,
        about: [words.types[type], pick(v => v["journal-title"]?.value), date.year?.value].filter(Boolean).join(", "),
        when: ["year", "month", "day"].map(k => (date[k]?.value || "").padStart(4, "0")).join()
      };
    }).sort((a, b) => b.when.localeCompare(a.when));
    if (!works.length) throw new Error("No public works");
    const items = works.map(w => {
      const li = make("li", "");
      li.append(make("a", w.title, { href: w.href }), make("p", w.about));
      return li;
    });
    list.replaceChildren(...items.slice(0, FIRST));
    if (items.length > FIRST) {
      const more = make("button", words.more.replace("{n}", items.length), { className: "btn", type: "button" });
      more.onclick = () => { list.append(...items.slice(FIRST)); more.remove(); items[FIRST].firstChild.focus(); };
      list.after(more);
    }
  } catch (problem) {
    console.warn("Publications:", problem);
    if (!built) say(words.failed);
  }
  list.classList.remove("wait");
}
const papers = document.getElementById("papers");
if (papers) publications(papers);

/* Another language opens at the section being read */
for (const a of document.querySelectorAll(".langs a")) a.addEventListener("click", () => {
  const here = [...document.querySelectorAll("section[id]")].filter(s => s.getBoundingClientRect().top < innerHeight / 2).pop();
  a.hash = here ? here.id : "";
});

/* Light that follows the pointer across cards */
if (matchMedia("(hover: hover)").matches) for (const el of document.querySelectorAll(".card, .tile"))
  el.addEventListener("pointermove", e => {
    const b = el.getBoundingClientRect();
    el.style.setProperty("--x", e.clientX - b.left + "px");
    el.style.setProperty("--y", e.clientY - b.top + "px");
  });

const seen = new IntersectionObserver(list => list.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add("on"); seen.unobserve(e.target); }
}), { rootMargin: "0px 0px -16% 0px" });
document.querySelectorAll(".reveal").forEach(el => seen.observe(el));
