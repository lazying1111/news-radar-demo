# 三人行｜新聞雷達

競賽原型以客運駕駛人力荒示範新聞理解包。資料來源連結在文章下方。三篇專題共用因果圖、時間線、名詞便利貼和留言串。訪客可體驗此瀏覽器內的留言、回覆與按讚，登入後可加入公開討論。

## 在本機瀏覽

將 `docs/` 作為 HTTP 伺服器的網站根目錄，開啟首頁。此專案使用原生 HTML、CSS 與 JavaScript 模組。

## Firebase

建立專用 Firebase 專案及 Web App，啟用 Authentication 的 Google 提供者和 Cloud Firestore。把 Web App 的公開設定填入 `docs/firebase-config.js`。加入實際的網站網域（GitHub Pages 為 `lazying1111.github.io`）至 Authentication 的 Authorized domains。

對正確專案部署本 repo 的 Firestore 規則，例如 `npx firebase-tools deploy --only firestore:rules --project <PROJECT_ID>`。已登入者只讀寫自己的提問。訪客紀錄留在本機，登入後會顯示另一份雲端紀錄。編輯回覆是本地示範。

## GitHub Pages

推送到 GitHub 的 `main` 分支後，在 Settings → Pages 選擇 Deploy from a branch，來源填 `main` 和 `/docs`。

## Claude 自動回覆

公開留言建立後，由 Firebase Function 檢查是否屬於可依議題資料回答的疑問。能回答時，結果會顯示在原留言下方。部署前需設定 CLAUDE_MODEL，並使用 Firebase Secret Manager 設定 ANTHROPIC_API_KEY。程式每日最多送出 30 個請求。金鑰只設定在伺服器端。
