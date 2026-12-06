import { firebaseConfig } from "./firebase-config.js";

const roleNotes = {
  "": "班距較長的路線少了一班車，等候時間可能明顯增加。實際影響取決於路線與替代交通。",
  "學生": "早晨班次延誤時，可能趕不上第一堂課。郊區通學路線若選擇較少，影響會更明顯。",
  "上班族": "尖峰班次減少時，候車與轉乘的時間可能拉長。影響會因上班時段、班距和替代路線而異。",
  "家長": "若接送和公車班次相連，誤點可能壓縮接送時間。也可留意學校到站牌之間的替代路線。"
};
const select = document.querySelector("#role");
select.addEventListener("change", () => {
  document.querySelector("#impact-text").textContent = roleNotes[select.value];
});

const list = document.querySelector("#question-list");
const editor = document.querySelector("#editor-list");
const editorDemo = document.querySelector("#editor-demo");
const form = document.querySelector("#question-form");
const field = document.querySelector("#question");
const submit = form.querySelector("button");
const feedback = document.querySelector("#feedback");
const login = document.querySelector("#login");
const mode = document.querySelector("#mode");
const key = "news-radar-questions-v1";
let local = [];
let cloud = null;
let account = null;
let remote = [];
let unsubscribe = () => {};

try {
  const stored = JSON.parse(localStorage.getItem(key) || "[]");
  if (Array.isArray(stored)) local = stored;
} catch {
  feedback.textContent = "目前無法讀取瀏覽器的提問紀錄。";
}

function saveLocal(items) {
  localStorage.setItem(key, JSON.stringify(items));
  local = items;
}

function line(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function render() {
  const items = account ? remote : local;
  editorDemo.hidden = Boolean(account);
  list.replaceChildren();
  editor.replaceChildren(line("p", "編輯回覆示範 · 僅更新這個瀏覽器的訪客紀錄。"));
  if (!items.length) list.append(line("li", "目前還沒有提問。"));
  for (const item of items) {
    const element = line("li", item.question);
    element.append(line("div", item.status || "已收到"));
    if (item.reply) element.append(line("p", item.reply));
    list.append(element);
    if (account || item.reply) continue;
    const card = line("div", item.question);
    const button = line("button", "送出示範回覆");
    button.type = "button";
    button.addEventListener("click", () => {
      try {
        saveLocal(local.map(entry => entry.id === item.id
          ? { ...entry, status: "已補充（示範）", reply: "示範回覆：會再比對各路線的發車紀錄與相關公告，確認是否已有資料能回答這個問題。" }
          : entry));
        render();
      } catch {
        feedback.textContent = "瀏覽器無法儲存示範回覆。";
      }
    });
    card.append(document.createElement("br"), button);
    editor.append(card);
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const question = field.value.trim();
  if (!question) {
    feedback.textContent = "請先輸入你的疑問。";
    return;
  }
  const item = { id: crypto.randomUUID(), question, role: select.value, createdAt: Date.now() };
  submit.disabled = true;
  const destination = account;
  try {
    if (destination) await cloud.save(destination.uid, item);
    else saveLocal([item, ...local]);
    field.value = "";
    feedback.textContent = "已儲存提問。";
    render();
  } catch {
    feedback.textContent = "這次儲存沒有成功，請稍後再試。";
  } finally {
    submit.disabled = false;
  }
});

render();

async function connect() {
  const base = "https://www.gstatic.com/firebasejs/11.10.0";
  try {
    const [app, auth, firestore] = await Promise.all([
      import(base + "/firebase-app.js"),
      import(base + "/firebase-auth.js"),
      import(base + "/firebase-firestore.js")
    ]);
    const firebase = app.initializeApp(firebaseConfig);
    const session = auth.getAuth(firebase);
    const db = firestore.getFirestore(firebase);
    const collection = uid => firestore.collection(db, "readers", uid, "questions");
    cloud = {
      save(uid, { id, ...item }) {
        return firestore.setDoc(firestore.doc(collection(uid), id), item);
      }
    };
    login.hidden = false;
    login.addEventListener("click", async () => {
      login.disabled = true;
      try {
        if (session.currentUser) await auth.signOut(session);
        else await auth.signInWithPopup(session, new auth.GoogleAuthProvider());
      } catch {
        feedback.textContent = "登入狀態更新失敗，請再試一次。";
      } finally {
        login.disabled = false;
      }
    });
    auth.onAuthStateChanged(session, user => {
      unsubscribe();
      account = user;
      remote = [];
      login.textContent = user ? "登出 Google" : "使用 Google 登入";
      mode.textContent = user ? "Google 帳戶模式 · 只顯示你的雲端提問" : "訪客模式 · 提問儲存在這個瀏覽器";
      render();
      if (!user) return;
      const query = firestore.query(collection(user.uid), firestore.orderBy("createdAt", "desc"));
      unsubscribe = firestore.onSnapshot(query, snapshot => {
        if (account?.uid !== user.uid) return;
        remote = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        render();
      }, () => {
        if (account?.uid === user.uid) feedback.textContent = "目前無法讀取雲端提問。";
      });
    });
  } catch {
    mode.textContent = "雲端連線目前無法使用 · 仍可在此瀏覽器儲存提問";
  }
}

if (firebaseConfig) connect();
