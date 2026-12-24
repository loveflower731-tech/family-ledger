// 成員報告：一張資訊圖表 —— 成員插畫手捧起司圓餅、手寫註解、貨架上的容器
// 版面規則見設計系統「我們家的帳本」的 MemberAnalysis 頁
import { ICONS } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';
const fmt = (v) => Math.round(v || 0).toLocaleString('en-US');

export function drawMemberSheet(host, D) {
  host.innerHTML = '';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 960 1120');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${D.name} ${D.n} 個月支出分析`);
  host.appendChild(svg);
  const st = document.createElementNS(NS, 'style');
  st.textContent = `.h{font-family:var(--font-hand);fill:var(--ink)}.h2{font-family:var(--font-hand);fill:var(--ink2)}.d{font-family:var(--font-display);font-weight:900;fill:var(--ink)}.t{font-family:var(--font-text);fill:var(--ink)}.t2{font-family:var(--font-text);fill:var(--ink2)}
.pen{fill:none;stroke:var(--ink);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.pen2{fill:none;stroke:var(--ink2);stroke-width:1.3;stroke-linecap:round}
.ol{stroke:var(--ink);stroke-width:2;stroke-linejoin:round}.cardf{fill:var(--card)}.cheese{fill:var(--tag);stroke:var(--ink);stroke-width:1.6;stroke-linejoin:round}
.mark{fill:var(--tag);opacity:.75}.outline{fill:var(--card);stroke:var(--ink);stroke-width:2;paint-order:stroke}`;
  svg.appendChild(st);
  function el(tag, a, parent, text) {
    if (typeof parent !== 'object' || parent === null) { text = parent; parent = null; }
    const e = document.createElementNS(NS, tag);
    for (const k in a) e.setAttribute(k, a[k]);
    if (text != null) e.textContent = text;
    (parent || svg).appendChild(e); return e;
  }
  function ic(name, x, y, s) {
    const g = el('svg', { x, y, width: s, height: s, viewBox: '0 0 32 32' });
    g.innerHTML = `<g fill="none" stroke="#1C2A48" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</g>`;
  }
  function arrow(x1, y1, x2, y2, bend) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - bend;
    el('path', { d: `M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`, class: 'pen' });
    const a = Math.atan2(y2 - my, x2 - mx), L = 10;
    el('path', { d: `M${x2 - L * Math.cos(a - .45)} ${y2 - L * Math.sin(a - .45)} L${x2} ${y2} L${x2 - L * Math.cos(a + .45)} ${y2 - L * Math.sin(a + .45)}`, class: 'pen' });
  }

  el('rect', { x: 0, y: 0, width: 960, height: 1120, class: 'cardf' });
  const mo = D.months;
  const mx = Math.max(1, ...mo.map((x) => x.v));

  /* ① 成員卡 */
  el('circle', { cx: 104, cy: 104, r: 50, style: `fill:${D.color}`, class: 'ol' });
  el('text', { x: 104, y: 122, 'text-anchor': 'middle', class: 'd', 'font-size': 46 }, D.ch);
  el('text', { x: 176, y: 92, class: 'h', 'font-size': 40 }, D.name);
  el('text', { x: 178, y: 114, class: 'h2', 'font-size': 17 }, `支出分析 · 近 ${D.n} 個月`);
  [['calendar', `${D.from} – ${D.to}`], ['receipt', `共 ${D.count} 筆紀錄`], ['wallet', `最常用：${D.pay[0] ? D.pay[0][0] : '—'}`]].forEach(([i, t], k) => {
    ic(i, 176, 128 + k * 26, 20); el('text', { x: 204, y: 144 + k * 26, class: 't', 'font-size': 14 }, t);
  });
  el('text', { x: 58, y: 224, class: 'h2', 'font-size': 17 }, '最常記的細項');
  D.subs.forEach(([s, w], i) => {
    const y = 252 + i * 24;
    el('text', { x: 58, y, class: 'h', 'font-size': 19 }, s.length > 7 ? s.slice(0, 7) + '…' : s);
    el('path', { d: `M152 ${y - 4} L${152 + 190 * w} ${y - 5}`, class: 'pen' });
    el('path', { d: `M152 ${y - 4} L342 ${y - 4}`, class: 'pen2', 'stroke-dasharray': '2 5' });
  });

  /* ② 最常出沒 + 最大單筆 */
  ic('cart', 372, 92, 56);
  el('text', { x: 434, y: 112, class: 'h2', 'font-size': 17 }, '最常出沒');
  D.places.slice(0, 2).forEach((t, i) => el('text', { x: 434, y: 138 + i * 22, class: 'h', 'font-size': 19 }, (t.length > 6 ? t.slice(0, 6) + '…' : t) + (i === 0 && D.places.length > 1 ? '、' : '')));
  arrow(408, 196, 400, 158, -12);
  if (D.big) {
    el('text', { x: 372, y: 220, class: 'h2', 'font-size': 16 }, `最大單筆：${D.big[0].length > 8 ? D.big[0].slice(0, 8) + '…' : D.big[0]}`);
    el('text', { x: 372, y: 242, class: 'h', 'font-size': 19 }, `NT$${fmt(D.big[1])}`);
  }

  /* ③ 拍立得：每月走勢 */
  const g2 = el('g', { transform: 'rotate(6 690 130)' });
  el('rect', { x: 612, y: 44, width: 170, height: 190, rx: 4, class: 'cardf ol' }, g2);
  el('rect', { x: 624, y: 56, width: 146, height: 130, style: 'fill:var(--tm-blue)' }, g2);
  el('text', { x: 697, y: 216, 'text-anchor': 'middle', class: 't2', 'font-size': 12, 'font-weight': 700, 'letter-spacing': 1 }, '上一期', g2);
  const g1 = el('g', { transform: 'rotate(-4 650 140)' });
  el('rect', { x: 568, y: 52, width: 170, height: 196, rx: 4, class: 'cardf ol' }, g1);
  el('rect', { x: 580, y: 64, width: 146, height: 132, style: 'fill:var(--wall)' }, g1);
  const bw = 146 / mo.length;
  mo.forEach((x, i) => { const h = Math.max(2, 110 * x.v / mx); el('rect', { x: 580 + i * bw + bw * .18, y: 192 - h, width: bw * .64, height: h, rx: 1.5, style: `fill:${x.v === mx ? 'var(--red)' : 'var(--card)'}`, class: 'ol', 'stroke-width': 1.2 }, g1); });
  el('text', { x: 653, y: 226, 'text-anchor': 'middle', class: 't', 'font-size': 12, 'font-weight': 700, 'letter-spacing': 1 }, '每月走勢', g1);
  const topM = mo.find((x) => x.v === mx);
  el('text', { x: 600, y: 284, class: 'h2', 'font-size': 17 }, `最高是 ${topM.m} 月：${fmt(topM.v)}`);

  /* ④ 大數字 */
  el('text', { x: 898, y: 160, 'text-anchor': 'end', class: 'h outline', 'font-size': D.n < 10 ? 128 : 96 }, String(D.n));
  el('text', { x: 902, y: 160, class: 'h', 'font-size': 24 }, '個月');
  const tk = D.total >= 1000 ? fmt(D.total / 1000) + 'k' : fmt(D.total);
  el('text', { x: 930, y: 262, 'text-anchor': 'end', class: 'h outline', 'font-size': 72 }, tk);
  el('text', { x: 800, y: 290, class: 'h2', 'font-size': 16 }, `總支出 NT$${fmt(D.total)}`);

  /* ⑤ 標題 */
  el('text', { x: 58, y: 352, class: 'h', 'font-size': 32 }, `${D.name}這 ${D.n} 個月的錢，都花到哪裡去了？`);
  const pre = el('text', { x: 58, y: 352, class: 'h', 'font-size': 32, opacity: 0 }, `${D.name}這 ${D.n} 個月的`);
  let px = 58; try { px += pre.getComputedTextLength(); } catch (e) { px += 300; } pre.remove();
  el('text', { x: px - 4, y: 318, class: 'h2', 'font-size': 18 }, '辛苦賺來的');
  el('path', { d: `M${px + 2} 344 L${px + 8} 330 L${px + 14} 344`, class: 'pen2' });

  /* ⑥ 主體：成員插畫手捧起司圓餅 */
  const SK = 'fill:var(--tm-peach)';
  function person(kind, x, y, s) {
    const g = el('g', { transform: `translate(${x} ${y}) scale(${s})` }), E = (t, a) => el(t, a, g);
    if (kind === 'bride') {
      E('path', { d: 'M-58 -70 C-120 10 -126 220 -112 330 L112 330 C126 220 120 10 58 -70 Z', style: 'fill:var(--card);opacity:.72', class: 'ol', 'stroke-width': 1.2 });
      E('path', { d: 'M-70 70 Q-88 72 -88 96 L-88 132 L88 132 L88 96 Q88 72 70 72 Z', style: SK, class: 'ol' });
      E('path', { d: 'M-74 210 L-134 392 L134 392 L74 210 Z', class: 'cardf ol' });
      E('path', { d: 'M-82 122 Q-42 104 0 126 Q42 104 82 122 L76 224 L-76 224 Z', class: 'cardf ol' });
      for (let i = -3; i <= 3; i++) E('circle', { cx: i * 20, cy: 150 + Math.abs(i) * 3, r: 2.2, style: 'fill:var(--line)' });
    } else {
      E('path', { d: 'M-62 330 L-62 378 L-8 378 L-8 330 Z M8 330 L8 378 L62 378 L62 330 Z', style: 'fill:var(--cat-sky-ink)', class: 'ol' });
      E('ellipse', { cx: -36, cy: 384, rx: 32, ry: 11, style: 'fill:var(--ink)' }); E('ellipse', { cx: 36, cy: 384, rx: 32, ry: 11, style: 'fill:var(--ink)' });
      E('path', { d: 'M-78 66 Q-94 68 -94 92 L-94 334 L94 334 L94 92 Q94 68 78 66 Z', style: 'fill:var(--cat-sky-ink)', class: 'ol' });
      E('path', { d: 'M-30 66 L0 160 L30 66 Z', class: 'cardf ol', 'stroke-width': 1.5 });
      E('path', { d: 'M-44 66 L-30 66 L0 160 L-6 176 Z M44 66 L30 66 L0 160 L6 176 Z', style: 'fill:var(--ink)' });
      E('path', { d: 'M-20 72 L0 82 L-20 92 Z M20 72 L0 82 L20 92 Z', style: 'fill:var(--ink)' }); E('circle', { cx: 0, cy: 82, r: 5, style: 'fill:var(--ink)' });
    }
    E('circle', { cx: 0, cy: 0, r: 70, style: SK, class: 'ol' });
    if (kind === 'bride') {
      E('circle', { cx: 0, cy: -86, r: 24, style: 'fill:var(--cat-sand-ink)', class: 'ol' });
      E('path', { d: 'M-74 14 C-86 -66 -32 -92 0 -90 C34 -92 86 -66 74 14 C72 34 66 46 58 56 C60 22 50 -18 18 -34 C-12 -18 -42 -22 -60 -6 C-64 22 -62 40 -58 56 C-66 46 -72 34 -74 14 Z', style: 'fill:var(--cat-sand-ink)', class: 'ol' });
    } else {
      E('path', { d: 'M-73 2 C-80 -66 -34 -92 6 -89 C50 -87 82 -60 73 2 C66 -22 46 -42 8 -42 C-6 -30 -30 -22 -50 -24 C-60 -18 -68 -10 -73 2 Z', style: 'fill:var(--ink)', class: 'ol' });
    }
    E('ellipse', { cx: -24, cy: 8, rx: 6, ry: 8, style: 'fill:var(--ink)' }); E('ellipse', { cx: 24, cy: 8, rx: 6, ry: 8, style: 'fill:var(--ink)' });
    E('circle', { cx: -42, cy: 28, r: 9, style: 'fill:var(--cat-pink);opacity:.85' }); E('circle', { cx: 42, cy: 28, r: 9, style: 'fill:var(--cat-pink);opacity:.85' });
    E('path', { d: 'M-14 30 Q0 43 14 30', class: 'pen', 'stroke-width': 3 });
  }
  function dog(x, y, s) {
    // POKER：白色長毛博美犬，立耳、蓬鬆圍脖、捲在背上的毛尾巴
    const g = el('g', { transform: `translate(${x} ${y}) scale(${s})` }), E = (t, a) => el(t, a, g), FUR = 'fill:#FFFDF8', SHADE = 'fill:#EEE9DF';
    E('path', { d: 'M164.0 170.0Q175.6 186.9 156.7 194.9Q157.3 215.3 137.1 211.8Q126.5 229.4 111.5 215.5Q93.1 224.6 87.9 204.8Q67.5 202.4 73.9 183.0Q58.0 170.0 73.9 157.0Q67.5 137.6 87.9 135.2Q93.1 115.4 111.5 124.5Q126.5 110.6 137.1 128.2Q157.3 124.7 156.7 145.1Q175.6 153.1 164.0 170.0z', style: FUR, class: 'ol' });
    E('path', { d: 'M100 150 Q118 168 112 196 M126 140 Q138 166 132 196', class: 'pen', 'stroke-width': 2, style: 'fill:none;opacity:.35' });
    E('path', { d: 'M88.0 210.0Q102.0 230.3 81.3 243.7Q86.5 267.8 62.2 272.2Q57.8 296.5 33.7 291.3Q20.3 312.0 0.0 298.0Q-20.3 312.0 -33.7 291.3Q-57.8 296.5 -62.2 272.2Q-86.5 267.8 -81.3 243.7Q-102.0 230.3 -88.0 210.0Q-102.0 189.7 -81.3 176.3Q-86.5 152.2 -62.2 147.8Q-57.8 123.5 -33.7 128.7Q-20.3 108.0 -0.0 122.0Q20.3 108.0 33.7 128.7Q57.8 123.5 62.2 147.8Q86.5 152.2 81.3 176.3Q102.0 189.7 88.0 210.0z', style: FUR, class: 'ol' });
    E('ellipse', { cx: 0, cy: 230, rx: 46, ry: 62, style: SHADE });
    E('ellipse', { cx: -40, cy: 300, rx: 28, ry: 16, style: FUR, class: 'ol' }); E('ellipse', { cx: 40, cy: 300, rx: 28, ry: 16, style: FUR, class: 'ol' });
    E('path', { d: 'M74.0 4.0Q86.7 19.3 69.5 29.3Q76.2 48.0 56.7 51.6Q56.6 71.4 37.0 68.1Q30.1 86.7 12.8 76.9Q0.0 92.0 -12.8 76.9Q-30.1 86.7 -37.0 68.1Q-56.6 71.4 -56.7 51.6Q-76.2 48.0 -69.5 29.3Q-86.7 19.3 -74.0 4.0Q-86.7 -11.3 -69.5 -21.3Q-76.2 -40.0 -56.7 -43.6Q-56.6 -63.4 -37.0 -60.1Q-30.1 -78.7 -12.8 -68.9Q-0.0 -84.0 12.8 -68.9Q30.1 -78.7 37.0 -60.1Q56.6 -63.4 56.7 -43.6Q76.2 -40.0 69.5 -21.3Q86.7 -11.3 74.0 4.0z', style: FUR, class: 'ol' });
    E('path', { d: 'M-58 -34 L-44 -104 L-10 -62 Z', style: FUR, class: 'ol' }); E('path', { d: 'M58 -34 L44 -104 L10 -62 Z', style: FUR, class: 'ol' });
    E('path', { d: 'M-46 -48 L-40 -86 L-22 -62 Z', style: 'fill:var(--cat-pink)' }); E('path', { d: 'M46 -48 L40 -86 L22 -62 Z', style: 'fill:var(--cat-pink)' });
    E('circle', { cx: 0, cy: 4, r: 60, style: FUR });
    E('rect', { x: -44, y: 66, width: 88, height: 14, rx: 7, style: 'fill:var(--red)', class: 'ol', 'stroke-width': 1.6 });
    E('circle', { cx: 0, cy: 92, r: 9, style: 'fill:var(--tag)', class: 'ol', 'stroke-width': 1.5 });
    E('path', { d: 'M-22 26 C-18 48 18 48 22 26', style: SHADE });
    E('circle', { cx: -24, cy: 0, r: 8.5, style: 'fill:var(--ink)' }); E('circle', { cx: 24, cy: 0, r: 8.5, style: 'fill:var(--ink)' });
    E('circle', { cx: -21, cy: -3, r: 2.6, style: 'fill:#fff' }); E('circle', { cx: 27, cy: -3, r: 2.6, style: 'fill:#fff' });
    E('circle', { cx: -40, cy: 20, r: 8, style: 'fill:var(--cat-pink);opacity:.85' }); E('circle', { cx: 40, cy: 20, r: 8, style: 'fill:var(--cat-pink);opacity:.85' });
    E('ellipse', { cx: 0, cy: 20, rx: 8, ry: 5.6, style: 'fill:var(--ink)' });
    E('path', { d: 'M0 25 L0 31 M-10 32 Q-5 38 0 31 Q5 38 10 32', class: 'pen' });
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; E('circle', { cx: 44 + Math.cos(a) * 9, cy: -46 + Math.sin(a) * 9, r: 7.5, style: 'fill:var(--cat-pink)', class: 'ol', 'stroke-width': 1.4 }); }
    E('circle', { cx: 44, cy: -46, r: 5.5, style: 'fill:var(--tag)', class: 'ol', 'stroke-width': 1.4 });
  }
  const hands = (x1, x2, y, s, stl) => [x1, x2].forEach((x) => el('circle', { cx: x, cy: y, r: 17 * s, style: stl || SK, class: 'ol' }));
  function bouquet(x, y) {
    [[-14, 6], [14, 4], [0, 16], [-22, -8], [22, -10]].forEach(([dx, dy]) => el('ellipse', { cx: x + dx * 1.3, cy: y + dy * 1.3, rx: 12, ry: 7, style: 'fill:var(--green)', transform: `rotate(${dx * 2} ${x + dx * 1.3} ${y + dy * 1.3})` }));
    [[-10, -6, '--card'], [10, -8, '--cat-pink'], [0, 4, '--card'], [-18, 6, '--cat-pink'], [18, 6, '--card']].forEach(([dx, dy, c]) => el('circle', { cx: x + dx, cy: y + dy, r: 9, style: `fill:var(${c})`, class: 'ol', 'stroke-width': 1.4 }));
  }
  let cx = 480, cy = 700, R = 128, after = () => {};
  if (D.kind === 'bride') { person('bride', 480, 470, 1); after = () => { hands(cx - R, cx + R, cy + 6, 1); bouquet(cx + R * .62, cy + R * .86); }; }
  else if (D.kind === 'groom') { person('groom', 480, 470, 1); after = () => hands(cx - R, cx + R, cy + 6, 1); }
  else if (D.kind === 'couple') { person('groom', 386, 506, .78); person('bride', 574, 506, .78); cy = 724; R = 120; after = () => { hands(cx - R, cx + R, cy + 4, .9); bouquet(cx + R * .66, cy + R * .86); }; }
  else if (D.kind === 'family') { person('groom', 362, 506, .78); person('bride', 598, 506, .78); dog(480, 538, .56); cy = 724; R = 120; after = () => hands(cx - R, cx + R, cy + 4, .9); }
  else if (D.kind === 'dog') { dog(480, 480, 1); after = () => hands(cx - R, cx + R, cy + 6, 1, 'fill:#FFFDF8'); }
  else { cy = 650; R = 150; }
  el('circle', { cx, cy, r: R + 8, class: 'cardf ol' });
  let a0 = -Math.PI / 2; const anchors = [];
  const cats = D.cats.filter((c) => c.v > 0);
  cats.forEach((c) => {
    const a1 = a0 + c.s * Math.PI * 2, mid = (a0 + a1) / 2, off = c.s < .1 && cats.length > 1 ? 20 : 0;
    const ox = Math.cos(mid) * off, oy = Math.sin(mid) * off;
    if (c.s > .999) el('circle', { cx, cy, r: R, class: 'cheese' });
    else {
      const P = (a) => `${cx + ox + R * Math.cos(a)} ${cy + oy + R * Math.sin(a)}`;
      el('path', { d: `M${cx + ox} ${cy + oy} L${P(a0)} A${R} ${R} 0 ${c.s > .5 ? 1 : 0} 1 ${P(a1)} Z`, class: 'cheese' });
    }
    anchors.push({ c, mid, x: cx + ox + Math.cos(mid) * R * .72, y: cy + oy + Math.sin(mid) * R * .72 });
    a0 = a1;
  });
  after();
  const Lc = [], Rc = [];
  anchors.forEach((an) => (Math.cos(an.mid) >= 0 && Rc.length < 4 ? Rc : Lc).push(an));
  function place(list, lo, hi) {
    list.forEach((an) => (an.ly = Math.min(hi, Math.max(lo, cy + Math.sin(an.mid) * R * 2))));
    list.sort((a, b) => a.ly - b.ly);
    for (let i = 1; i < list.length; i++) list[i].ly = Math.max(list[i].ly, list[i - 1].ly + 66);
    const over = list.length ? list[list.length - 1].ly - hi : 0; if (over > 0) list.forEach((a) => (a.ly -= over));
  }
  place(Lc, 440, 846); place(Rc, 440, 660);
  const lab = (an, x, anchor) => {
    el('text', { x, y: an.ly, 'text-anchor': anchor, class: 'h', 'font-size': 24 }, an.c.n);
    el('text', { x, y: an.ly + 22, 'text-anchor': anchor, class: 'h2', 'font-size': 17 }, `${fmt(an.c.v)} · ${Math.round(an.c.s * 100)}%`);
  };
  Lc.forEach((an) => { lab(an, 236, 'end'); arrow(244, an.ly - 6, an.x, an.y, an.ly < an.y ? -24 : 24); });
  Rc.forEach((an) => { lab(an, 726, 'start'); arrow(718, an.ly - 6, an.x, an.y, an.ly < an.y ? 24 : -24); });

  /* ⑦ 付款方式 */
  if (D.pay.length) {
    el('text', { x: 738, y: 716, class: 'h2', 'font-size': 18, transform: 'rotate(-6 738 716)' }, '付款方式（佔比）');
    const drops = ['--red', '--tm-blue', '--orange', '--green'];
    D.pay.slice(0, 4).forEach(([n, s], i) => {
      const r = 9 + 22 * Math.sqrt(s), x = 772 + (i % 2) * 14, y = 752 + i * 46;
      el('circle', { cx: x, cy: y, r, style: `fill:var(${drops[i]})` });
      el('circle', { cx: x + r * .7, cy: y + r * .75, r: r * .22, style: `fill:var(${drops[i]})` });
      el('text', { x: x + r + 10, y: y + 6, class: 'h', 'font-size': 18, transform: `rotate(-6 ${x + r + 10} ${y + 6})` }, `${n.length > 6 ? n.slice(0, 6) : n} ${Math.round(s * 100)}%`);
    });
  }

  /* ⑧ 貨架上的容器 */
  const x0 = 86, W = 648, n = mo.length, w = W / n, jw = Math.min(62, w * .74), JT = 916, JB = 1000;
  const KIND = { bride: 'wine', groom: 'cola', dog: 'milk' }[D.kind] || 'jar';
  const VS = {
    jar: { word: '罐子就裝多滿', ft: JT + 4, fb: JB - 4, liquid: '--tm-blue' },
    wine: { word: '紅酒就倒多滿', ft: JT + 2, fb: JT + 44, liquid: '--red-ink' },
    cola: { word: '可樂就裝多滿', ft: JT + 26, fb: JB - 4, liquid: '--cat-sand-ink' },
    milk: { word: '羊奶就裝多滿', ft: JT + 22, fb: JB - 4, liquid: '--card' } }[KIND];
  el('text', { x: x0, y: 900, class: 'h2', 'font-size': 17 }, `每個月花多少，${VS.word} ↓`);
  const defs = el('defs', {});
  const uidp = 'v' + Math.random().toString(36).slice(2, 7);
  function fillIn(id, shape, jx, fh) {
    const cp = el('clipPath', { id }, defs); el('path', { d: shape }, cp);
    el('rect', { x: jx - 2, y: VS.fb - fh, width: jw + 4, height: fh + 2, style: `fill:var(${VS.liquid})`, 'clip-path': `url(#${id})` });
  }
  mo.forEach((m, i) => {
    const jx = x0 + i * w + (w - jw) / 2, cxv = jx + jw / 2, fh = (VS.fb - VS.ft) * m.v / mx, id = `${uidp}${i}`;
    if (KIND === 'wine') {
      const bw = Math.min(jw, 52), bx = cxv - bw / 2;
      const bowl = `M${bx} ${JT} L${bx + bw} ${JT} C${bx + bw} ${JT + 34} ${bx + bw * .78} ${JT + 46} ${cxv} ${JT + 46} C${bx + bw * .22} ${JT + 46} ${bx} ${JT + 34} ${bx} ${JT} Z`;
      el('path', { d: bowl, style: 'fill:var(--card)' }); fillIn(id, bowl, jx, fh); el('path', { d: bowl, style: 'fill:none', class: 'ol' });
      el('path', { d: `M${cxv} ${JT + 46} L${cxv} ${JB - 6}`, class: 'pen', 'stroke-width': 2.4 });
      el('ellipse', { cx: cxv, cy: JB - 4, rx: bw * .36, ry: 4, class: 'cardf ol' });
      el('path', { d: `M${bx + 6} ${JT + 6} Q${bx + 6} ${JT + 22} ${bx + 12} ${JT + 30}`, style: 'fill:none;stroke:var(--card);stroke-width:3;stroke-linecap:round;opacity:.85' });
    } else if (KIND === 'cola' || KIND === 'milk') {
      const cola = KIND === 'cola', bw = Math.min(jw, cola ? 40 : 44), bx = cxv - bw / 2, nw = bw * (cola ? .42 : .56), sh = cola ? 30 : 26, nk = cola ? 12 : 8;
      const shape = `M${cxv - nw / 2} ${JT} L${cxv + nw / 2} ${JT} L${cxv + nw / 2} ${JT + nk} C${cxv + nw / 2} ${JT + nk + 8} ${bx + bw} ${JT + sh - 12} ${bx + bw} ${JT + sh} L${bx + bw} ${JB - 6} Q${bx + bw} ${JB} ${bx + bw - 6} ${JB} L${bx + 6} ${JB} Q${bx} ${JB} ${bx} ${JB - 6} L${bx} ${JT + sh} C${bx} ${JT + sh - 12} ${cxv - nw / 2} ${JT + nk + 8} ${cxv - nw / 2} ${JT + nk} Z`;
      el('path', { d: shape, style: cola ? 'fill:var(--card)' : 'fill:var(--wall)' }); fillIn(id, shape, jx, fh); el('path', { d: shape, style: 'fill:none', class: 'ol' });
      if (cola) {
        el('rect', { x: cxv - nw / 2 - 2, y: JT - 8, width: nw + 4, height: 8, rx: 1.5, style: 'fill:var(--red)', class: 'ol', 'stroke-width': 1.4 });
        el('path', { d: `M${bx + 5} ${JT + 34} L${bx + 5} ${JT + 60}`, style: 'stroke:var(--card);stroke-width:3;stroke-linecap:round;opacity:.85' });
      } else {
        el('path', { d: `M${bx + 1} ${VS.fb - fh} L${bx + bw - 1} ${VS.fb - fh}`, class: 'pen', 'stroke-width': 1.3 });
        el('rect', { x: cxv - nw / 2 - 3, y: JT - 7, width: nw + 6, height: 8, rx: 2, style: 'fill:var(--tm-blue)', class: 'ol', 'stroke-width': 1.4 });
        if (jw >= 34) el('text', { x: cxv, y: JB - 14, 'text-anchor': 'middle', class: 't', 'font-size': 10, 'font-weight': 700 }, '羊奶');
      }
    } else {
      const shape = `M${jx + 8} ${JT} L${jx + jw - 8} ${JT} Q${jx + jw} ${JT} ${jx + jw} ${JT + 8} L${jx + jw} ${JB - 8} Q${jx + jw} ${JB} ${jx + jw - 8} ${JB} L${jx + 8} ${JB} Q${jx} ${JB} ${jx} ${JB - 8} L${jx} ${JT + 8} Q${jx} ${JT} ${jx + 8} ${JT} Z`;
      el('rect', { x: jx + 5, y: JT - 10, width: jw - 10, height: 10, rx: 2, style: 'fill:var(--ink)' });
      el('path', { d: shape, class: 'cardf' }); fillIn(id, shape, jx, fh); el('path', { d: shape, style: 'fill:none', class: 'ol' });
      el('path', { d: `M${jx + 8} ${JT + 8} L${jx + 8} ${JT + 30}`, style: 'stroke:var(--card);stroke-width:3;stroke-linecap:round;opacity:.9' });
    }
    const top = m.v === mx && m.v > 0, tw = Math.min(w - 6, n <= 6 ? 92 : 46), tx = x0 + i * w + (w - tw) / 2;
    el('rect', { x: tx, y: 1022, width: tw, height: 20, rx: 3, style: `fill:var(${top ? '--red' : '--tag'})`, class: 'ol', 'stroke-width': 1.5 });
    el('text', { x: tx + tw / 2, y: 1037, 'text-anchor': 'middle', class: 't', 'font-size': 12, 'font-weight': 700, style: top ? 'fill:var(--card)' : '' }, n <= 6 ? `${m.m}月 ${fmt(m.v)}` : `${m.m}月`);
  });
  el('rect', { x: x0 - 16, y: JB, width: W + 32, height: 10, style: 'fill:var(--shelf)', class: 'ol', 'stroke-width': 1.5 });
  el('rect', { x: x0 - 16, y: JB + 10, width: W + 32, height: 6, style: 'fill:var(--shelf-edge)' });
  const ay = VS.fb - (VS.fb - VS.ft) * D.avg / mx;
  el('path', { d: `M${x0 - 10} ${ay} L${x0 + W + 10} ${ay}`, style: 'stroke:var(--red-ink);stroke-width:1.5;stroke-dasharray:6 5;fill:none' });
  el('text', { x: x0 + W + 16, y: ay + 6, class: 'h', 'font-size': 18, style: 'fill:var(--red-ink)' }, `平均 ${fmt(D.avg)}`);

  /* ⑨ 頁尾 */
  el('rect', { x: 40, y: 1062, width: 600, height: 20, rx: 3, class: 'mark' });
  const chg = D.change == null ? '（前一期沒有資料）' : `${D.change >= 0 ? '▲' : '▼'}${Math.abs(Math.round(D.change))}%`;
  el('text', { x: 48, y: 1078, class: 'h', 'font-size': 23 }, `比前 ${D.n} 個月 ${chg} · 平均每月 NT$${fmt(D.avg)}`);
  el('text', { x: 920, y: 1078, 'text-anchor': 'end', class: 't2', 'font-size': 12 }, '資料：我們家的帳本');
}
