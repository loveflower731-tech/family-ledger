# 我們家的帳本 · Family Ledger

只記支出的家庭記帳 App。馬卡龍色、手繪風、手機平板電腦都能用。
網站放在 **GitHub Pages**，資料放在 **Firebase（Google 登入 + Firestore）**，兩個人同時記帳也會即時同步。

## 功能

| 區塊 | 內容 |
|---|---|
| 記一筆 | 金額（可打算式 `120+85`）、分類 → 細項、成員（老公／老婆／POKER／夫妻共用）、付款方式、備註；「存了再記」連續輸入 |
| 首頁 | 本月合計、比上月同期、預算進度、**購物車方格圖**、常用一鍵記、本月固定支出、最近紀錄 |
| 明細 | 依月份瀏覽、搜尋、成員／分類篩選、匯出 CSV |
| 分析 | **月／年／3 年／5 年／10 年** 比較；分類雙條比較、細項下鑽、每月走勢、累積曲線、成員分攤（吐司起司圓餅）、分類 × 年份表、平均年增率 |
| 固定支出 | 每月／每 2 月／每季／半年／每年，到期自動算入；調漲可「從本月起」套用；可暫停、設結束月 |
| 家電 | 買入價 ÷ 年限 自動攤提、汰換基金、汰換時間軸、保固、維修保養紀錄（自動算入支出）；分析可切換 攤提／購入當月／不計 |
| 股票與保險 | 現值長期紀錄、**年度盤點**一次更新、每年浮動折線圖、年增減表、保單已繳 vs 保單價值 |
| 其他 | 預算（總額＋分類）、自訂分類與手繪圖示、成員、JSON 完整備份還原、CSV 匯入、離線可用、可加入主畫面 |

## 一、部署到 GitHub Pages

1. GitHub 開一個新 repository（例如 `family-ledger`），把這個資料夾的檔案推上去。
2. repo → **Settings → Pages** → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)` → Save。
3. 約 1 分鐘後網址會是 `https://<你的帳號>.github.io/family-ledger/`。

> 網站程式碼可以公開，**記帳資料不在 repo 裡**，存在你自己的 Firebase，只有名單內的帳號讀得到。

此時已經能用「單機模式」（資料只存在這台裝置）。要讓所有手機平板同步，接著做第二步。

## 二、開啟雲端同步（Firebase，免費方案即可）

1. 到 <https://console.firebase.google.com> → 新增專案（例如 `family-ledger`），Analytics 可關。
2. **Build → Firestore Database** → 建立資料庫 → 地區選 `asia-east1`（台灣）→ 正式版模式。
3. **Build → Authentication** → 開始使用 → Sign-in method → 啟用 **Google**。
4. Authentication → **Settings → Authorized domains** → 新增 `<你的帳號>.github.io`。
5. 專案設定（齒輪）→ 你的應用程式 → 新增 **網頁應用程式 `</>`** → 複製 `firebaseConfig`。
6. 把它貼進 `js/firebase-config.js` 的 `FIREBASE_CONFIG`，commit 上 GitHub。
7. Firestore → **規則** → 貼上本專案 `firestore.rules` 的內容，**把兩個 email 換成你們夫妻的 Gmail** → 發布。
8. 手機打開網址 → 用 Google 登入 → Safari「分享 → 加入主畫面」。

> 單機模式時記的資料，可先在「更多 → 雲端同步與備份 → 完整備份 JSON」匯出，登入雲端後再「還原 JSON」匯入。

## 資料結構

```
households/{家庭代號}/buckets/
  members · categories · fixed · appliances · assets · settings
  exp-2026-12 · exp-2026-11 · …（每月一份，十年約 120 份文件）
```

## 本機預覽

```bash
python3 -m http.server 8000
```

打開 <http://localhost:8000>
