// 共用 UI 小工具：跳出抽屜、提示、事件委派
import { icon, avatar, col } from './icons.js';
import { catMap, memberMap } from './calc.js';
import { getSettings } from './store.js';
import { payIconSvg, payKindOf } from './icons.js';
export function payIcon(p, size = 24) {
  if (!p) return '';
  if (String(p).startsWith('v:')) return payIconSvg('ticket', size);
  return payIconSvg(payKindOf(p, (getSettings().payIcons || {})[p]), size);
}

export const ACT = {};      // data-act 動作表
export const PAGES = {};    // 路由表：name -> () => ({html, after})
export const UI = {};       // 各頁的暫存狀態
let renderFn = () => {};
export const setRender = (f) => (renderFn = f);
export const rerender = () => renderFn();

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const go = (r) => { location.hash = '#/' + r; };

let toastT;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1900);
}

// ---- 抽屜 ----
export let SH = null; // 目前開著的抽屜 {render, f, ...}
export function openSheet(sh) {
  SH = sh;
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet" role="dialog"><div class="grab"></div><div id="sheet-body"></div></div>`;
  refreshSheet();
  document.body.style.overflow = 'hidden';
}
export function refreshSheet() {
  if (!SH) return;
  const body = $('#sheet-body');
  const st = body.parentElement.scrollTop;
  body.innerHTML = SH.render(SH);
  body.parentElement.scrollTop = st;
  SH.after && SH.after(SH);
}
export function closeSheet() {
  SH = null; $('#sheet-root').innerHTML = ''; document.body.style.overflow = '';
}
ACT.closeSheet = closeSheet;

export function confirmBox(msg) { return window.confirm(msg); }

// ---- 小元件 ----
export function catIcon(catId, size = 34) {
  const c = catMap()[catId] || { icon: 'sparkle', color: 'stone' };
  return icon(c.icon, { size, color: c.color });
}
export const catName = (id, sub) => { const c = catMap()[id]; return (c ? c.name : '未分類') + (sub ? ` · ${sub}` : ''); };
export function memAv(id, size = 22) {
  const m = memberMap()[id];
  return m ? `<span class="mini-av" title="${esc(m.name)}">${avatar(m.avatar, m.color, size)}</span>` : '';
}
export const memName = (id) => (memberMap()[id] || {}).name || '';
export const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
export const fmtDay = (d) => { const dt = new Date(d + 'T00:00'); return `${dt.getMonth() + 1}/${dt.getDate()}（${WEEK[dt.getDay()]}）`; };
export const fmtMonth = (m) => `${m.slice(0, 4)} 年 ${+m.slice(5)} 月`;

export function seg(act, options, cur, extra = '') {
  return `<div class="seg" ${extra}>${options.map(([v, l]) => `<button data-act="${act}" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
export function swatchDot(color) { return `<span class="dot" style="background:${col(color)}"></span>`; }

// 全域事件委派
export function bindGlobal() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el, e); return; }
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go); }
  });
  const onInput = (e) => {
    const el = e.target.closest('[data-bind]');
    if (el && SH && SH.f) {
      const k = el.dataset.bind;
      SH.f[k] = el.type === 'checkbox' ? el.checked : el.value;
      if (SH.onInput) SH.onInput(k, el);
      if (el.dataset.refresh !== undefined && e.type !== 'input') refreshSheet();
      return;
    }
    const u = e.target.closest('[data-ui]');
    if (u && e.isComposing) return; // 注音/拼音輸入中先不重畫
    if (u) { const [pg, k] = u.dataset.ui.split('.'); (UI[pg] ||= {})[k] = u.type === 'checkbox' ? u.checked : u.value; if (u.dataset.live !== undefined) rerender(); }
  };
  document.addEventListener('input', onInput);
  document.addEventListener('compositionend', onInput);
  document.addEventListener('change', (e) => { const b = e.target.closest('[data-bind][data-refresh]'); if (b && SH) { onInput(e); return; } const u = e.target.closest('[data-ui]'); if (u && u.dataset.live === undefined) { onInput(e); rerender(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && SH) closeSheet(); });
}
export { icon, avatar, col };
