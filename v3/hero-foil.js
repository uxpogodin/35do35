// Hero v4: надутые объекты рубрик — плоские картинки (WebP с прозрачностью), без 3D и без кликов.
// Появляются по очереди, медленно левитируют и чуть смещаются за курсором (разная глубина);
// при скролле расходятся и гаснут. Мобайл — над заголовком.
const hero = document.querySelector('.hero');
if (hero) init();

function init() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // [файл, x, y, размер (доля), глубина] — mobile / desktop.
  // Мобайл: номерок с «35» — главный, крупно по центру; попкорн и наушники по бокам, срезаны краем экрана; рация — маленький акцент у заголовка.
  const ITEMS = [
    { src: 'popcorn', m: [0.1, 0.22, 0.34, 0.6], d: [0.7, 0.2, 0.15, 0.6] },
    { src: 'headphones', m: [0.9, 0.15, 0.4, 0.8], d: [0.88, 0.34, 0.18, 1] },
    { src: 'nomerok', m: [0.5, 0.3, 0.4, 1], d: [0.68, 0.63, 0.15, 0.8] },
    { src: 'radio', m: [0.14, 0.38, 0.21, 0.5], d: [0.87, 0.74, 0.11, 0.4] },
  ];

  const css = document.createElement('style');
  css.textContent = `
.hero-foil { position: absolute; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.v3 .hero > :not(.hero-foil) { position: relative; z-index: 1; }
.hero-foil__it { position: absolute; left: 0; top: 0; will-change: transform, opacity; }
.hero-foil__it img { display: block; width: 100%; height: auto; user-select: none; -webkit-user-drag: none;
  filter: drop-shadow(0 24px 40px rgba(20,6,60,.45)); }`;
  document.head.append(css);

  const layer = document.createElement('div');
  layer.className = 'hero-foil';
  layer.setAttribute('aria-hidden', 'true');
  const els = ITEMS.map((it) => {
    const el = document.createElement('div');
    el.className = 'hero-foil__it';
    el.innerHTML = `<img src="../assets/foil/${it.src}.webp" alt="" decoding="async" fetchpriority="high" />`;
    layer.append(el);
    return el;
  });
  hero.prepend(layer);

  const st = ITEMS.map((_, i) => ({ s: 0, v: 0, delay: 0.15 + i * 0.13, phase: i * 1.9 }));
  let W = 1, H = 1, mobile = false, mx = 0, my = 0, cx = 0, cy = 0;
  const geo = [];
  function layout() {
    W = hero.clientWidth; H = hero.clientHeight; mobile = W < 768;
    ITEMS.forEach((it, i) => {
      const [fx, fy, fs, depth] = mobile ? it.m : it.d;
      const w = fs * (mobile ? W : Math.min(W, H * 1.6));
      els[i].style.width = `${w}px`;
      geo[i] = { x: fx * W - w / 2, y: fy * H - (w * 1.1) / 2, w, depth };
    });
  }
  layout();
  addEventListener('resize', layout);
  addEventListener('pointermove', (e) => { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

  let t0 = performance.now(), last = t0, raf = 0, visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(tick); }).observe(hero);

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    const prog = Math.min(1, Math.max(0, scrollY / Math.max(1, H * 0.8)));
    // курсор — с плавной подводкой, чтобы объекты не дёргались
    cx += (mx - cx) * Math.min(1, dt * 2.5); cy += (my - cy) * Math.min(1, dt * 2.5);
    ITEMS.forEach((it, i) => {
      const s = st[i], g = geo[i];
      // появление: мягкая пружина 0 → 1
      const target = t > s.delay ? 1 : 0;
      if (reduce) s.s = target; else { s.v += (90 * (target - s.s) - 16 * s.v) * dt; s.s += s.v * dt; }
      // левитация: медленно вверх-вниз и чуть вбок
      const fy = reduce ? 0 : Math.sin(t * 0.8 + s.phase) * 9;
      const fx = reduce ? 0 : Math.sin(t * 0.5 + s.phase * 1.3) * 4;
      // смещение за курсором: ближние объекты сдвигаются сильнее
      const par = g.depth * (mobile ? 8 : 22);
      // при скролле: расходятся от центра и гаснут
      const dirX = g.x + g.w / 2 > W / 2 ? 1 : -1;
      const sx = dirX * prog * W * 0.25 * (0.6 + g.depth);
      const sy = -prog * H * 0.2 * (0.5 + g.depth);
      const x = g.x + fx + cx * par + sx, y = g.y + fy + cy * par + sy;
      const sc = Math.max(0, s.s) * (1 - prog * 0.25);
      els[i].style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      els[i].style.opacity = (1 - prog * 1.1).toFixed(3);
      els[i].style.visibility = prog >= 0.95 ? 'hidden' : 'visible';
    });
    if (visible) raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
}
