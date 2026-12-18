// v2: «культурный ландшафт» — живой рельеф из ~60 тыс. мелких частиц. Всё считается в шейдере.
// Высота = медленно «дышащий» шум (холмы и гряды) + хребет «35» + «лепка» курсором + всплески от клика.
// Горизонтали (как на топокарте) подсвечиваются жёлтым.
// Скролл меняет камеру и состояние рельефа:
//   0 hero    — из рельефа поднимается хребет «35» справа от заголовка
//   1 intro   — камера опускается к горизонту, холмы перетекают
//   2 sculpt  — интерактивный экран сверху: курсор поднимает землю, клик — всплеск
//   3 cards   — рельеф уходит в дальний горизонт за карточками
//   4 outro   — хребет «35» по центру
// three — полным адресом, без importmap: так модуль грузится и в Safari до 16.4, где importmap не поддерживается
import * as THREE from '../vendor/three.module.min.js'; // three@0.170.0, минифицированная сборка, лежит у нас
import { textPixels } from '../pixel.js';
import { TINTS } from './silk.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// вариант стилистики (?st=N, см. themes.css): фон сцены — из --bg страницы, своя палитра частиц
let ST = +document.documentElement.dataset.st || 0;
const BG = new THREE.Color(ST ? (getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0d0d0f') : '#0d0d0f');
const ST_PAL = {
  1: [[0.16, 0.16, 0.18], [0.42, 0.42, 0.45], [0.78, 0.77, 0.72], [1.0, 0.96, 0.78]],
  2: [[0.05, 0.10, 0.26], [0.14, 0.32, 0.88], [0.48, 0.67, 1.0], [0.86, 0.92, 1.0]],
  7: [[0.10, 0.14, 0.25], [0.20, 0.38, 0.62], [0.57, 0.72, 0.87], [1.0, 0.80, 0.55]],
  6: [[0.85, 0.85, 0.88], [0.55, 0.55, 0.62], [0.30, 0.30, 0.38], [0.10, 0.10, 0.14]],
};
let LIGHT = ST === 6; // на белом сложение цветов не видно — обычное наложение и тёмные частицы

// v3: 15 вариантов поведения частиц (?pv=N, переключатель внизу слева). Общая логика у всех:
// рельеф = «культурный ландшафт», на нём 35 огней = 35 героев; текст всегда стоит на тёмном —
// частицы гаснут в зоне текста (fadeT — сверху, fadeL — слева), в разделе героев приглушены (dim).
// Поля состояния: cam, look, amp, rot, dim, fogN, fogF, fadeT, fadeL. Порядок: hero · герои · отводка.
const S3 = (h, w, o) => [h, w, o];
const base = { cam: [0, 7.5, 22], look: [0, 3.2, -4], amp: 1.05, emboss: 0, eX: 0, eZ: -5, rot: 0, dim: 1, fogN: 18, fogF: 46, fadeT: 0, fadeL: 0, fadeB: 0, shim: 0, tintK: 0 };
const st_ = (o) => ({ ...base, ...o });
const PAL = {
  violet: [[0.07, 0.04, 0.22], [0.24, 0.11, 0.69], [0.55, 0.42, 0.89], [0.85, 0.80, 1.0]],
  dawn:   [[0.28, 0.07, 0.32], [0.72, 0.22, 0.52], [1.0, 0.55, 0.32], [1.0, 0.90, 0.40]],
  mono:   [[0.10, 0.10, 0.14], [0.32, 0.32, 0.40], [0.62, 0.62, 0.72], [0.95, 0.95, 1.0]],
};
export const VARIANTS = [
  { name: 'Ландшафт', note: 'рельеф у горизонта, верх экрана тёмный под заголовок', heroes: 0, // выбран заказчиком 2026-12-14; большие жёлтые огни убраны
    S: S3(st_({ cam: [0, 6.5, 24], look: [0, 4.4, -4], fadeT: 0.75 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.28, fogN: 40, fogF: 90 }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], rot: 1.1, dim: 0.6, fogN: 16, fogF: 44, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5], amp: 1.15, fadeT: 0.85 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.28, fogN: 46, fogF: 100 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], rot: 1.1, dim: 0.55, fogN: 16, fogF: 46, fadeT: 0.85 })) },
  { name: 'Горизонт', note: 'узкая полоса частиц по нижнему краю, весь текст на чистом',
    S: S3(st_({ cam: [0, 2.2, 26], look: [0, 6.5, -6], amp: 0.9, fadeT: 1 }), st_({ cam: [0, 1.6, 26], look: [0, 9, -6], amp: 0.7, dim: 0.35, fadeT: 1 }), st_({ cam: [0, 2.2, 26], look: [0, 6.5, -6], amp: 1.0, rot: 0.6, dim: 0.8, fadeT: 1 })),
    M: S3(st_({ cam: [0, 2.4, 30], look: [0, 8, -6], amp: 0.9, fadeT: 1 }), st_({ cam: [0, 1.6, 30], look: [0, 11, -6], amp: 0.7, dim: 0.35, fadeT: 1 }), st_({ cam: [0, 2.4, 30], look: [0, 8, -6], rot: 0.6, dim: 0.8, fadeT: 1 })) },
  { name: 'Топокарта', note: 'только горизонтали, как карта местности: мало точек — текст свободен', contour: 1, lineCol: [0.95, 0.9, 0.0], size: 1.25,
    S: S3(st_({ cam: [0, 26, 7], look: [0, 0, 0], amp: 1.3, fogN: 60, fogF: 120 }), st_({ cam: [0, 28, 0.6], look: [0, 0, 0], amp: 1.2, rot: 0.5, dim: 0.45, fogN: 60, fogF: 120 }), st_({ cam: [0, 22, 9], look: [0, 0, -2], amp: 1.4, rot: 1, dim: 0.8, fogN: 60, fogF: 120 })),
    M: S3(st_({ cam: [0, 32, 7], look: [0, 0, 0], amp: 1.3, fogN: 60, fogF: 120 }), st_({ cam: [0, 34, 0.6], look: [0, 0, 0], amp: 1.2, rot: 0.5, dim: 0.45, fogN: 60, fogF: 120 }), st_({ cam: [0, 28, 9], look: [0, 0, -2], amp: 1.4, rot: 1, dim: 0.8, fogN: 60, fogF: 120 })) },
  { name: 'Справа', note: 'горы живут справа, текст слева на тёмном',
    S: S3(st_({ cam: [-9, 6, 21], look: [-6, 3.6, -4], amp: 1.25, fadeL: 0.9 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.28, fogN: 40, fogF: 90 }), st_({ cam: [-9, 4, 22], look: [-6, 4.6, -5], amp: 1.3, rot: 0.8, dim: 0.75, fadeL: 0.9 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5], amp: 1.15, fadeT: 0.85 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.28, fogN: 46, fogF: 100 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], rot: 1.1, dim: 0.55, fogN: 16, fogF: 46, fadeT: 0.85 })) },
  { name: 'Созвездие', note: 'редкая пыль, как звёздное небо; 35 жёлтых огней — 35 героев', density: 0.16, size: 1.5, heroes: 1.6,
    S: S3(st_({ cam: [0, 24, 6], look: [0, 0, -1], amp: 0.35, fogN: 60, fogF: 120 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], amp: 0.3, rot: 0.4, dim: 0.6, fogN: 60, fogF: 120 }), st_({ cam: [0, 20, 9], look: [0, 0, -2], amp: 0.4, rot: 0.9, dim: 0.9, fogN: 60, fogF: 120 })),
    M: S3(st_({ cam: [0, 30, 6], look: [0, 0, -1], amp: 0.35, fogN: 60, fogF: 120 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], amp: 0.3, rot: 0.4, dim: 0.6, fogN: 60, fogF: 120 }), st_({ cam: [0, 26, 9], look: [0, 0, -2], amp: 0.4, rot: 0.9, dim: 0.9, fogN: 60, fogF: 120 })) },
  { name: 'Ритм', note: 'бегущие гряды, как звуковая волна; скролл ускоряет ритм', mode: 1,
    S: S3(st_({ cam: [0, 6, 23], look: [0, 4.2, -4], amp: 1.5, fadeT: 0.75 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 1.57, dim: 0.25, fogN: 40, fogF: 90 }), st_({ cam: [0, 3, 25], look: [0, 6.2, -6], amp: 1.2, dim: 0.7, fadeT: 0.85 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5], amp: 1.5, fadeT: 0.85 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 1.57, dim: 0.25, fogN: 46, fogF: 100 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], amp: 1.2, dim: 0.65, fadeT: 0.85 })) },
  { name: 'Дымка', note: 'крупные мягкие пятна вместо точек — фон как свет в зале, не спорит с текстом', density: 0.22, size: 4.5, soft: 1, alpha: 0.6, line: 0,
    S: S3(st_({ cam: [0, 7.5, 22], look: [0, 3.2, -4], fadeT: 0.5 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.5, fogN: 40, fogF: 90 }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], rot: 1.1, dim: 0.9, fadeT: 0.5 })),
    M: S3(st_({ cam: [0, 7, 17], look: [0, 1.8, -5], amp: 1.15, fadeT: 0.5 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.5, fogN: 46, fogF: 100 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], rot: 1.1, dim: 0.85, fadeT: 0.5 })) },
  { name: 'Цвет рубрики', note: 'частицы окрашиваются в цвет рубрики, которую листаешь', tint: 1, pal: 'mono',
    S: S3(st_({ cam: [0, 6.5, 24], look: [0, 4.4, -4], fadeT: 0.75 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.4, fogN: 40, fogF: 90 }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], rot: 1.1, dim: 0.6, fogN: 16, fogF: 44, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5], amp: 1.15, fadeT: 0.85 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.4, fogN: 46, fogF: 100 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], rot: 1.1, dim: 0.55, fogN: 16, fogF: 46, fadeT: 0.85 })) },
  { name: 'Сетка', note: 'ровная редакционная сетка точек, по ней катятся мягкие волны', grid: 1, line: 0.35, size: 1.15,
    S: S3(st_({ cam: [0, 9, 21], look: [0, 2.4, -4], amp: 0.55, fadeT: 0.7 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], amp: 0.45, dim: 0.3, fogN: 40, fogF: 90 }), st_({ cam: [0, 4, 24], look: [0, 5, -6], amp: 0.6, dim: 0.7, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 8, 17], look: [0, 1.6, -5], amp: 0.55, fadeT: 0.8 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], amp: 0.45, dim: 0.3, fogN: 46, fogF: 100 }), st_({ cam: [0, 4, 29], look: [0, 7.5, -6], amp: 0.6, dim: 0.65, fadeT: 0.85 })) },
  { name: 'Рассвет', note: 'тёплая подсветка снизу; по скроллу день гаснет в ночь', pal: 'dawn', lineCol: [1.0, 0.95, 0.75],
    S: S3(st_({ cam: [0, 4.5, 24], look: [0, 5.2, -4], amp: 1.1, fadeT: 0.85 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.22, fogN: 40, fogF: 90 }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], rot: 1.1, dim: 0.45, fogN: 16, fogF: 44, fadeT: 0.85 })),
    M: S3(st_({ cam: [0, 4.5, 20], look: [0, 4.4, -5], amp: 1.15, fadeT: 0.9 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 0.55, dim: 0.22, fogN: 46, fogF: 100 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], rot: 1.1, dim: 0.42, fogN: 16, fogF: 46, fadeT: 0.9 })) },
  { name: 'Огни героев', note: 'поле редкое, главное — 35 огней; наведёшь на карточку — разгорается огонь этого героя', density: 0.3, heroes: 1.8, heroDim: 0.75, line: 0.3,
    S: S3(st_({ cam: [0, 9, 21], look: [0, 2.6, -4], amp: 0.8, fadeT: 0.7 }), st_({ cam: [0, 24, 0.6], look: [0, 0, 0], amp: 0.6 }), st_({ cam: [0, 4, 24], look: [0, 5, -6], amp: 0.8, dim: 0.8, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 8, 17], look: [0, 1.6, -5], amp: 0.8 }), st_({ cam: [0, 30, 0.6], look: [0, 0, 0], amp: 0.6 }), st_({ cam: [0, 4, 29], look: [0, 7.5, -6], amp: 0.8, dim: 0.75, fadeT: 0.85 })) },
  { name: 'Сияние', note: 'мягкие полосы света переливаются по полю, как северное сияние, в цвете рубрики', shim: 0.9, soft: 0.5, size: 1.5, line: 0.12, density: 0.6, tintK: 0.8, heroDim: 0.6,
    S: S3(st_({ cam: [0, 6.5, 24], look: [0, 4.4, -4], fadeT: 0.75 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0], rot: 0.3 }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], rot: 0.6, dim: 0.7, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5] }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0], rot: 0.3 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], rot: 0.6, dim: 0.65, fadeT: 0.85 })) },
  { name: 'Острова рубрик', note: 'пять холмов — пять рубрик; листаешь рубрику — её остров загорается, остальные гаснут', mode: 2, isl: 1, heroDim: 0.65, tintK: 0.45,
    S: S3(st_({ cam: [0, 9, 22], look: [0, 2.4, -3], amp: 1, fadeT: 0.75 }), st_({ cam: [0, 26, 3], look: [0, 0, 0], amp: 1 }), st_({ cam: [0, 4, 25], look: [0, 5, -6], amp: 1, dim: 0.75, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 8, 18], look: [0, 1.6, -5], amp: 1 }), st_({ cam: [0, 34, 3], look: [0, 0, 0], amp: 1 }), st_({ cam: [0, 4, 30], look: [0, 7.5, -6], amp: 1, dim: 0.7, fadeT: 0.85 })) },
  { name: 'Тишина', note: 'рельеф почти замер, движение едва заметно; только огни героев мерцают', flowK: 0.08, pulse: 0.5, line: 0.3, density: 0.55, heroDim: 0.45,
    S: S3(st_({ cam: [0, 6.5, 24], look: [0, 4.4, -4], amp: 0.9, fadeT: 0.75 }), st_({ cam: [0, 27, 0.6], look: [0, 0, 0] }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], dim: 0.6, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5], amp: 0.9 }), st_({ cam: [0, 33, 0.6], look: [0, 0, 0] }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], dim: 0.55, fadeT: 0.85 })) },
  { name: 'Пыль в луче', note: 'частицы не лежат рельефом, а медленно поднимаются, как пыль в луче проектора', mode: 3, density: 0.35, size: 1.3, soft: 0.4, heroDim: 0.55,
    S: S3(st_({ cam: [0, 3, 22], look: [0, 3.5, -4], fadeT: 0.55 }), st_({ cam: [0, 3, 20], look: [0, 4, -4], rot: 0.4 }), st_({ cam: [0, 2.5, 22], look: [0, 4, -4], rot: 0.8, dim: 0.7, fadeT: 0.6 })),
    M: S3(st_({ cam: [0, 3, 20], look: [0, 4, -4] }), st_({ cam: [0, 3, 20], look: [0, 4, -4], rot: 0.4 }), st_({ cam: [0, 2.5, 22], look: [0, 4, -4], rot: 0.8, dim: 0.65, fadeT: 0.6 })) },
  { name: 'Притяжение', note: 'наводишь на карточку — частицы фона стекаются к герою и обводят его карточку светящейся рамкой', gather: 1, density: 0.8, size: 1.25, line: 0.3, heroDim: 0.9, tintK: 0.4,
    S: S3(st_({ cam: [0, 6.5, 24], look: [0, 4.4, -4], amp: 0.9, fadeT: 0.75 }), st_({ cam: [0, 26, 0.6], look: [0, 0, 0], amp: 0.5 }), st_({ cam: [0, 2.6, 25], look: [0, 6.2, -6], dim: 0.65, fadeT: 0.8 })),
    M: S3(st_({ cam: [0, 6, 19], look: [0, 3.6, -5], amp: 0.9 }), st_({ cam: [0, 32, 0.6], look: [0, 0, 0], amp: 0.5 }), st_({ cam: [0, 3, 30], look: [0, 8.5, -6], dim: 0.6, fadeT: 0.85 })) },
];
// раздел героев у всех вариантов: поле видно (не гасим в ноль), медленно переливается и берёт цвет рубрики;
// на мышь не реагирует — реагируют карточки (см. mi в frame)
VARIANTS.forEach((v) => [v.S, v.M].forEach((S) => { const h = S[1]; S[1] = { ...h, dim: Math.max(h.dim, v.heroDim ?? 0.5), shim: h.shim || 0.75, tintK: v.tintK ?? 0.55 }; }));
// мобайл, первый экран: заголовок и подводка стоят внизу — рельеф показываем сверху, к низу он гаснет
// телефон, первый экран: камера как на кадре-заглушке bg-particles-m (горы с горизонтом), а объектив сдвинут (см. lensM в frame) —
// верхний квадрат экрана показывает этот кадр целиком, ниже, под текстом, поле продолжается и гаснет (fadeB)
VARIANTS.forEach((v) => { if (v.mode !== 3) v.M[0] = { ...v.M[0], cam: [0, 6, 19], look: [0, -3.3, -5], amp: 1.6, fadeT: 0, fadeL: 0 }; v.M[0] = { ...v.M[0], fadeB: 0.92 }; });
// финал страницы: текста в отводке больше нет, поэтому камера не опускается к горизонту (его гребень светился полосой
// над «Поделиться проектом») — внизу остаётся тот же вид сверху, что и под героями
VARIANTS.forEach((v) => [v.S, v.M].forEach((S) => { S[2] = { ...S[1] }; }));
const WAVE_STATE = 0; // курсор слегка лепит рельеф на первом экране

// Маска хребта «35»: пиксельный шрифт, размытый, чтобы получились склоны
function makeMask() {
  const { px, width, height } = textPixels('35');
  const cell = 40, pad = 60;
  const c = document.createElement('canvas');
  c.width = width * cell + pad * 2; c.height = height * cell + pad * 2;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.filter = 'blur(9px)';
  g.fillStyle = '#fff';
  px.forEach((p) => g.fillRect(pad + p.x * cell + 3, pad + p.y * cell + 3, cell - 6, cell - 6));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  return { tex, aspect: c.width / c.height };
}

const NOISE = /* glsl */`
// Simplex 3D — Ashima Arts / Stefan Gustavson (MIT)
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`;

const VERT = /* glsl */`
uniform float uTime, uFlow, uAmp, uEmboss, uReveal, uSize, uPR, uMouseS, uMode, uDensity, uHeroK;
uniform vec2 uEPos, uESize, uMouse, uFocusPos;
uniform float uFocusK, uGather, uFocusR, uFocusAsp;
uniform float uHistF; // доля шага с последнего сдвига истории
uniform vec3 uHist[16]; // путь центра кольца за последнюю секунду: x, z, радиус
uniform sampler2D uMask;
uniform vec4 uR[12];
uniform vec4 uHole; // блок текста на экране: центр и половина размера, в NDC
uniform float uHoleK, uHoleR;
uniform vec2 uRes;
attribute float aRand;
varying float vH, vLine, vDepth, vEmb, vRand, vIsl, vIslW, vTake, vRim, vWrap;
varying vec2 vP;
${NOISE}
// пять «островов» — пять рубрик (вариант «Острова рубрик»)
const vec2 ISL0 = vec2(-17.0, -5.0); const vec2 ISL1 = vec2(-7.0, 6.0); const vec2 ISL2 = vec2(3.0, -6.0); const vec2 ISL3 = vec2(13.0, 5.0); const vec2 ISL4 = vec2(20.0, -6.0);
vec2 isl(int i){ return i == 0 ? ISL0 : i == 1 ? ISL1 : i == 2 ? ISL2 : i == 3 ? ISL3 : ISL4; }

float terrain(vec2 p){
  float t = uFlow;
  float h = 0.0, a = 1.0, f = 0.085;
  for (int i = 0; i < 4; i++) { h += a * snoise(vec3(p * f, t * 0.06 + float(i) * 3.1)); a *= 0.5; f *= 2.05; }
  float ridge = 1.0 - abs(snoise(vec3(p * 0.05 + 7.0, t * 0.04)));
  float land = h * 1.6 + ridge * ridge * 1.4;
  // «Ритм»: гряды бегут к зрителю, высота — огибающая из шума
  float beat = sin(p.y * 0.85 - t * 1.4 + h * 1.2) * (1.1 + 0.9 * snoise(vec3(p * 0.04, t * 0.05)));
  if (uMode < 0.5) return land;
  if (uMode < 1.5) return beat;
  // острова: пять холмов-рубрик на тихой равнине
  float isles = 0.0;
  for (int i = 0; i < 5; i++) { vec2 d = p - isl(i); isles += exp(-dot(d, d) / 26.0) * (2.6 + 0.5 * h); }
  return isles + land * 0.22 - 0.8;
}

void main(){
  vec3 pos = position;
  vec2 p = pos.xz;
  float h = terrain(p) * uAmp;

  // хребет «35»
  vec2 uv = (p - uEPos) / uESize + 0.5;
  float m = 0.0;
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) m = texture2D(uMask, vec2(uv.x, 1.0 - uv.y)).r;
  float emb = m * uEmboss;
  // вокруг «35» рельеф выравнивается в низину, чтобы хребет читался
  vec2 q = abs(uv - 0.5) * 2.0;
  float box = 1.0 - smoothstep(0.75, 1.25, max(q.x, q.y));
  h = mix(h, h * 0.3 - 0.5, box * uEmboss);
  emb = 0.0; // хребет отключён: «35» теперь стоит над рельефом отдельным облаком частиц

  // курсор «лепит» землю
  float d2 = dot(p - uMouse, p - uMouse);
  h += uMouseS * 2.2 * exp(-d2 * 0.09);

  // всплески
  for (int i = 0; i < 12; i++) {
    vec4 r = uR[i];
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 6.0) continue;
    float d = length(p - r.xy);
    float fr = d - age * 4.5;
    h += r.w * exp(-age * 0.7) * exp(-fr * fr * 0.35) * cos(fr * 1.6);
  }

  h *= uReveal;
  pos.y = h;
  // «Пыль»: частицы не лежат на рельефе, а медленно поднимаются, как пыль в луче проектора
  if (uMode > 2.5 && uHeroK < 0.5) {
    pos.y = fract(aRand * 13.7 + uTime * 0.01 * (0.4 + aRand)) * 9.0 - 1.5 + sin(uTime * 0.3 + aRand * 20.0) * 0.25;
    h = pos.y * 0.6 - 1.0;
  }
  vP = p; vTake = 0.0; vRim = 0.0;
  // «Притяжение»: при наведении на карточку частицы стягиваются к ней и встают кольцом вокруг
  if (uGather > 0.0 && uHeroK < 0.5) {
    // каждая частица идёт за центром кольца со своим запаздыванием (до ~0,9 с):
    // берёт, где центр был lag секунд назад — поэтому поток тянется за курсором и не прыгает
    float lag = fract(aRand * 3.71);
    // возраст записей: H0 — сейчас, H1 — uHistF шага назад, Hn — (n-1+uHistF) шагов назад
    float age = lag * 13.0;
    vec3 hc;
    if (age < uHistF) hc = mix(uHist[0], uHist[1], age / max(uHistF, 0.001));
    else {
      float hh = 1.0 + age - uHistF;
      int i0 = int(floor(hh));
      vec3 ha = uHist[1], hb = uHist[2];
      for (int k = 1; k < 15; k++) { if (k == i0) { ha = uHist[k]; hb = uHist[k + 1]; } }
      hc = mix(ha, hb, fract(hh));
    }
    vec2 c = hc.xy; float R = hc.z;
    float gk = uGather * smoothstep(lag * 0.55, lag * 0.55 + 0.45, uFocusK);
    vec2 dd = p - c;
    // частицы обтекают карточку по контуру — квадрат со скруглёнными углами (суперэллипс), а не круг
    float ang = atan(dd.y + 0.001, dd.x) + uTime * 0.06 * (aRand - 0.5);
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 hs = vec2(R, R * uFocusAsp);
    float se = pow(pow(abs(dir.x) / hs.x, 8.0) + pow(abs(dir.y) / hs.y, 8.0), -0.125);
    // тонкая рамка: чуть снаружи края карточки, разброс маленький, лёгкое дыхание
    float off = 0.12 + 0.55 * pow(fract(aRand * 7.31), 2.5) + sin(uTime * 1.2 + aRand * 40.0) * 0.06;
    vec2 tgt = c + dir * (se + off);
    float dl = length(dd);
    // в рамку уходит примерно половина видимых частиц — остальные растворяются (см. фрагментный шейдер)
    float take = gk * (1.0 - smoothstep(0.42, 0.5, fract(aRand * 5.13)));
    vRim = take * (1.0 - smoothstep(0.12, 0.5, off)); // ближние к краю — ярче всех
    pos.xz = mix(p, tgt, take);
    // пока центр в пути, отстающие частицы чуть приподняты — читается как полёт
    float travel = length(c - uHist[0].xy);
    pos.y = mix(pos.y, 0.6 + min(travel * 0.12, 1.2), take); // 0.6 — та же высота, что у плоскости проекции карточки
    vTake = take;
    vP = pos.xz;
  }
  vIsl = 0.0; vIslW = 0.0;
  for (int i = 0; i < 5; i++) { vec2 d = p - isl(i); float w = exp(-dot(d, d) / 30.0); if (w > vIslW) { vIslW = w; vIsl = float(i); } }

  if (uHeroK > 0.5) pos.y += 0.35; // огни героев чуть над рельефом
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  vDepth = -mv.z;
  vH = h; vEmb = emb; vRand = aRand;
  // «расступаются вокруг текста»: частицы выталкиваются из прямоугольника текста
  // к ближайшему краю и ложатся плотным светящимся контуром вокруг него
  vWrap = 0.0;
  if (uHoleK > 0.001 && gl_Position.w > 0.0) {
    vec2 asp = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 ndc = gl_Position.xy / gl_Position.w;
    vec2 q = (ndc - uHole.xy) * asp;
    vec2 hs = uHole.zw * asp;
    vec2 d = abs(q) - hs;
    float wob = 0.02 * sin(uTime * 0.9 + aRand * 40.0) + 0.012 * sin(q.y * 9.0 + uTime * 0.6);
    // уводим частицы только вбок — к левому или правому краю текста, вверх/вниз не копим:
    // поле «стекает» по бокам блока, над и под текстом остаётся обычный рельеф
    float sdx = d.x - wob;                                   // расстояние до бокового края (минус — внутри)
    float wv = 1.0 - smoothstep(0.08, 0.45, d.y);             // по высоте: в пределах блока — 1, выше/ниже плавно гаснет
    float M = uHoleR;
    if (sdx < M && wv > 0.0) {
      float target = M * (0.15 + 0.85 * exp((sdx - M) / 0.5));
      q.x += sign(q.x) * (target - sdx) * uHoleK * wv;
      ndc = q / asp + uHole.xy;
      gl_Position.xy = ndc * gl_Position.w;
      vWrap = uHoleK * wv * (1.0 - smoothstep(0.0, M * 1.6, abs(target - M * 0.6)));
    }
  }
  if (uHeroK < 0.5 && aRand > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float lineD = abs(fract(h * 1.15) - 0.5);
  vLine = uMode > 2.5 ? 0.0 : smoothstep(0.43, 0.5, lineD);
  gl_PointSize = uSize * uPR * (1.0 + vLine * 0.9 + emb * 0.5) * (30.0 / vDepth);
  gl_PointSize *= 1.0 + vTake * 0.9 + vRim * 0.8 + vWrap * 0.25;
  if (uHeroK > 0.5) { float fd = length(p - uFocusPos); gl_PointSize = 2.1 * uPR * (5.5 + 1.8 * sin(uTime * 2.0 + aRand * 30.0) + 6.0 * uFocusK * exp(-fd * fd * 0.4)) * (30.0 / vDepth); }
}
`;

const FRAG = /* glsl */`
uniform float uFogNear, uFogFar, uDim, uContour, uLineK, uSoft, uAlpha, uFadeT, uFadeL, uFadeB, uHeroK, uHeroA, uTime;
uniform float uShim, uTintK, uPulseT, uPulseK, uFocusK, uFocusT, uRubric, uMode, uIslK, uGather;
uniform vec3 uC0, uC1, uC2, uC3, uLineCol, uTint;
uniform vec2 uRes, uFocusPos;
varying float vH, vLine, vDepth, vEmb, vRand, vIsl, vIslW, vTake, vRim, vWrap;
varying vec2 vP;

vec3 ramp(float t){
  t = clamp(t, 0.0, 1.0);
  if (t < 0.4) return mix(uC0, uC1, t / 0.4);
  if (t < 0.75) return mix(uC1, uC2, (t - 0.4) / 0.35);
  return mix(uC2, uC3, (t - 0.75) / 0.25);
}

void main(){
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float soft = mix(smoothstep(0.5, 0.15, r), pow(1.0 - r * 2.0, 2.2), uSoft);

  vec3 col = ramp((vH + 2.2) / 6.0);
  col = mix(col, uLineCol, vLine * uLineK);
  if (vRand > 0.997) col = vec3(1.0, 0.95, 0.4);

  // переливание: медленные полосы света бегут по полю (без реакции на мышь)
  float sh = 0.5 + 0.5 * sin(vP.x * 0.16 + vP.y * 0.11 - uTime * 0.45) * sin(vP.x * 0.06 - vP.y * 0.08 - uTime * 0.21);
  col *= 1.0 + uShim * (sh - 0.35) * 1.4;
  // цвет рубрики, которую сейчас листают
  col = mix(col, uTint * (0.45 + 1.1 * sh) + vLine * 0.25, uTintK);
  // смена рубрики: от центра расходится кольцо её цвета
  float age = uTime - uPulseT;
  float ring = length(vP) - age * 10.0;
  float pg = uPulseK * exp(-ring * ring * 0.18) * exp(-age * 0.55) * step(0.0, age);
  col += uTint * pg * 1.6;
  // наведение на карточку героя: вокруг его огня поле светлеет
  float fd = length(vP - uFocusPos);
  float fg = uFocusK * exp(-fd * fd * 0.012);
  float fage = uTime - uFocusT;
  float fr = fd - fage * 9.0;
  float fring = uFocusK * exp(-fr * fr * 0.25) * exp(-fage * 1.1) * step(0.0, fage);
  fg = max(fg, fring) * (1.0 - uGather); // в «Притяжении» вместо пятна света — рамка из частиц
  col = mix(col, vec3(1.0, 0.92, 0.35), fg * 0.7);
  // острова рубрик: активная рубрика ярче, остальные приглушены
  float act = uRubric < 0.0 ? 1.0 : (1.0 - step(0.5, abs(vIsl - uRubric)));
  col *= mix(1.0, mix(0.35, 1.7, act), uIslK * smoothstep(0.08, 0.5, vIslW));

  float fog = smoothstep(uFogNear, uFogFar, vDepth);
  float a = soft * (0.85 + vLine * 0.15) * (1.0 - fog) * uAlpha * (1.0 + pg * 0.8 + fg * 2.5);
  a = mix(a, max(a, 0.55 * soft * (1.0 - fog)), fg); // в зоне подсветки поле проступает даже сквозь затемнение
  a *= mix(1.0, vLine, uContour);
  // зона текста: частицы гаснут к верху экрана и/или к левому краю
  vec2 sv = gl_FragCoord.xy / uRes;
  a *= 1.0 - uFadeT * smoothstep(0.42, 0.78, sv.y);
  a *= 1.0 - uFadeL * (1.0 - smoothstep(0.3, 0.62, sv.x));
  a *= 1.0 - uFadeB * (1.0 - smoothstep(0.42, 0.7, sv.y));
  // рамка вокруг героя: жёлтая, у самого края — почти белая, светит в полную силу (не приглушается затемнением)
  // точки складываются (additive), поэтому каждой даём умеренную яркость — вместе они дают сочный жёлтый, а не белое пятно
  col = mix(col, mix(vec3(1.0, 0.8, 0.12), vec3(1.0, 0.9, 0.45), vRim), vTake);
  a = mix(a, soft * (0.45 + 0.35 * vRim), vTake);
  // пока рамка собрана, весь остальной рельеф гаснет — частицы не дублируются, а «переходят» в рамку
  a *= 1.0 - uGather * uFocusK * (1.0 - vTake) * 0.88;
  if (uHeroK > 0.5) { col = mix(vec3(1.0, 0.92, 0.18), vec3(1.0), fg); a = soft * (1.0 - fog) * uHeroA * (1.0 + fg * 2.0); }
  col = mix(col, col + vec3(0.1, 0.08, 0.22), vWrap);
  gl_FragColor = vec4(col * (1.05 + vLine * 0.4), a * mix(uDim, 1.0, max(max(fg, vTake), vWrap * 0.7)) * (1.0 - vWrap * 0.25));
}
`;

export function createWave({ canvas, reduce = false }) {
  // powerPreference 'default': на ноутбуках с двумя видеокартами и на Android не будим мощный GPU ради фона
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default', failIfMajorPerformanceCaveat: true });
  // качество: стартуем с разумного, дальше «губернатор» в frame() понижает, если кадры не успевают
  const Q = { lvl: 0, acc: 0, n: 0, min: 1, densK: 1, slow: false, lastStatic: 0 };
  // ?capture=N — служебный режим: рендер в N-кратном разрешении без снижения качества (снимаем кадр для статичного фона)
  const CAP = +new URL(location.href).searchParams.get('capture') || 0;
  const PR = CAP ? [CAP, CAP, CAP, CAP, CAP] : [Math.min(devicePixelRatio, innerWidth < 820 ? 1.25 : 1.5), 1, 0.75, 0.75, 0.6];
  // ?weak — показать, как фон выглядит на слабом телефоне: сразу самый низкий уровень «губернатора»
  // (меньше пикселей, половина частиц, ~12 кадров в секунду) — то, к чему он сам придёт на медленном устройстве
  if (new URL(location.href).searchParams.has('weak') && !CAP) { Q.lvl = PR.length - 1; Q.densK = 0.5; Q.slow = true; document.documentElement.dataset.glq = Q.lvl; }
  renderer.setPixelRatio(PR[Q.lvl]);
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; document.body.classList.add('no-gl'); }, false);
  canvas.addEventListener('webglcontextrestored', () => { lost = false; document.body.classList.remove('no-gl'); }, false);
  renderer.setClearColor(BG, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 140);
  camera.position.set(0, 10, 19);

  const mobile0 = innerWidth < 820;
  const W = 56, D = 34;
  const NX = mobile0 ? 220 : 380, NZ = mobile0 ? 134 : 230;
  const count = NX * NZ;
  const posArr = new Float32Array(count * 3);
  const randArr = new Float32Array(count);
  const jit = new Float32Array(count * 2);
  for (let iz = 0, i = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++, i++) {
    jit[i * 2] = (Math.random() - 0.5) * (W / NX) * 0.8; jit[i * 2 + 1] = (Math.random() - 0.5) * (D / NZ) * 0.8;
    randArr[i] = Math.random();
  }
  // сетка: в варианте «Сетка» точки стоят ровно и реже (каждая 3-я), иначе — с дрожанием
  function layout(grid) {
    for (let iz = 0, i = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++, i++) {
      const g = grid ? 0 : 1;
      posArr[i * 3] = (grid && (ix % 3 || iz % 3)) ? 1e4 : (ix / (NX - 1) - 0.5) * W + jit[i * 2] * g; // лишние точки сетки — далеко за кадром
      posArr[i * 3 + 1] = 0;
      posArr[i * 3 + 2] = (iz / (NZ - 1) - 0.5) * D + jit[i * 2 + 1] * g;
    }
  }
  layout(false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(randArr, 1));

  const hole = { k: 0, el: null };
  const mask = makeMask();
  const EW = 13;
  const uR = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0));
  const uniforms = {
    uTime: { value: 0 }, uFlow: { value: 0 }, uAmp: { value: 1 }, uEmboss: { value: 1 }, uReveal: { value: 0 },
    uSize: { value: 2.1 }, uPR: { value: renderer.getPixelRatio() },
    uEPos: { value: new THREE.Vector2(7.5, -3.5) }, uESize: { value: new THREE.Vector2(EW, EW / mask.aspect) },
    uMask: { value: mask.tex }, uMouse: { value: new THREE.Vector2(999, 999) }, uMouseS: { value: 0 },
    uR: { value: uR },
    uFogNear: { value: 18 }, uFogFar: { value: 46 }, uDim: { value: 1 },
    uMode: { value: 0 }, uDensity: { value: 1 }, uHeroK: { value: 0 }, uHeroA: { value: 0 },
    uContour: { value: 0 }, uLineK: { value: 0.55 }, uSoft: { value: 0 }, uAlpha: { value: 1 }, uFadeT: { value: 0 }, uFadeL: { value: 0 }, uFadeB: { value: 0 },
    uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() },
    uLineCol: { value: new THREE.Color(0.95, 0.9, 0) }, uRes: { value: new THREE.Vector2(1, 1) },
    uShim: { value: 0 }, uTintK: { value: 0 }, uPulseT: { value: -99 }, uPulseK: { value: 1 }, uFocusK: { value: 0 }, uFocusT: { value: -99 }, uGather: { value: 0 }, uFocusR: { value: 3 }, uFocusAsp: { value: 1 }, uHistF: { value: 0 }, uHist: { value: Array.from({ length: 16 }, () => new THREE.Vector3(999, 999, 3)) }, uRubric: { value: -1 }, uIslK: { value: 0 },
    uTint: { value: new THREE.Color('#6a3df0') }, uFocusPos: { value: new THREE.Vector2(999, 999) },
    uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uHoleK: { value: 0 }, uHoleR: { value: 0.16 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  // 35 огней = 35 героев: та же поверхность, крупные жёлтые мерцающие точки
  const hPos = new Float32Array(35 * 3), hRand = new Float32Array(35);
  for (let i = 0; i < 35; i++) {
    hPos[i * 3] = (Math.random() - 0.5) * W * 0.62; hPos[i * 3 + 2] = (Math.random() - 0.5) * D * 0.7; hRand[i] = Math.random();
  }
  const hGeo = new THREE.BufferGeometry();
  hGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
  hGeo.setAttribute('aRand', new THREE.BufferAttribute(hRand, 1));
  const hMat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uHeroK: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending });
  const heroes = new THREE.Points(hGeo, hMat);
  heroes.frustumCulled = false;
  scene.add(heroes);

  // ---------- «35» из пыли: стоит вертикально над рельефом, осыпается и собирается ----------
  const { px: gpx, width: GW, height: GH } = textPixels('35');
  const GC = 0.9; // размер «пикселя» шрифта в мире
  const PER = mobile0 ? 90 : 170;
  const dn = gpx.length * PER;
  const dGlyph = new Float32Array(dn * 3), dGround = new Float32Array(dn * 3), dRand = new Float32Array(dn);
  let di = 0;
  for (const g of gpx) for (let k = 0; k < PER; k++, di++) {
    dGlyph[di * 3] = (g.x + Math.random() - GW / 2) * GC;
    dGlyph[di * 3 + 1] = (GH - g.y - Math.random()) * GC;
    dGlyph[di * 3 + 2] = (Math.random() - 0.5) * GC * 0.9;
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 9;
    dGround[di * 3] = Math.cos(a) * r * 1.4;
    dGround[di * 3 + 1] = -0.3;
    dGround[di * 3 + 2] = Math.sin(a) * r * 0.7;
    dRand[di] = Math.random();
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dGlyph, 3));
  dGeo.setAttribute('aGround', new THREE.BufferAttribute(dGround, 3));
  dGeo.setAttribute('aRand', new THREE.BufferAttribute(dRand, 1));
  const dUniforms = {
    uTime: uniforms.uTime, uPR: uniforms.uPR, uFogNear: uniforms.uFogNear, uFogFar: uniforms.uFogFar, uDim: uniforms.uDim,
    uHole: uniforms.uHole, uHoleK: uniforms.uHoleK, uHoleR: uniforms.uHoleR, uRes: uniforms.uRes,
    uForm: { value: 0 }, uPos: { value: new THREE.Vector3(7.5, 0, -3.5) }, uMouse3: { value: new THREE.Vector3(999, 999, 999) },
  };
  const dMat = new THREE.ShaderMaterial({
    uniforms: dUniforms, transparent: true, depthWrite: false, blending: LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uForm, uPR, uHoleK, uHoleR;
      uniform vec3 uPos, uMouse3;
      uniform vec4 uHole; uniform vec2 uRes;
      attribute vec3 aGround; attribute float aRand;
      varying float vDepth, vRand, vF;
      void main(){
        float f = smoothstep(aRand * 0.45, aRand * 0.45 + 0.55, uForm);
        vec3 g = position;
        g += 0.06 * vec3(sin(uTime * 1.7 + aRand * 40.0), cos(uTime * 1.3 + aRand * 25.0), sin(uTime + aRand * 60.0));
        vec3 p = mix(aGround, g, f);
        p.y += sin(f * 3.14159) * (1.5 + aRand * 3.0); // дуга при взлёте/осыпании
        p += uPos;
        // курсор раздувает пыль
        vec3 d = p - uMouse3; float dl = length(d);
        p += normalize(d + 1e-4) * 1.2 * exp(-dl * dl * 0.35) * f;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        // те же правила, что у основного поля: пыль тоже уходит вбок от блока текста
        if (uHoleK > 0.001 && gl_Position.w > 0.0) {
          vec2 asp = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
          vec2 q = (gl_Position.xy / gl_Position.w - uHole.xy) * asp;
          vec2 dd = abs(q) - uHole.zw * asp;
          float sdx = dd.x - 0.02 * sin(uTime * 0.9 + aRand * 40.0);
          float wv = 1.0 - smoothstep(0.08, 0.45, dd.y);
          if (sdx < uHoleR && wv > 0.0) {
            float target = uHoleR * (0.15 + 0.85 * exp((sdx - uHoleR) / 0.5));
            q.x += sign(q.x) * (target - sdx) * uHoleK * wv;
            gl_Position.xy = (q / asp + uHole.xy) * gl_Position.w;
          }
        }
        vDepth = -mv.z; vRand = aRand; vF = f;
        gl_PointSize = (2.4 + aRand * 1.6) * uPR * (30.0 / vDepth);
      }`,
    fragmentShader: /* glsl */`
      uniform float uFogNear, uFogFar, uDim;
      varying float vDepth, vRand, vF;
      void main(){
        float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard;
        vec3 col = mix(vec3(0.62, 0.5, 1.0), vec3(0.93, 0.9, 1.0), vRand);
        if (vRand > 0.94) col = vec3(1.0, 0.92, 0.2);
        float fog = smoothstep(uFogNear, uFogFar, vDepth);
        gl_FragColor = vec4(col, smoothstep(0.5, 0.1, r) * (0.35 + 0.65 * vF) * (1.0 - fog) * uDim);
      }`,
  });
  const dust = new THREE.Points(dGeo, dMat);
  dust.frustumCulled = false;
  scene.add(dust);

  let V = VARIANTS[0];
  const focus = { k: 0, el: null, snap: false, cx: undefined, cz: 0, cr: 3, tx: 0, tz: 0, tr: 3, ht: 0 };
  const fNdc = new THREE.Vector2(), fHit = new THREE.Vector3(), fRay = new THREE.Raycaster(), fPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6); // на высоте рамки — иначе рамка съезжает из-за наклона камеры
  const tintCur = new THREE.Color(), tintT = new THREE.Color(), palT = [0, 1, 2, 3].map(() => new THREE.Color());
  const st = { p: 0, pT: 0, mouse: new THREE.Vector2(9, 9), hit: new THREE.Vector3(), hasHit: false, energy: 0, energyT: 0, mobile: mobile0, intro: 0, flow: 0 };
  let rIdx = 0;
  const clock = new THREE.Clock();

  function ripple(x, z, s = 1) {
    uR[rIdx].set(x, z, clock.elapsedTime, s);
    rIdx = (rIdx + 1) % uR.length;
  }

  let lastW = 0, lastH = 0;
  function resize() {
    // iOS/Android: при прокрутке прячется адресная строка и высота окна дёргается — канвас не пересоздаём
    if (lastW === innerWidth && Math.abs(lastH - innerHeight) < 160 && lastW) return;
    lastW = innerWidth; lastH = innerHeight;
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    st.mobile = innerWidth < 820;
    uniforms.uPR.value = renderer.getPixelRatio();
    renderer.getDrawingBufferSize(uniforms.uRes.value);
  }
  resize();
  addEventListener('resize', resize);

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5);
  const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  addEventListener('pointermove', (e) => st.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  document.addEventListener('pointerleave', () => st.mouse.set(9, 9));
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('a,button,.card,.toolbar,.filters,dialog,input,label')) return;
    if (!reduce && st.hasHit && st.p < 0.35) ripple(st.hit.x, st.hit.z, 1.6); // всплеск от клика — только на первом экране
  });

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), look = new THREE.Vector3(0, 1, -3);
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  const mouseTarget = new THREE.Vector2();
  const sample = (S, k, a, b, t) => lerp(S[a][k], S[b][k], t);
  let last = 0;

  function frame() {
    if (st.paused || lost) { clock.getDelta(); last = clock.elapsedTime; requestAnimationFrame(frame); return; }
    const t = clock.getElapsedTime();
    // потолок частоты: телефон — 30 кадров (фон медленный, разницы не видно, а батарея и нагрев вдвое меньше),
    // компьютер — 60 (экраны 120/144 Гц не удваивают нагрузку)
    if (t - last < (st.mobile ? 1 / 34 : 1 / 70)) { requestAnimationFrame(frame); return; }
    const rawDt = t - last;
    // самый слабый уровень: статичный фон, перерисовка ~12 раз в секунду
    if (Q.slow && t - Q.lastStatic < 0.083) { requestAnimationFrame(frame); return; }
    Q.lastStatic = t;
    const dt = Math.min(0.05, rawDt); last = t;
    // губернатор качества: средний кадр за ~1,5 с дольше 26 мс — снижаем разрешение, потом плотность, потом частоту
    if (!CAP && st.intro >= 1 && !Q.slow && rawDt < 0.5) {
      Q.acc += rawDt; Q.n++; Q.min = Math.min(Q.min, rawDt);
      if (Q.n >= (st.mobile ? 45 : 90)) {
        // ровные 33 мс — это не тормоза, а режим энергосбережения или наш же потолок 30 кадров:
        // снижаем качество, только если кадры неровные (средний заметно дольше лучшего) или совсем медленные
        const avg = Q.acc / Q.n, cap = st.mobile ? 1 / 34 : 1 / 70;
        if (((avg > Math.max(0.026, cap * 1.2) && avg > Q.min * 1.3) || avg > 0.05) && Q.lvl < PR.length - 1) {
          Q.lvl++;
          renderer.setPixelRatio(PR[Q.lvl]); uniforms.uPR.value = renderer.getPixelRatio(); renderer.getDrawingBufferSize(uniforms.uRes.value);
          if (Q.lvl >= 3) { Q.densK = 0.5; uniforms.uDensity.value = (V.density ?? 1) * Q.densK; }
          if (Q.lvl === PR.length - 1) Q.slow = true;
          document.documentElement.dataset.glq = Q.lvl;
        }
        Q.acc = 0; Q.n = 0; Q.min = 1;
      }
    }
    st.p = lerp(st.p, st.pT, 0.06);
    st.energy = lerp(st.energy, st.energyT, 0.05);
    st.energyT *= 0.93;
    st.intro = Math.min(1, st.intro + dt * 0.45);
    st.flow += reduce ? 0 : dt * (V.flowK ?? 0.55) * (1 + st.energy * 3); // спокойнее: базовая скорость и отклик на скролл вдвое ниже

    const S = st.mobile ? V.M : V.S;
    const a = Math.min(S.length - 2, Math.floor(st.p)), b = Math.min(S.length - 1, a + 1);
    const k = smooth(clamp(st.p - a));
    const mx = Math.abs(st.mouse.x) > 2 ? 0 : st.mouse.x, my = Math.abs(st.mouse.y) > 2 ? 0 : st.mouse.y;

    camPos.lerpVectors(vA.fromArray(S[a].cam), vB.fromArray(S[b].cam), k);
    camLook.lerpVectors(vA.fromArray(S[a].look), vB.fromArray(S[b].look), k);
    const mi = 1 - smooth(clamp(st.p * 1.8)); // мышь влияет только на первом экране
    camPos.x += mx * 0.9 * mi; camPos.y += my * 0.4 * mi;
    camera.position.lerp(camPos, 0.1);
    look.lerp(camLook, 0.1);
    camera.lookAt(look);
    // сдвиг объектива на телефоне: в первом экране кадр строится по верхнему квадрату W×W (угол 38° на ширину экрана),
    // ось камеры — по центру этого квадрата; при скролле плавно возвращаемся к обычной проекции
    {
      const W = innerWidth, H = innerHeight, t = st.mobile && H > W ? 1 - smooth(clamp(st.p * 1.4)) : 0;
      if (t > 0.001) {
        const s2 = t * (H - W), Hv = H + s2, tg = Math.tan(19 * Math.PI / 180);
        const f = (H / 2 + (W / 2 - H / 2) * t) / tg;
        camera.fov = 2 * Math.atan(Hv / 2 / f) * 180 / Math.PI; camera.aspect = W / Hv;
        camera.setViewOffset(W, Hv, 0, s2, W, H); st.lens = true;
      } else if (st.lens) { camera.clearViewOffset(); camera.fov = 38; camera.aspect = W / H; camera.updateProjectionMatrix(); st.lens = false; }
    }

    const rot = sample(S, 'rot', a, b, k);
    points.rotation.y = rot; dust.rotation.y = rot; heroes.rotation.y = rot;
    // прорезь под текст: читаем положение блока в каждом кадре, чтобы она ехала вместе с текстом без рывков.
    // Сила не переключается: блок вне экрана просто ни на что не влияет (зона действия — только рядом с ним)
    if (hole.el) {
      // на телефоне у текста почти нет полей — точки уводим за край экрана, на десктопе — в узкую полосу у блока
      uniforms.uHoleR.value = innerWidth < 821 ? 0.3 : 0.16;
      const r = hole.el.getBoundingClientRect(), W = innerWidth, H = innerHeight, pad = W < 821 ? 14 : 28;
      const w = r.width + pad * 2, hh = r.height + pad * 2;
      uniforms.uHole.value.set((r.left - pad + w / 2) / W * 2 - 1, 1 - (r.top - pad + hh / 2) / H * 2, w / W, hh / H);
      // сила растёт по мере того, как текст въезжает в экран: пока он у нижнего края — 0 (никакого «конуса» в hero),
      // к середине экрана — 1; так же плавно гаснет, когда текст уезжает вверх
      const kIn = smooth(clamp((H - r.top) / (H * 0.45))), kOut = smooth(clamp(r.bottom / (H * 0.45)));
      hole.k = kIn * kOut;
    }
    uniforms.uHoleK.value += (hole.k - uniforms.uHoleK.value) * (reduce ? 1 : 0.06);
    uniforms.uFadeT.value = sample(S, 'fadeT', a, b, k);
    uniforms.uFadeL.value = sample(S, 'fadeL', a, b, k);
    uniforms.uFadeB.value = sample(S, 'fadeB', a, b, k);
    // палитра плавно перетекает к цели (смена варианта, цвет рубрики)
    const pk = Math.min(1, dt * 3);
    ['uC0', 'uC1', 'uC2', 'uC3'].forEach((n, i) => uniforms[n].value.lerp(palT[i], pk));
    tintCur.lerp(tintT, pk);
    if (V.tint) {
      uniforms.uC1.value.copy(tintCur).multiplyScalar(0.45); uniforms.uC2.value.copy(tintCur); uniforms.uC3.value.copy(tintCur).lerp(new THREE.Color(1, 1, 1), 0.55);
      uniforms.uLineCol.value.copy(tintCur).lerp(new THREE.Color(1, 1, 1), 0.3);
    }
    uniforms.uDim.value = sample(S, 'dim', a, b, k);
    uniforms.uFogNear.value = sample(S, 'fogN', a, b, k);
    uniforms.uFogFar.value = sample(S, 'fogF', a, b, k);
    uniforms.uTime.value = reduce ? 0 : t; // «уменьшить движение» в системе: огни не мерцают, рельеф стоит
    uniforms.uFlow.value = st.flow;
    uniforms.uAmp.value = sample(S, 'amp', a, b, k) + st.energy * 0.3;
    uniforms.uEmboss.value = sample(S, 'emboss', a, b, k) * smooth(clamp(st.intro * 1.4 - 0.4));
    uniforms.uEPos.value.set(sample(S, 'eX', a, b, k), sample(S, 'eZ', a, b, k));
    uniforms.uReveal.value = smooth(st.intro);
    dUniforms.uForm.value = uniforms.uEmboss.value;
    dUniforms.uPos.value.set(uniforms.uEPos.value.x, -0.2, uniforms.uEPos.value.y);
    if (Math.abs(st.mouse.x) <= 1) {
      ray.setFromCamera(st.mouse, camera);
      zPlane.constant = -uniforms.uEPos.value.y;
      if (!ray.ray.intersectPlane(zPlane, dUniforms.uMouse3.value)) dUniforms.uMouse3.value.set(999, 999, 999);
    }

    st.hasHit = false;
    if (Math.abs(st.mouse.x) <= 1) {
      ray.setFromCamera(st.mouse, camera);
      if (ray.ray.intersectPlane(plane, st.hit) && Math.abs(st.hit.x) < W / 2 && Math.abs(st.hit.z) < D / 2) st.hasHit = true;
    }
    if (st.hasHit) uniforms.uMouse.value.lerp(mouseTarget.set(st.hit.x, st.hit.z), 0.15);
    const sculpt = 1 - clamp(Math.abs(st.p - WAVE_STATE) * 1.5);
    uniforms.uMouseS.value = lerp(uniforms.uMouseS.value, st.hasHit ? (0.35 + sculpt * 0.6) * mi : 0, 0.06);
    uniforms.uShim.value = sample(S, 'shim', a, b, k) + (V.shim || 0);
    uniforms.uTintK.value = V.tint ? 0 : sample(S, 'tintK', a, b, k);
    uniforms.uTint.value.copy(tintCur);
    // сборка и разбор кольца — по ~1,2 с, с поочерёдной задержкой частиц в шейдере
    const fkd = focus.k - uniforms.uFocusK.value;
    uniforms.uFocusK.value += Math.sign(fkd) * Math.min(Math.abs(fkd), dt / 1.2);
    if (focus.el) {
      // рамка — по квадрату портрета, а не по всей плитке с подписью
      const r = (focus.el.querySelector('.tile__art') || focus.el).getBoundingClientRect();
      fNdc.set(((r.left + r.width / 2) / innerWidth) * 2 - 1, -((r.top + r.height / 2) / innerHeight) * 2 + 1);
      fRay.setFromCamera(fNdc, camera);
      if (fRay.ray.intersectPlane(fPlane, fHit)) {
        // поле повернуто вместе с рельефом — переводим точку в его координаты
        fHit.applyAxisAngle(new THREE.Vector3(0, 1, 0), -points.rotation.y);
        // радиус кольца — по ширине карточки: проецируем её правый край
        fNdc.x = ((r.right) / innerWidth) * 2 - 1; fRay.setFromCamera(fNdc, camera);
        const e = new THREE.Vector3();
        if (fRay.ray.intersectPlane(fPlane, e)) { e.applyAxisAngle(new THREE.Vector3(0, 1, 0), -points.rotation.y); focus.r = Math.max(1.2, Math.hypot(e.x - fHit.x, e.z - fHit.z)); }
        fNdc.set(((r.left + r.width / 2) / innerWidth) * 2 - 1, -((r.top) / innerHeight) * 2 + 1); fRay.setFromCamera(fNdc, camera);
        if (fRay.ray.intersectPlane(fPlane, e)) { e.applyAxisAngle(new THREE.Vector3(0, 1, 0), -points.rotation.y); focus.asp = Math.hypot(e.x - fHit.x, e.z - fHit.z) / (focus.r || 1); }
        focus.tx = fHit.x; focus.tz = fHit.z; focus.tr = focus.r || 3;
        if (focus.snap) {
          if (!focus.travel) { // первое наведение: кольцо рождается сразу на месте, частицы стягиваются из поля
            focus.cx = focus.tx; focus.cz = focus.tz; focus.cr = focus.tr;
            uniforms.uHist.value.forEach((h) => h.set(focus.cx, focus.cz, focus.cr));
          }
          focus.snap = false;
        }
      }
    }

    // центр кольца догоняет карточку как пружина (без скачков), а частицы идут по его следу
    if (focus.cx !== undefined) {
      const kk = 1 - Math.exp(-dt * 4.5);
      focus.cx += (focus.tx - focus.cx) * kk; focus.cz += (focus.tz - focus.cz) * kk; focus.cr += (focus.tr - focus.cr) * kk;
      uniforms.uFocusPos.value.set(focus.cx, focus.cz); uniforms.uFocusR.value = focus.cr;
      uniforms.uFocusAsp.value += ((focus.asp || 1) - uniforms.uFocusAsp.value) * kk;
      const H = uniforms.uHist.value;
      focus.ht = (focus.ht || 0) + dt;
      if (focus.ht >= 0.065) { focus.ht = 0; for (let n = H.length - 1; n > 0; n--) H[n].copy(H[n - 1]); }
      H[0].set(focus.cx, focus.cz, focus.cr);
      uniforms.uHistF.value = focus.ht / 0.065;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function setVariant(n) {
    V = VARIANTS[n] || VARIANTS[0];
    const pal = (ST_PAL[ST] && (V.pal || 'violet') === 'violet') ? ST_PAL[ST] : PAL[V.pal || 'violet'];
    pal.forEach((c, i) => palT[i].setRGB(...c));
    uniforms.uMode.value = V.mode || 0;
    uniforms.uDensity.value = (V.density ?? 1) * Q.densK;
    uniforms.uContour.value = V.contour || 0;
    uniforms.uLineK.value = V.line ?? 0.55;
    uniforms.uSoft.value = V.soft || 0;
    uniforms.uAlpha.value = V.alpha ?? 1;
    uniforms.uSize.value = 2.1 * (V.size || 1);
    uniforms.uHeroA.value = V.heroes ?? 0.9;
    heroes.visible = uniforms.uHeroA.value > 0;
    uniforms.uLineCol.value.setRGB(...(ST === 7 ? [1.0, 0.74, 0.43] : (V.lineCol || [0.95, 0.9, 0.0]))); // Таврида — персиковые линии
    uniforms.uIslK.value = V.isl || 0;
    uniforms.uGather.value = V.gather || 0;
    uniforms.uPulseK.value = V.pulse ?? 1;
    layout(!!V.grid); geo.attributes.position.needsUpdate = true;
  }
  setVariant(0);
  ['uC0', 'uC1', 'uC2', 'uC3'].forEach((n, i) => uniforms[n].value.copy(palT[i]));
  tintCur.set(TINTS.default); tintT.set(TINTS.default);

  return {
    // прямоугольник (в пикселях окна), из которого частицы расступаются; k — сила 0..1
    // элемент, вокруг которого частицы расступаются (null — выключить)
    setHoleEl(el) { hole.el = el || null; hole.k = el ? 1 : 0; },
    setHole(r, k = 1) {
      if (!r) { hole.k = 0; return; }
      const W = innerWidth, H = innerHeight;
      uniforms.uHole.value.set((r.left + r.width / 2) / W * 2 - 1, 1 - (r.top + r.height / 2) / H * 2, r.width / W, r.height / H);
      hole.k = k;
    },
    setVariant,
    // смена палитры на лету (конфигуратор оформления): фон сцены из --bg, палитра частиц, наложение
    setTheme(n) {
      ST = +n || 0; LIGHT = ST === 6;
      BG.set(ST ? (getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0d0d0f') : '#0d0d0f');
      renderer.setClearColor(BG, 1);
      [mat, hMat, dMat].forEach((m) => { m.blending = LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending; m.needsUpdate = true; });
      setVariant(Math.max(0, VARIANTS.indexOf(V)));
    },
    setTint(name) {
      const c = new THREE.Color(TINTS[name] || TINTS.default);
      if (name && !c.equals(tintT)) uniforms.uPulseT.value = clock.elapsedTime; // кольцо цвета рубрики
      tintT.copy(c);
    },
    setRubric(i) { uniforms.uRubric.value = i; },
    // наведение на карточку героя i (0..34): его огонь разгорается; -1 — снять
    // наведение на карточку: под карточкой на поле загорается свет и от неё расходится кольцо
    focusHero(i, el) {
      if (i < 0 || !el) { focus.k = 0; focus.el = null; return; }
      if (focus.el !== el) {
        uniforms.uFocusT.value = clock.elapsedTime; focus.snap = true;
        focus.travel = uniforms.uFocusK.value > 0.05; // кольцо уже есть — центр поедет к новой карточке плавно
      }
      focus.el = el; focus.k = 1;
    },
    setProgress(p) { st.pT = p; },
    setPaused(v) { st.paused = v; },
    addEnergy(v) { if (!reduce) st.energyT = Math.min(1.2, st.energyT + v * 0.5); },
    quality: () => ({ ...Q, pr: renderer.getPixelRatio() }),
    _u: uniforms, _st: () => ({ p: st.p, pT: st.pT, mobile: st.mobile, paused: st.paused, V: V.name }),
    pulse(s = 1.4) { ripple((Math.random() - 0.5) * W * 0.5, (Math.random() - 0.3) * D * 0.4, s); },
  };
}
