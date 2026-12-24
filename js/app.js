// 主程式：路由、首頁、明細、記帳表單、分析
import { S, initStore, onChange, getSettings, saveSettings, saveExpense, deleteExpense, list, signIn, put } from './store.js';
import { ACT, PAGES, UI, SH, $, esc, go, toast, openSheet, refreshSheet, closeSheet, setRender, bindGlobal, catIcon, catName, memAv, memName, fmtDay, fmtMonth, seg, swatchDot, icon, avatar, col, payIcon } from './ui.js';
import * as C from './calc.js';
import { cartTreemap, barsCompare, stackedYears, lineChart, cheesePie, progress } from './charts.js';
import { drawMemberSheet } from './member-sheet.js';
import './pages.js';

const { money, pct, pctStr, today, ym, addMonths, monthRange, yearRange, entries, sum, groupBy, cats, catMap, members } = C;

// ================= 導覽 =================
const NAV = [
  ['home', '首頁', 'house'], ['records', '明細', 'list'], ['add', '記一筆', 'plus'], ['analysis', '分析', 'pie'], ['more', '更多', 'grid'],
];
const SIDE = [
  ['home', '首頁', 'house'], ['records', '支出明細', 'list'], ['analysis', '支出分析', 'pie'], ['fixed', '固定支出', 'repeat'], ['subs', '月租訂閱', 'tv'],
  ['appliances', '家電', 'washer'], ['vouchers', '禮券', 'ticket'], ['pays', '付款方式', 'wallet'], ['assets', '股票與保險', 'stock'], ['more', '更多設定', 'gear'],
];
function route() { return (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0]; }
function renderNav(r) {
  const top = ['home', 'records', 'analysis'].includes(r) ? r : 'more';
  $('#tabbar').innerHTML = NAV.map(([k, l, ic]) => k === 'add'
    ? `<button class="fab" data-act="newExpense" aria-label="記一筆">${icon('plus', { size: 30, w: 2.6 })}</button>`
    : `<button class="tab ${top === k ? 'on' : ''}" data-go="${k}">${icon(ic, { size: 26 })}<span>${l}</span></button>`).join('');
  $('#sidenav').innerHTML = `<button class="snav add" data-act="newExpense">${icon('plus', { size: 22, w: 2.4 })} 記一筆</button>` +
    SIDE.map(([k, l, ic]) => `<button class="snav ${r === k ? 'on' : ''}" data-go="${k}">${icon(ic, { size: 24 })}${l}</button>`).join('');
}

function render() {
  const a = document.activeElement, aid = a && a.id, pos = a && a.selectionStart;
  const r = route();
  if (S.mode === 'cloud' && (S.status === 'signedout' || (!S.user && S.status === 'connecting' && !Object.keys(S.data).length))) {
    $('#view').innerHTML = loginPage(); renderNav(r); return;
  }
  const page = PAGES[r] || PAGES.home;
  const out = page();
  $('#view').innerHTML = out.html;
  renderNav(r);
  out.after && requestAnimationFrame(() => out.after());
  if (aid) { const el = document.getElementById(aid); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
}
setRender(render);

export function syncPill() {
  const map = { local: ['cloudoff', '單機模式', ''], connecting: ['cloud', '同步中…', ''], synced: ['cloud', '已同步', 'ok'], offline: ['cloudoff', '離線中（恢復後自動上傳）', ''], signedout: ['cloudoff', '未登入', 'err'], error: ['cloudoff', '同步錯誤', 'err'] };
  const [ic, l, cls] = map[S.status] || map.local;
  return `<button class="sync ${cls}" data-go="settings" title="${esc(S.error)}">${icon(ic, { size: 18 })}${l}</button>`;
}
function loginPage() {
  return `<div class="login"><div class="card tape">
    ${avatar('couple', 'mint', 84)}
    <h2 style="margin:10px 0 4px">我們家的帳本</h2>
    <p class="muted hand" style="font-size:20px;margin:0 0 16px">一起記，一起看。</p>
    ${S.status === 'connecting' ? '<p class="muted">連線中…</p>' : `<button class="btn pri block" data-act="signin">${icon('user', { size: 22 })} 用 Google 帳號登入</button>`}
    ${S.error ? `<p class="small up" style="margin-top:12px">${esc(S.error)}</p>` : ''}
    <p class="tiny muted" style="margin-top:16px">只有加入名單的家人帳號能讀寫這本帳</p>
  </div></div>`;
}
ACT.signin = () => signIn().catch(() => render());

// ================= 首頁 =================
PAGES.home = () => {
  const t = today(), m = ym(t), pm = addMonths(m, -1);
  const day = +t.slice(8);
  const [ms, me] = monthRange(m);
  const cur = entries(ms, me);
  const total = sum(cur);
  const prevSame = sum(entries(`${pm}-01`, `${pm}-${C.pad(Math.min(day, C.daysIn(pm)))}`));
  const prevFull = sum(entries(...monthRange(pm)));
  const st = getSettings();
  const byCat = groupBy(cur, 'cat');
  const cm = catMap();
  const items = Object.entries(byCat).map(([id, v]) => ({ id, value: v, label: (cm[id] || {}).name || '未分類', color: (cm[id] || {}).color || 'stone' }));
  const freq = C.frequentTemplates(6);
  const fixed = list('fixed');
  const fixedThis = fixed.flatMap((f) => C.fixedOccurrences(f, ms, me)).sort((a, b) => a.date.localeCompare(b.date));
  const recent = C.bucket('exp-' + m) ? Object.values(C.bucket('exp-' + m)).concat(Object.values(C.bucket('exp-' + pm))).sort((a, b) => (b.date + (b.createdAt || 0)).localeCompare(a.date + (a.createdAt || 0))).slice(0, 5) : [];
  const amortYear = list('appliances').filter((a) => a.status !== 'retired').reduce((s, a) => s + (Number(a.price) || 0) / (Number(a.life) || 10), 0);
  const assetsNow = list('assets').filter((a) => !a.sold).reduce((s, a) => s + (Number((C.assetLatest(a) || {}).value) || 0), 0);
  const p = pct(total, prevSame);
  const dt = new Date();
  const hello = dt.getHours() < 11 ? '早安' : dt.getHours() < 18 ? '午安' : '晚安';
  const html = `
  <div class="hdr"><div><div class="sub">${hello}，${fmtDay(t)}</div><h1>這個月的家用</h1></div>${syncPill()}</div>
  <div class="card tint-pink">
    <div class="hero">
      <div><div class="lbl">${+m.slice(5)} 月目前花了</div><div class="big">${money(total)}</div>
        <div class="kpis">
          <span class="kpi">比上月同期 <b class="${p > 0 ? 'up' : 'down'}">${pctStr(p)}</b></span>
          <span class="kpi">上月全月 <b>${money(prevFull)}</b></span>
          <span class="kpi">日均 <b>${money(total / day)}</b></span>
        </div>
      </div>
    </div>
  </div>

  <h2 class="sec">${icon('cart', { size: 26, color: 'peach' })} 本月購物車 <span class="hand">↘ 格子越大，花越多</span></h2>
  <div class="card cartcard"><div id="cart" class="chart"></div></div>

  ${freq.length ? `<h2 class="sec">${icon('sparkle', { size: 24, color: 'lemon' })} 常用，一鍵記</h2>
  <div class="chips" style="margin-bottom:6px">${freq.map((f, i) => `<button class="chip" data-act="useTpl" data-i="${i}">${catIcon(f.cat, 22)} ${esc(f.note || catName(f.cat, f.sub))} <span class="hand" style="font-size:17px">${money(f.amount)}</span></button>`).join('')}</div>` : ''}

  <div class="wide-2">
  <div>
    <h2 class="sec">${icon('repeat', { size: 24, color: 'sky' })} 本月固定支出 <span class="hand">自動入帳</span></h2>
    <div class="card soft">${fixedThis.length || fixed.length ? fixed.map((f) => {
      const due = `${m}-${C.pad(Math.min(+f.day || 1, C.daysIn(m)))}`;
      const inMonth = (C.monthDiff(f.start, m) % (+f.freq || 1) === 0) && f.start <= m && (!f.end || f.end >= m);
      if (!inMonth || C.inPause(f, due)) return '';
      const done = due <= t;
      return `<div class="li">${catIcon(f.cat, 30)}<div class="grow"><div class="t">${esc(f.name)}</div><div class="d">${+due.slice(8)} 日 · ${done ? '已入帳' : '待扣'}</div></div><div class="amt ${done ? '' : 'muted'}">${money(C.fixedAmountAt(f, m))}</div></div>`;
    }).join('') || '<div class="empty small">這個月沒有固定支出</div>' : `<div class="empty"><div class="hand">房租、保險、訂閱…</div><div class="small">設定一次，每月自動記</div><button class="btn sky sm" style="margin-top:10px" data-go="fixed">去設定</button></div>`}</div>
  </div>
  <div>
    <h2 class="sec">${icon('list', { size: 24, color: 'mint' })} 最近記下的</h2>
    <div class="card soft">${recent.length ? recent.map(rowHtml).join('') : '<div class="empty small">還沒有紀錄</div>'}
      <button class="btn ghost block sm" style="margin-top:8px" data-go="records">看全部明細</button></div>
  </div>
  </div>

  <div class="grid2" style="margin-top:4px">
    <button class="card stat tint-lemon" data-go="appliances" style="text-align:left"><div class="k">${icon('washer', { size: 20 })} 家電汰換基金</div><div class="v">${money(amortYear / 12)}<span class="small muted"> /月</span></div><div class="tiny muted">每年攤提 ${money(amortYear)}</div></button>
    <button class="card stat tint-mint" data-go="assets" style="text-align:left"><div class="k">${icon('stock', { size: 20 })} 股票＋保單現值</div><div class="v">${money(assetsNow)}</div><div class="tiny muted">點我看每年浮動</div></button>
  </div>`;
  return {
    html,
    after: () => {
      UI.homeFreq = freq;
      cartTreemap($('#cart'), items, (r) => { UI.analysis = { ...(UI.analysis || {}), mode: 'month', month: m }; openCatDrill(r.id, ms, me); });
    },
  };
};
ACT.useTpl = (el) => { const t = UI.homeFreq[+el.dataset.i]; openExpense({ cat: t.cat, sub: t.sub || '', note: t.note || '', member: t.member, pay: t.pay || '', amount: t.amount }); };

export function rowHtml(e) {
  const memo = !e.virtual && C.isVoucherPay(e.pay);
  const tag = e.virtual ? `<span class="badge ${e.virtual}">${{ fixed: '固定', sub: '月租', amort: '攤提', repair: '維修', vbuy: '買券' }[e.virtual] || ''}</span>` : memo ? `<span class="badge voucher">禮券消費・不計入</span>` : '';
  const act = e.virtual ? `data-act="openVirtual" data-kind="${e.virtual}" data-src="${e.src}"` : `data-act="editExpense" data-id="${e.id}" data-date="${e.date}"`;
  return `<div class="li tap" ${act}>${catIcon(e.cat, 34)}<div class="grow"><div class="t">${esc(e.note || catName(e.cat))}${tag}</div><div class="d">${memAv(e.member, 16)} ${esc(catName(e.cat, e.sub))}${e.pay ? ` · ${payIcon(e.pay, 16)}${esc(C.payLabel(e.pay))}` : ''}</div></div><div class="amt ${memo ? 'memo' : ''}">${memo ? '券 ' : ''}${money(e.amount)}</div></div>`;
}
ACT.openVirtual = (el) => go({ fixed: 'fixed', sub: 'subs', amort: 'appliances', repair: 'appliances', vbuy: 'vouchers' }[el.dataset.kind]);

// ================= 明細 =================
PAGES.records = () => {
  const R = (UI.records ||= { month: ym(today()), member: 'all', q: '', cat: '', auto: true });
  const [ms, me] = monthRange(R.month);
  let arr = entries(ms, me, { member: R.member }).filter((e) => R.auto ? e.virtual !== 'amort' : !e.virtual);
  if (R.cat) arr = arr.filter((e) => e.cat === R.cat);
  if (R.q) { const q = R.q.toLowerCase(); arr = arr.filter((e) => [e.note, e.sub, catName(e.cat), C.payLabel(e.pay), String(Math.round(e.amount))].join(' ').toLowerCase().includes(q)); }
  let memos = C.voucherUses(ms, me, R.member);
  if (R.cat) memos = memos.filter((e) => e.cat === R.cat);
  if (R.q) { const q = R.q.toLowerCase(); memos = memos.filter((e) => [e.note, e.sub, catName(e.cat), C.payLabel(e.pay), String(Math.round(e.amount))].join(' ').toLowerCase().includes(q)); }
  const memoSum = sum(memos);
  arr = arr.concat(memos);
  arr.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const real = (xs) => xs.filter((e) => !e.memo);
  const days = {};
  arr.forEach((e) => (days[e.date] ||= []).push(e));
  const html = `
  <div class="hdr"><div><div class="sub">every penny</div><h1>支出明細</h1></div>${syncPill()}</div>
  <div class="card">
    <div class="row between">
      <div class="monthnav"><button class="iconbtn" data-act="recMonth" data-d="-1">${icon('left')}</button><b>${fmtMonth(R.month)}</b><button class="iconbtn" data-act="recMonth" data-d="1">${icon('right')}</button></div>
      <div style="text-align:right"><div class="tiny muted">${real(arr).length} 筆合計</div><div class="hand" style="font-size:30px;font-weight:700;line-height:1">${money(sum(real(arr)))}</div>${memoSum ? `<div class="tiny muted">${icon('ticket', { size: 14 })} 另有禮券消費 ${money(memoSum)}</div>` : ''}</div>
    </div>
    <div class="row" style="margin-top:10px">${icon('search', { size: 22 })}<input id="recq" class="in" placeholder="搜尋備註、分類、金額…" value="${esc(R.q)}" data-ui="records.q" data-live></div>
    <div class="chips" style="margin-top:10px">
      <button class="chip ${R.member === 'all' ? 'on' : ''}" data-act="recMember" data-v="all">全部</button>
      ${members().map((m) => `<button class="chip ${R.member === m.id ? 'on' : ''}" data-act="recMember" data-v="${m.id}">${avatar(m.avatar, m.color, 20)} ${esc(m.name)}</button>`).join('')}
    </div>
    <div class="row wrap" style="margin-top:10px">
      <select class="in" style="flex:1;min-width:140px" data-ui="records.cat"><option value="">所有分類</option>${cats().map((c) => `<option value="${c.id}" ${R.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="_repair" ${R.cat === '_repair' ? 'selected' : ''}>家電維修</option></select>
      <label class="check" style="margin:0"><input type="checkbox" data-ui="records.auto" ${R.auto ? 'checked' : ''}> 含固定支出/維修</label>
    </div>
  </div>
  ${Object.keys(days).length ? Object.entries(days).map(([d, es]) => `<div class="day-h"><span>${fmtDay(d)}</span><b>${money(sum(real(es)))}</b></div><div class="card soft" style="padding:4px 12px;margin-bottom:6px">${es.map(rowHtml).join('')}</div>`).join('')
    : (R.q || R.cat || R.member !== 'all') ? `<div class="card soft empty"><div class="hand">找不到符合的紀錄</div><div class="small">換個關鍵字或篩選試試</div></div>`
    : `<div class="card soft empty"><div class="hand">這個月還是一張白紙</div><button class="btn pri" style="margin-top:12px" data-act="newExpense">${icon('plus', { size: 20 })} 記一筆</button></div>`}
  <div class="row" style="justify-content:center;margin-top:14px"><button class="btn ghost sm" data-act="exportCSVMonth">${icon('download', { size: 18 })} 匯出本月 CSV</button></div>`;
  return { html };
};
ACT.recMonth = (el) => { UI.records.month = addMonths(UI.records.month, +el.dataset.d); render(); };
ACT.recMember = (el) => { UI.records.member = el.dataset.v; render(); };

// ================= 記帳表單 =================
export function openExpense(pre = {}, existing) {
  const ms = members();
  const f = existing ? { ...existing } : {
    amount: '', date: UI.lastDate || today(), cat: '', sub: '', member: UI.lastMember || (ms[0] && ms[0].id), pay: UI.lastPay || '', note: '', ...pre,
  };
  if (f.amount !== '' && f.amount != null) f.amount = String(Math.round(f.amount * 100) / 100);
  openSheet({ f, existing, oldDate: existing && existing.date, render: expenseSheet, after: () => { if (!existing && !pre.amount) setTimeout(() => { const a = $('#amt'); a && a.focus(); }, 60); } });
}
ACT.newExpense = () => openExpense();
ACT.editExpense = (el) => { const rec = (C.bucket('exp-' + el.dataset.date.slice(0, 7)) || {})[el.dataset.id]; if (rec) openExpense({}, rec); };

function expenseSheet(sh) {
  const f = sh.f;
  const cs = cats().filter((c) => !c.hidden || c.id === f.cat);
  const cur = catMap()[f.cat];
  const pays = getSettings().pays || [];
  const vs = C.vouchers().filter((v) => !v.archived || (f.pay === 'v:' + v.id));
  return `
  <div class="row between"><h3>${sh.existing ? '修改這筆' : '記一筆支出'}</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
  <div class="amount-wrap"><span class="cur">$</span><input id="amt" class="amount-in" inputmode="decimal" placeholder="0" value="${esc(f.amount)}" data-bind="amount" autocomplete="off"></div>
  <label class="f">分類</label>
  <div class="catgrid">${cs.map((c) => `<button class="catbtn ${f.cat === c.id ? 'on' : ''}" data-act="fCat" data-v="${c.id}">${icon(c.icon, { size: 34, color: c.color })}<span>${esc(c.name)}</span></button>`).join('')}
    <button class="catbtn" data-act="newCat">${icon('plus', { size: 34, color: 'stone' })}<span>新分類</span></button></div>
  ${cur ? `<label class="f">細項</label><div class="chips">${(cur.subs || []).map((s) => `<button class="chip ${f.sub === s ? 'on' : ''}" data-act="fSub" data-v="${esc(s)}">${esc(s)}</button>`).join('')}<button class="chip add" data-act="fAddSub">＋ 細項</button></div>` : ''}
  <label class="f">誰花的</label>
  <div class="memgrid">${members().map((m) => `<button class="membtn ${f.member === m.id ? 'on' : ''}" data-act="fMem" data-v="${m.id}">${avatar(m.avatar, m.color, 40)}<span>${esc(m.name)}</span></button>`).join('')}</div>
  <label class="f">付款方式 <span class="tiny">（再點一次可取消）</span></label>
  <div class="paygrid">${pays.map((p) => `<button class="paybtn ${f.pay === p ? 'on' : ''}" data-act="fPay" data-v="${esc(p)}">${payIcon(p, 34)}<span>${esc(p)}</span></button>`).join('')}
    ${vs.map((v) => { const st = C.voucherStats(v); const own = sh.existing && sh.existing.pay === 'v:' + v.id ? +sh.existing.amount : 0; return `<button class="paybtn ${f.pay === 'v:' + v.id ? 'on' : ''}" data-act="fPay" data-v="v:${v.id}">${payIcon('v:' + v.id, 34)}<span>${esc(v.name)}<small>餘 ${money(st.balance + own)}</small></span></button>`; }).join('')}
    <button class="paybtn add" data-go="pays">${icon('plus', { size: 30, color: 'stone' })}<span>管理</span></button></div>
  <label class="f">日期</label><input type="date" class="in" value="${f.date}" data-bind="date">
  ${C.isVoucherPay(f.pay) ? `<div class="card soft tint-lemon small" style="margin:10px 0 0;padding:10px 12px">${icon('ticket', { size: 20 })} 用禮券付：這筆會記成「禮券消費」備忘，<b>不計入支出</b>（買券刷卡時已經算過了）。分類照實際買的東西選，之後可以看禮券都買了什麼。</div>` : ''}
  <label class="f">備註</label><input class="in" placeholder="例如：全聯、晚餐火鍋" value="${esc(f.note)}" data-bind="note">
  <div class="sheet-actions">
    ${sh.existing ? `<button class="btn danger" data-act="fDelete">${icon('trash', { size: 20 })} 刪除</button>` : `<button class="btn" data-act="fSave" data-next="1">存了再記</button>`}
    <button class="btn pri" data-act="fSave">${icon('check', { size: 20 })} 儲存</button>
  </div>`;
}
ACT.fCat = (el) => { if (SH.f.cat !== el.dataset.v) SH.f.sub = ''; SH.f.cat = el.dataset.v; refreshSheet(); };
ACT.fSub = (el) => { SH.f.sub = SH.f.sub === el.dataset.v ? '' : el.dataset.v; refreshSheet(); };
ACT.fMem = (el) => { SH.f.member = el.dataset.v; refreshSheet(); };
ACT.fPay = (el) => { SH.f.pay = SH.f.pay === el.dataset.v ? '' : el.dataset.v; refreshSheet(); };
ACT.fAddSub = () => {
  const name = (prompt('新增細項名稱') || '').trim(); if (!name) return;
  const c = { ...catMap()[SH.f.cat] }; c.subs = [...new Set([...(c.subs || []), name])]; put('categories', c);
  SH.f.sub = name; refreshSheet();
};
ACT.newCat = () => { const keep = SH; closeSheet(); ACT.editCat(null, null, (c) => { keep.f.cat = c.id; openSheet(keep); }); };
ACT.fSave = (el) => {
  const f = SH.f;
  const amount = Number(String(f.amount).replace(/[,\s]/g, '')) || evalSimple(f.amount);
  if (!(amount > 0)) return toast('請輸入金額');
  if (!f.cat) return toast('請選分類');
  if (!f.date) return toast('請選日期');
  if (C.isVoucherPay(f.pay)) {
    const v = C.bucket('vouchers')[f.pay.slice(2)];
    if (v) { const own = SH.existing && SH.existing.pay === f.pay ? +SH.existing.amount : 0; const bal = C.voucherStats(v).balance + own;
      if (amount > bal + 1e-9 && !confirm(`「${v.name}」餘額只剩 ${money(bal)}，這筆 ${money(amount)} 超過了。\n\n建議：超過的部分另記一筆用現金/信用卡付。\n仍要這樣存嗎？`)) return; }
  }
  const rec = { ...(SH.existing || {}), ...f, amount };
  saveExpense(rec, SH.oldDate);
  UI.lastDate = f.date === today() ? null : f.date; UI.lastMember = f.member; UI.lastPay = f.pay;
  toast(SH.existing ? '已更新' : `記下了 ${money(amount)}`);
  if (el.dataset.next) { openExpense({ date: f.date, member: f.member, pay: f.pay }); } else closeSheet();
};
ACT.fDelete = () => { if (!confirm('確定刪除這筆？')) return; deleteExpense(SH.existing); toast('已刪除'); closeSheet(); };
// 金額欄可輸入簡單算式，如 120+85
function evalSimple(s) { s = String(s || ''); if (!/^[\d+\-*/. ()]+$/.test(s)) return 0; try { return Math.round(Function('return (' + s + ')')() * 100) / 100; } catch (e) { return 0; } }

// ================= 分析 =================
PAGES.analysis = () => {
  const y0 = new Date().getFullYear();
  const A = (UI.analysis ||= { mode: 'month', month: ym(today()), year: y0, member: 'all', cmp: 'prev' });
  A.month ||= ym(today()); A.year ||= y0;
  const mode = getSettings().amortMode || 'amort';
  const opt = { member: A.member, amortMode: mode };
  const cm = catMap();
  let head = '', body = '', after = [];

  if (A.mode === 'month') {
    const cmpM = A.cmp === 'yoy' ? addMonths(A.month, -12) : addMonths(A.month, -1);
    const cur = entries(...monthRange(A.month), opt), prev = entries(...monthRange(cmpM), opt);
    const yoy = A.cmp === 'yoy' ? prev : entries(...monthRange(addMonths(A.month, -12)), opt);
    const pm = A.cmp === 'prev' ? prev : entries(...monthRange(addMonths(A.month, -1)), opt);
    const T = sum(cur);
    head = `<div class="monthnav"><button class="iconbtn" data-act="anMonth" data-d="-1">${icon('left')}</button><b>${fmtMonth(A.month)}</b><button class="iconbtn" data-act="anMonth" data-d="1">${icon('right')}</button></div>`;
    body = kpiRow([['本月合計', money(T)], ['比上月', pctStr(pct(T, sum(pm))), pct(T, sum(pm))], ['比去年同月', pctStr(pct(T, sum(yoy))), pct(T, sum(yoy))], ['筆數', cur.length]]) +
      compareBlock(cur, prev, '本月', A.cmp === 'yoy' ? '去年同月' : '上月', monthRange(A.month), after, `<div style="margin-bottom:10px">${seg('anCmp', [['prev', '對比上月'], ['yoy', '對比去年同月']], A.cmp)}</div>`) +
      memberBlock(cur, after) + dailyBlock(cur, A.month, after);
  } else if (A.mode === 'year') {
    const Y = A.year;
    const cur = entries(...yearRange(Y), opt), prev = entries(...yearRange(Y - 1), opt);
    const T = sum(cur), P = sum(prev);
    const monthsSoFar = Y === y0 ? new Date().getMonth() + 1 : 12;
    head = `<div class="monthnav"><button class="iconbtn" data-act="anYear" data-d="-1">${icon('left')}</button><b>${Y} 年</b><button class="iconbtn" data-act="anYear" data-d="1">${icon('right')}</button></div>`;
    body = kpiRow([['全年合計', money(T)], ['比去年', pctStr(pct(T, P)), pct(T, P)], ['月平均', money(T / monthsSoFar)], ['去年全年', money(P)]]);
    const mc = Array(12).fill(0), mp = Array(12).fill(0);
    cur.forEach((e) => (mc[+e.date.slice(5, 7) - 1] += +e.amount));
    prev.forEach((e) => (mp[+e.date.slice(5, 7) - 1] += +e.amount));
    body += `<h2 class="sec">${icon('stock', { size: 24, color: 'sky' })} 每月走勢 <span class="hand">${Y} vs ${Y - 1}</span></h2><div class="card"><div id="anLine" class="chart"></div></div>`;
    after.push(() => lineChart($('#anLine'), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map((x) => x + '月'),
      [{ label: String(Y - 1), color: 'stone', values: mp, dashed: true }, { label: String(Y), color: 'pink', values: mc.map((v, i) => (Y === y0 && i >= monthsSoFar ? null : v)), bold: true, area: true }], { legend: true }));
    body += compareBlock(cur, prev, `${Y}`, `${Y - 1}`, yearRange(Y), after) + memberBlock(cur, after);
  } else {
    const N = { y3: 3, y5: 5, y10: 10 }[A.mode];
    const years = []; for (let y = A.year - N + 1; y <= A.year; y++) years.push(y);
    const data = years.map((y) => entries(...yearRange(y), opt));
    const totals = data.map(sum);
    const catTotals = {};
    data.forEach((d, i) => d.forEach((e) => { (catTotals[e.cat] ||= Array(N).fill(0))[i] += +e.amount; }));
    const ranked = Object.entries(catTotals).sort((a, b) => b[1].reduce((s, v) => s + v, 0) - a[1].reduce((s, v) => s + v, 0));
    const top = ranked.slice(0, 7), rest = ranked.slice(7);
    const series = top.map(([id, vals]) => ({ label: (cm[id] || {}).name || '未分類', color: (cm[id] || {}).color || 'stone', values: vals }));
    if (rest.length) series.push({ label: '其他', color: 'stone', values: years.map((_, i) => rest.reduce((s, [, v]) => s + v[i], 0)) });
    const first = totals.find((v) => v > 0), firstIdx = totals.findIndex((v) => v > 0);
    const last = totals[N - 1];
    const span = N - 1 - firstIdx;
    const cagr = first && span > 0 ? (Math.pow(last / first, 1 / span) - 1) * 100 : null;
    head = `<div class="monthnav"><button class="iconbtn" data-act="anYear" data-d="-1">${icon('left')}</button><b>${years[0]}–${A.year}</b><button class="iconbtn" data-act="anYear" data-d="1">${icon('right')}</button></div>`;
    body = kpiRow([[`${N} 年合計`, money(sum(totals.map((v) => ({ amount: v }))))], ['年平均', money(totals.reduce((s, v) => s + v, 0) / Math.max(1, totals.filter((v) => v).length))], ['平均年增率', pctStr(cagr), cagr], [`${years[0]}→${A.year}`, pctStr(pct(last, totals[0]))]]);
    body += `<h2 class="sec">${icon('pie', { size: 24, color: 'lavender' })} 每年花在哪 <span class="hand">堆起來看</span></h2>
      <div class="card"><div id="anStack" class="chart"></div><div class="legend">${series.map((s) => `<span>${swatchDot(s.color)}${esc(s.label)}</span>`).join('')}</div></div>`;
    after.push(() => stackedYears($('#anStack'), years, series));
    body += `<h2 class="sec">${icon('list', { size: 24, color: 'mint' })} 分類 × 年份</h2><div class="card"><div class="tblwrap"><table class="tbl"><tr><th>分類</th>${years.map((y) => `<th>${y}</th>`).join('')}<th>變化</th></tr>
      ${ranked.map(([id, vals]) => { const f = vals.find((v) => v > 0) || 0; return `<tr data-act="anDrill" data-cat="${id}" style="cursor:pointer"><td>${swatchDot((cm[id] || {}).color)}${esc((cm[id] || {}).name || '未分類')}</td>${vals.map((v) => `<td>${v ? Math.round(v).toLocaleString() : '·'}</td>`).join('')}<td class="${vals[N - 1] > f ? 'up' : 'down'}">${pctStr(pct(vals[N - 1], f))}</td></tr>`; }).join('')}
      <tr class="total"><td>合計</td>${totals.map((v) => `<td>${Math.round(v).toLocaleString()}</td>`).join('')}<td>${pctStr(pct(last, first))}</td></tr></table></div></div>`;
    body += memberBlock(data.flat(), after);
    UI.drillRange = [`${years[0]}-01-01`, `${A.year}-12-31`];
  }

  const NN = { y3: 3, y5: 5, y10: 10 }[A.mode];
  const vrange = A.mode === 'month' ? monthRange(A.month) : A.mode === 'year' ? yearRange(A.year) : [`${A.year - NN + 1}-01-01`, `${A.year}-12-31`];
  body += voucherMemo(vrange, A.member);
  const html = `
  <div class="hdr"><div><div class="sub">where did it go?</div><h1>支出分析</h1></div>${syncPill()}</div>
  <div class="card">
    ${seg('anMode', [['month', '月'], ['year', '年'], ['y3', '3年'], ['y5', '5年'], ['y10', '10年']], A.mode)}
    <div class="row between wrap" style="margin-top:12px">${head}
      <select class="in" style="width:auto" data-ui="analysis.member"><option value="all">全家</option>${members().map((m) => `<option value="${m.id}" ${A.member === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
    </div>
    <div class="row small muted wrap" style="margin-top:10px">家電成本：${seg('amortMode', [['amort', '每月攤提'], ['full', '購入當月'], ['none', '不計']], mode, 'style="flex:1;min-width:230px"')}</div>
  </div>
  ${memberReport(after, mode)}
  ${body}`;
  return { html, after: () => after.forEach((f) => f()) };
};
// ================= 成員報告（資訊圖表） =================
// 全家總帳：每位成員各花多少，加起來等於總額
function familySplit(arr, prev, ms, T, P, N) {
  const now = groupBy(arr, 'member'), old = groupBy(prev, 'member');
  const rows = ms.map((x) => ({ x, v: now[x.id] || 0, p: old[x.id] || 0 }));
  const rest = T - rows.reduce((s, r) => s + r.v, 0), restP = P - rows.reduce((s, r) => s + r.p, 0);
  if (Math.abs(rest) >= .5) rows.push({ x: null, v: rest, p: restP });
  rows.sort((a, b) => b.v - a.v);
  const chg = (v, p) => (p ? `比前期 ${pctStr(pct(v, p))}` : '前期無資料');
  return `<div class="card" style="margin-bottom:12px"><div class="row between"><b>全家 ${N} 個月總帳</b><b class="hand" style="font-size:30px">${money(T)}</b></div>
    <div style="display:flex;height:16px;border:1.5px solid var(--ink);border-radius:8px;overflow:hidden;margin:8px 0 4px">${rows.filter((r) => r.v > 0).map((r) => `<div style="width:${(r.v / T) * 100}%;background:${col(r.x ? r.x.color : 'stone')}"></div>`).join('')}</div>
    ${rows.map((r) => `<div class="li ${r.x ? 'tap' : ''}" ${r.x ? `data-act="anRep" data-v="${r.x.id}"` : ''}>${r.x ? avatar(r.x.avatar, r.x.color, 36) : icon('user', { size: 32, color: 'stone' })}<div class="grow"><div class="t">${r.x ? esc(r.x.name) : '未指定成員'}</div><div class="d">占 ${Math.round((r.v / T) * 100)}% · ${chg(r.v, r.p)}</div></div><div class="amt">${money(r.v)}</div></div>`).join('')}</div>`;
}
function memberReport(after, mode) {
  const A = UI.analysis, ms = members();
  if (!ms.length) return '';
  const FAMILY = { id: '_all', name: '全家', avatar: 'family', color: 'lemon' };
  if (A.rep !== '_all' && !ms.find((x) => x.id === A.rep)) A.rep = ms.find((x) => x.id === A.member) ? A.member : '_all';
  A.span ||= 6;
  const isAll = A.rep === '_all', m = isAll ? FAMILY : ms.find((x) => x.id === A.rep), N = +A.span;
  const end = ym(today()), start = addMonths(end, -(N - 1));
  const opt = { member: isAll ? 'all' : m.id, amortMode: mode };
  const arr = entries(`${start}-01`, monthRange(end)[1], opt);
  const prev = entries(`${addMonths(start, -N)}-01`, monthRange(addMonths(start, -1))[1], opt);
  const T = sum(arr), P = sum(prev);
  const ctrl = `<h2 class="sec">${icon('user', { size: 24, color: 'sky' })} 成員報告 <span class="hand">錢都花到哪裡去了？</span></h2>
  <div class="row wrap" style="gap:10px;margin-bottom:12px">${seg('anRep', [['_all', '全家總帳'], ...ms.map((x) => [x.id, esc(x.name)])], m.id)}${seg('anSpan', [[3, '3 個月'], [6, '6 個月'], [12, '12 個月']], N)}</div>`;
  if (!T) return ctrl + `<div class="card"><div class="empty"><div class="hand">${esc(m.name)}這 ${N} 個月還沒有支出</div></div></div>`;
  const cm = catMap();
  const real = arr.filter((e) => !e.virtual || e.virtual === 'repair');
  const months = []; for (let i = 0; i < N; i++) { const k = addMonths(start, i); months.push({ m: +k.slice(5), v: sum(arr.filter((e) => e.date.slice(0, 7) === k)) }); }
  const cl = Object.entries(groupBy(arr, 'cat')).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const cats = cl.slice(0, 6).map(([id, v]) => ({ n: (cm[id] || {}).name || '未分類', v, s: v / T }));
  if (cl.length > 6) { const r = cl.slice(6).reduce((s, [, v]) => s + v, 0); cats.push({ n: '其他', v: r, s: r / T }); }
  const count = (key) => { const c = {}; real.forEach((e) => { const k = key(e); if (k) c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
  const sb = count((e) => e.sub || (cm[e.cat] || {}).name).slice(0, 3), smax = sb.length ? sb[0][1] : 1;
  const pa = groupBy(arr.filter((e) => e.pay), 'pay'), pT = Object.values(pa).reduce((s, v) => s + v, 0);
  const big = real.slice().sort((a, b) => b.amount - a.amount)[0];
  const kind = { woman: 'bride', man: 'groom', pet: 'dog', couple: 'couple', family: 'family' }[m.avatar] || 'none';
  const D = {
    name: m.name, kind, color: col(m.color), n: N,
    ch: isAll ? '全' : m.avatar === 'couple' ? '家' : /^[\x00-\x7f]/.test(m.name) ? m.name[0].toUpperCase() : m.name.slice(-1),
    from: start.replace('-', '/'), to: end.replace('-', '/'),
    months, total: T, avg: T / N, count: real.length, change: pct(T, P), cats,
    subs: sb.map(([k, c]) => [k, c / smax]),
    pay: Object.entries(pa).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [C.payLabel(k), v / pT]),
    places: count((e) => (e.note || '').trim()).slice(0, 2).map((x) => x[0]),
    big: big ? [big.note || catName(big.cat, big.sub), +big.amount] : null,
  };
  after.push(() => { const el = $('#anSheet'); if (el) drawMemberSheet(el, D); });
  return ctrl + (isAll ? familySplit(arr, prev, ms, T, P, N) : '') + `<div class="msheet" id="anSheet"></div>`;
}
ACT.anRep = (el) => { UI.analysis.rep = el.dataset.v; render(); };
ACT.anSpan = (el) => { UI.analysis.span = +el.dataset.v; render(); };
// 禮券消費備忘：不計入支出，只看禮券都買了什麼
function voucherMemo([from, to], member) {
  const us = C.voucherUses(from, to, member);
  if (!us.length) return '';
  const cm = catMap();
  const g = Object.entries(groupBy(us, 'cat')).sort((a, b) => b[1] - a[1]);
  const T = sum(us);
  return `<h2 class="sec">${icon('ticket', { size: 24, color: 'lemon' })} 禮券消費 <span class="hand">備忘・不計入上面的支出</span></h2>
  <div class="card tint-lemon"><div class="row between"><span class="small muted">這段期間用禮券買了</span><b class="hand" style="font-size:28px">${money(T)}</b></div>
  ${g.map(([id, v]) => `<div style="margin:6px 0"><div class="row between small"><span>${swatchDot((cm[id] || {}).color)}${esc((cm[id] || {}).name || '未分類')}</span><span class="hand" style="font-size:18px">${money(v)} · ${Math.round((v / T) * 100)}%</span></div>
    <div style="height:8px;border:1.2px solid var(--ink);border-radius:6px;overflow:hidden;background:#fff"><div style="height:100%;width:${(v / T) * 100}%;background:${col((cm[id] || {}).color || 'lemon')}"></div></div></div>`).join('')}
  <div class="tiny muted" style="margin-top:6px">買禮券時刷卡的金額已經算在「禮券」分類裡，所以這些不會重複計算。</div></div>`;
}
function kpiRow(items) {
  return `<div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">${items.map(([k, v, p]) => `<div class="card stat soft"><div class="k">${k}</div><div class="v ${p == null ? '' : p > 0 ? 'up' : 'down'}">${v}</div></div>`).join('')}</div>`;
}
function compareBlock(cur, prev, la, lb, range, after, extra = '') {
  const cm = catMap();
  const a = groupBy(cur, 'cat'), b = groupBy(prev, 'cat');
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const rows = ids.map((id) => ({ id, label: (cm[id] || {}).name || '未分類', color: (cm[id] || {}).color || 'stone', a: a[id] || 0, b: b[id] || 0 })).sort((x, y) => y.a - x.a || y.b - x.b);
  UI.drillRange = range;
  after.push(() => barsCompare($('#anBars'), rows, la, lb, (r) => openCatDrill(r.id, ...range)));
  const T = sum(cur), P = sum(prev);
  return `<h2 class="sec">${icon('pie', { size: 24, color: 'peach' })} 分類比較 <span class="hand">點分類看細項 →</span></h2>
  <div class="card">${extra}${rows.length ? `<div id="anBars" class="chart"></div>` : '<div class="empty">這段期間沒有支出</div>'}</div>
  ${rows.length ? `<div class="card soft"><div class="tblwrap"><table class="tbl"><tr><th>分類</th><th>${la}</th><th>${lb}</th><th>差額</th><th>占比</th></tr>
  ${rows.map((r) => `<tr data-act="anDrill" data-cat="${r.id}" style="cursor:pointer"><td>${swatchDot(r.color)}${esc(r.label)}</td><td>${Math.round(r.a).toLocaleString()}</td><td class="muted">${Math.round(r.b).toLocaleString()}</td><td class="${r.a > r.b ? 'up' : 'down'}">${money(r.a - r.b, true)}</td><td>${T ? Math.round((r.a / T) * 100) : 0}%</td></tr>`).join('')}
  <tr class="total"><td>合計</td><td>${Math.round(T).toLocaleString()}</td><td>${Math.round(P).toLocaleString()}</td><td class="${T > P ? 'up' : 'down'}">${money(T - P, true)}</td><td>100%</td></tr></table></div></div>` : ''}`;
}
function memberBlock(arr, after) {
  const g = groupBy(arr, 'member');
  const sl = members().map((m) => ({ label: m.name, color: m.color, value: g[m.id] || 0 }));
  if (UI.analysis.member !== 'all' || !sum(arr)) return '';
  after.push(() => cheesePie($('#anPie'), sl));
  return `<h2 class="sec">${icon('bowl', { size: 24, color: 'lemon' })} 誰吃了比較多起司 <span class="hand">成員分攤</span></h2><div class="card tint-lemon"><div id="anPie" class="chart"></div></div>`;
}
function dailyBlock(cur, m, after) {
  const n = C.daysIn(m); const v = Array(n).fill(0);
  cur.forEach((e) => (v[+e.date.slice(8) - 1] += +e.amount));
  let acc = 0; const cum = v.map((x) => (acc += x));
  const isCur = m === ym(today()); const td = +today().slice(8);
  after.push(() => lineChart($('#anDaily'), v.map((_, i) => String(i + 1)), [{ label: '累積', color: 'lavender', values: cum.map((x, i) => (isCur && i >= td ? null : x)), area: true, bold: true }], { h: 220, lastLabel: true }));
  return `<h2 class="sec">${icon('calendar', { size: 24, color: 'aqua' })} 本月累積曲線</h2><div class="card"><div id="anDaily" class="chart"></div></div>`;
}
ACT.anMode = (el) => { UI.analysis.mode = el.dataset.v; render(); };
ACT.anCmp = (el) => { UI.analysis.cmp = el.dataset.v; render(); };
ACT.anMonth = (el) => { UI.analysis.month = addMonths(UI.analysis.month, +el.dataset.d); render(); };
ACT.anYear = (el) => { UI.analysis.year += +el.dataset.d; render(); };
ACT.amortMode = (el) => { saveSettings({ amortMode: el.dataset.v }); };
ACT.anDrill = (el) => openCatDrill(el.dataset.cat, ...UI.drillRange);

// 分類細項下鑽
export function openCatDrill(catId, from, to) {
  const mode = getSettings().amortMode || 'amort';
  const arr = entries(from, to, { member: (UI.analysis || {}).member || 'all', amortMode: mode }).filter((e) => e.cat === catId).sort((a, b) => b.date.localeCompare(a.date));
  const g = groupBy(arr, (e) => e.sub || '（未分細項）');
  const T = sum(arr);
  const c = catMap()[catId] || { name: '未分類', color: 'stone' };
  openSheet({ render: () => `
    <div class="row between"><h3>${catIcon(catId, 34)} ${esc(c.name)}</h3><button class="iconbtn" data-act="closeSheet">${icon('close')}</button></div>
    <div class="muted small">${from} ～ ${to}</div>
    <div class="hand" style="font-size:40px;font-weight:700">${money(T)}</div>
    <div class="card soft">${Object.entries(g).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="margin:6px 0"><div class="row between small"><span>${esc(k)}</span><span class="hand" style="font-size:19px">${money(v)} · ${Math.round((v / T) * 100)}%</span></div>
      <div style="height:9px;border:1.2px solid var(--ink);border-radius:6px;overflow:hidden"><div style="height:100%;width:${(v / T) * 100}%;background:${col(c.color)}"></div></div></div>`).join('') || '<div class="empty">沒有資料</div>'}</div>
    <h3 style="font-size:16px">明細</h3>
    <div>${arr.slice(0, 80).map((e) => `<div class="small muted" style="margin-top:6px">${fmtDay(e.date)}</div>${rowHtml(e)}`).join('')}</div>` });
}

// ================= 啟動 =================
bindGlobal();
onChange(() => {
  const st = getSettings();
  if (st.id && !st.payV2 && (S.mode === 'local' || S.status === 'synced')) {
    const add = ['匯豐信用卡', '台新信用卡', '國泰世華信用卡', '中信信用卡'];
    const p = [...(st.pays || [])]; const at = p.indexOf('信用卡');
    const fresh = add.filter((x) => !p.includes(x)); p.splice(at >= 0 ? at + 1 : p.length, 0, ...fresh);
    saveSettings({ pays: p, payV2: true }); return;
  }
  render(); if (SH && SH.live) refreshSheet();
});
window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });
let rT; window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(render, 200); });
initStore();
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
export { render };
