// v4: «шёлковый» градиент вместо рельефа из точек. Тот же интерфейс, что у wave.js,
// плюс setTint(рубрика): цвет шёлка плавно перетекает в цвет индустрии, которую сейчас листаешь.
// База — фон ved.vedomosti.ru (#121212).

// Метафора цвета для каждой индустрии: один основной тон, из него — тень и блик.
export const TINTS = {
  default: '#6a3df0', // фиолетовый ВЕДов
  'Мода': '#d23f9a', // фуксия подиума
  'Музыка': '#3d5bf0', // электрический синий сцены
  'Кино': '#c8343c', // красный бархат кинозала
  'Театр': '#8e2347', // бордовый занавес
  'Современное искусство': '#ff5a36', // оранжевый галерейного акцента
  'Дизайн': '#f0a020', // жёлтый маркер
  'Архитектура': '#5c7a99', // бетон и небо
  'Гастрономия': '#d9822b', // карамель
  'Литература': '#2f3b8f', // чернила
  'Медиа': '#18a6c9', // голубой экрана
  'Геймдев': '#38c172', // неон консоли
  'Анимация': '#a35cff', // мультяшный лиловый
  'Фотография': '#b08a5a', // сепия
  'Танец': '#ff6f7d', // коралл
  'Урбанистика': '#1fa89a', // бирюза городских парков
  // крупные группы (раскладка «5 групп»)
  'Изобразительное искусство': '#ff5a36', 'Управление в культуре': '#1fa89a',
  'Кино и анимация': '#c8343c', 'Искусство и литература': '#ff5a36',
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const triad = (h) => { const m = hex(h); return [mix(m, [0, 0, 0], 0.45), m, mix(m, [1, 1, 1], 0.4)]; };

const FRAG = `
precision mediump float;
uniform vec2 u_res; uniform float u_t, u_int, u_shift;
uniform vec3 u_deep, u_mid, u_light;
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = uv; p.x *= u_res.x / u_res.y;
  p.y += u_shift;
  float t = u_t * .06;
  vec2 q = p + .28 * vec2(sin(p.y * 1.6 + t * 3.), cos(p.x * 1.2 - t * 2.));
  q += .16 * vec2(sin(q.y * 2.1 - t * 2.3), sin(q.x * 1.9 + t * 1.7));
  float a = .5 + .5 * sin(q.x * 1.5 + q.y * .8 + t * 2.);
  float b = .5 + .5 * sin(q.y * 2.0 - q.x * .7 - t * 1.4 + 1.7);
  vec3 bg = vec3(.071);
  vec3 col = mix(u_deep, u_mid, a);
  col = mix(col, u_light, b * b * .45);
  float f = smoothstep(.25, 1., a * .6 + b * .4);
  float env = .35 + .65 * smoothstep(.0, 1.1, uv.x * .7 + (1. - uv.y) * .5);
  vec3 c = mix(bg, col, f * env * u_int);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  gl_FragColor = vec4(c, 1.);
}`;

export function createWave({ canvas }) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const api = { setProgress() {}, setPaused() {}, addEnergy() {}, pulse() {}, setTint() {} };
  if (!gl) { canvas.style.background = '#121212'; return api; }

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  const u = (k) => (k in U ? U[k] : (U[k] = gl.getUniformLocation(prog, k)));

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SCALE = 0.5; // градиент гладкий — хватает половинного разрешения
  const st = { p: 0, pSm: 0, paused: false, energy: 0, t: 0, last: performance.now(),
    cur: triad(TINTS.default), target: triad(TINTS.default) };

  function fit() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * SCALE;
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  // яркость по экранам: hero — ярко, герои — приглушённо (карточки читаются), отводка — средне
  const intensity = (p) => (p < 1 ? 0.9 - 0.25 * p : 0.65);

  function frame(now) {
    const dt = Math.min(0.1, (now - st.last) / 1000); st.last = now;
    if (st.paused) { requestAnimationFrame(frame); return; }
    if (!reduced) st.t += dt * (1 + st.energy * 3);
    st.energy *= 0.94;
    st.pSm += (st.p - st.pSm) * 0.08;
    const k = reduced ? 1 : 1 - Math.pow(0.02, dt); // ~1 с на перетекание цвета
    st.cur = st.cur.map((c, i) => mix(c, st.target[i], k));
    fit();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u('u_res'), canvas.width, canvas.height);
    gl.uniform1f(u('u_t'), st.t);
    gl.uniform1f(u('u_int'), intensity(st.pSm) + st.energy * 0.15);
    gl.uniform1f(u('u_shift'), st.pSm * 0.35);
    gl.uniform3fv(u('u_deep'), st.cur[0]);
    gl.uniform3fv(u('u_mid'), st.cur[1]);
    gl.uniform3fv(u('u_light'), st.cur[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setProgress(p) { st.p = p; },
    setPaused(v) { st.paused = v; },
    addEnergy(e) { st.energy = Math.min(1, st.energy + e); },
    pulse(e = 1) { st.energy = Math.min(1, st.energy + 0.3 * e); },
    setTint(name) { st.target = triad(TINTS[name] || TINTS.default); },
  };
}
