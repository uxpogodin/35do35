// v3: сторителлинг главами (одна мысль — одна цифра), индустрии как вход в фильтр,
// тихие карточки (портрет + имя + строка), сетка/список, поиск, плавающая кнопка фильтра,
// история героя с адресом #w12 и кнопкой «Назад» браузера.
import { WINNERS, INDUSTRY_LIST } from './data.js?v=39735445';
import { pixelSVG } from '../pixel.js';
import { TINTS } from './silk.js';
// Фон из частиц — необязательный слой. Если браузер не тянет (нет WebGL2, слабое устройство, экономия трафика,
// ?nogl) или модуль не загрузился — сайт работает без него, вместо частиц статичный CSS-фон (body.no-gl).
const NOOP_WAVE = { setProgress() {}, setPaused() {}, addEnergy() {}, pulse() {} };
function canParticles() {
  const q = new URL(location.href).searchParams;
  if (q.has('nogl')) return false;
  if (q.has('gl')) return true;
  const nav = navigator, c = nav.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
  if (nav.deviceMemory && nav.deviceMemory < 2) return false;
  if (nav.hardwareConcurrency && nav.hardwareConcurrency < 3) return false;
  try { const t = document.createElement('canvas'); const g = t.getContext('webgl2'); if (!g) return false; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { return false; }
  return true;
}
let createWave = () => NOOP_WAVE;
if (canParticles()) {
  try { ({ createWave } = await import(document.body.dataset.bg === 'silk' ? './silk.js' : './wave.js')); }
  catch (err) { console.warn('[35do35] фон из частиц не загрузился, показываем статичный фон', err); }
}
const { TINTS: TINT_OF = {} } = await import('./silk.js'); // цвета рубрик — для линии в шапке (вариант 20)

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
const paintPx = (root = document) => $$('[data-px]', root).forEach((el) => { el.innerHTML = pixelSVG(el.dataset.px); });
paintPx();


// ---------- графика (как в v2: звезда с растром, лучи, полутоновый силуэт) ----------
const BURST = (seed) => {
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const pts = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + r() * 0.15;
    const rad = i % 2 ? 22 + r() * 10 : 40 + r() * 10;
    pts.push(`${(50 + Math.cos(a) * rad).toFixed(1)},${(50 + Math.sin(a) * rad).toFixed(1)}`);
  }
  return `<svg class="burst" viewBox="0 0 100 100" aria-hidden="true">
    <defs><pattern id="dots${seed}" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><circle cx=".8" cy=".8" r=".45" fill="#b49bff" opacity=".55"/></pattern></defs>
    <polygon points="${pts.join(' ')}" fill="currentColor"/><polygon points="${pts.join(' ')}" fill="url(#dots${seed})"/></svg>`;
};
const RAYS = '<svg class="rays" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M8 18 L18 4"/><path d="M14 26 L32 14"/><path d="M20 34 L36 30"/></svg>';
let silN = 0;
const SIL = () => {
  const id = `ht${silN++}`;
  return `<svg class="ph" viewBox="0 0 200 240" aria-hidden="true">
  <defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.4" fill="#8b6ce4"/></pattern></defs>
  <g stroke="#fff" stroke-width="7" stroke-linejoin="round">
    <path d="M100 18c26 0 44 20 44 48s-18 52-44 52-44-24-44-52 18-48 44-48z" fill="#1b1430"/>
    <path d="M18 240c4-58 38-96 82-96s78 38 82 96z" fill="#1b1430"/></g>
  <path d="M100 18c26 0 44 20 44 48s-18 52-44 52-44-24-44-52 18-48 44-48z" fill="url(#${id})"/>
  <path d="M18 240c4-58 38-96 82-96s78 38 82 96z" fill="url(#${id})"/></svg>`;
};
const portrait = (w) => (w.photo ? `<img class="pic" data-id="${w.id}" src="../${w.photo}" alt="" loading="lazy" />` : SIL());
const nameAge = (w) => `${w.name}${w.age ? `, ${w.age}` : ''}`;


// ---------- типограф ----------
const nbsp = (s) => s
  .replace(/(?<=^|[\s(«„—])([а-яёА-ЯЁa-zA-Z]{1,2}|\d+)[ \t\n]+/g, '$1\u00a0') // lookbehind: цепочки «и в Москве», «35 до 35» за один проход
  .replace(/\s+—/g, '\u00a0—');
WINNERS.forEach((w) => { w.about = nbsp(w.about); w.role = nbsp(w.role); w.qa = (w.qa || []).map(({ q, a }) => ({ q, a: a.split('\n').map(nbsp) })); });
// типограф на всю страницу: короткие слова и цифры не висят в конце строки (и в том, что дорисует JS)
function typo(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('script, style, input, textarea') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n; (n = tw.nextNode());) { const t = nbsp(n.textContent); if (t !== n.textContent) n.textContent = t; }
}
typo(document.body);
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) typo(n); else if (n.nodeType === 3 && n.parentElement) typo(n.parentElement); }))).observe(document.body, { childList: true, subtree: true });

// ---------- сетка героев ----------
const grid = $('#grid');
const seen = new Set(JSON.parse(localStorage.getItem('v3seen') || '[]'));
// Раскладки для сравнения (?layout=): headers — заголовок на каждую рубрику; card — рубрика карточкой в сетке;
// groups — 5 крупных групп; label — без разделителей, рубрика подписью; rows — карусели по рубрикам
const LAYOUTS = { headers: 'Заголовки', card: 'Рубрика-карточка', groups: '5 групп', label: 'Подпись на карточке', rows: 'Карусели' };
const LAYOUT = LAYOUTS[new URL(location.href).searchParams.get('layout')] ? new URL(location.href).searchParams.get('layout') : 'headers';
// 7 сфер из документа редакции → 5 групп: одиночные «Анимация» и «Литература» не стоят отдельно
const GROUPS = [
  ['Кино и анимация', ['Кино', 'Анимация']],
  ['Музыка', ['Музыка']],
  ['Театр', ['Театр']],
  ['Искусство и литература', ['Изобразительное искусство', 'Литература']],
  ['Управление в культуре', ['Управление в культуре']],
];
const SECTIONS = GROUPS
  .map(([key, inds], i) => ({ key, inds, id: `r${i}`, ws: inds.flatMap((n) => WINNERS.filter((w) => w.industry === n)).sort((a, b) => (b.qa.length ? 1 : 0) - (a.qa.length ? 1 : 0)) })) // внутри рубрики сначала герои с ответами на вопросы
  .filter((x) => x.ws.length);
const secOf = (key) => SECTIONS.find((x) => x.key === key);
// порядок для листания историй = порядок на странице
const ORDER = SECTIONS.flatMap((x) => x.ws);
const MIXED = new Set(SECTIONS.filter((x) => x.inds.length > 1).flatMap((x) => x.inds));
// выбрана раскладка «Заголовки»: рубрика — это заголовок над группой, на мини-карточке её не дублируем
const showInd = (w) => LAYOUT === 'label';
const tileHTML = (w, attrs = '') => `
  <button class="tile${seen.has(w.id) ? ' is-seen' : ''}" type="button" id="w${w.id}" data-id="${w.id}" data-industry="${w.industry}" ${attrs}
    style="--c:${TINTS[w.industry] || TINTS.default}"
    data-q="${`${w.name} ${w.role} ${w.industry}`.toLowerCase()}" aria-label="${nameAge(w)}. ${w.industry}, ${w.role}">
    <span class="tile__art">${BURST(w.id)}${portrait(w)}</span>
    <span class="tile__name"><u>${nameAge(w)}</u></span>
    <span class="tile__meta">${showInd(w) ? `<b>${w.industry}</b> · ` : ''}${w.role}</span>
  </button>`;
const tiles = (x) => x.ws.map((w) => tileHTML(w)).join('');
grid.classList.add(`layout-${LAYOUT}`);
grid.innerHTML = SECTIONS.map((x) => {
  const c = TINTS[x.key] || TINTS.default;
  if (LAYOUT === 'card') return `<div class="rcard" id="${x.id}" data-sec="${x.key}" style="--c:${c}"><span class="rcard__name">${x.key}</span></div>${tiles(x)}`;
  if (LAYOUT === 'groups') return `<h3 class="rubric rubric--group" id="${x.id}" data-sec="${x.key}">${x.key}${x.inds.length > 1 ? `<small>${x.inds.join(' · ')}</small>` : ''}</h3>${tiles(x)}`;
  if (LAYOUT === 'label') return x.ws.map((w, i) => tileHTML(w, i ? '' : `data-sec="${x.key}"`)).join('');
  if (LAYOUT === 'rows') return `<section class="rrow" id="${x.id}" data-sec="${x.key}"><h3 class="rubric">${x.key}</h3><div class="rrow__track">${tiles(x)}</div></section>`;
  return `<h3 class="rubric" id="${x.id}" data-sec="${x.key}">${x.key}</h3>${tiles(x)}`;
}).join('');
paintPx(grid);

// переключатель раскладок — только для сравнения вариантов
const lay = document.createElement('nav');
lay.className = 'lay-switch'; lay.setAttribute('aria-label', 'Раскладка (для сравнения)');
lay.innerHTML = Object.entries(LAYOUTS).map(([k, t], i) => {
  const u = new URL(location.href); u.searchParams.set('layout', k); u.searchParams.delete('ind'); u.hash = 'winners';
  return `<a href="${u.pathname}${u.search}${u.hash}"${k === LAYOUT ? ' aria-current="true"' : ''} title="${t}">${i + 1}<span>${t}</span></a>`;
}).join('');
if (new URL(location.href).searchParams.has('layout')) document.body.append(lay); // переключатель — только при сравнении по ?layout=

const tileIO = new IntersectionObserver((ents) => ents.forEach((e) => {
  if (!e.isIntersecting) return;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const vis = $$('.tile:not([hidden])', grid);
  e.target.style.transitionDelay = `${(vis.indexOf(e.target) % cols) * 70}ms`;
  e.target.classList.add('in');
  tileIO.unobserve(e.target);
}), { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
$$('.tile', grid).forEach((t) => tileIO.observe(t));
grid.addEventListener('transitionend', (e) => { if (e.target.classList?.contains('tile')) e.target.style.transitionDelay = ''; });

// ---------- рубрики, поиск, вид ----------
const filters = $('#filters');
filters.innerHTML = SECTIONS.map((x) => `<button type="button" data-f="${x.key}">${x.key}</button>`).join('');
const state = { q: '' };
const searchEl = $('#search');
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function render() {
  let n = 0;
  $$('.tile', grid).forEach((t) => {
    const ok = !state.q || t.dataset.q.includes(state.q);
    t.hidden = !ok;
    if (ok) { n++; if (state.q) t.classList.add('in'); }
  });
  // рубрика без видимых героев прячется вместе с чипом
  SECTIONS.forEach((x) => {
    const any = x.ws.some((w) => !$(`#w${w.id}`).hidden);
    if (LAYOUT !== 'label') $(`#${x.id}`).hidden = !any;
    $(`[data-f="${x.key}"]`, filters).hidden = !any;
  });
  // строка под фильтрами — только при поиске
  $('#result').innerHTML = state.q ? `Поиск «${state.q}»<button type="button" data-reset>Сбросить</button>` : '';
  $('#result').hidden = !state.q;
  $('#empty').hidden = n > 0;
  updateSpy(); updateArrows();
}

// клик по рубрике — прокрутка к её разделителю (под закреплённую панель)
const secTarget = (x) => (LAYOUT === 'label' ? x.ws.map((w) => $(`#w${w.id}`)).find((t) => !t.hidden) : $(`#${x.id}`));
function scrollToRubric(n, smooth = true) {
  const x = secOf(n); const h = x && secTarget(x); if (!h || h.hidden) return;
  const top = h.getBoundingClientRect().top + scrollY;
  const y = top - bar.getBoundingClientRect().height - 8;
  spyLock = n; clearTimeout(spyT); spyT = setTimeout(() => { spyLock = null; updateSpy(); }, 1100);
  setSpy(n);
  if (smooth) smoothTo(y); else scrollTo({ top: y, behavior: 'auto' });
  wave.pulse(1.2);
}
filters.addEventListener('click', (e) => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  scrollToRubric(b.dataset.f);
  const url = new URL(location.href); url.searchParams.set('ind', b.dataset.f); history.replaceState(history.state, '', url);
});

// подсветка рубрики, которую сейчас листаешь
let spyCur = null, spyLock = null, spyT;
function updateSpy() {
  if (spyLock) return;
  const line = bar.getBoundingClientRect().bottom + Math.min(160, innerHeight * 0.2);
  let cur = null;
  SECTIONS.forEach((x) => { const h = secTarget(x); if (h && !h.hidden && h.getBoundingClientRect().top <= line) cur = x.key; });
  if (!bar.classList.contains('is-stuck')) cur = null;
  setSpy(cur);
}
function setSpy(cur) {
  if (cur === spyCur) return;
  wave.setTint?.(cur);
  wave.setRubric?.(SECTIONS.findIndex((x) => x.key === cur));
  window.__rubricObjects?.set(cur);
  if (cur && TINT_OF[cur]) document.documentElement.style.setProperty('--rub', TINT_OF[cur]);
  spyCur = cur;
  $$('button', filters).forEach((b) => { const on = b.dataset.f === cur; b.classList.toggle('is-on', on); b.setAttribute('aria-current', on ? 'true' : 'false'); });
  const onChip = $('.is-on', filters);
  if (onChip) filters.scrollTo({ left: onChip.offsetLeft - filters.clientWidth / 2 + onChip.offsetWidth / 2, behavior: reduce() ? 'auto' : 'smooth' });
}

searchEl.addEventListener('input', () => { state.q = searchEl.value.trim().toLowerCase(); render(); });
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-reset]')) return;
  state.q = ''; searchEl.value = ''; render();
});
// плавный скролл: Lenis, если загрузился; иначе — нативный smooth
function smoothTo(y) {
  if (window.__lenis && !reduce()) window.__lenis.scrollTo(y, { duration: 1.2 });
  else scrollTo({ top: y, behavior: reduce() ? 'auto' : 'smooth' });
}
function scrollToWinners() {
  // к первому заголовку рубрики, под закреплённую панель фильтров (у секции сверху большой отступ — к ней не скроллим)
  const first = $('#winners .rubric') || $('#winners');
  const y = first.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(bar).top) || 0) - bar.getBoundingClientRect().height - 16;
  smoothTo(y);
}
// hero: «Смотреть героев»
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-scroll-to]'); if (!a) return;
  e.preventDefault(); scrollToWinners();
});

// ---------- закреплённая панель фильтров ----------
const bar = $('#bar');
const chipsBox = $('.bar__chips');
const updateStuck = () => {
  // При переходе к первой рубрике над панелью остаётся зазор 8px и округление скролла.
  bar.classList.toggle('is-stuck', bar.getBoundingClientRect().top < 9);
};
new ResizeObserver(() => {
  requestAnimationFrame(() => bar.style.setProperty('--bar-h', bar.offsetHeight + 'px'));
}).observe(bar);
function updateArrows() {
  const max = filters.scrollWidth - filters.clientWidth;
  chipsBox.classList.toggle('can-l', filters.scrollLeft > 4);
  chipsBox.classList.toggle('can-r', filters.scrollLeft < max - 4);
}
filters.addEventListener('scroll', updateArrows, { passive: true });
addEventListener('resize', updateArrows);
$('.bar__arr--l').addEventListener('click', () => filters.scrollBy({ left: -filters.clientWidth * 0.7, behavior: 'smooth' }));
$('.bar__arr--r').addEventListener('click', () => filters.scrollBy({ left: filters.clientWidth * 0.7, behavior: 'smooth' }));

// ---------- история героя ----------
const drawer = $('#drawer');
const dBody = $('#drawerBody');
let curId = null;

// 20 вариантов карточки для сравнения (?card=N): [название, геометрия окна, раскладка, цитаты: two | one]
const CARDS = [
  ['Сцена', 'modal', 'split', 'two'],
  ['Сцена справа', 'modal', 'split-r', 'two'],
  ['Цвет рубрики', 'modal', 'split', 'two'],
  ['Жёлтая', 'modal', 'split', 'two'],
  ['Пополам', 'full', 'split', 'two'],
  ['Баннер', 'side', 'banner', 'two'],
  ['Постер', 'wide', 'poster', 'two'],
  ['Аватар', 'compact', 'avatar', 'one'],
  ['Журнал', 'wide', 'three', 'two'],
  ['Шторка', 'modal', 'split', 'one'],
  ['Большое имя', 'modal', 'bigname', 'two'],
  ['Цитата крупно', 'modal', 'split', 'one'],
  ['Полароид', 'modal', 'split', 'two'],
  ['Узкая колонна', 'side-wide', 'narrow', 'two'],
  ['Минимал', 'compact', 'minimal', 'two'],
  ['Растр', 'modal', 'split', 'two'],
  ['Билет', 'wide', 'split', 'two'],
  ['Заливка', 'full', 'poster', 'two'],
  ['Чат', 'modal', 'split', 'two'],
  ['Стикеры', 'modal', 'split-r', 'two'],
];
// выбран вариант 6 «Баннер»; остальные — только для сравнения по ?card=N (тогда виден переключатель)
const CARD_CMP = new URL(location.href).searchParams.has('card');
let CARD = Math.min(CARDS.length, Math.max(1, +new URL(location.href).searchParams.get('card') || 6));
if (!CARD_CMP) $('.card-switch')?.remove();
function setCard(n) {
  CARD = ((n - 1 + CARDS.length) % CARDS.length) + 1;
  const [name, geo, lay, q] = CARDS[CARD - 1];
  Object.assign(drawer.dataset, { card: CARD, geo, lay, q });
  if (!CARD_CMP) return;
  $('#cardName').textContent = `${CARD}/${CARDS.length} · ${name}`;
  const u = new URL(location.href); u.searchParams.set('card', CARD); history.replaceState(history.state, '', u);
}

function storyHTML(w) {
  // формат: фото на поле со звездой → имя → кто он → абзац → вопросы и ответы героя
  const qa = w.qa || [];
  return `
  <article class="story" style="--c:${TINTS[w.industry] || TINTS.default}">
    <div class="story__art">${BURST(w.id + 100)}${portrait(w)}</div>
    <div class="story__body">
      <p class="story__ind">${w.industry}</p>
      <h2 class="story__name">${w.name}</h2>
      <p class="story__role">${w.role}</p>
      <p class="story__lead">${leadOf(w)}</p>
      ${qa.length ? `<div class="story__qa">${qa.map(({ q, a }, i) => `<section class="qa${i ? '' : ' is-on'}" data-qi="${i}">${q ? `<h3 class="qa__q">${q}</h3>` : ''}${a.map((t) => `<p class="qa__a">${t}</p>`).join('')}</section>`).join('')}</div>
      ${qa.length > 1 ? `<div class="qa-nav"><button type="button" class="qa-arr" data-qstep="-1" aria-label="Предыдущий вопрос" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><span class="qa-dots">${qa.map((_, i) => `<button type="button" data-qi="${i}" class="${i ? '' : 'is-on'}" aria-label="Вопрос ${i + 1} из ${qa.length}"></button>`).join('')}</span><button type="button" class="qa-arr" data-qstep="1" aria-label="Следующий вопрос"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>` : ''}` : ''}
    </div>
  </article>`;
}
const leadOf = (w) => w.about;
const visibleList = () => ORDER.filter((w) => !$(`#w${w.id}`).hidden);

// телефон: пока открыта карточка, страница под ней заморожена. Иначе на iOS (Safari и Chrome) жест внутри карточки
// докручивает страницу: браузер прячет/показывает свои панели, модалка меняет высоту, а под ней прыгает сетка героев
// прокрутку после «назад» восстанавливаем сами: браузер запоминает её в момент открытия карточки,
// когда страница заморожена (scrollY = 0), и после закрытия свайпом уносил на первый экран
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const TOUCH = matchMedia('(max-width: 767px), (pointer: coarse)');
let lockY = null;
function lockPage() {
  if (!TOUCH.matches || lockY !== null) return;
  lockY = scrollY;
  window.__lenis?.stop();
  // страницу не трогаем (раньше body ставили в position: fixed и потом возвращали прокрутку — Safari промахивался
  // на ~20px, и страница дёргалась при закрытии). Теперь просто запрещаем прокрутку: iOS 16+ уважает overflow: hidden
  document.documentElement.classList.add('is-locked');
}
function unlockPage() {
  if (lockY === null) return;
  const y = lockY; lockY = null;
  document.documentElement.classList.remove('is-locked');
  if (Math.abs(scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' }); // на всякий случай, если браузер всё же сдвинул
  lastY = scrollY;
  if (window.__lenis) { window.__lenis.scrollTo(scrollY, { immediate: true, force: true }); window.__lenis.start(); }
}
function openStory(id, { fromPop = false, dir = 0 } = {}) {
  const w = WINNERS.find((x) => x.id === id); if (!w) return;
  let list = visibleList();
  if (!list.includes(w)) { state.q = ''; searchEl.value = ''; render(); list = visibleList(); }
  const i = list.indexOf(w);
  const prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
  dBody.dataset.dir = dir; // направление перелистывания: 1 — следующий, -1 — предыдущий
  dBody.innerHTML = storyHTML(w);
  paintPx(dBody);
  $('#dPrev').dataset.go = prev.id; $('#dPrev').title = nameAge(prev);
  $('#dNext').dataset.go = next.id; $('#dNext').title = nameAge(next);
  $('#dShare').dataset.share = id;
  const wasOpen = drawer.open;
  drawer.style.transform = ''; drawer.style.transition = '';
  if (!wasOpen) { lockPage(); drawer.showModal(); drawer.tabIndex = -1; drawer.focus({ preventScroll: true }); } // фокус на само окно, а не на стрелку «назад» — иначе на телефоне она сразу подсвечена
  $('#dScroll').scrollTop = 0;
  requestAnimationFrame(() => dBody.firstElementChild.classList.add('in'));
  if (!fromPop) {
    const url = `${location.pathname}${location.search}#w${id}`;
    if (wasOpen || history.state?.story) history.replaceState({ story: id }, '', url);
    else history.pushState({ story: id }, '', url);
  }
  curId = id;
  document.title = `${w.name} — 35 до 35 | ВЕДЫ`;
  seen.add(id); localStorage.setItem('v3seen', JSON.stringify([...seen]));
  $(`#w${id}`).classList.add('is-seen');
  wave.setPaused(true);
}
const MOB = matchMedia('(max-width: 767px)');

// мобайл: смахнуть карточку вниз — закрыть
{
  let y0 = null, x0 = 0, dy = 0, t0 = 0, lock = '';
  drawer.addEventListener('touchstart', (e) => {
    if (!MOB.matches || $('#dScroll').scrollTop > 0) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = performance.now(); lock = '';
  }, { passive: true });
  drawer.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    const ddy = e.touches[0].clientY - y0, ddx = e.touches[0].clientX - x0;
    if (!lock) { if (Math.abs(ddx) > 8 || Math.abs(ddy) > 8) lock = Math.abs(ddy) > Math.abs(ddx) && ddy > 0 ? 'y' : 'x'; else return; }
    if (lock !== 'y') return;
    dy = Math.max(0, ddy);
    drawer.style.transition = 'none';
    drawer.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  // iOS может отменить жест (touchcancel), если забирает его себе — тогда карточка должна вернуться на место, а не зависнуть сдвинутой
  drawer.addEventListener('touchcancel', () => {
    if (y0 !== null && lock === 'y') { drawer.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)'; drawer.style.transform = ''; }
    y0 = null;
  });
  drawer.addEventListener('touchend', () => {
    if (y0 === null || lock !== 'y') { y0 = null; return; }
    const v = dy / Math.max(1, performance.now() - t0);
    drawer.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)';
    if (dy > 110 || v > 0.6) {
      drawer.style.transform = 'translateY(100%)';
      setTimeout(() => { closeStory({ swiped: true }); drawer.style.transform = ''; drawer.style.transition = ''; }, 260);
    } else { drawer.style.transform = ''; }
    y0 = null;
  });
}
$('#dScroll').addEventListener('scroll', (e) => drawer.classList.toggle('is-scrolled', e.target.scrollTop > 220), { passive: true });
function closeStory({ fromPop = false, swiped = false } = {}) {
  if (!drawer.open) return;
  if (swiped) { drawer.close(); unlockPage(); } // уже уехала вниз жестом
  else { drawer.classList.add('closing'); setTimeout(() => { drawer.close(); drawer.classList.remove('closing'); unlockPage(); }, 300); }
  if (!fromPop) {
    if (history.state?.story) history.back();
    else history.replaceState(null, '', location.pathname + location.search);
  }
  document.title = '35 до 35: кто сегодня формирует культуру? | ВЕДЫ';
  const t = $(`#w${curId}`); if (t) t.focus({ preventScroll: true });
  wave.setPaused(false);
}
grid.addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t) openStory(+t.dataset.id); });
setCard(CARD);
// вопрос-ответ — карусель: точки и клик по выглядывающей карточке <-> прокрутка
const markQuote = (i) => {
  $$('.qa-nav button[data-qi]', dBody).forEach((b, k) => b.classList.toggle('is-on', k === i));
  const qs = $$('.story__qa .qa', dBody);
  qs.forEach((q, k) => q.classList.toggle('is-on', k === i));
  $$('.qa-arr', dBody).forEach((b) => { const to = i + +b.dataset.qstep; b.disabled = to < 0 || to >= qs.length; });
};
// мышью карточки ответов можно тянуть, как пальцем на телефоне
let qDrag = null;
dBody.addEventListener('pointerdown', (e) => {
  const box = e.target.closest('.story__qa'); if (!box || e.pointerType !== 'mouse' || e.button !== 0) return;
  qDrag = { box, x: e.clientX, left: box.scrollLeft, moved: false };
});
window.addEventListener('pointermove', (e) => {
  if (!qDrag) return; const dx = e.clientX - qDrag.x;
  if (!qDrag.moved && Math.abs(dx) < 6) return;
  if (!qDrag.moved) { qDrag.moved = true; qDrag.box.classList.add('is-drag'); }
  qDrag.box.scrollLeft = qDrag.left - dx;
});
window.addEventListener('pointerup', (e) => {
  if (!qDrag) return; const { box, moved, x } = qDrag; qDrag = null; if (!moved) return;
  box.classList.remove('is-drag');
  const qs = $$('.qa', box), cur = qs.findIndex((q) => q.classList.contains('is-on')), dx = e.clientX - x;
  showQuote(Math.max(0, Math.min(qs.length - 1, cur + (Math.abs(dx) > 60 ? (dx < 0 ? 1 : -1) : 0))));
  box.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true }); // отпускание после перетаскивания — не клик
});
const showQuote = (i) => {
  const box = $('.story__qa', dBody), qs = box ? $$('.qa', box) : [];
  if (qs[i]) box.scrollTo({ left: qs[i].offsetLeft - qs[0].offsetLeft, behavior: 'smooth' });
  markQuote(i);
};
dBody.addEventListener('scroll', (e) => {
  const box = e.target; if (!box.classList || !box.classList.contains('story__qa')) return;
  const qs = $$('.qa', box), x = box.scrollLeft;
  let best = 0;
  qs.forEach((q, k) => { if (Math.abs(q.offsetLeft - qs[0].offsetLeft - x) < Math.abs(qs[best].offsetLeft - qs[0].offsetLeft - x)) best = k; });
  markQuote(best);
}, true);
drawer.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]'); if (g) { openStory(+g.dataset.go, { dir: g.id === 'dPrev' ? -1 : 1 }); return; }
  const cs = e.target.closest('[data-card-step]'); if (cs) { setCard(CARD + +cs.dataset.cardStep); return; }
  const qst = e.target.closest('[data-qstep]'); if (qst) { const on = $$('.story__qa .qa', dBody).findIndex((q) => q.classList.contains('is-on')); showQuote(on + +qst.dataset.qstep); return; }
  const qb = e.target.closest('[data-qi]'); if (qb && !qb.classList.contains('is-on')) { showQuote(+qb.dataset.qi); return; }

  if (e.target === drawer) closeStory();
});
// клик мимо модалки (по затемнению) закрывает её: проверяем по координатам, а не по target —
// так надёжно и для ::backdrop, и для отступов самого <dialog>
document.addEventListener('pointerdown', (e) => {
  if (!drawer.open || drawer.classList.contains('closing') || e.button !== 0) return;
  const r = drawer.getBoundingClientRect();
  const out = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  if (out) { e.preventDefault(); closeStory(); }
}, true);
$('#dClose').addEventListener('click', () => closeStory());
drawer.addEventListener('cancel', (e) => { e.preventDefault(); closeStory(); });
addEventListener('keydown', (e) => {
  if (!drawer.open) return;
  if (e.key === 'ArrowRight') $('#dNext').click();
  if (e.key === 'ArrowLeft') $('#dPrev').click();
});
addEventListener('popstate', () => {
  const m = location.hash.match(/^#w(\d+)$/);
  if (m) openStory(+m[1], { fromPop: true }); else closeStory({ fromPop: true });
});

// ---------- поделиться ----------
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-share]'); if (!b) return;
  const id = b.dataset.share;
  // ссылка ведёт сразу на карточку героя (#w12). Внутри превью-артефакта страница живёт во фрейме —
  // тогда берём адрес самой страницы артефакта из referrer, иначе ссылка была бы на служебный домен фрейма
  let base = location.origin + location.pathname;
  try { if (window.top !== window && /\/artifact\//.test(document.referrer)) base = document.referrer.split('#')[0]; } catch { /* нет доступа */ }
  const url = base + (id ? `#w${id}` : '');
  // мобайл (сенсорный экран) — штатное окно «Поделиться»; десктоп — просто копируем и пишем «Скопировано»
  const mobile = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  if (mobile && navigator.share) {
    const w = id && WINNERS.find((x) => x.id === +id);
    try { await navigator.share({ title: w ? `${w.name} — 35 до 35 | ВЕДЫ` : '35 до 35 — ВЕДЫ', url }); return; }
    catch (err) { if (err?.name === 'AbortError') return; } // отмена — ничего не делаем; ошибка — копируем
  }
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch { /* во фрейме буфер может быть закрыт */ }
  if (!ok) {
    const ta = Object.assign(document.createElement('textarea'), { value: url });
    ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { /* ничего */ }
    ta.remove();
  }
  const msg = ok ? 'Скопировано' : 'Не удалось скопировать';
  { // и в карточке героя, и внизу страницы — один бабл; в карточке он выскакивает вниз
    // текст кнопки не меняем (иначе она прыгает по ширине) — над ней выскакивает бабл с галочкой и конфетти
    b.querySelector('.share-bubble')?.remove();
    const bub = document.createElement('span');
    bub.className = 'share-bubble' + (ok ? '' : ' is-fail') + (b.id === 'dShare' ? ' is-down' : ''); bub.setAttribute('role', 'status');
    bub.innerHTML = `${ok ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}<b>${ok ? 'Ссылка скопирована' : msg}</b>`
      + (ok ? Array.from({ length: 8 }, (_, k) => `<i style="--a:${k * 45 + 10}deg;--d:${34 + (k % 3) * 10}px"></i>`).join('') : '');
    b.append(bub);
    clearTimeout(b._t); b._t = setTimeout(() => bub.remove(), 2000);
  }
});

// ---------- вступительный текст: варианты подачи для сравнения (?iv=N, переключатель внизу слева) ----------
// текст редакции не меняем — только композицию. Картинки — только наши фото героев и их силуэты
const IV_LIST = [
  ['Лица вокруг', 'текст по центру, вокруг него фото героев'],
  ['Коллаж', 'слева коллаж из героев на звезде, справа текст'],
  ['Ленты героев', 'текст по центру, сверху и снизу едут ленты с героями'],
  ['Герои в тексте', 'в текст вшиты плашки с героями, тап открывает карточку'],
  ['Три истории', 'слева текст, справа три героя из второго абзаца'],
  ['Звезда', 'текст по центру на большой фиолетовой звезде'],
  ['Мозаика 35', 'за текстом приглушённая сетка всех 35 героев'],
  ['Набор текста', 'по мере прокрутки слова перекрашиваются из серого в белый'],
  ['Набор + коллаж', 'коллаж героев стоит на месте, рядом набирается текст'],
  ['Набор + расступаются точки', 'текст набирается по скроллу, частицы фона обтекают блок по бокам'],
  ['Веер героев', 'из-за текста при прокрутке разлетаются карточки героев'],
  ['Герои из-за краёв', 'при прокрутке из-за краёв экрана выезжают вырезанные герои'],
  ['Надувные слева', 'слева покачиваются надувные объекты рубрик, справа текст'],
  ['Надувные вокруг', 'объекты рубрик парят вокруг текста и плывут с разной скоростью'],
  ['Надувной номерок', 'большой номерок «35» справа, покачивается при прокрутке'],
];
const IV_Q = new URL(location.href).searchParams;
const IV_CMP = IV_Q.has('iv');
// выбран вариант 10 «Набор + расступаются точки»; остальные — только для сравнения по ?iv=N (?iv=0 — текст без оформления)
const IV = IV_CMP ? Math.min(IV_LIST.length, Math.max(0, +IV_Q.get('iv') || 0)) : 10;
{
  const sec = $('#intro'), box = sec && $('.intro__inner', sec);
  const P = box ? $$('p', box).map((p) => p.innerHTML.trim()) : [];
  if (box && IV) {
    const [p1, p2, p3, p4, p5] = P;
    const W = (id) => WINNERS.find((w) => w.id === id);
    const withPh = WINNERS.filter((w) => w.photo);
    const face = (w, cls = '') => `<button type="button" class="iv-face ${cls}" data-open="${w.id}" aria-label="${w.name}">${w.photo ? `<img src="../${w.photo}" alt="" loading="lazy" />` : SIL()}</button>`;
    const T = (ps) => ps.map((t) => `<p>${t}</p>`).join('');
    // примеры из второго абзаца → герои: сельский ДК → Быкова, театр → Соколов («Шалом»), свет → Линник
    const STORIES = [[24, 'превратить сельский дом культуры в прогрессивный музей'], [20, 'практически в одиночку вывести театр из кризиса'], [2, 'научиться использовать свет как самостоятельный художественный материал']];
    let h = '';
    if (IV === 1) {
      const fs = withPh.slice(0, 12);
      h = `<div class="iv-ring" aria-hidden="false">${fs.map((w, i) => face(w, `r${i}`)).join('')}</div><div class="iv-center">${T(P)}</div>`;
    }
    if (IV === 2) {
      const ids = [3, 14, 35, 1, 22];
      h = `<div class="iv-collage">${BURST(777)}${ids.map((id, i) => face(W(id), `c${i}`)).join('')}</div><div class="iv-col">${T(P)}</div>`;
    }
    if (IV === 3) {
      const row = (list) => `<div class="iv-row"><div class="iv-run">${[...list, ...list].map((w) => face(w)).join('')}</div></div>`;
      h = `${row(withPh.slice(0, 11))}<div class="iv-center">${T(P)}</div>${row(withPh.slice(11))}`;
    }
    if (IV === 4) {
      const pill = (id, txt) => { const w = W(id); return `<button type="button" class="iv-pill" data-open="${id}">${w.photo ? `<img src="../${w.photo}" alt="" />` : SIL()}<span>${txt}</span></button>`; };
      const q2 = p4.replace('прогрессивный музей', `прогрессивный музей ${pill(24, 'Анастасия Быкова')}`)
        .replace('вывести театр из кризиса', `вывести театр из кризиса ${pill(20, 'Андрей Соколов')}`)
        .replace('художественный материал', `художественный материал ${pill(2, 'Вера Линник')}`);
      const q1 = p1.replace('съемочных площадок', `съемочных площадок ${pill(1, 'Глеб Калюжный')}`);
      h = `<div class="iv-center"><p>${q1}</p><p>${q2}</p><p>${p5}</p></div>`;
    }
    if (IV === 5) {
      const lead = 'Из историй наших героев вы узнаете, как';
      h = `<div class="iv-col"><p>${p1}</p><p>${p5}</p></div><div class="iv-stories"><p class="iv-kick">${lead}</p>${STORIES.map(([id, t], i) => { const w = W(id); return `<button type="button" class="iv-story" data-open="${id}"><span class="iv-story__art">${BURST(900 + i)}${w.photo ? `<img src="../${w.photo}" alt="" />` : SIL()}</span><span class="iv-story__txt"><b>${t}${i < 2 ? (i === 1 ? ' и' : ',') : '.'}</b><i>${w.name} →</i></span></button>`; }).join('')}</div>`;
    }
    if (IV === 6) h = `<div class="iv-star" aria-hidden="true">${BURST(4242)}</div><div class="iv-center">${T(P)}</div>`;
    if (IV === 7) h = `<div class="iv-mosaic" aria-hidden="true">${WINNERS.map((w) => `<span>${w.photo ? `<img src="../${w.photo}" alt="" loading="lazy" />` : SIL()}</span>`).join('')}</div><div class="iv-center iv-card">${T(P)}</div>`;
    if (IV === 8) h = `<div class="iv-center">${P.map((t) => `<p class="reveal-words">${t}</p>`).join('')}</div>`;
    if (IV === 9) {
      const ids = [3, 14, 35, 1, 22];
      h = `<div class="iv-stickwrap"><div class="iv-collage">${BURST(778)}${ids.map((id, i) => face(W(id), `c${i}`)).join('')}</div></div><div class="iv-col">${P.map((t) => `<p class="reveal-words">${t}</p>`).join('')}</div>`;
    }
    if (IV === 10) h = `<div class="iv-center">${P.map((t) => `<p class="reveal-words">${t}</p>`).join('')}</div>`; // набор: серый → белый, прочитанное остаётся белым
    if (IV === 11) {
      // карточки лежат стопкой за текстом и разлетаются: dx/dy — куда улетает на десктопе, mx/my — на телефоне
      const D = [[-520, -170, -14, -40, -175, -10], [-560, 90, 8, 40, -190, 9], [-380, 230, -6, -120, 240, -7], [520, -160, 12, 120, -170, 8], [560, 110, -9, -30, 250, -12], [390, 250, 7, 40, 230, 6]];
      h = `<div class="iv-deck" aria-hidden="false">${withPh.slice(2, 8).map((w, i) => { const [dx, dy, r, mx, my, mr] = D[i]; return face(w, '').replace('class="iv-face ', `style="--dx:${dx}px;--dy:${dy}px;--r:${r}deg;--mx:${mx}px;--my:${my}px;--mr:${mr}deg" class="iv-face `); }).join('')}</div><div class="iv-center">${T(P)}</div>`;
    }
    if (IV === 12) {
      const L = [W(14), W(3)], R = [W(35), W(10)];
      const cut = (w, side, i) => `<button type="button" class="iv-cut iv-cut--${side} n${i}" data-open="${w.id}" aria-label="${w.name}"><img src="../${w.photo}" alt="" /></button>`;
      h = `${L.map((w, i) => cut(w, 'l', i)).join('')}${R.map((w, i) => cut(w, 'r', i)).join('')}<div class="iv-center">${T(P)}</div>`;
    }
    const FOIL = ['popcorn', 'headphones', 'nomerok', 'radio'];
    const foil = (n, cls = '') => `<img class="iv-foil ${cls}" src="../assets/foil/${n}.webp" alt="" aria-hidden="true" />`;
    if (IV === 13) h = `<div class="iv-foils">${FOIL.map((n, i) => foil(n, `f${i}`)).join('')}</div><div class="iv-col">${T(P)}</div>`;
    if (IV === 14) h = `${FOIL.map((n, i) => foil(n, `g${i}`)).join('')}<div class="iv-center">${T(P)}</div>`;
    if (IV === 15) h = `<div class="iv-col">${T(P)}</div><div class="iv-tag">${foil('nomerok')}</div>`;
    box.innerHTML = h;
    sec.dataset.iv = IV;
    sec.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openStory(+b.dataset.open); });
    if (IV >= 10) {
      const blk = sec.querySelector('.iv-center, .iv-col');
      const upd = () => {
        const r = sec.getBoundingClientRect(); sec.style.setProperty('--k', clamp((innerHeight - r.top) / (innerHeight + r.height)).toFixed(4));
      };
      addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); setTimeout(() => { upd(); if (IV === 10 && blk && wave.setHoleEl) wave.setHoleEl(blk); }, 0); // после старта фона (wave объявлен ниже); вариант 10 — частицы расступаются вокруг текста
    }
  }
  if (IV_CMP) {
    const sw = document.createElement('div'); sw.className = 'pv-switch iv-switch';
    const [nm, note] = IV ? IV_LIST[IV - 1] : ['Без оформления', 'как сейчас'];
    sw.innerHTML = `<button type="button" data-iv-step="-1" aria-label="Предыдущий вариант текста">‹</button><span><b>Текст ${IV}/${IV_LIST.length} · ${nm}</b><i>${note}</i></span><button type="button" data-iv-step="1" aria-label="Следующий вариант текста">›</button>`;
    document.body.append(sw);
    const go = (n) => { const u = new URL(location.href); u.searchParams.set('iv', (n + IV_LIST.length + 1) % (IV_LIST.length + 1)); u.hash = ''; sessionStorage.setItem('ivJump', '1'); location.href = u; };
    sw.addEventListener('click', (e) => { const b = e.target.closest('[data-iv-step]'); if (b) go(IV + +b.dataset.ivStep); });
    addEventListener('keydown', (e) => { if (e.target.closest?.('input, textarea, dialog')) return; if (e.key === '[' || e.key === 'х') go(IV - 1); else if (e.key === ']' || e.key === 'ъ') go(IV + 1); });
    if (sessionStorage.getItem('ivJump')) { sessionStorage.removeItem('ivJump'); setTimeout(() => { const y = $('#intro').getBoundingClientRect().top + scrollY - 40; window.__lenis ? window.__lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y); }, 400); }
  }
}

// ---------- текст по словам ----------
const words = $$('.reveal-words');
// пословно при скролле; жирных акцентов нет — снимаем <strong>/<b>, чтобы все слова были одинаковые
words.forEach((p) => {
  p.querySelectorAll('strong, b').forEach((b) => b.replaceWith(...b.childNodes));
  p.normalize();
  const wrap = (node) => {
    if (node.nodeType !== 3) return;
    const frag = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) { frag.append(document.createTextNode(part)); return; }
      const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.append(s);
    });
    node.replaceWith(frag);
  };
  [...p.childNodes].forEach(wrap);
});
// группы: соседние абзацы с одним родителем — один поток слов
const revealGroups = [];
words.forEach((p) => {
  const box = p.parentElement; let g = revealGroups.find((x) => x.box === box);
  if (!g) { g = { box, ws: [] }; revealGroups.push(g); }
  g.ws.push(...p.querySelectorAll('.w'));
});

// ---------- рельеф + скролл ----------
let wave;
try { wave = createWave({ canvas: $('#scene'), reduce: reduce() }); } catch (err) { console.warn('[35do35] WebGL не запустился', err); wave = NOOP_WAVE; }
if (new URLSearchParams(location.search).has('debug')) window.__wave = wave;
if (wave === NOOP_WAVE) document.body.classList.add('no-gl');
window.__wave = wave; // для отладки в консоли
// наведение на карточку героя — его огонь на фоне разгорается (фон сам на мышь не реагирует)
$('#grid').addEventListener('pointerover', (e) => { const t = e.target.closest('.tile'); if (t) wave.focusHero?.(+t.dataset.id - 1, t); });
$('#grid').addEventListener('pointerleave', () => wave.focusHero?.(-1));
$('#grid').addEventListener('focusin', (e) => { const t = e.target.closest('.tile'); if (t) wave.focusHero?.(+t.dataset.id - 1, t); });
$('#grid').addEventListener('focusout', () => wave.focusHero?.(-1));
// ---------- частицы: 15 вариантов для сравнения (?pv=N или переключатель внизу слева, клавиши , и .) ----------
if (wave.setVariant) {
  const { VARIANTS } = await import('./wave.js').catch(() => ({ VARIANTS: [] }));
  const url0 = new URL(location.href);
  // выбран вариант 1 «Ландшафт»; остальные открываются только по ссылке ?pv=N, тогда же появляется переключатель
  const cmp = url0.searchParams.has('pv');
  let PV = Math.min(VARIANTS.length, Math.max(1, +url0.searchParams.get('pv') || 1));
  const sw = document.createElement('div'); sw.className = 'pv-switch'; sw.setAttribute('aria-label', 'Вариант фона из частиц (для сравнения)');
  sw.innerHTML = '<button type="button" data-pv-step="-1" aria-label="Предыдущий вариант фона">‹</button><span><b id="pvName"></b><i id="pvNote"></i></span><button type="button" data-pv-step="1" aria-label="Следующий вариант фона">›</button>';
  if (cmp) document.body.append(sw);
  const setPV = (n) => {
    PV = ((n - 1 + VARIANTS.length) % VARIANTS.length) + 1;
    wave.setVariant(PV - 1);
    const v = VARIANTS[PV - 1];
    $('#pvName').textContent = `${PV}/${VARIANTS.length} · ${v.name}`; $('#pvNote').textContent = v.note;
    document.body.dataset.pv = PV;
    if (!cmp) return;
    const u = new URL(location.href); u.searchParams.set('pv', PV); history.replaceState(history.state, '', u);
  };
  sw.addEventListener('click', (e) => { const b = e.target.closest('[data-pv-step]'); if (b) setPV(PV + +b.dataset.pvStep); });
  addEventListener('keydown', (e) => {
    if (!cmp || e.target.closest?.('input, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ',' || e.key === 'б') setPV(PV - 1); else if (e.key === '.' || e.key === 'ю') setPV(PV + 1);
  });
  if (!cmp) { wave.setVariant(0); document.body.dataset.pv = 1; } else setPV(PV);
}
// hero: 3D-модели рубрик — только в v4; в v3 свой интерактивный фон, фигурки там лишние
if (document.body.dataset.bg === 'silk' && !new URL(location.href).searchParams.has('nohero3d')) import('./hero-foil.js'); // фольгированные объекты рубрик (раньше — hero3d.js)
if (new URL(location.href).searchParams.has('obj')) import('./objects.js'); // прототип надувных 3D-объектов
const sections = $$('[data-state]');
const topBar = $('.top');

// ---------- шапка: 20 вариантов для сравнения (?header=N); без параметра — вариант 1, переключателя нет ----------
const HEADERS = ['Классика ВЕДов', 'Прозрачная', 'Пилюля', 'Островки', 'С подписью', 'Коллаборация', 'Название слева', 'Прогресс', 'Фиолетовая', 'Большая → компактная',
  'Бегущая строка', 'Только логотип', 'Градиентная линия', 'Звезда', 'Карточка', 'Обводка', 'Жёлтый акцент', 'Светлая', 'Скругление', 'Цвет рубрики'];
const HCMP = new URL(location.href).searchParams.has('header'); // сравнение шапок — только по ?header=N
let HV = Math.min(HEADERS.length, Math.max(1, +new URL(location.href).searchParams.get('header') || 3)); // выбрана «Пилюля»
function setHeader(n) {
  HV = ((n - 1 + HEADERS.length) % HEADERS.length) + 1;
  topBar.dataset.hv = HV; document.documentElement.dataset.hv = HV;
  if (!HCMP) return;
  $('#hvName').textContent = `${HV}/${HEADERS.length} · ${HEADERS[HV - 1]}`;
  const u = new URL(location.href); u.searchParams.set('header', HV); history.replaceState(history.state, '', u);
}
if (HCMP) {
  const sw = document.createElement('div'); sw.className = 'hv-switch'; sw.setAttribute('aria-label', 'Вариант шапки (для сравнения)');
  sw.innerHTML = '<button type="button" data-hv-step="-1" aria-label="Предыдущий">‹</button><b id="hvName"></b><button type="button" data-hv-step="1" aria-label="Следующий">›</button>';
  sw.addEventListener('click', (e) => { const b = e.target.closest('[data-hv-step]'); if (b) setHeader(HV + +b.dataset.hvStep); });
  document.body.append(sw);
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '[' || e.key === 'х') setHeader(HV - 1); else if (e.key === ']' || e.key === 'ъ') setHeader(HV + 1);
  });
}
setHeader(HV);

// ---------- плавный скролл ----------
if (!reduce()) import('../vendor/lenis.mjs') /* lenis@1.1.20, лежит у нас */.then(({ default: Lenis }) => {
  const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, prevent: (n) => !!n.closest?.('dialog, .filters, .story__qa') });
  window.__lenis = lenis;
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  drawer.addEventListener('close', () => lenis.start());
}).catch(() => {});
let lastY = scrollY, ticking = false;
function onScroll() {
  ticking = false;
  // пока карточка открыта на телефоне, страница заморожена и scrollY = 0: шапку и фон не трогаем,
  // иначе на фоне вылезает шапка с лого, а при закрытии пропадает и страница дёргается
  if (lockY !== null) return;
  const vh = innerHeight, y = scrollY;
  let p = 0;
  for (let i = 1; i < sections.length; i++) p += clamp((vh - sections[i].getBoundingClientRect().top) / (vh * 0.7));
  wave.setProgress(p);
  if (document.body.classList.contains('no-gl')) document.body.style.setProperty('--bgk', (1 - 0.55 * clamp(p)).toFixed(3)); // статичный фон приглушаем ниже первого экрана, как живой
  wave.addEnergy(Math.min(0.25, Math.abs(y - lastY) * 0.0016));
  lastY = y;
  // абзацы одного блока красятся как один текст: слово за словом, абзац за абзацем (а не все абзацы разом)
  revealGroups.forEach(({ box, ws }) => {
    const r = box.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) return;
    const atEnd = y + vh >= document.documentElement.scrollHeight - 60;
    const k = atEnd ? 1 : clamp((vh * 0.85 - r.top) / (r.height + vh * 0.3));
    const on = Math.floor(k * ws.length * 1.15);
    for (let i = 0; i < ws.length; i++) { ws[i].classList.toggle('on', i < on); }
  });
  // шапка: «прокручено» и прогресс чтения
  topBar.classList.toggle('is-scrolled', y > 8);
  topBar.style.setProperty('--p', clamp(y / Math.max(1, document.documentElement.scrollHeight - vh)));
  updateStuck(); updateSpy();
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', onScroll);
document.addEventListener('visibilitychange', () => wave.setPaused(document.hidden || drawer.open));


// ---------- старт ----------
render();
const startInd = new URL(location.href).searchParams.get('ind');
if (startInd && secOf(startInd) && !location.hash) requestAnimationFrame(() => scrollToRubric(startInd, false));
onScroll();
requestAnimationFrame(() => document.body.classList.add('is-ready'));
const m = location.hash.match(/^#w(\d+)$/);
if (m && WINNERS.some((w) => w.id === +m[1])) {
  $('#winners').scrollIntoView();
  setTimeout(() => openStory(+m[1], { fromPop: true }), 300);
}

// телефон: свой тонкий скроллбар справа в карточке. Системный на iOS прячется, пока не листаешь,
// и не видно, что ниже есть вопросы и ответы. Этот виден всегда, пока есть что листать
{
  const sc = $('#dScroll');
  const bar = document.createElement('div'); bar.className = 'sbar'; bar.innerHTML = '<i></i>';
  sc.parentNode.appendChild(bar);
  const thumb = bar.firstChild;
  const upd = () => {
    const h = sc.clientHeight, H = sc.scrollHeight;
    bar.hidden = H - h < 4;
    if (bar.hidden) return;
    const th = Math.max(32, (h / H) * bar.clientHeight);
    thumb.style.height = `${th}px`;
    thumb.style.transform = `translateY(${(sc.scrollTop / (H - h)) * (bar.clientHeight - th)}px)`;
  };
  sc.addEventListener('scroll', upd, { passive: true });
  new ResizeObserver(upd).observe($('#drawerBody'));
  new ResizeObserver(upd).observe(sc);
  new MutationObserver(() => requestAnimationFrame(upd)).observe($('#drawerBody'), { childList: true });
}

// ---------- лоудер: убираем, когда готовы шрифт и первый кадр фона ----------
// (страховочный таймер на 6 с — в index.html)
(document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('is-ready'))));

// ---------- затемнение под героями: один слой от начала списка до низа страницы (см. main::before в v3.css) ----------
{
  const m = $('main'), w = $('.winners');
  if (m && w) {
    const set = () => m.style.setProperty('--shade-top', `${w.offsetTop}px`);
    set(); new ResizeObserver(set).observe(m);
  }
}

// ---------- конфигуратор оформления (?cfg, ?st=N палитра, ?sh= фигура; стили — themes.css) ----------
// только цвета и фигура за героем; вёрстка и логика не меняются. Выбор сразу пишется в адрес — ссылкой можно поделиться.
{
  const PALS = [ // [номер палитры в themes.css (data-st), название, фон, акцент]
    [0, 'Как сейчас', '#0d0d0f', '#6a3df0'],
    [1, 'Графит', '#232529', '#f2e600'],
    [2, 'Синий', '#0e1a33', '#3a66f0'],
    [7, 'Таврида', '#1f243b', '#91b7de'],
    [6, 'Светлая', '#f5f5f2', '#f2e600'],
  ];
  const SHAPES = [['star', 'Звезда'], ['circle', 'Круг'], ['arch', 'Арка'], ['none', 'Без фигуры']];
  const sp = new URL(location.href).searchParams;
  if (sp.has('cfg') || sp.has('st') || sp.has('sh')) {
    const de = document.documentElement;
    const cur = () => ({ st: +de.dataset.st || 0, sh: de.dataset.sh || 'star' });
    const box = document.createElement('div'); box.className = 'cfg';
    box.innerHTML = `<div class="cfg__panel" hidden>
        <h3>Палитра</h3><div class="cfg__row cfg__pal">${PALS.map(([i, n, bg, a]) => `<button type="button" class="cfg__sw" data-st="${i}"><span style="background:${bg};--a:${a}"></span><em>${n}</em></button>`).join('')}</div>
        <h3>Фигура за героем</h3><div class="cfg__row">${SHAPES.map(([k, n]) => `<button type="button" class="cfg__sh" data-sh="${k}">${n}</button>`).join('')}</div>
        <p class="cfg__note">Меняются только цвета и фигура. Откройте любого героя, чтобы посмотреть карточку.</p>
      </div><button type="button" class="cfg__btn" aria-expanded="false"><i></i>Оформление</button>`;
    document.body.append(box);
    const panel = box.querySelector('.cfg__panel'), btn = box.querySelector('.cfg__btn');
    const sync = () => {
      const c = cur();
      box.querySelectorAll('[data-st]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.st === c.st)));
      box.querySelectorAll('[data-sh]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sh === c.sh)));
      const u = new URL(location.href); u.searchParams.set('cfg', '1');
      u.searchParams.set('st', c.st); u.searchParams.set('sh', c.sh); // пишем всегда: без параметров сайт светлый с аркой
      history.replaceState(history.state, '', u);
    };
    btn.addEventListener('click', () => { panel.hidden = !panel.hidden; btn.setAttribute('aria-expanded', String(!panel.hidden)); });
    box.addEventListener('click', (e) => {
      const s = e.target.closest('.cfg__sw'), h = e.target.closest('.cfg__sh');
      if (s) { const n = +s.dataset.st; n ? (de.dataset.st = n) : delete de.dataset.st; wave.setTheme?.(n); sync(); }
      if (h) { h.dataset.sh === 'star' ? delete de.dataset.sh : (de.dataset.sh = h.dataset.sh); sync(); }
    });
    sync();
  }
}
