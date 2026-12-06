import { firebaseConfig } from "./firebase-config.js";
import { topics } from "./topics.js?v=term-notes-1";

const params = new URLSearchParams(location.search);
const legacy = { "#topics": "topics", "#story": "story", "#questions": "story" };
const templates = ["entry", "identity", "topics", "story", "editor"];
const requestedPage = params.get("page") || legacy[location.hash];
const page = templates.includes(requestedPage) ? requestedPage : "entry";
const topic = topics.find(item => item.id === params.get("topic")) || topics[0];
const pick = selector => document.querySelector(selector);
const screen = pick("#screen");
const roles = ["一般讀者", "學生", "上班族", "家長"];
const roleEffects = {
  "一般讀者": "班距較長的路線若少一班車，等候時間可能明顯增加。實際影響取決於替代交通與各路線的班次。",
  "學生": "早晨班次延誤可能讓通勤學生趕不上第一堂課。通學路線較少的地區，替代方案也可能較少。",
  "上班族": "尖峰減班可能拉長候車時間，連帶影響轉乘與到班時間。實際影響會隨路線與上班時段變動。",
  "家長": "如果接送仰賴公車，誤點可能壓縮接送時間。可先確認孩子上下學時段有哪些替代路線。"
};
const questionKey = "news-radar-questions-v1";
let role = readRole();
let local = readQuestions();
let remote = [];
let account = null;
let cloud = null;
let cloudUnsubscribe = () => {};

function isGuest() {
  try { return sessionStorage.getItem("news-radar-entry") === "guest"; }
  catch { return false; }
}

function setEntry(value) {
  try { sessionStorage.setItem("news-radar-entry", value); }
  catch { /* Navigation still works when browser storage is disabled. */ }
}

function readRole() {
  try {
    const value = sessionStorage.getItem("news-radar-role");
    return roles.includes(value) ? value : "一般讀者";
  } catch {
    return "一般讀者";
  }
}

function setRole(value) {
  try {
    sessionStorage.setItem("news-radar-role", value);
  } catch {
    // The selected route and reading flow still work if storage is disabled.
  }
}

function readQuestions() {
  try {
    const data = JSON.parse(localStorage.getItem(questionKey) || "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveLocal(data) {
  localStorage.setItem(questionKey, JSON.stringify(data));
  local = data;
}

function href(destination, article, anchor = "") {
  const query = new URLSearchParams({ page: destination });
  if (article) query.set("topic", article);
  return "?" + query + anchor;
}

function element(tag, text) {
  const result = document.createElement(tag);
  result.textContent = text;
  return result;
}

function fill(selector, text) {
  pick(selector).textContent = text;
}

function list(selector, entries) {
  pick(selector).replaceChildren(...entries.map(entry => element("li", entry)));
}

function isForTopic(item, id) {
  const recordedTopic = item.id?.split("_")[0];
  return recordedTopic === id || (id === topics[0].id && !topics.some(article => article.id === recordedTopic));
}

function showIdentity() {
  const form = pick("#identity-form");
  const proceed = params.get("topic") ? href("story", topic.id, "#impact") : href("topics");
  pick("#skip-identity").href = proceed;
  pick("#skip-identity").addEventListener("click", () => setRole("一般讀者"));
  if (params.get("topic")) {
    for (const input of form.querySelectorAll("input")) input.checked = input.value === role;
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const value = new FormData(form).get("role");
    if (roles.includes(value)) setRole(value);
    location.assign(proceed);
  });
}

function showTopics() {
  pick("#topic-grid").replaceChildren(...topics.map(article => {
    const link = element("a", "");
    link.href = href("story", article.id);
    link.append(element("small", "聯合報陽光行動 · " + article.date), element("strong", article.title), element("span", "閱讀理解包 →"));
    return link;
  }));
}

function showArticleTerms() {
  const note = pick("#term-note");
  const words = Object.keys(topic.terms).sort((a, b) => b.length - a.length);
  const pieces = topic.copy.split(new RegExp("(" + words.join("|") + ")", "g"));
  let activeTerm = null;

  function positionNote() {
    if (!activeTerm || !note.matches(":popover-open")) return;
    const rect = activeTerm.getBoundingClientRect();
    const margin = 12;
    const below = rect.bottom + 8;
    const above = rect.top - note.offsetHeight - 8;
    const bottomLimit = document.documentElement.clientHeight - note.offsetHeight - margin;
    const rightLimit = document.documentElement.clientWidth - note.offsetWidth - margin;
    note.style.left = Math.max(margin, Math.min(rect.left, rightLimit)) + "px";
    note.style.top = Math.max(margin, below <= bottomLimit ? below : Math.min(above, bottomLimit)) + "px";
  }

  const nodes = pieces.map(piece => {
    if (!Object.hasOwn(topic.terms, piece)) return document.createTextNode(piece);
    const trigger = element("button", piece);
    trigger.type = "button";
    trigger.className = "article-term";
    trigger.setAttribute("popovertarget", "term-note");
    trigger.setAttribute("popovertargetaction", "show");
    trigger.addEventListener("click", event => {
      if (activeTerm === trigger && note.matches(":popover-open")) {
        event.preventDefault();
        note.hidePopover();
        return;
      }
      activeTerm = trigger;
      fill("#term", piece);
      fill("#meaning", topic.terms[piece]);
      requestAnimationFrame(positionNote);
    });
    return trigger;
  });
  pick("#story-copy").replaceChildren(...nodes);
  addEventListener("resize", positionNote);
  addEventListener("scroll", positionNote, { passive: true });
}

function showStory() {
  document.title = topic.title + "｜新聞雷達";
  pick("#edit-identity").href = href("identity", topic.id);
  fill("#story-title", topic.title);
  list("#cause", topic.cause);
  list("#dates", topic.dates);
  showArticleTerms();
  pick("#original").href = topic.url;
  fill("#impact-role", role + "視角");
  fill("#impact-text", roleEffects[role]);
  fill("#myth-title", topic.myth);
  fill("#myth-copy", topic.correction);
  if (location.hash === "#myths") pick("#myth").open = true;
  const question = pick("#question");
  question.addEventListener("input", () => {
    fill("#answer", "");
    fill("#feedback", "");
  });
  pick("#ask").addEventListener("click", () => {
    if (!question.value.trim()) {
      fill("#answer", "請先輸入你的疑問。");
      question.focus();
      return;
    }
    if (topic.keywords.test(question.value)) {
      fill("#answer", "資料解說（示範）｜" + topic.correction + " 若這段沒有回答你的問題，可提交未解疑問。");
    } else {
      fill("#answer", "此議題包尚無可直接對照的解說。你可以提交未解疑問。");
    }
  });
  pick("#question-form").addEventListener("submit", submitQuestion);
  renderQuestions();
}

async function submitQuestion(event) {
  event.preventDefault();
  const field = pick("#question");
  const question = field.value.trim();
  if (!question) {
    fill("#feedback", "請先輸入你的疑問。");
    return;
  }
  const id = topic.id + "_" + crypto.randomUUID();
  const item = { id, question, role: role === "一般讀者" ? "" : role, createdAt: Date.now() };
  const button = event.submitter;
  button.disabled = true;
  try {
    if (account) await cloud.save(account.uid, item);
    else saveLocal([item, ...local]);
    field.value = "";
    fill("#answer", "");
    fill("#feedback", "已儲存提問。");
    renderQuestions();
  } catch {
    fill("#feedback", "這次儲存沒有成功，請稍後再試。");
  } finally {
    button.disabled = false;
  }
}

function renderQuestions() {
  if (page !== "story") return;
  fill("#mode", account ? "Google 帳戶模式 · 只顯示你的雲端提問" : "訪客模式 · 提問儲存在這個瀏覽器");
  const records = (account ? remote : local).filter(item => isForTopic(item, topic.id));
  pick("#question-list").replaceChildren(...(records.length ? records.map(item => {
    const row = element("li", "");
    row.append(element("strong", item.question), element("div", item.status || "已收到"));
    if (item.reply) row.append(element("p", item.reply));
    return row;
  }) : [element("li", "這篇新聞還沒有提問。")]));
}

function showEditor() {
  const selector = pick("#editor-topic");
  selector.replaceChildren(...topics.map(article => new Option(article.title, article.id)));
  selector.value = topic.id;
  selector.addEventListener("change", () => location.assign(href("editor", selector.value)));
  fill("#common", topic.common);
  pick("#review-myth").href = href("story", topic.id, "#myths");
  renderEditor();
}

function renderEditor() {
  const records = local.filter(item => isForTopic(item, topic.id) && !item.reply);
  const target = pick("#editor-list");
  target.replaceChildren();
  if (!records.length) target.append(element("p", "這篇新聞目前沒有待處理的訪客疑問。"));
  for (const item of records) {
    const row = element("div", "");
    row.append(element("p", item.question));
    const button = element("button", "送出示範回覆");
    button.type = "button";
    button.addEventListener("click", () => {
      try {
        saveLocal(local.map(other => other.id === item.id
          ? { ...other, status: "已補充（示範）", reply: "編輯示範回覆：這個問題需要再查對原始報導及主管機關公告。" }
          : other));
        renderEditor();
      } catch {
        row.append(element("p", "瀏覽器無法儲存示範回覆。"));
      }
    });
    row.append(button);
    target.append(row);
  }
}

screen.append(pick("#" + page).content.cloneNode(true));
pick("#guest")?.addEventListener("click", () => setEntry("guest"));
({ identity: showIdentity, topics: showTopics, story: showStory, editor: showEditor }[page])?.();
if (location.hash && page === "story") {
  const anchor = document.getElementById(location.hash.slice(1));
  if (anchor) requestAnimationFrame(() => anchor.scrollIntoView());
}

async function connect() {
  const base = "https://www.gstatic.com/firebasejs/11.10.0";
  const google = pick("#google");
  if (google) google.disabled = true;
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
    if (google) {
      google.disabled = false;
      google.addEventListener("click", async () => {
        google.disabled = true;
        try {
          if (!session.currentUser) await auth.signInWithPopup(session, new auth.GoogleAuthProvider());
          setEntry("google");
          location.assign(href("identity"));
        } catch {
          fill("#login-feedback", "登入未完成，請再試一次，或使用訪客入口。");
          google.disabled = false;
        }
      });
    }
    const logout = pick("#logout");
    logout.addEventListener("click", async () => {
      try {
        await auth.signOut(session);
        location.assign("./");
      } catch {
        fill("#account-status", "登出未完成，請再試一次。");
      }
    });
    auth.onAuthStateChanged(session, user => {
      cloudUnsubscribe();
      account = isGuest() ? null : user;
      remote = [];
      logout.hidden = !user;
      fill("#account-status", user ? "Google 帳戶已登入" : "");
      if (google && user) google.textContent = "使用已登入的 Google 帳戶 →";
      renderQuestions();
      if (!account || page !== "story") return;
      cloudUnsubscribe = firestore.onSnapshot(
        firestore.query(collection(user.uid), firestore.orderBy("createdAt", "desc")),
        snapshot => {
          if (account?.uid !== user.uid) return;
          remote = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
          renderQuestions();
        },
        () => {
          if (account?.uid === user.uid) fill("#feedback", "目前無法讀取雲端提問。");
        }
      );
    });
  } catch {
    if (google) fill("#login-feedback", "Google 登入暫時無法使用，仍可使用訪客入口。");
  }
}

if (firebaseConfig) connect();
