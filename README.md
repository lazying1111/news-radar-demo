# 三人行｜新聞雷達

競賽原型以客運駕駛人力荒示範新聞理解包。資料來源連結在文章下方。三篇專題共用因果圖、時間線、名詞便利貼和留言串。訪客可體驗此瀏覽器內的留言、回覆與按讚，登入後可加入公開討論。

## 在本機瀏覽

將 `docs/` 作為 HTTP 伺服器的網站根目錄，開啟首頁。此專案使用原生 HTML、CSS 與 JavaScript 模組。

## Firebase

建立專用 Firebase 專案及 Web App，啟用 Authentication 的 Google 提供者和 Cloud Firestore。把 Web App 的公開設定填入 `docs/firebase-config.js`。加入實際的網站網域（GitHub Pages 為 `lazying1111.github.io`）至 Authentication 的 Authorized domains。

對正確專案部署本 repo 的 Firestore 規則，例如 `npx firebase-tools deploy --only firestore:rules --project <PROJECT_ID>`。已登入者只讀寫自己的提問。訪客紀錄留在本機，登入後會顯示另一份雲端紀錄。編輯回覆是本地示範。

## GitHub Pages

推送到 GitHub 的 `main` 分支後，在 Settings → Pages 選擇 Deploy from a branch，來源填 `main` 和 `/docs`。

## Claude 後端

Firebase 專案為 `news-demo-5bfb2`。後端有兩個入口：

- `replyToDiscussion` 接收新公開留言、提供分流建議。具備足夠報導依據的提問才會自動回覆。編輯可以覆核及修改分類。
- `explainReadingImpact` 由登入讀者主動發起，只送出專題與頁面上的預設情境選項。原有情境提示也可直接閱讀。

兩個入口共用台灣時間每日 30 次 Claude API 請求上限。情境分析另有每日每帳戶 5 次上限。此上限只管理 Claude 請求次數。

部署需要專案有權限的管理者先完成 Firebase Blaze 和 Secret Manager 的設定。管理者可在 Secret Manager 建立 `ANTHROPIC_API_KEY`，或使用 CLI 並在互動提示中輸入金鑰：

```shell
firebase functions:secrets:set ANTHROPIC_API_KEY --project news-demo-5bfb2
firebase deploy --only functions:replyToDiscussion,functions:explainReadingImpact --project news-demo-5bfb2
```

`CLAUDE_MODEL` 預設為 `claude-haiku-4-5-20251001`，可依 API 帳戶供應的模型調整。金鑰由 Secret Manager 提供給後端函式。

### GitHub Pages 的閱讀情境分析

正式網站的「請 Claude 分析」使用 Cloudflare Workers Free 和 D1。以台灣時間計算，全站每日最多 30 次，每個登入帳戶最多 5 次。由 Cloudflare Secret 提供 ANTHROPIC_API_KEY。留言自動回覆和編輯分流仍使用獨立的 Firebase Functions。

更新 Worker 時使用下列指令。首次建立 D1 資料庫時先執行第一行。

~~~shell
npx wrangler d1 execute news-radar-claude-quota --remote --file worker/schema.sql --config worker/wrangler.toml
npx wrangler deploy --config worker/wrangler.toml
~~~
