// 計算：把「實際記帳 + 固定支出 + 家電攤提/維修」合成同一份支出清單，再做各種彙總
import { list, bucket, allRealExpenses, getSettings, SYS_CATS } from './store.js';

export const pad = (n) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const ym = (d) => d.slice(0, 7);
export const addMonths = (m, n) => { let [y, mo] = m.split('-').map(Number); mo += n; y += Math.floor((mo - 1) / 12); mo = ((mo - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(mo)}`; };
export const monthDiff = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
export const daysIn = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
export const money = (n, sign) => { const v = Math.round(n || 0); return (sign && v > 0 ? '+' : '') + (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US'); };
export const pct = (a, b) => (b ? ((a - b) / b) * 100 : null);
export const pctStr = (p) => (p == null ? '—' : (p > 0 ? '+' : '') + p.toFixed(p > -10 && p < 10 ? 1 : 0) + '%');

export function cats() {
  const c = list('categories').sort((a, b) => (a.order || 0) - (b.order || 0));
  return c;
}
export const catMap = () => { const m = { ...SYS_CATS }; list('categories').forEach((c) => (m[c.id] = c)); return m; };
export const members = () => list('members').sort((a, b) => (a.order || 0) - (b.order || 0));
export const memberMap = () => Object.fromEntries(list('members').map((m) => [m.id, m]));

// 固定支出：某月份的金額（支援「從某月起變更」）
export function fixedAmountAt(f, m) {
  let amt = Number(f.amount) || 0;
  (f.history || []).slice().sort((a, b) => a.from.localeCompare(b.from)).forEach((h) => { if (h.from <= m) amt = Number(h.amount) || 0; });
  return amt;
}
// 暫停期間 [{from, to}]：from 之後、to 之前的扣款日不入帳；to 空白＝還在暫停
// 舊資料只有 paused 沒有日期，用最後一次儲存那天當作暫停日
export function fixedPauses(f) {
  const ps = f.pauses || [];
  if (!f.paused || ps.some((p) => !p.to)) return ps;
  const d = f.updatedAt ? new Date(f.updatedAt) : new Date();
  return [...ps, { from: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, to: '' }];
}
export const inPause = (f, date) => fixedPauses(f).some((p) => date > p.from && (!p.to || date < p.to));
// 產生固定支出到 untilDate（含）為止的每一筆
export function fixedOccurrences(f, fromDate, untilDate) {
  const out = [];
  if (!f.start) return out;
  const step = Number(f.freq) || 1;
  const endM = f.end && f.end < ym(untilDate) ? f.end : ym(untilDate);
  for (let m = f.start; m <= endM; m = addMonths(m, step)) {
    const day = Math.min(Number(f.day) || 1, daysIn(m));
    const date = `${m}-${pad(day)}`;
    if (date > untilDate || date < fromDate || inPause(f, date)) continue;
    out.push({ id: `fx:${f.id}:${m}`, date, amount: fixedAmountAt(f, m), cat: f.cat, sub: f.sub || '', member: f.member, note: f.name, pay: f.pay || '', virtual: f.kind === 'sub' || (!f.kind && f.sub === '串流訂閱') ? 'sub' : 'fixed', src: f.id });
  }
  return out;
}
// 家電：攤提或購入全額 + 維修
export function applianceEntries(fromDate, untilDate, mode) {
  const out = [];
  mode = mode || getSettings().amortMode || 'amort';
  list('appliances').forEach((a) => {
    const price = Number(a.price) || 0;
    if (a.date && price) {
      if (mode === 'amort') {
        const months = Math.max(1, Math.round((Number(a.life) || 10) * 12));
        const per = price / months;
        const start = ym(a.date);
        for (let i = 0; i < months; i++) {
          const m = addMonths(start, i);
          const date = `${m}-01`;
          if (date > untilDate) break;
          if (date < fromDate) continue;
          out.push({ id: `am:${a.id}:${m}`, date, amount: per, cat: '_amort', sub: a.name, member: a.member || 'm_both', note: `${a.name} 攤提`, virtual: 'amort', src: a.id });
        }
      } else if (mode === 'full' && a.date >= fromDate && a.date <= untilDate) {
        out.push({ id: `ap:${a.id}`, date: a.date, amount: price, cat: '_amort', sub: a.name, member: a.member || 'm_both', note: `購入 ${a.name}`, virtual: 'amort', src: a.id });
      }
    }
    (a.repairs || []).forEach((r) => {
      if (r.date >= fromDate && r.date <= untilDate)
        out.push({ id: `rp:${a.id}:${r.id}`, date: r.date, amount: Number(r.amount) || 0, cat: '_repair', sub: a.name, member: a.member || 'm_both', note: `${a.name}：${r.note || '維修保養'}`, virtual: 'repair', src: a.id });
    });
  });
  return out;
}

// 禮券：買券當下就是真實花費（照實付金額、刷哪張卡），算進支出；
// 之後用券購物只記成「禮券消費」備忘，不再計入支出，避免重複。
export const vouchers = () => list('vouchers').sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
export function voucherStats(v) {
  const face = (v.buys || []).reduce((s, b) => s + (+b.face || 0), 0);
  const paid = (v.buys || []).reduce((s, b) => s + (+b.paid || 0), 0);
  const uses = allRealExpenses().filter((e) => e.pay === 'v:' + v.id);
  const used = uses.reduce((s, e) => s + (+e.amount || 0), 0);
  const lost = (v.writeoffs || []).reduce((s, w) => s + (+w.face || 0), 0);
  return { face, paid, used, lost, uses, balance: face - used - lost, saved: face - paid };
}
export const isVoucherPay = (p) => !!p && String(p).startsWith('v:');
export function payLabel(p) {
  if (!isVoucherPay(p)) return p || '';
  const v = bucket('vouchers')[p.slice(2)];
  return (v ? v.name : '禮券');
}
// 期間內「用券購物」的備忘（不計入支出）
export function voucherUses(fromDate, toDate, member) {
  return allRealExpenses().filter((e) => isVoucherPay(e.pay) && e.date >= fromDate && e.date <= toDate && (!member || member === 'all' || e.member === member)).map((e) => ({ ...e, memo: true }));
}

// 主函式：期間內所有支出
export function entries(fromDate, toDate, opt = {}) {
  const until = toDate < today() ? toDate : (opt.future ? toDate : today());
  let out = allRealExpenses().filter((e) => e.date >= fromDate && e.date <= toDate && !isVoucherPay(e.pay));
  list('vouchers').forEach((v) => (v.buys || []).forEach((b) => {
    if (b.date >= fromDate && b.date <= toDate && (+b.paid || 0) > 0)
      out.push({ id: `vb:${v.id}:${b.id}`, date: b.date, amount: +b.paid, cat: b.cat || '_vbuy', sub: v.name, member: b.member || v.member || 'm_both', pay: b.pay || '', note: `買 ${v.name}${+b.face !== +b.paid ? `（券面 ${Math.round(b.face).toLocaleString()}）` : ''}`, virtual: 'vbuy', src: v.id });
  }));
  list('fixed').forEach((f) => out.push(...fixedOccurrences(f, fromDate, until)));
  if (opt.appliance !== false) out.push(...applianceEntries(fromDate, until, opt.amortMode));
  if (opt.member && opt.member !== 'all') out = out.filter((e) => e.member === opt.member);
  return out;
}
export const monthRange = (m) => [`${m}-01`, `${m}-${pad(daysIn(m))}`];
export const yearRange = (y) => [`${y}-01-01`, `${y}-12-31`];
export const sum = (arr) => arr.reduce((s, e) => s + (Number(e.amount) || 0), 0);
export function groupBy(arr, key) {
  const g = {};
  arr.forEach((e) => { const k = typeof key === 'function' ? key(e) : e[key]; g[k] = (g[k] || 0) + (Number(e.amount) || 0); });
  return g;
}

// 資產：每年取年底前最後一筆紀錄
export function assetYearValue(a, y) {
  const end = `${y}-12-31`;
  let best = null;
  (a.snaps || []).forEach((s) => { if (s.date <= end && (!best || s.date > best.date)) best = s; });
  if (!best) return null;
  if (a.sold && a.sold < `${y}-01-01`) return null;
  return Number(best.value) || 0;
}
export function assetLatest(a) {
  const s = (a.snaps || []).slice().sort((x, y) => x.date.localeCompare(y.date));
  return s.length ? s[s.length - 1] : null;
}
export function assetYears() {
  let min = new Date().getFullYear();
  list('assets').forEach((a) => (a.snaps || []).forEach((s) => { const y = +s.date.slice(0, 4); if (y < min) min = y; }));
  const max = new Date().getFullYear();
  const ys = []; for (let y = min; y <= max; y++) ys.push(y);
  return ys;
}

// 常用：近 90 天最常出現的 (分類+子分類+備註+成員) 組合
export function frequentTemplates(n = 6) {
  const from = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const g = {};
  allRealExpenses().filter((e) => e.date >= from).forEach((e) => {
    const k = [e.cat, e.sub || '', e.note || '', e.member].join('|');
    (g[k] ||= { cat: e.cat, sub: e.sub, note: e.note, member: e.member, pay: e.pay, amount: e.amount, count: 0, last: '' });
    g[k].count++; if (e.date >= g[k].last) { g[k].last = e.date; g[k].amount = e.amount; }
  });
  return Object.values(g).filter((t) => t.count >= 2).sort((a, b) => b.count - a.count).slice(0, n);
}

export { bucket };
