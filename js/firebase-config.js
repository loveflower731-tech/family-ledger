// ① 把 Firebase 主控台「專案設定 → 你的應用程式 → SDK 設定」裡的 firebaseConfig 貼到這裡
// ② 留空也能用：會是「單機模式」，資料只存在這台裝置
//    （也可以不改檔案，直接在 App 的「更多 → 雲端同步」貼上設定）
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCv1zeMbuP_KPL5G8TKoD7h2pVUGs5IuaU",
  authDomain: "family-ledger-ee14a.firebaseapp.com",
  projectId: "family-ledger-ee14a",
  storageBucket: "family-ledger-ee14a.firebasestorage.app",
  messagingSenderId: "959633420412",
  appId: "1:959633420412:web:8c433e06916df4ba0699f9",
};

// 家庭代號：同一個代號 = 同一本帳。夫妻兩人用同一個就好。
export const HOUSEHOLD_ID = 'our-home';
