// 圖表：平面色塊 + 海軍藍線稿（rough.js 只留一點點手繪感）
import { col } from './icons.js';
import { money } from './calc.js';

const INK = '#1C2A48';
const NS = 'http://www.w3.org/2000/svg';
const FONT = "Fraunces,'Noto Serif TC',Georgia,serif";
const HAND = "Caveat,'LXGW WenKai TC',cursive";
const R = () => window.rough;

function mk(el, h) {
  if (!el) el = document.createElement('div'); // 畫面已重繪、容器不在時不報錯
  el.innerHTML = '';
  const w = Math.max(260, el.clientWidth || 320);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', h);
  svg.style.overflow = 'visible';
  el.appendChild(svg);
  return { svg, w, rc: R() ? R().svg(svg) : null };
}
function txt(svg, x, y, s, o = {}) {
  const t = document.createElementNS(NS, 'text');
  t.setAttribute('x', x); t.setAttribute('y', y);
  t.setAttribute('fill', o.fill || INK);
  t.setAttribute('font-size', o.size || 14);
  t.setAttribute('font-family', o.font || FONT);
  if (o.anchor) t.setAttribute('text-anchor', o.anchor);
  if (o.weight) t.setAttribute('font-weight', o.weight);
  if (o.base) t.setAttribute('dominant-baseline', o.base);
  if (o.rot) t.setAttribute('transform', `rotate(${o.rot} ${x} ${y})`);
  t.textContent = s;
  svg.appendChild(t);
  return t;
}
function plain(svg, tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  svg.appendChild(e); return e;
}
const add = (svg, node) => node && svg.appendChild(node);
// 半透明實色 + 手繪斜線 = 絹印錯版感
function box(svg, rc, x, y, w, h, color, seed = 1, opt = {}) {
  if (w < 1 || h < 1) return;
  plain(svg, 'rect', { x: x + 1.5, y: y + 1.5, width: Math.max(0, w - 1), height: Math.max(0, h - 1), rx: 3, fill: col(color, 0) });
  if (rc) add(svg, rc.rectangle(x, y, w, h, { stroke: INK, strokeWidth: opt.sw || 1.2, roughness: opt.rough ?? .35, fill: col(color, 0), fillStyle: opt.fs || 'solid', hachureGap: opt.gap || 7, fillWeight: .7, hachureAngle: -41 + (seed % 3) * 12, seed }));
}
const shortMoney = (v) => (Math.abs(v) >= 10000 ? (v / 10000).toFixed(v >= 100000 ? 0 : 1) + '萬' : Math.round(v).toLocaleString());

// ---------- 方格樹狀圖演算法 ----------
function squarify(items, x, y, w, h) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return [];
  const scale = (w * h) / total;
  const nodes = items.map((i) => ({ ...i, area: i.value * scale }));
  const out = [];
  let row = [], rx = x, ry = y, rw = w, rh = h;
  const worst = (r, side) => { const s = r.reduce((a, n) => a + n.area, 0); const mx = Math.max(...r.map((n) => n.area)), mn = Math.min(...r.map((n) => n.area)); return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn)); };
  const layout = (r) => {
    const s = r.reduce((a, n) => a + n.area, 0);
    if (rw >= rh) { const cw = s / rh; let cy = ry; r.forEach((n) => { const nh = n.area / cw; out.push({ ...n, x: rx, y: cy, w: cw, h: nh }); cy += nh; }); rx += cw; rw -= cw; }
    else { const ch = s / rw; let cx = rx; r.forEach((n) => { const nw = n.area / ch; out.push({ ...n, x: cx, y: ry, w: nw, h: ch }); cx += nw; }); ry += ch; rh -= ch; }
  };
  nodes.forEach((n) => {
    const side = Math.min(rw, rh);
    if (!row.length || worst([...row, n], side) <= worst(row, side)) row.push(n);
    else { layout(row); row = [n]; }
  });
  if (row.length) layout(row);
  return out;
}

// ---------- 購物車樹狀圖（首頁） ----------
export function cartTreemap(el, items, onTap) {
  // 立體購物車：從手把後方往下看，車底是方格樹狀圖（格子越大花越多）
  const w0 = Math.max(260, (el && el.clientWidth) || 320);
  const H = Math.round(Math.min(600, Math.max(330, w0 * 0.98)));
  const { svg, w } = mk(el, H);
  const cx = w / 2, CW = Math.min(w - 12, 700), WIRE = '#2F6FA8', RED = '#D23B2C', RIM = '#B02F24';
  // 車口（上緣，遠端較窄）與車底四邊形
  const y0 = 16, y3 = H - 92;
  const rim = [[cx - CW * .40, y0], [cx + CW * .40, y0], [cx + CW * .50, y3], [cx - CW * .50, y3]];
  const fy1 = y0 + (y3 - y0) * .16, fy2 = y3 - (y3 - y0) * .07;
  const flo = [[cx - CW * .30, fy1], [cx + CW * .30, fy1], [cx + CW * .385, fy2], [cx - CW * .385, fy2]];
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  // 雙線性映射：單位正方形 → 車底
  const map = (u, v) => lerp(lerp(flo[0], flo[1], u), lerp(flo[3], flo[2], u), v);
  const poly = (pts, attrs) => plain(svg, 'polygon', { points: pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' '), ...attrs });
  // 車內陰影
  poly(rim, { fill: '#C9DDEC' });
  // 側面鐵網：直線（車口 → 車底）＋ 橫圈
  const edges = [[0, 1], [1, 2], [3, 2], [0, 3]];
  edges.forEach(([i, j], e) => {
    const n = e % 2 === 0 ? 22 : 16;
    for (let k = 0; k <= n; k++) { const t = k / n; const a = lerp(rim[i], rim[j], t), b = lerp(flo[i], flo[j], t);
      plain(svg, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: WIRE, 'stroke-width': 1.1, opacity: .7 }); }
  });
  for (let r = 1; r <= 3; r++) { const t = r / 4; poly(rim.map((p, i) => lerp(p, flo[i], t)), { fill: 'none', stroke: WIRE, 'stroke-width': 1.3, opacity: .75 }); }
  poly(flo, { fill: '#FFFAF0', stroke: INK, 'stroke-width': 2 });
  // 車底鐵網
  for (let k = 1; k < 14; k++) { const a = map(k / 14, 0), b = map(k / 14, 1); plain(svg, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: WIRE, 'stroke-width': .8, opacity: .35 }); }
  for (let k = 1; k < 10; k++) { const a = map(0, k / 10), b = map(1, k / 10); plain(svg, 'line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: WIRE, 'stroke-width': .8, opacity: .35 }); }
  const data = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const total = data.reduce((s, i) => s + i.value, 0);
  if (!data.length) {
    const c = map(.5, .45);
    txt(svg, c[0], c[1], '購物車還空空的', { anchor: 'middle', size: 24, font: HAND });
    txt(svg, c[0], c[1] + 28, '按 ＋ 記下第一筆吧', { anchor: 'middle', size: 16, fill: '#4A5875', font: HAND });
  }
  // 方格（在單位正方形裡排，再映射到車底）
  const fw = flo[2][0] - flo[3][0], fh = fy2 - fy1, asp = fw / fh;
  const rects = squarify(data, 0, 0, asp, 1);
  rects.forEach((r) => {
    const u0 = r.x / asp, u1 = (r.x + r.w) / asp, v0 = r.y, v1 = r.y + r.h;
    const g = document.createElementNS(NS, 'g'); if (onTap) g.style.cursor = 'pointer'; svg.appendChild(g);
    const P = [map(u0, v0), map(u1, v0), map(u1, v1), map(u0, v1)];
    const pg = document.createElementNS(NS, 'polygon');
    pg.setAttribute('points', P.map((p) => p.join(',')).join(' ')); pg.setAttribute('fill', col(r.color, 0)); pg.setAttribute('stroke', INK); pg.setAttribute('stroke-width', 1.6);
    g.appendChild(pg);
    const tl = P[0], pw = P[1][0] - P[0][0], ph = P[3][1] - P[0][1];
    if (pw > 36 && ph > 26) {
      const big = pw > 120 && ph > 80, fs = big ? 15 : pw > 64 ? 13 : 11, maxC = Math.max(1, Math.floor((pw - 12) / fs));
      txt(g, tl[0] + 8, tl[1] + fs + 6, r.label.length > maxC ? r.label.slice(0, Math.max(1, maxC - 1)) + '…' : r.label, { size: fs, font: "'Noto Sans TC',sans-serif", weight: 700 });
      if (ph > 44) {
        const ns = Math.max(16, Math.min(big ? 64 : 32, ph * .42, pw / Math.max(2.4, shortMoney(r.value).length * .62)));
        txt(g, tl[0] + 8, tl[1] + fs + 10 + ns * .9, shortMoney(r.value), { size: ns, weight: 900 });
        if (big && total) txt(g, tl[0] + 9, tl[1] + fs + 32 + ns * .9, `佔本月 ${Math.round((r.value / total) * 100)}%`, { size: 12, font: "'Noto Sans TC',sans-serif", fill: '#4A5875' });
      }
    }
    if (onTap) g.addEventListener('click', () => onTap(r));
  });
  // 紅色車口框（粗管）
  const rimPath = `M${rim[0]} L${rim[1]} L${rim[2]} L${rim[3]} Z`;
  plain(svg, 'path', { d: rimPath, fill: 'none', stroke: INK, 'stroke-width': 13, 'stroke-linejoin': 'round' });
  plain(svg, 'path', { d: rimPath, fill: 'none', stroke: RED, 'stroke-width': 9, 'stroke-linejoin': 'round' });
  plain(svg, 'path', { d: `M${rim[0][0] + 6} ${rim[0][1] - 2} L${rim[1][0] - 6} ${rim[1][1] - 2}`, stroke: '#F4A596', 'stroke-width': 2, 'stroke-linecap': 'round' });
  // 近端：前擋鐵網 + 紅色手把
  const hy = y3 + 40, hx0 = cx - CW * .47, hx1 = cx + CW * .47;
  for (let k = 0; k <= 26; k++) { const x = rim[3][0] + (rim[2][0] - rim[3][0]) * (k / 26); plain(svg, 'line', { x1: x, y1: y3, x2: hx0 + (hx1 - hx0) * (k / 26), y2: hy - 6, stroke: WIRE, 'stroke-width': 1.1, opacity: .7 }); }
  plain(svg, 'line', { x1: hx0 + 6, y1: hy - 6, x2: hx1 - 6, y2: hy - 6, stroke: WIRE, 'stroke-width': 1.6 });
  plain(svg, 'rect', { x: hx0 - 6, y: hy, width: hx1 - hx0 + 12, height: 22, rx: 11, fill: RED, stroke: INK, 'stroke-width': 2 });
  plain(svg, 'rect', { x: cx - 74, y: hy + 3, width: 148, height: 16, rx: 3, fill: RIM });
  txt(svg, cx, hy + 15.5, 'FAMILY LEDGER', { anchor: 'middle', size: 11, weight: 700, fill: '#FFFAF0', font: "'Noto Sans TC',sans-serif" });
  // 收據小紙條（左下）
  if (data.length && w >= 520) {
    const top = data[0], g = document.createElementNS(NS, 'g'), rx0 = Math.max(6, cx - CW * .5 - 4), ry0 = H - 112;
    g.setAttribute('transform', `rotate(-6 ${rx0 + 70} ${ry0 + 50})`); svg.appendChild(g);
    plain(g, 'path', { d: `M${rx0} ${ry0} L${rx0 + 150} ${ry0} L${rx0 + 150} ${ry0 + 92} l-10 6 l-10 -6 l-10 6 l-10 -6 l-10 6 l-10 -6 l-10 6 l-10 -6 l-10 6 l-10 -6 l-10 6 l-10 -6 l-10 6 l-10 -6 l-10 6 Z`, fill: '#FFFAF0', stroke: INK, 'stroke-width': 1.6 });
    txt(g, rx0 + 12, ry0 + 22, '本月收據', { size: 12, weight: 700, fill: '#4A5875', font: "'Noto Sans TC',sans-serif" });
    txt(g, rx0 + 12, ry0 + 44, `▸ 最大宗：${top.label}`, { size: 13, font: "'Noto Sans TC',sans-serif" });
    txt(g, rx0 + 12, ry0 + 64, `▸ 共 ${data.length} 個分類`, { size: 13, font: "'Noto Sans TC',sans-serif" });
    txt(g, rx0 + 12, ry0 + 84, `▸ 合計 ${shortMoney(total)}`, { size: 13, font: "'Noto Sans TC',sans-serif" });
  }
}

// ---------- 雙橫條比較 ----------
export function barsCompare(el, rows, la, lb, onTap) {
  const rowH = 46, top = 30;
  const H = top + rows.length * rowH + 10;
  const { svg, w, rc } = mk(el, H);
  const lx = 92, rw = w - lx - 70;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.a, r.b)));
  plain(svg, 'rect', { x: lx, y: 6, width: 14, height: 10, fill: col('lavender', 0), stroke: INK, 'stroke-width': 1 });
  txt(svg, lx + 20, 15, la, { size: 15 });
  plain(svg, 'rect', { x: lx + 120, y: 6, width: 14, height: 10, fill: '#fff', stroke: '#7D8AA3', 'stroke-dasharray': '3 2', 'stroke-width': 1 });
  txt(svg, lx + 140, 15, lb, { size: 15, fill: '#4A5875' });
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    const g = document.createElementNS(NS, 'g'); svg.appendChild(g); g.style.cursor = onTap ? 'pointer' : '';
    plain(g, 'rect', { x: 0, y: y - 4, width: w, height: rowH - 2, fill: 'transparent' });
    txt(g, lx - 10, y + 17, r.label, { anchor: 'end', size: 14, font: HAND });
    const wa = (r.a / max) * rw, wb = (r.b / max) * rw;
    box(g, rc, lx, y + 3, Math.max(2, wa), 17, r.color, i + 1, { gap: 5 });
    if (rc && wb > 0) add(g, rc.rectangle(lx, y + 23, Math.max(2, wb), 10, { stroke: '#7D8AA3', strokeWidth: 1, roughness: .4, strokeLineDash: [4, 3], seed: i + 30 }));
    txt(g, lx + Math.max(wa, wb) + 8, y + 17, shortMoney(r.a), { size: 17, weight: 700 });
    const p = r.b ? ((r.a - r.b) / r.b) * 100 : null;
    if (p != null) txt(g, lx + Math.max(wa, wb) + 8, y + 33, (p > 0 ? '▲' : '▼') + Math.abs(p).toFixed(0) + '%', { size: 13, fill: p > 0 ? '#B02F24' : '#2E7D3A' });
    if (onTap) g.addEventListener('click', () => onTap(r));
  });
}

// ---------- 多年堆疊長條 ----------
export function stackedYears(el, years, series) {
  const H = 300, top = 20, bottom = 34, left = 46;
  const { svg, w, rc } = mk(el, H);
  const totals = years.map((_, i) => series.reduce((s, se) => s + (se.values[i] || 0), 0));
  const max = Math.max(1, ...totals) * 1.12;
  const ch = H - top - bottom, cw = w - left - 10;
  const bw = Math.min(56, (cw / years.length) * .62);
  grid(svg, rc, left, top, cw, ch, max);
  years.forEach((y, i) => {
    const cx = left + (cw / years.length) * (i + .5);
    let acc = 0;
    series.forEach((se, k) => {
      const v = se.values[i] || 0; if (!v) return;
      const h = (v / max) * ch;
      box(svg, rc, cx - bw / 2, top + ch - acc - h, bw, h, se.color, i * 7 + k, { gap: 6, sw: 1 });
      acc += h;
    });
    const tight = cw / years.length < 48;
    txt(svg, cx, top + ch - acc - 6, shortMoney(totals[i]), { anchor: 'middle', size: tight ? 12 : 15, weight: 700 });
    txt(svg, cx, H - 12, tight ? "'" + String(y).slice(2) : String(y), { anchor: 'middle', size: 16 });
  });
}
function grid(svg, rc, left, top, cw, ch, max) {
  for (let i = 0; i <= 4; i++) {
    const y = top + ch - (ch * i) / 4;
    plain(svg, 'line', { x1: left, y1: y, x2: left + cw, y2: y, stroke: '#C4D4E2', 'stroke-dasharray': '2 4' });
    txt(svg, left - 6, y + 4, shortMoney((max * i) / 4), { anchor: 'end', size: 12, fill: '#4A5875' });
  }
  if (rc) add(svg, rc.line(left, top + ch, left + cw, top + ch, { stroke: INK, strokeWidth: 1.4, seed: 9 }));
}

// ---------- 折線圖 ----------
export function lineChart(el, labels, series, opt = {}) {
  const H = opt.h || 260, top = 26, bottom = 30, left = 50;
  const { svg, w, rc } = mk(el, H);
  const all = series.flatMap((s) => s.values.filter((v) => v != null));
  const max = Math.max(1, ...all) * 1.12;
  const ch = H - top - bottom, cw = w - left - 18;
  grid(svg, rc, left, top, cw, ch, max);
  const X = (i) => left + (labels.length === 1 ? cw / 2 : (cw * i) / (labels.length - 1));
  const Y = (v) => top + ch - (v / max) * ch;
  const every = Math.ceil(labels.length / 12);
  labels.forEach((l, i) => { if (i % every === 0 || i === labels.length - 1) txt(svg, X(i), H - 10, l, { anchor: 'middle', size: 13 }); });
  series.forEach((s, k) => {
    const pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v)])).filter(Boolean);
    if (rc && pts.length > 1) {
      if (s.area) add(svg, rc.polygon([...pts, [pts[pts.length - 1][0], top + ch], [pts[0][0], top + ch]], { stroke: 'none', fill: col(s.color, 0), fillStyle: 'solid', seed: k + 40 }));
      add(svg, rc.linearPath(pts, { stroke: s.dashed ? '#7D8AA3' : col(s.color, 1), strokeWidth: s.bold ? 2.8 : 2, roughness: .4, seed: k + 10, strokeLineDash: s.dashed ? [5, 4] : undefined }));
    }
    pts.forEach((p, i) => { if (rc) add(svg, rc.circle(p[0], p[1], s.bold ? 9 : 7, { stroke: INK, strokeWidth: 1, fill: col(s.color, 0), fillStyle: 'solid', seed: k * 50 + i })); });
    if (opt.lastLabel && pts.length) { const p = pts[pts.length - 1]; const v = s.values.filter((v) => v != null).pop(); txt(svg, p[0] - 4, p[1] - 10, shortMoney(v), { anchor: 'end', size: 14, weight: 700, fill: col(s.color, 1) }); }
  });
  if (opt.legend) {
    let lx = left;
    series.forEach((s) => { plain(svg, 'line', { x1: lx, y1: 10, x2: lx + 16, y2: 10, stroke: s.dashed ? '#7D8AA3' : col(s.color, 1), 'stroke-width': 3, 'stroke-dasharray': s.dashed ? '4 3' : '' }); const t = txt(svg, lx + 21, 15, s.label, { size: 14, font: HAND }); lx += 34 + s.label.length * 13; });
  }
}

// ---------- 吐司起司圓餅（成員分攤） ----------
export function cheesePie(el, slices) {
  const H = 230;
  const { svg, w, rc } = mk(el, H);
  const cx = Math.min(w / 2, 130), cy = 118;
  // 吐司
  const T = `M${cx - 92} ${cy + 96} C${cx - 98} ${cy + 20} ${cx - 104} ${cy - 30} ${cx - 98} ${cy - 62} C${cx - 118} ${cy - 76} ${cx - 104} ${cy - 112} ${cx - 62} ${cy - 108} C${cx - 30} ${cy - 128} ${cx + 30} ${cy - 128} ${cx + 62} ${cy - 108} C${cx + 104} ${cy - 112} ${cx + 118} ${cy - 76} ${cx + 98} ${cy - 62} C${cx + 104} ${cy - 30} ${cx + 98} ${cy + 20} ${cx + 92} ${cy + 96} Z`;
  if (rc) {
    add(svg, rc.path(T, { stroke: '#C8651F', strokeWidth: 7, fill: '#E8CFA9', fillStyle: 'solid', roughness: .4, seed: 2 }));
    add(svg, rc.path(T, { stroke: 'none', fill: '#F5CFAE', fillStyle: 'dots', hachureGap: 10, fillWeight: 1.2, roughness: .4, seed: 3 }));
  }
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (!total) { txt(svg, cx, cy + 6, '還沒有資料', { anchor: 'middle', size: 18, font: HAND }); return; }
  let a0 = -Math.PI / 2;
  const r = 66;
  slices.filter((s) => s.value > 0).forEach((s, i) => {
    const ang = (s.value / total) * Math.PI * 2;
    const mid = a0 + ang / 2;
    const off = slices.length > 1 ? 5 : 0;
    const ox = cx + Math.cos(mid) * off, oy = cy + Math.sin(mid) * off;
    if (rc) {
      if (ang >= Math.PI * 2 - .001) add(svg, rc.circle(ox, oy, r * 2, { stroke: INK, strokeWidth: 1.3, fill: col(s.color, 0), fillStyle: 'solid', seed: i + 60 }));
      else add(svg, rc.arc(ox, oy, r * 2, r * 2, a0, a0 + ang, true, { stroke: INK, strokeWidth: 1.3, fill: col(s.color, 0), fillStyle: 'solid', seed: i + 60 }));
    }
    const p = Math.round((s.value / total) * 100);
    if (p >= 6) txt(svg, cx + Math.cos(mid) * r * .62, cy + Math.sin(mid) * r * .62 + 6, p + '%', { anchor: 'middle', size: 17, weight: 700 });
    a0 += ang;
  });
  // 旁註
  let ly = 34;
  const lx = cx + 120;
  if (w - lx > 90) slices.filter((s) => s.value > 0).sort((a, b) => b.value - a.value).forEach((s, i) => {
    plain(svg, 'circle', { cx: lx + 7, cy: ly - 5, r: 7, fill: col(s.color, 0), stroke: INK, 'stroke-width': 1 });
    txt(svg, lx + 20, ly, s.label, { size: 15, font: HAND });
    txt(svg, lx + 20, ly + 20, money(s.value), { size: 17, weight: 700 });
    ly += 46;
  });
}

// ---------- 手繪進度條 ----------
export function progress(el, ratio, color = 'mint') {
  const { svg, w, rc } = mk(el, 26);
  const r = Math.max(0, Math.min(1, ratio));
  const c = ratio > 1 ? 'coral' : ratio > .85 ? 'peach' : color;
  if (r > 0) box(svg, rc, 2, 4, (w - 4) * r, 16, c, 3, { gap: 5, sw: 0 });
  if (rc) add(svg, rc.rectangle(2, 4, w - 4, 16, { stroke: INK, strokeWidth: 1.3, roughness: .4, seed: 11 }));
}

// ---------- 家電壽命電池 ----------
export function lifeBar(el, ratio) {
  const { svg, w, rc } = mk(el, 20);
  const r = Math.max(0, Math.min(1, ratio));
  const c = r > .9 ? 'coral' : r > .7 ? 'peach' : r > .4 ? 'lemon' : 'mint';
  box(svg, rc, 2, 3, Math.max(3, (w - 12) * r), 13, c, 5, { gap: 4, sw: 0 });
  if (rc) { add(svg, rc.rectangle(2, 3, w - 12, 13, { stroke: INK, strokeWidth: 1.2, seed: 12 })); add(svg, rc.rectangle(w - 9, 7, 5, 5, { stroke: INK, strokeWidth: 1.1, fill: INK, fillStyle: 'solid', seed: 13 })); }
}
