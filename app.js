import { openEditor } from "./editor.js?v=editor-1";
import { firebaseConfig } from "./firebase-config.js";
import { topics } from "./topics.js?v=editor-1";
import { startDiscussion, firestoreDiscussion } from "./discussion.js?v=editor-1";

const params = new URLSearchParams(location.search);
const legacy = { "#topics": "topics", "#story": "story", "#questions": "story" };
const templates = ["entry", "identity", "topics", "story", "editor"];
const requestedPage = params.get("page") || legacy[location.hash];
const page = templates.includes(requestedPage) ? requestedPage : "entry";
const topic = topics.find(item => item.id === params.get("topic")) || topics[0];
const pick = selector => document.querySelector(selector);
const screen = pick("#screen");
const roles = ["一般讀者", "學生", "上班族", "家長"];
let role = readRole();
let editorUpdates;
let discussion;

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
    link.append(element("small", article.category + " · " + article.date), element("strong", article.title), element("span", "閱讀理解包 →"));
    return link;
  }));
}

function showArticleTerms() {
  const note = pick("#term-note");
  const words = Object.keys(topic.terms).sort((a, b) => b.length - a.length);
  const pattern = new RegExp("(" + words.join("|") + ")", "g");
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

  function termNode(piece) {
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
  }
  const chunks = topic.copy.split(/\n+/).map(block => {
    const heading = block.startsWith("### ");
    const content = heading ? block.slice(4) : block;
    const paragraph = element(heading ? "h3" : "p", "");
    paragraph.append(...content.split(pattern).map(termNode));
    return paragraph;
  });
  pick("#story-copy").replaceChildren(...chunks);
  addEventListener("resize", positionNote);
  addEventListener("scroll", positionNote, { passive: true });
}

function showStory() {
  document.title = topic.title + "｜新聞雷達";
  pick("#edit-identity").href = href("identity", topic.id);
  fill("#story-title", topic.title);
  fill("#story-category", topic.category + " · 理解包");
  showDiagrams();
  showArticleTerms();
  for (const [title, url] of topic.sources) {
    const link = element("a", title + " ↗");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const row = element("li", "");
    row.append(link);
    pick("#original").append(row);
  }
  fill("#impact-role", role + "視角");
  fill("#impact-text", topic.impacts[role]);
  fill("#myth-title", topic.myth);
  fill("#myth-copy", topic.correction);
  if (location.hash === "#myths") pick("#myth").open = true;
  discussion = startDiscussion(topic);
}

function showDiagrams() {
  const map = pick("#cause");
  for (const sequence of topic.cause) {
    const lane = element("ol", "");
    lane.className = "cause-lane";
    for (const step of sequence) {
      const item = element("li", "");
      item.append(element("span", step));
      lane.append(item);
    }
    map.append(lane);
  }
  const timeline = pick("#dates");
  for (const [date, description] of topic.dates) {
    const milestone = element("li", "");
    milestone.append(element("b", date), element("p", description));
    timeline.append(milestone);
  }
}

function showEditor() {
  document.title = "編輯工作台｜新聞雷達";
  editorUpdates = openEditor(topics, topic);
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
    if (editorUpdates) firestoreDiscussion(firestore, db, topic.id, null).subscribe(editorUpdates, () => {});
    auth.onAuthStateChanged(session, user => {
      logout.hidden = !user;
      fill("#account-status", user ? "Google 帳戶已登入" : "");
      if (google && user) google.textContent = "使用已登入的 Google 帳戶 →";
      discussion?.connect(firestoreDiscussion(firestore, db, topic.id, user && !isGuest() ? user.uid : null));
    });
  } catch {
    if (google) fill("#login-feedback", "Google 登入暫時無法使用，仍可使用訪客入口。");
  }
}

if (firebaseConfig) connect();
