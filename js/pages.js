// 其他頁面：固定支出、家電、股票保險、分類、成員、設定
import { S, put, del, list, getSettings, saveSettings, uid, hasCloud, saveCloudConfig, clearCloudConfig, signIn, signOutNow, allRealExpenses, importAll, saveExpense } from './store.js';
import { ACT, PAGES, UI, SH, $, esc, go, toast, openSheet, refreshSheet, closeSheet, rerender, catIcon, catName, memAv, memName, fmtDay, fmtMonth, seg, swatchDot, icon, avatar, col, payIcon } from './ui.js';
import { COLOR_KEYS, CAT_ICON_CHOICES, PAY_KINDS, payIconSvg, payKindOf } from './icons.js';
import * as C from './calc.js';
import { lineChart, progress, lifeBar } from './charts.js';
import { syncPill, rowHtml } from './app.js';

const { money, pct, pctStr, today, ym, addMonths, cats, catMap, members } = C;
const hdr = (title, sub, right = '') => `<div class="hdr"><div><div class="sub">${sub}</div><h1>${title}</h1></div>${right || syncPill()}</div>`;
const back = (to = 'more') => `<button class="btn ghost sm" data-go="${to}" style="margin-bottom:10px">${icon('left', { size: 18 })} 返回</button>`;
const FREQ = [['1', '每月'], ['2', '每2月'], ['3', '每季'], ['6', '每半年'], ['12', '每年']];
const freqName = (v) => (FREQ.find((f) => f[0] === String(v)) || FREQ[0])[1];

// 共用：分類＋細項選擇器（給固定支出用）
function catPicker(f) {
  const cur = catMap()[f.cat];
  return `<div class="catgrid">${cats().filter((c) => !c.hidden || c.id === f.cat).map((c) => `<button class="catbtn ${f.cat === c.id ? 'on' : ''}" data-act="pkCat" data-v="${c.id}">${icon(c.icon, { size: 30, color: c.color })}<span>${esc(c.name)}</span></button>`).join('')}</div>
  ${cur && (cur.subs || []).length ? `<div class="chips" style="margin-top:8px">${cur.subs.map((s) => `<button class="chip ${f.sub === s ? 'on' : ''}" data-act="pkSub" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}`;
}
const memPicker = (f) => `<div class="memgrid">${members().map((m) => `<button class="membtn ${f.member === m.id ? 'on' : ''}" data-act="pkMem" data-v="${m.id}">${avatar(m.avatar, m.color, 36)}<span>${esc(m.name)}</span></button>`).join('')}</div>`;
ACT.pkCat = (el) => { if (SH.f.cat !== el.dataset.v) SH.f.sub = ''; SH.f.cat = el.dataset.v; refreshSheet(); };
ACT.pkSub = (el) => { SH.f.sub = SH.f.sub === el.dataset.v ? '' : el.dataset.v; refreshSheet(); };
ACT.pkMem = (el) => { SH.f.member = el.dataset.v; refreshSheet(); };
ACT.pkSeg = (el) => { SH.f[el.closest('[data-key]').dataset.key] = el.dataset.v; refreshSheet(); };
const fseg = (key, opts, cur) => `<div data-key="${key}">${seg('pkSeg', opts, cur)}</div>`;

// ================= 更多 =================
PAGES.more = () => ({ html: `${hdr('更多', 'the whole picture')}
  <div class="tiles">
    ${[['fixed', 'repeat', 'sky', '固定支出', '房租、保險、管理費，設定一次自動記'],
       ['subs', 'tv', 'lavender', '月租訂閱', 'Netflix、Spotify、Claude AI…每月自動記'],
       ['appliances', 'washer', 'sand', '家電', '高單價家電、每年攤提與汰換基金'],
       ['vouchers', 'ticket', 'lemon', '禮券', '買券當下算支出，用券只記備忘'],
       ['assets', 'stock', 'mint', '股票與保險', '現值長期紀錄，每年看浮動'],
       ['categories', 'tag', 'peach', '分類', '新增、排序、子分類'],
       ['members', 'user', 'lemon', '成員', '老公、老婆、POKER、共用'],
       ['pays', 'wallet', 'peach', '付款方式', '現金、信用卡、行動支付…可增減排序'],
       ['settings', 'cloud', 'lavender', '雲端同步與備份', '登入、匯出匯入、備份']]
      .map(([r, ic, c, t, s]) => `<button class="tile" data-go="${r}">${icon(ic, { size: 40, color: c })}<b>${t}</b><small>${s}</small></button>`).join('')}
  </div>
  <div class="squiggle"></div>
  <p class="tiny muted" style="text-align:center">我們家的帳本 · 只記支出，讓每一塊錢都有去處</p>` });

// ================= 固定支出 =================
// 下一次扣款日（今天之後）；已結束則為 null
function nextFixedDate(f) {
  for (let mm = f.start, i = 0; mm && i < 400; mm = addMonths(mm, +f.freq || 1), i++) {
    if (f.end && mm > f.end) return null;
    const d = `${mm}-${C.pad(Math.min(+f.day || 1, C.daysIn(mm)))}`;
    if (d > today()) return d;
  }
  return null;
}
// 金額變動：可只從本月起套用，過去金額留在 history
function fixedAmounts(ex, f, amount) {
  const curM = ym(today());
  if (!ex || ex.start >= curM || !f.fromNow) return { amount, history: [] };
  return { amount: ex.amount, history: amount !== C.fixedAmountAt(ex, curM) ? [...(ex.history || []).filter((h) => h.from < curM), { from: curM, amount }] : (ex.history || []) };
}
// 儲存時更新暫停期間：剛暫停就從今天開始，恢復就到今天為止
function nextPauses(ex, paused) {
  const ps = ex ? C.fixedPauses(ex) : [];
  const open = ps.some((p) => !p.to);
  if (paused && !open) return [...ps, { from: today(), to: '' }];
  if (!paused && open) return ps.map((p) => (p.to ? p : { ...p, to: today() }));
  return ps;
}
PAGES.fixed = () => {
  const subsOn = list('fixed').filter((f) => isSub(f) && !subStopped(f));
  const fx = list('fixed').filter((f) => !isSub(f)).sort((a, b) => (a.paused ? 1 : 0) - (b.paused ? 1 : 0) || (a.day || 0) - (b.day || 0));
  const m = ym(today());
  const active = fx.filter((f) => !f.paused && (!f.end || f.end >= m));
  const monthly = active.reduce((s, f) => s + C.fixedAmountAt(f, m) / (+f.freq || 1), 0);
  return { html: `${back()}${hdr('固定支出', 'set it & forget it')}
    <div class="grid2"><div class="card stat tint-sky"><div class="k">每月平均</div><div class="v">${money(monthly)}</div></div><div class="card stat tint-lav"><div class="k">一年約</div><div class="v">${money(monthly * 12)}</div></div></div>
    <p class="small muted">${icon('sparkle', { size: 18 })} 到了扣款日會自動算進支出與分析，不用每月手動記。金額調漲時編輯它，可選擇「從本月起」套用。</p>
    <div class="card soft li tap" style="padding:12px;margin-bottom:10px" data-go="subs">${icon('repeat', { size: 40, color: 'lavender' })}<div class="grow"><div class="t">月租訂閱</div><div class="d">Netflix、Spotify、Claude AI…（${subsOn.length} 個，另外管理，不含在上面）</div></div><div class="amt">${money(subsOn.reduce((s, f) => s + subMonthly(f), 0))}</div></div>
    <button class="btn pri block" data-act="editFixed">${icon('plus', { size: 20 })} 新增固定支出</button>
    <div style="margin-top:14px">${fx.length ? fx.map((f) => {
      const nd = nextFixedDate(f);
      return `<div class="card soft li tap" style="padding:12px;margin-bottom:8px;${f.paused ? 'opacity:.5' : ''}" data-act="editFixed" data-id="${f.id}">${catIcon(f.cat, 40)}<div class="grow"><div class="t">${esc(f.name)} ${f.paused ? '<span class="badge">暫停</span>' : ''}</div>
        <div class="d">${memAv(f.member, 16)} ${freqName(f.freq)} ${f.day} 日 · ${esc(catName(f.cat, f.sub))}</div><div class="d">${f.paused ? `${fmtDay((C.fixedPauses(f).find((p) => !p.to) || {}).from)} 起暫停，之前的紀錄保留` : nd ? '下次 ' + fmtDay(nd) : f.end ? '已於 ' + f.end + ' 結束' : ''}</div></div>
        <div class="amt">${money(C.fixedAmountAt(f, m))}</div></div>`;
    }).join('') : '<div class="card soft empty"><div class="hand">還沒有固定支出</div><div class="small">例如：房貸、管理費、手機費、保險</div></div>'}</div>` };
};
ACT.editFixed = (el) => {
  const ex = el.dataset && el.dataset.id ? list('fixed').find((f) => f.id === el.dataset.id) : null;
  const ms = members();
  const f = ex ? { ...ex, amount: String(C.fixedAmountAt(ex, ym(today()))) } : { name: '', amount: '', cat: '', sub: '', member: (ms.find((m) => m.avatar === 'couple') || ms[0] || {}).id, freq: '1', day: String(new Date().getDate()), start: ym(today()), end: '', pay: '', note: '', paused: false };
  f.fromNow = true;
  openSheet({ f, ex, render: (sh) => `
    <div class="row between"><h3>${ex ? '編輯' : '新增'}固定支出</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <label class="f">名稱</label><input class="in" placeholder="例如：房貸、管理費、手機費" value="${esc(sh.f.name)}" data-bind="name">
    <label class="f">金額</label><div class="amount-wrap"><span class="cur">$</span><input class="amount-in" style="font-size:38px" inputmode="decimal" value="${esc(sh.f.amount)}" data-bind="amount"></div>
    ${ex && ex.start < ym(today()) ? `<label class="check"><input type="checkbox" data-bind="fromNow" ${sh.f.fromNow ? 'checked' : ''}> 金額若有變更，只從本月起套用（保留過去的金額）</label>` : ''}
    <label class="f">頻率</label>${fseg('freq', FREQ, sh.f.freq)}
    <div class="frow"><div><label class="f">每期幾號扣款</label><input class="in" type="number" min="1" max="31" value="${esc(sh.f.day)}" data-bind="day"></div>
      <div><label class="f">付款方式</label><select class="in" data-bind="pay"><option value="">—</option>${(getSettings().pays || []).map((p) => `<option ${sh.f.pay === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div></div>
    <div class="frow"><div><label class="f">開始月份</label><input class="in" type="month" value="${sh.f.start}" data-bind="start"></div><div><label class="f">結束月份（可空白）</label><input class="in" type="month" value="${sh.f.end || ''}" data-bind="end"></div></div>
    <label class="f">分類</label>${catPicker(sh.f)}
    <label class="f">誰的支出</label>${memPicker(sh.f)}
    <label class="check"><input type="checkbox" data-bind="paused" ${sh.f.paused ? 'checked' : ''}> 暫停（從今天起不自動入帳，之前的紀錄保留）</label>
    <div class="sheet-actions">${ex ? `<button class="btn danger" data-act="delFixed">${icon('trash', { size: 20 })}</button>` : ''}<button class="btn pri" data-act="saveFixed">${icon('check', { size: 20 })} 儲存</button></div>` });
};
ACT.saveFixed = () => {
  const f = SH.f, ex = SH.ex;
  const amount = Number(f.amount);
  if (!f.name.trim()) return toast('請填名稱');
  if (!(amount > 0)) return toast('請填金額');
  if (!f.cat) return toast('請選分類');
  if (!f.start) return toast('請選開始月份');
  const rec = { ...(ex || {}), name: f.name.trim(), cat: f.cat, sub: f.sub, member: f.member, freq: String(f.freq), day: String(Math.min(31, Math.max(1, +f.day || 1))), start: f.start, end: f.end || '', pay: f.pay, note: f.note || '', paused: !!f.paused, pauses: nextPauses(ex, !!f.paused) };
  Object.assign(rec, fixedAmounts(ex, f, amount));
  if (!ex) rec.id = uid('f');
  put('fixed', rec); toast('已儲存'); closeSheet();
};
ACT.delFixed = () => { if (!confirm('刪除後，過去自動算入的這項支出也會一起消失。\n只是停止的話，建議改設「結束月份」。\n\n確定刪除？')) return; del('fixed', SH.ex.id); closeSheet(); toast('已刪除'); };

// ================= 月租訂閱 =================
// 存在 fixed 裡（kind: 'sub'），所以自動入帳、分析、備份都跟固定支出共用
const SUB_CAT = { id: 'c_sub', name: '月租訂閱', icon: 'repeat', color: 'lavender', subs: ['影音', '音樂', 'AI 工具', '雲端空間', '軟體', '遊戲', '會員', '其他'], order: 5.5 };
// 只用代表色＋縮寫手繪，不是官方商標：[名稱, 縮寫, 底色, 字色, 類型, 幣別]
const SUB_PRESETS = [
  ['Netflix', 'N', '#C4303A', '#fff', '影音', 'TWD'], ['Spotify', 'S', '#3DBB6C', '#1C2A48', '音樂', 'TWD'], ['Claude AI', 'C', '#D98A66', '#1C2A48', 'AI 工具', 'USD'],
  ['ChatGPT', 'G', '#5FAE9B', '#1C2A48', 'AI 工具', 'USD'], ['YouTube Premium', 'YT', '#E4574C', '#fff', '影音', 'TWD'], ['Disney+', 'D+', '#2F4FA0', '#fff', '影音', 'TWD'],
  ['iCloud+', 'iC', '#9CCBEB', '#1C2A48', '雲端空間', 'TWD'], ['Google One', 'G1', '#F3D46A', '#1C2A48', '雲端空間', 'TWD'], ['Apple Music', 'AM', '#F2A7B3', '#1C2A48', '音樂', 'TWD'],
  ['KKBOX', 'KK', '#8FD4E0', '#1C2A48', '音樂', 'TWD'], ['Canva', 'Ca', '#A99BE6', '#1C2A48', '軟體', 'TWD'], ['Microsoft 365', 'M', '#F4B183', '#1C2A48', '軟體', 'TWD'],
];
const isSub = (f) => f.kind === 'sub' || (!f.kind && f.sub === '串流訂閱');
const subKey = (s) => String(s || '').toLowerCase().replace(/[\s+]|ai$/g, '');
function subBadge(name, size = 40) {
  const p = SUB_PRESETS.find((x) => { const n = subKey(name), k = subKey(x[0]); return n.startsWith(k) || (n.length > 3 && k.startsWith(n)); });
  const tx = p ? p[1] : ([...String(name || '?').trim()][0] || '?').toUpperCase();
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 4.2c6-.6 12-.6 18 0 1.8.2 2.8 1.2 3 3 .5 5.8.5 11.8 0 17.6-.2 1.8-1.2 2.8-3 3-6 .5-12 .5-18 0-1.8-.2-2.8-1.2-3-3-.5-5.8-.5-11.8 0-17.6.2-1.8 1.2-2.8 3-3z" fill="${p ? p[2] : '#C3B4EA'}" stroke="#1C2A48" stroke-width="1.6" filter="url(#wob)"/><text x="16" y="${tx.length > 1 ? 20.8 : 21.8}" text-anchor="middle" font-family="Fraunces,'Noto Sans TC',serif" font-weight="700" font-size="${tx.length > 1 ? 13 : 17}" fill="${p ? p[3] : '#1C2A48'}">${esc(tx)}</text></svg>`;
}
const subStopped = (f) => !!f.paused || (!!f.end && !nextFixedDate(f));
const subMonthly = (f) => C.fixedAmountAt(f, ym(today())) / (+f.freq || 1);
PAGES.subs = () => {
  const m = ym(today()), Y = today().slice(0, 4);
  const all = list('fixed').filter(isSub);
  const on = all.filter((f) => !subStopped(f)).sort((a, b) => (nextFixedDate(a) || '').localeCompare(nextFixedDate(b) || ''));
  const off = all.filter(subStopped);
  const monthly = on.reduce((s, f) => s + subMonthly(f), 0);
  const paidY = all.reduce((s, f) => s + C.sum(C.fixedOccurrences(f, `${Y}-01-01`, today())), 0);
  const have = new Set(on.map((f) => subKey(f.name)));
  const quick = SUB_PRESETS.map((p, i) => [p, i]).filter(([p]) => !have.has(subKey(p[0])));
  const row = (f, stopped) => {
    const nd = stopped ? null : nextFixedDate(f);
    return `<div class="card soft li tap" style="padding:12px;margin-bottom:8px;${stopped ? 'opacity:.55' : ''}" data-act="editSub" data-id="${f.id}">${subBadge(f.name, 42)}<div class="grow"><div class="t">${esc(f.name)}${stopped ? '<span class="badge">已停訂</span>' : ''}</div>
      <div class="d">${memAv(f.member, 16)} ${freqName(f.freq)} ${f.day} 日${f.pay ? ` · ${payIcon(f.pay, 16)}${esc(f.pay)}` : ''}</div>
      <div class="d">${nd ? '下次扣款 ' + fmtDay(nd) : stopped ? '過去的扣款紀錄都保留' : ''}${f.cur === 'USD' ? ` · US$${esc(f.orig)}` : ''}</div></div>
      <div class="amt">${money(C.fixedAmountAt(f, m))}</div></div>`;
  };
  const quickHtml = `<h2 class="sec">${icon('plus', { size: 22, color: 'mint' })} 快速新增 <span class="hand">點一下就好</span></h2>
    <div class="paygrid">${quick.map(([p, i]) => `<button class="paybtn" data-act="editSub" data-p="${i}">${subBadge(p[0], 38)}<span>${p[0]}</span></button>`).join('')}
      <button class="paybtn add" data-act="editSub">${icon('plus', { size: 34, color: 'stone' })}<span>其他服務</span></button></div>`;
  const listHtml = `<h2 class="sec">${icon('repeat', { size: 24, color: 'lavender' })} 訂閱中</h2>
    ${on.map((f) => row(f)).join('') || '<div class="card soft empty"><div class="hand">還沒有訂閱</div><div class="small">從上面點一個服務開始</div></div>'}`;
  return { html: `${back()}${hdr('月租訂閱', 'monthly subscriptions')}
    <div class="grid2"><div class="card stat tint-lav"><div class="k">${on.length} 個訂閱・每月平均</div><div class="v">${money(monthly)}</div></div><div class="card stat tint-pink"><div class="k">一年約</div><div class="v">${money(monthly * 12)}</div></div></div>
    <p class="small muted">${icon('sparkle', { size: 18 })} 設定一次，到扣款日就自動記進支出。今年到目前已扣 <b>${money(paidY)}</b>。</p>
    ${on.length ? listHtml + quickHtml : quickHtml + listHtml}
    ${off.length ? `<h2 class="sec">已停訂</h2>${off.map((f) => row(f, true)).join('')}` : ''}` };
};
const subTwd = (f) => f.cur === 'USD' ? Math.round((+f.orig || 0) * (+f.rate || 0)) : +f.amount || 0;
ACT.editSub = (el) => {
  const ex = el.dataset.id ? list('fixed').find((x) => x.id === el.dataset.id) : null;
  const p = SUB_PRESETS[el.dataset.p];
  const ms = members(), lastPay = (list('fixed').filter((x) => isSub(x) && x.pay).pop() || {}).pay || '';
  const base = { name: p ? p[0] : '', amount: '', cat: 'c_sub', sub: p ? p[4] : '', member: (ms.find((m) => m.avatar === 'couple') || ms[0] || {}).id, freq: '1', day: String(+today().slice(8)), start: ym(today()), end: '', pay: lastPay, cur: p ? p[5] : 'TWD', orig: '', rate: getSettings().usdRate || '' };
  const f = ex ? { ...base, ...ex, cur: ex.cur || 'TWD', amount: String(C.fixedAmountAt(ex, ym(today()))) } : base;
  f.fromNow = true;
  openSheet({ f, ex,
    onInput: () => { const o = $('#subTwd'); if (o) o.textContent = money(subTwd(SH.f)); },
    render: (sh) => { const ex = sh.ex, stopped = ex && subStopped(ex); return `
    <div class="row between"><h3>${subBadge(sh.f.name, 34)} ${ex ? '編輯' : '新增'}訂閱</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    ${stopped ? `<div class="card soft small">這個服務已停訂，過去的扣款紀錄仍保留。<button class="btn sm mint" style="margin-top:8px" data-act="subAgain">${icon('repeat', { size: 18 })} 重新訂閱</button></div>` : ''}
    <label class="f">服務名稱</label><input class="in" placeholder="例如：Netflix" value="${esc(sh.f.name)}" data-bind="name">
    <label class="f">計價幣別</label>${fseg('cur', [['TWD', '台幣'], ['USD', '美金']], sh.f.cur)}
    ${sh.f.cur === 'USD' ? `<div class="frow"><div><label class="f">每期美金</label><input class="in" inputmode="decimal" placeholder="US$" value="${esc(sh.f.orig)}" data-bind="orig"></div><div><label class="f">匯率（1 美金＝台幣）</label><input class="in" inputmode="decimal" placeholder="看信用卡帳單" value="${esc(sh.f.rate)}" data-bind="rate"></div></div>
      <p class="small muted" style="margin:8px 0 0">每期記帳金額約 <b id="subTwd">${money(subTwd(sh.f))}</b>。海外刷卡手續費可以直接加進匯率裡。</p>`
    : `<label class="f">每期金額</label><div class="amount-wrap"><span class="cur">$</span><input class="amount-in" style="font-size:38px" inputmode="decimal" placeholder="0" value="${esc(sh.f.amount)}" data-bind="amount"></div>`}
    ${ex && ex.start < ym(today()) ? `<label class="check"><input type="checkbox" data-bind="fromNow" ${sh.f.fromNow ? 'checked' : ''}> 金額若有變更，只從本月起套用（保留過去的金額）</label>` : ''}
    <label class="f">多久扣一次</label>${fseg('freq', FREQ, sh.f.freq)}
    <div class="frow"><div><label class="f">幾號扣款</label><input class="in" type="number" min="1" max="31" value="${esc(sh.f.day)}" data-bind="day"></div>
      <div><label class="f">從哪個月開始記</label><input class="in" type="month" value="${sh.f.start}" data-bind="start"></div></div>
    <p class="tiny muted" style="margin:6px 0 0">選以前的月份，會把之前每一期都補記進去。</p>
    <label class="f">用什麼付的</label><div class="paygrid">${(getSettings().pays || []).map((x) => `<button class="paybtn ${sh.f.pay === x ? 'on' : ''}" data-act="vbPay" data-v="${esc(x)}">${payIcon(x, 32)}<span>${esc(x)}</span></button>`).join('')}</div>
    <label class="f">誰在用</label>${memPicker(sh.f)}
    ${sh.f.cat === 'c_sub' ? `<label class="f">類型</label><div class="chips">${((catMap().c_sub || SUB_CAT).subs || []).map((x) => `<button class="chip ${sh.f.sub === x ? 'on' : ''}" data-act="pkSub" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : `<label class="f">分類</label>${catPicker(sh.f)}`}
    ${ex && !stopped ? `<button class="btn block" style="margin-top:14px" data-act="stopSub">停止訂閱（保留過去紀錄）</button>` : ''}
    <div class="sheet-actions">${ex ? `<button class="btn danger" data-act="delFixed">${icon('trash', { size: 20 })}</button>` : ''}<button class="btn pri" data-act="saveSub">${icon('check', { size: 20 })} 儲存</button></div>`; } });
};
ACT.saveSub = () => {
  const f = SH.f, ex = SH.ex;
  if (!String(f.name).trim()) return toast('請填服務名稱');
  if (f.cur === 'USD' && !(+f.orig > 0)) return toast('請填美金金額');
  if (f.cur === 'USD' && !(+f.rate > 0)) return toast('請填匯率');
  const amount = subTwd(f);
  if (!(amount > 0)) return toast('請填金額');
  if (!f.start) return toast('請選開始月份');
  if (f.cat === 'c_sub' && !catMap().c_sub) put('categories', { ...SUB_CAT });
  const usd = f.cur === 'USD';
  const rec = { ...(ex || {}), id: ex ? ex.id : uid('f'), kind: 'sub', name: String(f.name).trim(), cat: f.cat, sub: f.sub || '', member: f.member, freq: String(f.freq), day: String(Math.min(31, Math.max(1, +f.day || 1))), start: f.start, end: f.end || '', pay: f.pay || '', note: f.note || '', paused: !!f.paused, pauses: nextPauses(ex, !!f.paused), cur: f.cur, orig: usd ? String(f.orig) : '', rate: usd ? String(f.rate) : '', ...fixedAmounts(ex, f, amount) };
  put('fixed', rec);
  if (usd && String(f.rate) !== String(getSettings().usdRate || '')) saveSettings({ usdRate: String(f.rate) });
  toast('已儲存，之後會自動記帳'); closeSheet();
};
ACT.stopSub = () => {
  const ex = SH.ex, m = ym(today());
  if (!confirm(`停止訂閱「${ex.name}」？\n之後不再自動記帳，過去的紀錄會保留。`)) return;
  const charged = C.fixedOccurrences(ex, `${m}-01`, today()).length;
  put('fixed', { ...ex, kind: 'sub', end: charged ? m : addMonths(m, -1) }); closeSheet(); toast('已停訂');
};
ACT.subAgain = () => { // 另開一筆，中間沒訂的月份才不會被補記
  const m = ym(today()), charged = C.fixedOccurrences(SH.ex, `${m}-01`, today()).length;
  const { id, history, pauses, ...rest } = SH.f;
  SH.f = { ...rest, start: charged ? addMonths(m, 1) : m, day: charged ? rest.day : String(+today().slice(8)), end: '', paused: false };
  SH.ex = null; refreshSheet(); $('#sheet-body').parentElement.scrollTop = 0;
};

// ================= 家電 =================
const APPL_ICONS = ['washer', 'fridge', 'aircon', 'tv', 'fan', 'laptop', 'phone', 'camera', 'sofa', 'car', 'flame', 'drop', 'box', 'game', 'music', 'bolt'];
const APPL_LIFE = { washer: 10, fridge: 12, aircon: 10, tv: 8, fan: 6, laptop: 5, phone: 3, camera: 6, sofa: 10, car: 12, flame: 10, drop: 8, box: 8, game: 6, music: 8, bolt: 8 };
const yearsBetween = (a, b) => (new Date(b) - new Date(a)) / (365.25 * 864e5);
PAGES.appliances = () => {
  const ap = list('appliances');
  const t = today(), Y = new Date().getFullYear();
  const using = ap.filter((a) => a.status !== 'retired');
  const yearly = using.reduce((s, a) => s + (+a.price || 0) / (+a.life || 10), 0);
  const repairsY = ap.reduce((s, a) => s + (a.repairs || []).filter((r) => r.date.startsWith(String(Y))).reduce((x, r) => x + (+r.amount || 0), 0), 0);
  const total = using.reduce((s, a) => s + (+a.price || 0), 0);
  const remain = using.reduce((s, a) => s + Math.max(0, (+a.price || 0) * (1 - yearsBetween(a.date, t) / (+a.life || 10))), 0);
  const info = (a) => { const age = yearsBetween(a.date, t); const life = +a.life || 10; return { age, life, ratio: age / life, due: (+a.date.slice(0, 4)) + Math.round(life) }; };
  const sorted = ap.slice().sort((a, b) => (a.status === 'retired') - (b.status === 'retired') || info(b).ratio - info(a).ratio);
  const dueMap = {}; using.forEach((a) => { const d = info(a).due; (dueMap[d] ||= []).push(a); });
  const dueYears = Object.keys(dueMap).map(Number).sort().filter((y) => y <= Y + 10);
  const mode = getSettings().amortMode || 'amort';
  return { html: `${back()}${hdr('家電', 'big-ticket stuff')}
    <div class="grid2">
      <div class="card stat tint-lemon"><div class="k">每年攤提</div><div class="v">${money(yearly)}</div><div class="tiny muted">每月應存汰換基金 ${money(yearly / 12)}</div></div>
      <div class="card stat tint-sky"><div class="k">${Y} 維修保養</div><div class="v">${money(repairsY)}</div><div class="tiny muted">已自動算入支出</div></div>
      <div class="card stat soft"><div class="k">使用中購入總額</div><div class="v">${money(total)}</div></div>
      <div class="card stat soft"><div class="k">帳面剩餘價值</div><div class="v">${money(remain)}</div></div>
    </div>
    <div class="card soft small"><div class="row wrap">支出分析中，家電買入成本要：${seg('amortMode', [['amort', '每月攤提'], ['full', '購入當月全額'], ['none', '不計']], mode, 'style="flex:1;min-width:240px"')}</div>
      <div class="tiny muted" style="margin-top:6px">攤提＝買入價 ÷ 使用年限，平均分到每個月，比較能看出真實的生活成本。</div></div>
    <button class="btn pri block" data-act="editAppl">${icon('plus', { size: 20 })} 新增家電</button>
    ${dueYears.length ? `<h2 class="sec">${icon('calendar', { size: 24, color: 'peach' })} 汰換時間軸 <span class="hand">預估哪年該換</span></h2>
    <div class="card"><div class="row wrap" style="gap:14px;align-items:flex-start">${dueYears.map((y) => `<div style="min-width:86px"><div class="hand ${y <= Y ? 'up' : ''}" style="font-size:24px;font-weight:700">${y}${y <= Y ? ' !' : ''}</div>${dueMap[y].map((a) => `<div class="small">${icon(a.icon || 'box', { size: 18 })} ${esc(a.name)}</div>`).join('')}<div class="tiny muted">${money(dueMap[y].reduce((s, a) => s + (+a.price || 0), 0))}</div></div>`).join('')}</div></div>` : ''}
    <h2 class="sec">${icon('washer', { size: 24, color: 'sand' })} 我們家的家電</h2>
    ${sorted.length ? sorted.map((a) => { const i = info(a); const warr = a.warranty && a.warranty >= t; const rep = (a.repairs || []).reduce((s, r) => s + (+r.amount || 0), 0);
      return `<div class="card soft tap" style="${a.status === 'retired' ? 'opacity:.55' : ''};cursor:pointer" data-act="openAppl" data-id="${a.id}">
        <div class="row">${icon(a.icon || 'box', { size: 46, color: a.color || 'sand' })}<div class="grow"><div class="t" style="font-size:16px;font-weight:700">${esc(a.name)} ${a.status === 'retired' ? '<span class="badge">已汰換</span>' : warr ? '<span class="badge fixed">保固中</span>' : ''}</div>
          <div class="d small muted">${esc(a.brand || '')} · ${a.date} 購入 · ${memName(a.member)}</div></div><div style="text-align:right"><div class="amt hand" style="font-size:24px;font-weight:700">${money(a.price)}</div><div class="tiny muted">每年 ${money((+a.price || 0) / i.life)}</div></div></div>
        <div class="row small" style="margin-top:8px"><span class="muted" style="white-space:nowrap">用了 ${i.age.toFixed(1)} / ${i.life} 年</span><div class="grow appl-life" data-r="${Math.min(1, i.ratio)}"></div><span class="muted" style="white-space:nowrap">${i.ratio >= 1 ? '超齡服役' : `約 ${i.due} 年換`}</span></div>
        ${rep ? `<div class="tiny muted">維修保養 ${(a.repairs || []).length} 次，共 ${money(rep)}</div>` : ''}</div>`; }).join('')
      : '<div class="card soft empty"><div class="hand">洗衣機、冰箱、冷氣、電視…</div><div class="small">記下買入價與年限，自動幫你攤提</div></div>'}` ,
    after: () => document.querySelectorAll('.appl-life').forEach((el) => lifeBar(el, +el.dataset.r)) };
};
ACT.openAppl = (el) => {
  const a = list('appliances').find((x) => x.id === el.dataset.id); if (!a) return;
  openSheet({ live: true, id: a.id, render: (sh) => {
    const x = list('appliances').find((y) => y.id === sh.id); if (!x) return '';
    const reps = (x.repairs || []).slice().sort((p, q) => q.date.localeCompare(p.date));
    return `<div class="row between"><h3>${icon(x.icon || 'box', { size: 36, color: x.color || 'sand' })} ${esc(x.name)}</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <div class="grid2 small"><div>品牌型號：${esc(x.brand || '—')}</div><div>購入：${x.date}</div><div>價格：${money(x.price)}</div><div>年限：${x.life} 年</div><div>保固到：${x.warranty || '—'}</div><div>每月攤提：${money((+x.price || 0) / ((+x.life || 10) * 12))}</div></div>
    ${x.note ? `<p class="small muted">${esc(x.note)}</p>` : ''}
    <h3 style="font-size:16px;margin-top:16px">${icon('wrench', { size: 22 })} 維修保養紀錄 <span class="tiny muted">（會算入支出）</span></h3>
    <div class="card soft" style="padding:8px 12px">${reps.map((r) => `<div class="li"><div class="grow"><div class="t">${esc(r.note || '維修保養')}</div><div class="d">${fmtDay(r.date)}</div></div><div class="amt">${money(r.amount)}</div><button class="iconbtn" data-act="delRepair" data-rid="${r.id}">${icon('trash', { size: 18 })}</button></div>`).join('') || '<div class="empty small">尚無紀錄</div>'}</div>
    <div class="frow"><input id="rpDate" class="in" type="date" value="${today()}"><input id="rpAmt" class="in" inputmode="decimal" placeholder="金額"></div>
    <div class="row" style="margin-top:8px"><input id="rpNote" class="in" placeholder="例如：清洗、換濾網、更換零件"><button class="btn mint" data-act="addRepair">新增</button></div>
    <div class="sheet-actions"><button class="btn" data-act="editAppl" data-id="${x.id}">${icon('pencil', { size: 20 })} 編輯資料</button></div>`; } });
};
ACT.addRepair = () => {
  const a = { ...list('appliances').find((x) => x.id === SH.id) };
  const amount = Number($('#rpAmt').value), date = $('#rpDate').value;
  if (!(amount >= 0) || !$('#rpAmt').value) return toast('請填金額');
  a.repairs = [...(a.repairs || []), { id: uid('r'), date, amount, note: $('#rpNote').value.trim() }];
  put('appliances', a); toast('已記錄'); refreshSheet();
};
ACT.delRepair = (el) => { if (!confirm('刪除這筆維修紀錄？')) return; const a = { ...list('appliances').find((x) => x.id === SH.id) }; a.repairs = (a.repairs || []).filter((r) => r.id !== el.dataset.rid); put('appliances', a); refreshSheet(); };
ACT.editAppl = (el) => {
  const ex = el.dataset && el.dataset.id ? list('appliances').find((a) => a.id === el.dataset.id) : null;
  const f = ex ? { ...ex } : { name: '', icon: 'washer', color: 'sand', brand: '', price: '', date: today(), life: '10', warranty: '', member: 'm_both', note: '', status: 'use' };
  openSheet({ f, ex, onInput: (k) => { if (k === 'life') f.lifeTouched = true; }, render: (sh) => `
    <div class="row between"><h3>${ex ? '編輯' : '新增'}家電</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <div class="icpick" style="max-height:none">${APPL_ICONS.map((i) => `<button class="${sh.f.icon === i ? 'on' : ''}" data-act="applIcon" data-v="${i}">${icon(i, { size: 30, color: sh.f.color })}</button>`).join('')}</div>
    <div class="swatches" style="margin-top:8px">${COLOR_KEYS.map((k) => `<button class="sw ${sh.f.color === k ? 'on' : ''}" style="background:${col(k)}" data-act="applColor" data-v="${k}"></button>`).join('')}</div>
    <label class="f">名稱</label><input class="in" placeholder="例如：客廳冷氣" value="${esc(sh.f.name)}" data-bind="name">
    <label class="f">品牌 / 型號</label><input class="in" value="${esc(sh.f.brand)}" data-bind="brand">
    <div class="frow"><div><label class="f">買入價格</label><input class="in" inputmode="decimal" value="${esc(sh.f.price)}" data-bind="price"></div><div><label class="f">購入日期</label><input class="in" type="date" value="${sh.f.date}" data-bind="date"></div></div>
    <div class="frow"><div><label class="f">預計使用年限</label><input class="in" type="number" step="0.5" min="0.5" value="${esc(sh.f.life)}" data-bind="life"></div><div><label class="f">保固到期</label><input class="in" type="date" value="${sh.f.warranty || ''}" data-bind="warranty"></div></div>
    <label class="f">屬於</label>${memPicker(sh.f)}
    <label class="f">備註</label><input class="in" placeholder="購買通路、序號…" value="${esc(sh.f.note)}" data-bind="note">
    <label class="check"><input type="checkbox" data-bind="retired" ${sh.f.status === 'retired' ? 'checked' : ''}> 已汰換（不再計入汰換基金）</label>
    <div class="sheet-actions">${ex ? `<button class="btn danger" data-act="delAppl">${icon('trash', { size: 20 })}</button>` : ''}<button class="btn pri" data-act="saveAppl">${icon('check', { size: 20 })} 儲存</button></div>` });
};
ACT.applIcon = (el) => { SH.f.icon = el.dataset.v; if (!SH.ex && !SH.f.lifeTouched) SH.f.life = String(APPL_LIFE[el.dataset.v] || 8); refreshSheet(); };
ACT.applColor = (el) => { SH.f.color = el.dataset.v; refreshSheet(); };
ACT.saveAppl = () => {
  const f = SH.f;
  if (!f.name.trim()) return toast('請填名稱');
  if (!(+f.price > 0)) return toast('請填價格');
  if (!f.date) return toast('請填購入日期');
  const rec = { ...(SH.ex || {}), name: f.name.trim(), icon: f.icon, color: f.color, brand: f.brand, price: +f.price, date: f.date, life: +f.life || 10, warranty: f.warranty || '', member: f.member, note: f.note, status: (f.retired ?? (f.status === 'retired')) ? 'retired' : 'use' };
  if (!SH.ex) rec.id = uid('a');
  put('appliances', rec); toast('已儲存'); closeSheet();
};
ACT.delAppl = () => { if (!confirm('確定刪除這台家電與它的維修紀錄？')) return; del('appliances', SH.ex.id); closeSheet(); toast('已刪除'); };

// ================= 禮券 =================
PAGES.vouchers = () => {
  const vs = C.vouchers();
  const stats = vs.map((v) => [v, C.voucherStats(v)]);
  const bal = stats.filter(([v]) => !v.archived).reduce((s, [, st]) => s + st.balance, 0);
  const saved = stats.reduce((s, [, st]) => s + st.saved, 0);
  return { html: `${back()}${hdr('禮券', 'prepaid, not spent')}
    <div class="card tint-lemon small">
      <b>${icon('ticket', { size: 22 })} 禮券怎麼記？</b>
      <p style="margin:6px 0 0">① <b>買券</b>：在這裡按「買了一批禮券」，填實際刷了多少、用哪張卡付。<b>這筆當下就算進支出</b>（分類是「禮券」），跟信用卡帳單對得起來。<br>
      ② <b>用券買東西</b>：照平常記一筆，付款方式選這張禮券。這筆只記成<b>「禮券消費」備忘，不計入支出</b>，不會重複。<br>
      ③ 分析頁會另外列出「禮券消費」都買了什麼分類，方便以後回頭看。<br>
      ④ 用不完或過期，按「餘額作廢」把剩餘歸零就好（錢在買券時已經算過了）。</p>
      <p class="tiny muted" style="margin:6px 0 0">以前已經把「買券」手動記成一筆支出的話，請到明細刪掉那筆，改在這裡新增，才不會算兩次。</p>
    </div>
    <div class="grid2"><div class="card stat tint-mint"><div class="k">券內剩餘</div><div class="v">${money(bal)}</div></div><div class="card stat soft"><div class="k">折價省下</div><div class="v">${money(saved)}</div></div></div>
    <button class="btn pri block" data-act="newVoucher">${icon('plus', { size: 20 })} 買了一批禮券</button>
    <div style="margin-top:14px">${stats.length ? stats.map(([v, st]) => `<div class="card soft tap" style="cursor:pointer;${v.archived ? 'opacity:.5' : ''}" data-act="openVoucher" data-id="${v.id}">
      <div class="row">${icon('ticket', { size: 42, color: v.color || 'lemon' })}<div class="grow"><div class="t" style="font-weight:700">${esc(v.name)} ${v.archived ? '<span class="badge">已用完</span>' : ''}</div>
        <div class="d small muted">買了 ${money(st.face)}${st.saved > 0 ? `（實付 ${money(st.paid)}）` : ''} · 用了 ${money(st.used)}${st.lost ? ` · 作廢 ${money(st.lost)}` : ''}</div></div>
        <div style="text-align:right"><div class="tiny muted">剩餘</div><div class="amt hand" style="font-size:26px;font-weight:700">${money(st.balance)}</div></div></div>
      ${st.face ? `<div class="vbar" data-r="${Math.max(0, (st.used + st.lost) / st.face)}" style="margin-top:6px"></div>` : ''}</div>`).join('')
      : '<div class="card soft empty"><div class="hand">全聯、家樂福、百貨禮券…</div><div class="small">買券時記在這裡，用券時才算支出</div></div>'}</div>`,
    after: () => document.querySelectorAll('.vbar').forEach((el) => progress(el, +el.dataset.r, 'lemon')) };
};
ACT.newVoucher = () => {
  const vs = C.vouchers().filter((v) => !v.archived);
  const pays = getSettings().pays || [];
  const f = { vid: vs[0] ? vs[0].id : '_new', name: '', member: 'm_both', date: today(), paid: '', face: '', note: '', pay: pays.find((p) => /信用卡/.test(p)) || pays[0] || '' };
  openSheet({ f, render: (sh) => `
    <div class="row between"><h3>${icon('ticket', { size: 30, color: 'lemon' })} 買了一批禮券</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <p class="small muted" style="margin:0">這筆會照「實際付的錢」算進當天支出。之後用券購物只記備忘，不再重複算。</p>
    <label class="f">哪一種券</label>
    <div class="chips">${vs.map((v) => `<button class="chip ${sh.f.vid === v.id ? 'on' : ''}" data-act="vPick" data-v="${v.id}">${esc(v.name)}</button>`).join('')}<button class="chip ${sh.f.vid === '_new' ? 'on' : ''}" data-act="vPick" data-v="_new">＋ 新的券種</button></div>
    ${sh.f.vid === '_new' ? `<label class="f">券的名稱</label><input class="in" placeholder="例如：全聯禮券、家樂福禮券" value="${esc(sh.f.name)}" data-bind="name">` : ''}
    <div class="frow"><div><label class="f">券面總額</label><input class="in" inputmode="decimal" placeholder="例如 10000" value="${esc(sh.f.face)}" data-bind="face"></div>
      <div><label class="f">實際刷了多少（計入支出）</label><input class="in" inputmode="decimal" placeholder="同券面可空白" value="${esc(sh.f.paid)}" data-bind="paid"></div></div>
    <label class="f">用什麼付的</label>
    <div class="paygrid">${(getSettings().pays || []).map((p) => `<button class="paybtn ${sh.f.pay === p ? 'on' : ''}" data-act="vbPay" data-v="${esc(p)}">${payIcon(p, 32)}<span>${esc(p)}</span></button>`).join('')}</div>
    <label class="f">誰買的</label>${memPicker(sh.f)}
    <div class="frow"><div><label class="f">購買日期</label><input class="in" type="date" value="${sh.f.date}" data-bind="date"></div><div><label class="f">備註</label><input class="in" placeholder="例如：公司福委會" value="${esc(sh.f.note)}" data-bind="note"></div></div>
    <div class="sheet-actions"><button class="btn pri" data-act="saveVoucherBuy">${icon('check', { size: 20 })} 儲存</button></div>` });
};
ACT.vPick = (el) => { SH.f.vid = el.dataset.v; refreshSheet(); };
ACT.vbPay = (el) => { SH.f.pay = SH.f.pay === el.dataset.v ? '' : el.dataset.v; refreshSheet(); };
ACT.saveVoucherBuy = () => {
  const f = SH.f; const face = +f.face, paid = f.paid === '' ? face : +f.paid;
  if (!(face > 0)) return toast('請填券面總額');
  if (!(paid >= 0)) return toast('實付金額不對');
  let v;
  if (f.vid === '_new') { if (!f.name.trim()) return toast('請填券的名稱'); v = { id: uid('v'), name: f.name.trim(), color: 'lemon', member: f.member, buys: [], writeoffs: [] }; }
  else v = { ...list('vouchers').find((x) => x.id === f.vid) };
  v.buys = [...(v.buys || []), { id: uid('b'), date: f.date || today(), face, paid, note: f.note, pay: f.pay || '', member: f.member }];
  v.archived = false;
  put('vouchers', v); closeSheet(); toast(`${v.name} +${money(face)}`);
};
ACT.openVoucher = (el) => openSheet({ live: true, id: el.dataset.id, render: (sh) => {
  const v = list('vouchers').find((x) => x.id === sh.id); if (!v) return '';
  const st = C.voucherStats(v);
  const uses = st.uses.slice().sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="row between"><h3>${icon('ticket', { size: 34, color: v.color || 'lemon' })} ${esc(v.name)}</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
  <div class="grid3"><div class="card stat soft"><div class="k">剩餘</div><div class="v">${money(st.balance)}</div></div><div class="card stat soft"><div class="k">已用</div><div class="v">${money(st.used)}</div></div><div class="card stat soft"><div class="k">折扣</div><div class="v">${st.face ? Math.round((st.paid / st.face) * 1000) / 10 + '%' : '—'}</div></div></div>
  <h3 style="font-size:16px">${icon('download', { size: 20 })} 買券紀錄 <span class="tiny muted">（已計入支出）</span></h3>
  <div class="card soft" style="padding:6px 12px">${(v.buys || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map((b) => `<div class="li"><div class="grow"><div class="t">實付 ${money(b.paid)}${b.paid !== b.face ? ` · 券面 ${money(b.face)}` : ''}</div><div class="d">${fmtDay(b.date)}${b.pay ? ` · ${payIcon(b.pay, 16)}${esc(b.pay)}` : ''}${b.note ? ' · ' + esc(b.note) : ''}</div></div><button class="iconbtn" data-act="delVBuy" data-bid="${b.id}">${icon('trash', { size: 18 })}</button></div>`).join('') || '<div class="empty small">尚無</div>'}</div>
  <h3 style="font-size:16px">${icon('cart', { size: 20 })} 用券買了什麼 <span class="tiny muted">（備忘，不計入）</span></h3>
  <div class="card soft" style="padding:4px 12px">${uses.slice(0, 50).map((e) => rowHtml(e)).join('') || '<div class="empty small">還沒用過。記帳時付款方式選這張券就會出現在這裡</div>'}</div>
  ${(v.writeoffs || []).length ? `<div class="small muted">作廢紀錄：${v.writeoffs.map((w) => `${w.date} ${money(w.face)} <button class="btn sm ghost" data-act="delWriteoff" data-wid="${w.id}">復原</button>`).join('、')}</div>` : ''}
  <div class="sheet-actions">
    ${st.balance > 0 ? `<button class="btn" data-act="writeoff">${icon('close', { size: 18 })} 餘額作廢</button>` : `<button class="btn" data-act="vArchive">${v.archived ? '取消封存' : '封存（用完了）'}</button>`}
    <button class="btn" data-act="vRename">${icon('pencil', { size: 18 })} 改名</button>
    ${!st.uses.length ? `<button class="btn danger" data-act="vDelete">${icon('trash', { size: 18 })}</button>` : ''}
  </div>`;
}});
const curV = () => ({ ...list('vouchers').find((x) => x.id === SH.id) });
ACT.delVBuy = (el) => { if (!confirm('刪除這筆買券紀錄？\n它在支出裡的那筆也會一起消失。')) return; const v = curV(); v.buys = (v.buys || []).filter((b) => b.id !== el.dataset.bid); put('vouchers', v); };
ACT.writeoff = () => { const v = curV(); const bal = C.voucherStats(v).balance; if (!confirm(`把「${v.name}」剩下的 ${money(bal)} 作廢？\n（過期或不會再用。只是把餘額歸零，不會再算一次支出）`)) return; v.writeoffs = [...(v.writeoffs || []), { id: uid('w'), date: today(), face: bal }]; v.archived = true; put('vouchers', v); toast('已作廢'); };
ACT.delWriteoff = (el) => { const v = curV(); v.writeoffs = (v.writeoffs || []).filter((w) => w.id !== el.dataset.wid); v.archived = false; put('vouchers', v); };
ACT.vArchive = () => { const v = curV(); v.archived = !v.archived; put('vouchers', v); };
ACT.vRename = () => { const v = curV(); const n = (prompt('新名稱', v.name) || '').trim(); if (n) { v.name = n; put('vouchers', v); } };
ACT.vDelete = () => { if (!confirm('刪除這種禮券與所有買券紀錄？')) return; del('vouchers', SH.id); closeSheet(); };

// ================= 股票與保險 =================
const ATYPE = [['stock', '股票'], ['insurance', '人壽保險'], ['fund', '基金/ETF'], ['other', '其他']];
const AICON = { stock: 'stock', insurance: 'shield', fund: 'piggy', other: 'coin' };
const ACOLOR = { stock: 'sky', insurance: 'mint', fund: 'lavender', other: 'peach' };
PAGES.assets = () => {
  const A = (UI.assets ||= { type: 'all' });
  const all = list('assets');
  const as = all.filter((a) => A.type === 'all' || a.type === A.type);
  const years = C.assetYears();
  const Y = new Date().getFullYear();
  const yearTotal = (arr, y) => arr.reduce((s, a) => s + (C.assetYearValue(a, y) || 0), 0);
  const totals = years.map((y) => yearTotal(as, y));
  const now = totals[totals.length - 1] || 0, lastY = totals.length > 1 ? totals[totals.length - 2] : 0;
  const types = ATYPE.filter(([k]) => all.some((a) => a.type === k));
  const series = A.type === 'all' && types.length > 1
    ? [{ label: '總計', color: 'pink', values: totals, bold: true, area: true }, ...types.map(([k, l]) => ({ label: l, color: ACOLOR[k], values: years.map((y) => yearTotal(all.filter((a) => a.type === k), y)) }))]
    : [{ label: '總計', color: ACOLOR[A.type] || 'pink', values: totals, bold: true, area: true }];
  return { html: `${back()}${hdr('股票與保險', 'slow & steady')}
    ${seg('asType', [['all', '全部'], ...ATYPE], A.type)}
    <div class="grid2" style="margin-top:12px">
      <div class="card stat tint-mint"><div class="k">目前現值</div><div class="v">${money(now)}</div></div>
      <div class="card stat soft"><div class="k">比去年底</div><div class="v ${now >= lastY ? 'down' : 'up'}">${money(now - lastY, true)}</div><div class="tiny muted">${pctStr(pct(now, lastY))}</div></div>
    </div>
    <div class="row" style="gap:10px"><button class="btn pri grow" data-act="editAsset">${icon('plus', { size: 20 })} 新增</button><button class="btn lemon grow" data-act="stocktake">${icon('calendar', { size: 20 })} 年度盤點</button></div>
    <h2 class="sec">${icon('stock', { size: 24, color: 'sky' })} 每年浮動 <span class="hand">取每年最後一次紀錄</span></h2>
    <div class="card">${years.length > 0 && all.length ? `<div id="asLine" class="chart"></div>` : '<div class="empty small">新增資產並記錄現值後，這裡會畫出每年的浮動</div>'}</div>
    ${years.length > 1 ? `<div class="card soft"><div class="tblwrap"><table class="tbl"><tr><th>年底</th>${types.map(([, l]) => `<th>${l}</th>`).join('')}<th>合計</th><th>年增減</th></tr>
      ${years.slice().reverse().map((y, i, arr) => { const t = yearTotal(all, y), p = yearTotal(all, y - 1); return `<tr><td>${y}${y === Y ? '（今）' : ''}</td>${types.map(([k]) => `<td>${Math.round(yearTotal(all.filter((a) => a.type === k), y)).toLocaleString()}</td>`).join('')}<td><b>${Math.round(t).toLocaleString()}</b></td><td class="${t >= p ? 'down' : 'up'}">${p ? pctStr(pct(t, p)) : '—'}</td></tr>`; }).join('')}</table></div></div>` : ''}
    <h2 class="sec">${icon('coin', { size: 24, color: 'lemon' })} 明細</h2>
    ${as.length ? as.sort((a, b) => (a.sold ? 1 : 0) - (b.sold ? 1 : 0)).map((a) => { const l = C.assetLatest(a); const v = l ? +l.value : 0; const prevY = C.assetYearValue(a, Y - 1);
      const extra = a.type === 'insurance' ? (a.premium ? `年繳 ${money(a.premium)}${a.cover ? ' · 保額 ' + money(a.cover) : ''}` : '') : (a.cost ? `投入 ${money(a.cost)} · <span class="${v >= a.cost ? 'down' : 'up'}">${money(v - a.cost, true)}</span>` : '');
      return `<div class="card soft li tap" style="padding:12px;margin-bottom:8px;${a.sold ? 'opacity:.5' : ''}" data-act="openAsset" data-id="${a.id}">${icon(AICON[a.type] || 'coin', { size: 40, color: ACOLOR[a.type] })}
        <div class="grow"><div class="t">${esc(a.name)} ${a.code ? `<span class="tiny muted">${esc(a.code)}</span>` : ''}</div><div class="d">${memAv(a.owner, 16)} ${(ATYPE.find((x) => x[0] === a.type) || [, ''])[1]} · ${l ? '更新於 ' + l.date : '尚未記錄現值'}</div>${extra ? `<div class="d">${extra}</div>` : ''}</div>
        <div style="text-align:right"><div class="amt">${money(v)}</div>${prevY ? `<div class="tiny ${v >= prevY ? 'down' : 'up'}">${pctStr(pct(v, prevY))}</div>` : ''}</div></div>`; }).join('')
      : '<div class="card soft empty"><div class="hand">把股票、保單放進來</div><div class="small">每年記一次現值，就能看到長期的浮動</div></div>'}`,
    after: () => { const el = $('#asLine'); if (el) lineChart(el, years.map(String), series, { legend: series.length > 1, lastLabel: true, h: 270 }); } };
};
ACT.asType = (el) => { UI.assets.type = el.dataset.v; rerender(); };
ACT.editAsset = (el) => {
  const ex = el.dataset && el.dataset.id ? list('assets').find((a) => a.id === el.dataset.id) : null;
  const f = ex ? { ...ex } : { type: UI.assets && UI.assets.type !== 'all' ? UI.assets.type : 'stock', name: '', code: '', owner: 'm_hus', cost: '', premium: '', cover: '', start: '', payYears: '', note: '', sold: '', firstValue: '', firstDate: today() };
  openSheet({ f, ex, render: (sh) => { const ins = sh.f.type === 'insurance'; return `
    <div class="row between"><h3>${ex ? '編輯' : '新增'}資產</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    ${fseg('type', ATYPE, sh.f.type)}
    <label class="f">名稱</label><input class="in" placeholder="${ins ? '例如：○○終身壽險' : '例如：台積電、0050'}" value="${esc(sh.f.name)}" data-bind="name">
    <label class="f">${ins ? '保險公司 / 保單號碼' : '代號 / 券商'}</label><input class="in" value="${esc(sh.f.code)}" data-bind="code">
    ${ins ? `<div class="frow"><div><label class="f">年繳保費</label><input class="in" inputmode="decimal" value="${esc(sh.f.premium)}" data-bind="premium"></div><div><label class="f">保額</label><input class="in" inputmode="decimal" value="${esc(sh.f.cover)}" data-bind="cover"></div></div>
      <div class="frow"><div><label class="f">生效日</label><input class="in" type="date" value="${sh.f.start || ''}" data-bind="start"></div><div><label class="f">繳費年期</label><input class="in" type="number" value="${esc(sh.f.payYears)}" data-bind="payYears"></div></div>
      <p class="tiny muted">保費想算進每月支出，請另外到「固定支出」新增一筆（分類選保險）。這裡記的是保單價值（解約金）。</p>`
      : `<label class="f">投入成本（可空白）</label><input class="in" inputmode="decimal" value="${esc(sh.f.cost)}" data-bind="cost">`}
    <label class="f">持有人 / 被保人</label>${memPicker({ member: sh.f.owner }).replace(/pkMem/g, 'asOwner')}
    ${!ex ? `<div class="frow"><div><label class="f">${ins ? '目前保單價值' : '目前市值'}</label><input class="in" inputmode="decimal" value="${esc(sh.f.firstValue)}" data-bind="firstValue"></div><div><label class="f">日期</label><input class="in" type="date" value="${sh.f.firstDate}" data-bind="firstDate"></div></div>` : ''}
    <label class="f">備註</label><input class="in" value="${esc(sh.f.note)}" data-bind="note">
    ${ex ? `<label class="f">已賣出 / 解約 / 滿期日（可空白）</label><input class="in" type="date" value="${sh.f.sold || ''}" data-bind="sold">` : ''}
    <div class="sheet-actions">${ex ? `<button class="btn danger" data-act="delAsset">${icon('trash', { size: 20 })}</button>` : ''}<button class="btn pri" data-act="saveAsset">${icon('check', { size: 20 })} 儲存</button></div>`; } });
};
ACT.asOwner = (el) => { SH.f.owner = el.dataset.v; refreshSheet(); };
ACT.saveAsset = () => {
  const f = SH.f;
  if (!f.name.trim()) return toast('請填名稱');
  const rec = { ...(SH.ex || {}), type: f.type, name: f.name.trim(), code: f.code, owner: f.owner, cost: +f.cost || 0, premium: +f.premium || 0, cover: +f.cover || 0, start: f.start || '', payYears: +f.payYears || 0, note: f.note, sold: f.sold || '' };
  if (!SH.ex) { rec.id = uid('s'); rec.snaps = f.firstValue !== '' ? [{ id: uid('n'), date: f.firstDate || today(), value: +f.firstValue || 0 }] : []; }
  delete rec.firstValue; delete rec.firstDate;
  put('assets', rec); toast('已儲存'); closeSheet();
};
ACT.delAsset = () => { if (!confirm('確定刪除這筆資產與所有歷史紀錄？')) return; del('assets', SH.ex.id); closeSheet(); toast('已刪除'); };
ACT.openAsset = (el) => {
  openSheet({ live: true, id: el.dataset.id, render: (sh) => {
    const a = list('assets').find((x) => x.id === sh.id); if (!a) return '';
    const sn = (a.snaps || []).slice().sort((p, q) => q.date.localeCompare(p.date));
    const paid = a.type === 'insurance' && a.premium && a.start ? a.premium * Math.min(a.payYears || 99, Math.floor(yearsBetween(a.start, today())) + 1) : 0;
    return `<div class="row between"><h3>${icon(AICON[a.type], { size: 36, color: ACOLOR[a.type] })} ${esc(a.name)}</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    ${paid ? `<div class="card soft small">累計已繳保費約 <b class="hand" style="font-size:20px">${money(paid)}</b>，目前保單價值 <b class="hand" style="font-size:20px">${money((sn[0] || {}).value)}</b>（${pctStr(pct((sn[0] || {}).value || 0, paid))}）</div>` : ''}
    <div id="asMini" class="chart"></div>
    <h3 style="font-size:16px">記一筆現值</h3>
    <div class="frow"><input id="snDate" class="in" type="date" value="${today()}"><input id="snVal" class="in" inputmode="decimal" placeholder="${a.type === 'insurance' ? '保單價值' : '市值'}"></div>
    <button class="btn mint block" style="margin-top:8px" data-act="addSnap">${icon('plus', { size: 20 })} 新增紀錄</button>
    <div class="card soft" style="padding:6px 12px;margin-top:12px">${sn.map((s) => `<div class="li"><div class="grow">${s.date}</div><div class="amt">${money(s.value)}</div><button class="iconbtn" data-act="delSnap" data-sid="${s.id}">${icon('trash', { size: 18 })}</button></div>`).join('') || '<div class="empty small">尚無紀錄</div>'}</div>
    <div class="sheet-actions"><button class="btn" data-act="editAsset" data-id="${a.id}">${icon('pencil', { size: 20 })} 編輯資料</button></div>`; },
    after: (sh) => { const a = list('assets').find((x) => x.id === sh.id); const el = $('#asMini'); if (!a || !el) return; const sn = (a.snaps || []).slice().sort((p, q) => p.date.localeCompare(q.date)); if (sn.length) lineChart(el, sn.map((s) => s.date.slice(2, 7).replace('-', '/')), [{ label: a.name, color: ACOLOR[a.type], values: sn.map((s) => +s.value), area: true, bold: true }], { h: 190, lastLabel: true }); } });
};
ACT.addSnap = () => { const v = $('#snVal').value; if (v === '') return toast('請填金額'); const a = { ...list('assets').find((x) => x.id === SH.id) }; a.snaps = [...(a.snaps || []), { id: uid('n'), date: $('#snDate').value || today(), value: +v }]; put('assets', a); toast('已記錄'); refreshSheet(); };
ACT.delSnap = (el) => { if (!confirm('刪除這筆紀錄？')) return; const a = { ...list('assets').find((x) => x.id === SH.id) }; a.snaps = (a.snaps || []).filter((s) => s.id !== el.dataset.sid); put('assets', a); refreshSheet(); };
ACT.stocktake = () => {
  const as = list('assets').filter((a) => !a.sold);
  if (!as.length) return toast('請先新增資產');
  openSheet({ render: () => `<div class="row between"><h3>${icon('calendar', { size: 30, color: 'lemon' })} 年度盤點</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <p class="small muted">一次填好所有資產的現值（空白的會略過）。建議每年 12 月底做一次。</p>
    <label class="f">盤點日期</label><input id="stDate" class="in" type="date" value="${today()}">
    ${as.map((a) => { const l = C.assetLatest(a); return `<label class="f">${icon(AICON[a.type], { size: 20 })} ${esc(a.name)} <span class="tiny">上次 ${l ? money(l.value) + '（' + l.date + '）' : '—'}</span></label><input class="in st-in" data-id="${a.id}" inputmode="decimal" placeholder="${l ? Math.round(l.value) : ''}">`; }).join('')}
    <div class="sheet-actions"><button class="btn pri" data-act="saveStocktake">${icon('check', { size: 20 })} 全部儲存</button></div>` });
};
ACT.saveStocktake = () => {
  const date = $('#stDate').value || today(); let n = 0;
  document.querySelectorAll('.st-in').forEach((el) => { if (el.value === '') return; const a = { ...list('assets').find((x) => x.id === el.dataset.id) }; a.snaps = [...(a.snaps || []), { id: uid('n'), date, value: +el.value }]; put('assets', a); n++; });
  toast(`已更新 ${n} 筆`); closeSheet();
};

// ================= 分類 =================
PAGES.categories = () => {
  const cs = cats();
  return { html: `${back()}${hdr('分類', 'sort it your way')}
    <button class="btn pri block" data-act="editCat">${icon('plus', { size: 20 })} 新增分類</button>
    <div class="card soft" style="margin-top:12px;padding:6px 12px">${cs.map((c, i) => `<div class="li" style="${c.hidden ? 'opacity:.45' : ''}">${icon(c.icon, { size: 38, color: c.color })}<div class="grow tap" data-act="editCat" data-id="${c.id}" style="cursor:pointer"><div class="t">${esc(c.name)} ${c.hidden ? '<span class="badge">隱藏</span>' : ''}</div><div class="d">${(c.subs || []).map(esc).join('、') || '無細項'}</div></div>
      <button class="iconbtn" data-act="catMove" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled style="opacity:.2"' : ''}>${icon('up', { size: 18 })}</button><button class="iconbtn" data-act="catMove" data-i="${i}" data-d="1" ${i === cs.length - 1 ? 'disabled style="opacity:.2"' : ''}>${icon('down', { size: 18 })}</button></div>`).join('')}</div>` };
};
ACT.catMove = (el) => {
  const cs = cats(); const i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= cs.length) return;
  [cs[i], cs[j]] = [cs[j], cs[i]]; cs.forEach((c, k) => { if (c.order !== k + 1) put('categories', { ...c, order: k + 1 }); });
};
ACT.editCat = (el, e, cb) => {
  const ex = el && el.dataset && el.dataset.id ? catMap()[el.dataset.id] : null;
  const f = ex ? { ...ex, subs: [...(ex.subs || [])] } : { name: '', icon: 'sparkle', color: 'peach', subs: [], hidden: false };
  openSheet({ f, ex, cb, render: (sh) => `
    <div class="row between"><h3>${ex ? '編輯' : '新增'}分類</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <div class="row">${icon(sh.f.icon, { size: 56, color: sh.f.color })}<input class="in grow" placeholder="分類名稱" value="${esc(sh.f.name)}" data-bind="name"></div>
    <label class="f">選一個手繪圖示</label><div class="icpick">${CAT_ICON_CHOICES.map((i) => `<button class="${sh.f.icon === i ? 'on' : ''}" data-act="catIcon" data-v="${i}">${icon(i, { size: 30 })}</button>`).join('')}</div>
    <label class="f">馬卡龍色</label><div class="swatches">${COLOR_KEYS.map((k) => `<button class="sw ${sh.f.color === k ? 'on' : ''}" style="background:${col(k)}" data-act="catColor" data-v="${k}"></button>`).join('')}</div>
    <label class="f">細項（點一下移除）</label><div class="chips">${sh.f.subs.map((s, i) => `<button class="chip" data-act="catDelSub" data-i="${i}">${esc(s)} ✕</button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><input id="newSub" class="in" placeholder="新增細項，例如：早餐"><button class="btn mint" data-act="catAddSub">加入</button></div>
    ${ex ? `<label class="check"><input type="checkbox" data-bind="hidden" ${sh.f.hidden ? 'checked' : ''}> 隱藏這個分類（舊紀錄保留）</label>` : ''}
    <div class="sheet-actions">${ex ? `<button class="btn danger" data-act="delCat">${icon('trash', { size: 20 })}</button>` : ''}<button class="btn pri" data-act="saveCat">${icon('check', { size: 20 })} 儲存</button></div>` });
};
ACT.catIcon = (el) => { SH.f.icon = el.dataset.v; refreshSheet(); };
ACT.catColor = (el) => { SH.f.color = el.dataset.v; refreshSheet(); };
ACT.catAddSub = () => { const v = $('#newSub').value.trim(); if (!v) return; if (!SH.f.subs.includes(v)) SH.f.subs.push(v); refreshSheet(); setTimeout(() => $('#newSub') && $('#newSub').focus(), 30); };
ACT.catDelSub = (el) => { SH.f.subs.splice(+el.dataset.i, 1); refreshSheet(); };
ACT.saveCat = () => {
  const f = SH.f; if (!f.name.trim()) return toast('請填名稱');
  const pending = $('#newSub') && $('#newSub').value.trim(); if (pending && !f.subs.includes(pending)) f.subs.push(pending);
  const rec = { ...(SH.ex || {}), name: f.name.trim(), icon: f.icon, color: f.color, subs: f.subs, hidden: !!f.hidden };
  if (!SH.ex) { rec.id = uid('c'); rec.order = cats().length + 1; }
  put('categories', rec); const cb = SH.cb; closeSheet(); toast('已儲存'); if (cb) cb(rec);
};
ACT.delCat = () => {
  const id = SH.ex.id;
  const used = allRealExpenses().some((e) => e.cat === id) || list('fixed').some((f) => f.cat === id);
  if (used) return toast('這個分類已有紀錄，請改用「隱藏」');
  if (!confirm('確定刪除這個分類？')) return; del('categories', id); closeSheet();
};

// ================= 成員 =================
const AVS = [['man', '先生'], ['woman', '太太'], ['pet', '毛孩'], ['couple', '共用'], ['person', '其他']];
PAGES.members = () => ({ html: `${back()}${hdr('成員', 'our little crew')}
  <div class="tiles">${members().map((m) => `<button class="tile" data-act="editMember" data-id="${m.id}" style="align-items:center">${avatar(m.avatar, m.color, 64)}<b>${esc(m.name)}</b></button>`).join('')}
  <button class="tile" data-act="editMember" style="align-items:center;border-style:dashed">${icon('plus', { size: 64 })}<b>新增成員</b></button></div>` });
ACT.editMember = (el) => {
  const ex = el.dataset.id ? list('members').find((m) => m.id === el.dataset.id) : null;
  const f = ex ? { ...ex } : { name: '', avatar: 'person', color: 'lavender' };
  openSheet({ f, ex, render: (sh) => `
    <div class="row between"><h3>${ex ? '編輯' : '新增'}成員</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <div class="row">${avatar(sh.f.avatar, sh.f.color, 64)}<input class="in grow" value="${esc(sh.f.name)}" placeholder="名字" data-bind="name"></div>
    <label class="f">頭像</label><div class="row wrap">${AVS.map(([k, l]) => `<button class="membtn ${sh.f.avatar === k ? 'on' : ''}" data-act="memAv" data-v="${k}">${avatar(k, sh.f.color, 44)}<span>${l}</span></button>`).join('')}</div>
    <label class="f">代表色</label><div class="swatches">${COLOR_KEYS.map((k) => `<button class="sw ${sh.f.color === k ? 'on' : ''}" style="background:${col(k)}" data-act="memColor" data-v="${k}"></button>`).join('')}</div>
    <div class="sheet-actions">${ex ? `<button class="btn danger" data-act="delMember">${icon('trash', { size: 20 })}</button>` : ''}<button class="btn pri" data-act="saveMember">${icon('check', { size: 20 })} 儲存</button></div>` });
};
ACT.memAv = (el) => { SH.f.avatar = el.dataset.v; refreshSheet(); };
ACT.memColor = (el) => { SH.f.color = el.dataset.v; refreshSheet(); };
ACT.saveMember = () => { const f = SH.f; if (!f.name.trim()) return toast('請填名字'); const rec = { ...(SH.ex || {}), name: f.name.trim(), avatar: f.avatar, color: f.color }; if (!SH.ex) { rec.id = uid('m'); rec.order = members().length + 1; } put('members', rec); closeSheet(); toast('已儲存'); };
ACT.delMember = () => { const id = SH.ex.id; if (allRealExpenses().some((e) => e.member === id)) return toast('這位成員已有紀錄，無法刪除'); if (!confirm('確定刪除？')) return; del('members', id); closeSheet(); };

// ================= 雲端同步與備份 =================
PAGES.settings = () => {
  const st = getSettings();
  const cloud = hasCloud();
  return { html: `${back()}${hdr('雲端同步與備份', 'keep it safe')}
    <div class="card ${S.status === 'synced' ? 'tint-mint' : 'tint-lav'}">
      <div class="row between"><b>${icon('cloud', { size: 26 })} 同步狀態</b>${syncPill()}</div>
      ${S.mode === 'local' ? `<p class="small">目前是 <b>單機模式</b>：資料只存在這台裝置的瀏覽器裡。設定 Firebase 後，老公老婆的手機、平板都能登入看到同一本最新的帳。</p>`
        : S.user ? `<div class="row" style="margin-top:8px">${S.user.photo ? `<img src="${esc(S.user.photo)}" width="36" height="36" style="border-radius:50%;border:1.5px solid var(--ink)" referrerpolicy="no-referrer">` : avatar('person', 'sky', 36)}<div class="grow"><b>${esc(S.user.name || '')}</b><div class="tiny muted">${esc(S.user.email)}</div></div><button class="btn sm" data-act="signout">登出</button></div>`
        : `<button class="btn pri" data-act="signinS">用 Google 登入</button>`}
      ${S.error ? `<p class="small up">${esc(S.error)}</p>` : ''}
    </div>
    ${!cloud ? `<div class="card soft"><b>連接 Firebase（只要做一次）</b>
      <p class="small muted">建議直接改 GitHub 上的 <code>js/firebase-config.js</code>，所有裝置自動生效。或把 firebaseConfig 貼在下面（只對這台裝置有效）。</p>
      <textarea id="fbcfg" class="in" placeholder='{ "apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..." }'></textarea>
      <label class="f">家庭代號</label><input id="fbhh" class="in" value="our-home">
      <button class="btn sky block" style="margin-top:10px" data-act="saveFb">連接並重新載入</button></div>`
      : (localStorage.getItem('fl.fbcfg') ? `<button class="btn ghost sm" data-act="clearFb">移除這台裝置的 Firebase 設定</button>` : '')}
    <h2 class="sec">${icon('download', { size: 24, color: 'mint' })} 備份與匯出</h2>
    <div class="card soft"><div class="grid2">
      <button class="btn" data-act="exportJSON">${icon('download', { size: 20 })} 完整備份 JSON</button>
      <button class="btn" data-act="exportCSV">${icon('download', { size: 20 })} 全部支出 CSV</button>
      <label class="btn">${icon('upload', { size: 20 })} 還原 JSON<input type="file" accept=".json" hidden id="impJSON"></label>
      <label class="btn">${icon('upload', { size: 20 })} 匯入 CSV<input type="file" accept=".csv,text/csv" hidden id="impCSV"></label>
    </div><p class="tiny muted" style="margin-top:8px">CSV 欄位：日期, 金額, 分類, 細項, 成員, 付款方式, 備註（第一列為標題）。分類不存在時會自動建立。</p></div>
    <h2 class="sec">${icon('wallet', { size: 24, color: 'peach' })} 付款方式</h2>
    <button class="btn block" data-go="pays">${icon('wallet', { size: 20 })} 管理付款方式（${(st.pays || []).length} 種）</button>
    <h2 class="sec">${icon('sparkle', { size: 24, color: 'lemon' })} 小撇步</h2>
    <div class="card soft small">
      <p>・手機用 Safari / Chrome 打開網址後，選「加入主畫面」，就像 App 一樣。</p>
      <p>・金額欄可以直接打算式，例如 <code>120+85+40</code>。</p>
      <p>・「常用，一鍵記」會從近 90 天重複出現的紀錄自動產生。</p>
      <p>・沒網路也能記，連上網後會自動同步。</p>
    </div>`,
    after: () => {
      $('#impJSON') && $('#impJSON').addEventListener('change', (e) => readFile(e, importJSON));
      $('#impCSV') && $('#impCSV').addEventListener('change', (e) => readFile(e, importCSV));
    } };
};
ACT.signinS = () => signIn().catch(() => {});
ACT.signout = () => { if (confirm('確定登出？')) signOutNow(); };
ACT.saveFb = () => {
  let txt = $('#fbcfg').value.trim();
  const m = txt.match(/\{[\s\S]*\}/); if (m) txt = m[0];
  let cfg; try { cfg = JSON.parse(txt); } catch (e) { try { cfg = Function('return ' + txt)(); } catch (e2) { return toast('格式看不懂，請貼上 firebaseConfig 那段 { }'); } }
  if (!cfg || !cfg.apiKey || !cfg.projectId) return toast('缺少 apiKey 或 projectId');
  saveCloudConfig(cfg, $('#fbhh').value.trim() || 'our-home'); location.reload();
};
ACT.clearFb = () => { if (!confirm('移除後這台裝置會回到單機模式，確定？')) return; clearCloudConfig(); location.reload(); };
// ================= 付款方式 =================
PAGES.pays = () => {
  const ps = getSettings().pays || [];
  const used = {}; allRealExpenses().forEach((e) => { if (e.pay) used[e.pay] = (used[e.pay] || 0) + 1; });
  return { html: `${back()}${hdr('付款方式', 'how we pay')}
    <p class="small muted">記帳時可選的付款方式。刪除後，舊紀錄上的付款方式文字仍會保留。禮券請到「禮券」頁新增。</p>
    <div class="card soft paylist" style="padding:6px 10px">${ps.length ? ps.map((p, i) => `<div class="li"><button data-act="payIconPick" data-i="${i}" title="換圖示">${payIcon(p, 40)}</button>
      <div class="grow"><div class="t" style="white-space:normal;line-height:1.3">${esc(p)}</div><div class="d">已用 ${used[p] || 0} 筆</div></div>
      <button class="iconbtn" data-act="payMove" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled style="opacity:.2"' : ''}>${icon('up', { size: 18 })}</button>
      <button class="iconbtn" data-act="payMove" data-i="${i}" data-d="1" ${i === ps.length - 1 ? 'disabled style="opacity:.2"' : ''}>${icon('down', { size: 18 })}</button>
      <button class="iconbtn" data-act="payRename" data-i="${i}">${icon('pencil', { size: 18 })}</button>
      <button class="iconbtn" data-act="delPay" data-i="${i}">${icon('trash', { size: 18 })}</button></div>`).join('') : '<div class="empty small">還沒有付款方式</div>'}</div>
    <label class="f">新增付款方式</label>
    <div class="row"><input id="newPay" class="in" placeholder="例如：Line Pay、悠遊卡、街口"><button class="btn pri" data-act="addPay">${icon('plus', { size: 18 })} 加入</button></div>
    <p class="tiny muted" style="margin-top:12px">點左邊的圖示可以換成鈔票、銀行或各家銀行信用卡。信用卡圖示是用各銀行的代表色手繪，不是官方商標。</p>
    <div class="chips" style="margin-top:10px">${['現金', '信用卡', '轉帳', '匯豐信用卡', '台新信用卡', '國泰世華信用卡', '中信信用卡', '行動支付', 'Line Pay', '街口支付', 'Apple Pay', '悠遊卡', '一卡通', '全支付'].filter((x) => !ps.includes(x)).map((x) => `<button class="chip add" data-act="addPayQuick" data-v="${esc(x)}">＋ ${esc(x)}</button>`).join('')}</div>` };
};
const setPays = (p) => saveSettings({ pays: p });
ACT.payIconPick = (el) => {
  const name = (getSettings().pays || [])[+el.dataset.i]; if (!name) return;
  const cur = payKindOf(name, (getSettings().payIcons || {})[name]);
  openSheet({ render: () => `<div class="row between"><h3>${esc(name)} 的圖示</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <div class="paygrid">${PAY_KINDS.map(([k, l]) => `<button class="paybtn ${cur === k ? 'on' : ''}" data-act="paySetIcon" data-name="${esc(name)}" data-v="${k}">${payIconSvg(k, 40)}<span>${l}</span></button>`).join('')}</div>` });
};
ACT.paySetIcon = (el) => { const pi = { ...(getSettings().payIcons || {}) }; pi[el.dataset.name] = { kind: el.dataset.v }; saveSettings({ payIcons: pi }); closeSheet(); toast('圖示已更新'); };
ACT.addPay = () => { const v = $('#newPay').value.trim(); if (!v) return toast('請輸入名稱'); const ps = getSettings().pays || []; if (ps.includes(v)) return toast('已經有了'); setPays([...ps, v]); toast('已加入'); };
ACT.addPayQuick = (el) => { const ps = getSettings().pays || []; if (!ps.includes(el.dataset.v)) setPays([...ps, el.dataset.v]); };
ACT.delPay = (el) => { const p = [...(getSettings().pays || [])]; const n = p[+el.dataset.i]; if (!confirm(`刪除「${n}」？\n舊紀錄上的付款方式文字會保留。`)) return; p.splice(+el.dataset.i, 1); setPays(p); };
ACT.payMove = (el) => { const p = [...(getSettings().pays || [])]; const i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= p.length) return; [p[i], p[j]] = [p[j], p[i]]; setPays(p); };
ACT.payRename = (el) => {
  const p = [...(getSettings().pays || [])]; const i = +el.dataset.i, old = p[i];
  const n = (prompt('新名稱', old) || '').trim(); if (!n || n === old) return;
  if (p.includes(n)) return toast('已經有這個名稱');
  p[i] = n;
  const pi = { ...(getSettings().payIcons || {}) }; if (pi[old]) { pi[n] = pi[old]; delete pi[old]; }
  saveSettings({ pays: p, payIcons: pi });
  const olds = allRealExpenses().filter((e) => e.pay === old);
  if (olds.length && confirm(`要把舊紀錄裡 ${olds.length} 筆「${old}」也改成「${n}」嗎？`)) olds.forEach((e) => saveExpense({ ...e, pay: n }));
  list('fixed').filter((f) => f.pay === old).forEach((f) => put('fixed', { ...f, pay: n, pauses: C.fixedPauses(f) }));
};

// ---- 匯出 / 匯入 ----
function download(name, text, type) {
  const blob = new Blob([text], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function toCSV(arr) {
  const cm = catMap(), mm = C.memberMap();
  const rows = [['日期', '金額', '分類', '細項', '成員', '付款方式', '備註', '類型']];
  arr.sort((a, b) => a.date.localeCompare(b.date)).forEach((e) => rows.push([e.date, Math.round(e.amount * 100) / 100, (cm[e.cat] || {}).name || '', e.sub || '', (mm[e.member] || {}).name || '', C.payLabel(e.pay), e.note || '', { fixed: '固定', sub: '月租', amort: '攤提', repair: '維修', vbuy: '買禮券' }[e.virtual] || '手記']));
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
}
ACT.exportCSV = () => download(`支出_${today()}.csv`, toCSV(C.entries('2000-01-01', today(), { amortMode: 'none' })), 'text/csv');
ACT.exportCSVMonth = () => { const m = UI.records.month; download(`支出_${m}.csv`, toCSV(C.entries(...C.monthRange(m), { amortMode: 'none' })), 'text/csv'); };
ACT.exportJSON = () => download(`家庭帳本備份_${today()}.json`, JSON.stringify({ app: 'family-ledger', version: 1, exportedAt: new Date().toISOString(), data: S.data }, null, 1), 'application/json');
function readFile(e, fn) { const file = e.target.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => fn(r.result); r.readAsText(file, 'utf-8'); e.target.value = ''; }
function importJSON(text) {
  let j; try { j = JSON.parse(text); } catch (e) { return toast('不是有效的 JSON'); }
  const data = j.data || j; if (!data.categories) return toast('看起來不是這個帳本的備份');
  const replace = confirm('要「完全取代」目前資料嗎？\n\n確定 = 取代（目前資料中備份沒有的會被刪掉）\n取消 = 合併（只新增/更新）');
  importAll(data, replace); toast('匯入完成');
}
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
function importCSV(text) {
  const rows = parseCSV(text); if (rows.length < 2) return toast('沒有資料列');
  const body = rows.slice(1);
  const cm = Object.fromEntries(cats().map((c) => [c.name, c]));
  const mm = Object.fromEntries(members().map((m) => [m.name, m.id]));
  const defMem = (members().find((m) => m.avatar === 'couple') || members()[0]).id;
  let n = 0, skip = 0;
  body.forEach((r) => {
    const [date, amount, catN, sub, memN, pay, note, kind] = r.map((c) => (c || '').trim());
    if (kind && kind !== '手記') { skip++; return; }
    const d = date.replace(/\//g, '-').replace(/-(\d)(?=-|$)/g, '-0$1');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(+amount > 0)) { skip++; return; }
    let c = cm[catN || '其他'];
    if (!c) { c = put('categories', { id: uid('c'), name: catN || '其他', icon: 'sparkle', color: COLOR_KEYS[Object.keys(cm).length % COLOR_KEYS.length], subs: [], order: Object.keys(cm).length + 1 }); cm[c.name] = c; }
    if (sub && !(c.subs || []).includes(sub)) { c = put('categories', { ...c, subs: [...(c.subs || []), sub] }); cm[c.name] = c; }
    saveExpense({ date: d, amount: +amount, cat: c.id, sub: sub || '', member: mm[memN] || defMem, pay: pay || '', note: note || '' });
    n++;
  });
  toast(`匯入 ${n} 筆${skip ? `，略過 ${skip} 列` : ''}`);
}
