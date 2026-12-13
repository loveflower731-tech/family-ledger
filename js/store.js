// 資料層：所有資料都存成「桶」(bucket) → { id: record }
// 本機模式存 localStorage；雲端模式存 Firestore：households/{家庭代號}/buckets/{bucket}，每個桶是一份文件 { items: {...} }
// 支出依月份分桶 exp-YYYY-MM，十年也只有約 120 份文件，讀取量很省。
import { FIREBASE_CONFIG, HOUSEHOLD_ID } from './firebase-config.js';

const LS_DATA = 'fl.data.v1';
const LS_CFG = 'fl.fbcfg';
const FB_VER = '10.12.2';

export const S = {
  data: {},          // bucket -> {id: rec}
  mode: 'local',     // local | cloud
  status: 'local',   // local | connecting | synced | offline | signedout | error
  user: null,
  ready: false,
  error: '',
};
const subs = new Set();
export const onChange = (fn) => subs.add(fn);
let notifyT = 0;
function notify() { clearTimeout(notifyT); notifyT = setTimeout(() => subs.forEach((f) => f()), 30); }

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const bucket = (name) => S.data[name] || {};
export const list = (name) => Object.values(bucket(name));
export const getSettings = () => bucket('settings').main || {};

let fb = null; // firebase handles

function cloudConfig() {
  if (FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey) return { cfg: FIREBASE_CONFIG, hh: HOUSEHOLD_ID || 'our-home' };
  try { const c = JSON.parse(localStorage.getItem(LS_CFG) || 'null'); if (c && c.cfg && c.cfg.apiKey) return c; } catch (e) {}
  return null;
}
export const hasCloud = () => !!cloudConfig();
export function saveCloudConfig(cfg, hh) { localStorage.setItem(LS_CFG, JSON.stringify({ cfg, hh: hh || 'our-home' })); }
export function clearCloudConfig() { localStorage.removeItem(LS_CFG); }

function loadLocal() {
  try { S.data = JSON.parse(localStorage.getItem(LS_DATA) || '{}') || {}; } catch (e) { S.data = {}; }
}
let saveT = 0;
function saveLocal() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LS_DATA, JSON.stringify(S.data)); } catch (e) { console.warn(e); } }, 200); }

export async function initStore() {
  loadLocal(); // 先用本機快取畫面，雲端資料到了再更新
  const cc = cloudConfig();
  if (!cc) { S.mode = 'local'; S.status = 'local'; seedIfEmpty(); S.ready = true; notify(); return; }
  S.mode = 'cloud'; S.status = 'connecting'; notify();
  try {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}`;
    const [appM, authM, fsM] = await Promise.all([
      import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`),
    ]);
    const app = appM.initializeApp(cc.cfg);
    const auth = authM.getAuth(app);
    let db;
    try { db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) }); }
    catch (e) { db = fsM.getFirestore(app); }
    fb = { authM, fsM, auth, db, hh: cc.hh, unsub: null };
    S.ready = true;
    authM.onAuthStateChanged(auth, (user) => {
      S.user = user ? { name: user.displayName, email: user.email, photo: user.photoURL } : null;
      if (fb.unsub) { fb.unsub(); fb.unsub = null; }
      if (!user) { S.status = 'signedout'; notify(); return; }
      S.status = 'connecting'; notify();
      const col = fsM.collection(db, 'households', fb.hh, 'buckets');
      let first = true;
      fb.unsub = fsM.onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'removed') delete S.data[ch.doc.id];
          else S.data[ch.doc.id] = (ch.doc.data() || {}).items || {};
        });
        S.status = snap.metadata.fromCache ? 'offline' : (snap.metadata.hasPendingWrites ? 'connecting' : 'synced');
        saveLocal();
        if (first && !snap.metadata.fromCache) { first = false; seedIfEmpty(); }
        notify();
      }, (err) => { S.status = 'error'; S.error = err.code === 'permission-denied' ? '這個 Google 帳號沒有權限（請把 email 加進 firestore.rules）' : err.message; notify(); });
    });
  } catch (e) {
    console.error(e); S.status = 'error'; S.error = '雲端連線失敗：' + e.message; S.ready = true; seedIfEmpty(); notify();
  }
}

export async function signIn() {
  if (!fb) return;
  const p = new fb.authM.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { await fb.authM.signInWithPopup(fb.auth, p); }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) await fb.authM.signInWithRedirect(fb.auth, p);
    else { S.error = '登入失敗：' + (e.code || e.message); notify(); throw e; }
  }
}
export async function signOutNow() { if (fb) await fb.authM.signOut(fb.auth); }

// ---- 寫入 ----
export function put(name, rec) {
  if (!rec.id) rec.id = uid();
  rec.updatedAt = Date.now();
  if (S.user) rec.by = S.user.email;
  (S.data[name] ||= {})[rec.id] = rec;
  saveLocal(); notify();
  if (S.mode === 'cloud' && fb && S.user) {
    const { fsM, db, hh } = fb;
    const clean = JSON.parse(JSON.stringify(rec));
    fsM.setDoc(fsM.doc(db, 'households', hh, 'buckets', name), { items: { [rec.id]: clean } }, { mergeFields: [new fsM.FieldPath('items', rec.id)] })
      .catch((e) => { S.status = 'error'; S.error = '寫入失敗：' + e.message; notify(); });
  }
  return rec;
}
export function del(name, id) {
  if (S.data[name]) delete S.data[name][id];
  saveLocal(); notify();
  if (S.mode === 'cloud' && fb && S.user) {
    const { fsM, db, hh } = fb;
    fsM.setDoc(fsM.doc(db, 'households', hh, 'buckets', name), { items: { [id]: fsM.deleteField() } }, { merge: true })
      .catch((e) => { S.status = 'error'; S.error = '刪除失敗：' + e.message; notify(); });
  }
}
export const saveSettings = (patch) => put('settings', { ...getSettings(), ...patch, id: 'main' });

// 支出：依月份分桶
export const expBucket = (date) => 'exp-' + date.slice(0, 7);
export function saveExpense(rec, oldDate) {
  if (!rec.id) { rec.id = uid('e'); rec.createdAt = Date.now(); }
  if (oldDate && expBucket(oldDate) !== expBucket(rec.date)) del(expBucket(oldDate), rec.id);
  return put(expBucket(rec.date), rec);
}
export const deleteExpense = (rec) => del(expBucket(rec.date), rec.id);
export function allRealExpenses() {
  const out = [];
  for (const k in S.data) if (k.startsWith('exp-')) for (const id in S.data[k]) out.push(S.data[k][id]);
  return out;
}

// ---- 預設資料（固定 id，兩台裝置同時初始化也不會重複）----
export const DEFAULT_MEMBERS = [
  { id: 'm_hus', name: '老公', avatar: 'man', color: 'sky', order: 1 },
  { id: 'm_wife', name: '老婆', avatar: 'woman', color: 'pink', order: 2 },
  { id: 'm_poker', name: 'POKER', avatar: 'pet', color: 'lemon', order: 3 },
  { id: 'm_both', name: '夫妻共用', avatar: 'couple', color: 'mint', order: 4 },
];
export const DEFAULT_CATS = [
  ['c_food', '餐飲', 'bowl', 'peach', ['早餐', '午餐', '晚餐', '外送', '聚餐', '飲料點心']],
  ['c_grocery', '日用採買', 'cart', 'pistachio', ['生鮮蔬果', '日用品', '清潔用品', '量販店']],
  ['c_house', '居家', 'house', 'sand', ['房租房貸', '管理費', '家具', '修繕', '家飾']],
  ['c_util', '水電瓦斯', 'bolt', 'lemon', ['電費', '水費', '瓦斯費']],
  ['c_tel', '通訊網路', 'wifi', 'aqua', ['手機費', '網路費', '串流訂閱']],
  ['c_trans', '交通', 'car', 'sky', ['加油', '停車', '大眾運輸', '保養維修', '計程車', '過路費']],
  ['c_cloth', '服飾美容', 'shirt', 'lilac', ['衣服', '鞋包', '保養化妝', '剪髮']],
  ['c_med', '醫療保健', 'heart', 'coral', ['看診', '藥品', '保健食品', '健檢']],
  ['c_edu', '學習', 'book', 'lavender', ['書籍', '課程', '文具']],
  ['c_fun', '休閒娛樂', 'ticket', 'pink', ['電影展覽', '遊戲', '運動', '興趣']],
  ['c_travel', '旅遊', 'plane', 'aqua', ['住宿', '機票車票', '當地花費']],
  ['c_pet', '毛孩', 'paw', 'lemon', ['飼料零食', '醫療', '美容', '用品']],
  ['c_gift', '人情禮物', 'gift', 'pink', ['紅白包', '禮物', '孝親']],
  ['c_ins', '保險', 'shield', 'mint', ['壽險', '醫療險', '車險', '產險']],
  ['c_tax', '稅費', 'receipt', 'stone', ['所得稅', '房屋稅', '牌照燃料稅']],
  ['c_other', '其他', 'sparkle', 'stone', []],
];
export const SYS_CATS = {
  _amort: { id: '_amort', name: '家電攤提', icon: 'washer', color: 'sand', subs: [] },
  _repair: { id: '_repair', name: '家電維修', icon: 'wrench', color: 'stone', subs: [] },
  _vloss: { id: '_vloss', name: '禮券過期', icon: 'ticket', color: 'stone', subs: [] },
};
export const PAY_DEFAULT = ['現金', '信用卡', '轉帳', '行動支付'];

function seedIfEmpty() {
  if (!Object.keys(bucket('members')).length) DEFAULT_MEMBERS.forEach((m) => put('members', { ...m }));
  if (!Object.keys(bucket('categories')).length)
    DEFAULT_CATS.forEach(([id, name, ic, color, subs], i) => put('categories', { id, name, icon: ic, color, subs, order: i + 1 }));
  if (!bucket('settings').main) put('settings', { id: 'main', budget: 0, catBudget: {}, pays: PAY_DEFAULT, amortMode: 'amort' });
}

// 匯入整包資料（備份還原）
export function importAll(data, replace) {
  for (const name in data) {
    if (replace) for (const id in bucket(name)) if (!(id in data[name])) del(name, id);
    for (const id in data[name]) put(name, data[name][id]);
  }
}
