import { appendEvidence, topicEvidence } from "./evidence.js?v=evidence-1";
import { impactGuides } from "./impact-guides.js?v=1";
import { photoFigure } from "./photos.js?v=reader-flow-1";
import { createMembership, bindFollow, openMember, showPublicQa } from "./member.js?v=editor-samples-1";
import { openEditor } from "./editor.js?v=editor-samples-1";
import { firebaseConfig } from "./firebase-config.js";
import { topics } from "./topics.js?v=evidence-1";
import { startDiscussion, firestoreDiscussion } from "./discussion.js?v=editor-samples-1";

const params = new URLSearchParams(location.search);
const legacy = { "#topics": "topics", "#story": "story", "#questions": "story" };
const templates = ["entry", "identity", "impact-page", "topics", "story", "editor", "member", "follow", "qa"];
const requestedPage = params.get("page") || legacy[location.hash];
const page = templates.includes(requestedPage) ? requestedPage : "entry";
const topic = topics.find(item => item.id === params.get("topic")) || topics[0];
const pick = selector => document.querySelector(selector);
const screen = pick("#screen");
let editorUpdates;
let discussion;
let memberView;
const member = createMembership();
const publicComments = new Map();

function isGuest() {
  try { return sessionStorage.getItem("news-radar-entry") === "guest"; }
  catch { return false; }
}

function setEntry(value) {
  try { sessionStorage.setItem("news-radar-entry", value); }
  catch { /* Navigation still works when browser storage is disabled. */ }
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



function readContext() {
  try { return sessionStorage.getItem("news-radar-impact-context") || ""; }
  catch { return ""; }
}

function saveContext(value) {
  try { sessionStorage.setItem("news-radar-impact-context", value); }
  catch { /* The impact page still shows the general guide. */ }
}

function showIdentity() {
  const form = pick("#identity-form");
  const input = pick("#reader-context");
  const proceed = href("impact-page", topic.id);
  document.title = "輸入閱讀身分｜新聞雷達";
  fill("#identity-topic", topic.title);
  pick("#identity-back").href = href("story", topic.id);
  pick("#skip-identity").href = proceed;
  pick("#skip-identity").addEventListener("click", () => saveContext(""));
  input.value = readContext();
  for (const example of impactGuides[topic.id].examples) {
    const button = element("button", example);
    button.type = "button";
    button.className = "quiet";
    button.addEventListener("click", () => {
      input.value = example;
      input.focus();
    });
    pick("#identity-examples").append(button);
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    saveContext(input.value.trim());
    location.assign(proceed);
  });
}

function showImpact() {
  document.title = "相關影響｜" + topic.title;
  fill("#impact-topic", topic.title);
  fill("#impact-reader", readContext() || "一般讀者");
  pick("#impact-back").href = href("story", topic.id);
  pick("#impact-edit").href = href("identity", topic.id);
  pick("#impact-login").href = href("entry", topic.id) + "&return=impact";
  pick("#impact-source").href = href("story", topic.id, "#original");
  pick("#impact-photo").append(photoFigure(topic, "story-photo"));
  appendEvidence(pick("#impact-evidence"), topicEvidence(topic.id), { details: true });
  for (const [title, explanation, example] of impactGuides[topic.id].dimensions) {
    const card = element("section", "");
    card.className = "panel impact-card";
    card.append(element("h2", title), element("p", explanation), element("p", example));
    pick("#impact-dimensions").append(card);
  }
}

function showTopics() {
  const grid = pick("#topic-grid");
  grid.replaceChildren(...topics.map(article => {
    const card = element("article", "");
    card.className = "topic-card";
    const link = element("a", "");
    const headline = element("h2", article.title);
    link.href = href("story", article.id);
    link.append(element("small", article.category + " · " + article.date), headline, element("span", "閱讀理解包 →"));
    card.append(photoFigure(article, "", href("story", article.id)), link);
    return card;
  }));
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    }, { threshold: .12 });
    for (const card of grid.children) {
      card.classList.add("reveal");
      observer.observe(card);
    }
  }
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

function bindClaudeImpact() {
  const panel = pick("#impact-claude");
  if (!panel) return () => {};
  const result = pick("#impact-claude-result");
  const signIn = pick("#impact-sign-in");
  const context = readContext();
  let activeUid = null;
  const endpoint = "https://news-radar-claude.1234567890minnie.workers.dev/impact";
  function showAnalysis(data) {
    if (Array.isArray(data.dimensions)) {
      result.replaceChildren(...data.dimensions.map(({ title, text }) => {
        const block = element("section", "");
        block.append(element("h3", title), element("p", text));
        return block;
      }));
    } else result.textContent = "Claude 分析 · " + data.summary;
  }

  return async user => {
    const uid = user?.uid || null;
    if (activeUid === uid) return;
    activeUid = uid;
    panel.hidden = !user;
    signIn.hidden = Boolean(user);
    result.textContent = "";
    if (!user) return;

    const cacheKey = "news-radar-analysis:" + JSON.stringify([uid, topic.id, context]);
    let cached;
    try { cached = JSON.parse(sessionStorage.getItem(cacheKey)); } catch {}
    if (cached?.data) {
      showAnalysis(cached.data);
      return;
    }
    if (cached?.started > Date.now() - 30000) {
      result.textContent = "上一筆分析剛送出。若你在分析中離開頁面，請等約 30 秒後重新整理。";
      return;
    }

    try { sessionStorage.setItem(cacheKey, JSON.stringify({ started: Date.now() })); } catch {}
    result.textContent = "正在分析閱讀情境…";
    let stage = "sign-in";
    try {
      const token = await user.getIdToken();
      stage = "connection";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ topicId: topic.id, role: "一般讀者", context, format: "dimensions" }),
        signal: AbortSignal.timeout(22000)
      });
      stage = "response";
      const data = await response.json();
      if (!response.ok || (!Array.isArray(data.dimensions) && typeof data.summary !== "string")) {
        throw Object.assign(new Error("Claude analysis unavailable"), { code: data.code, status: response.status });
      }
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ data })); } catch {}
      if (activeUid === uid) showAnalysis(data);
    } catch (error) {
      console.warn("Claude analysis unavailable", stage, error.name, error.status || "", error.code || "");
      try { sessionStorage.removeItem(cacheKey); } catch {}
      if (activeUid !== uid) return;
      if (error.code === "resource-exhausted") result.textContent = "今天的 Claude 分析已達上限。可先看上方的專題整理，或在台灣時間午夜後再試。";
      else if (stage === "sign-in" || error.code === "unauthenticated") result.textContent = "登入驗證失敗，請重新登入後再試。";
      else if (stage === "connection") result.textContent = "瀏覽器目前連不到 Claude 分析服務，請稍後再試。";
      else result.textContent = "Claude 目前無法產生分析，可以先看上方的情境提示。";
    }
  };
}

function showStory() {
  document.title = topic.title + "｜新聞雷達";
  pick("#edit-identity").href = href("identity", topic.id);
  fill("#story-title", topic.title);
  fill("#story-category", topic.category + " · 理解包");
  pick("#impact").href = href("identity", topic.id);
  pick("#story-follow-detail").href = href("follow", topic.id);
  pick("#story-qa").href = href("qa", topic.id);
  pick("#story-photo").append(photoFigure(topic, "story-photo"));
  bindFollow(topic, member);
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
  fill("#myth-title", topic.myth);
  fill("#myth-copy", topic.correction);
  if (location.hash === "#myths") pick("#myth").open = true;
  discussion = startDiscussion(topic, member, (id) => {
    location.assign(href("entry", topic.id) + "&return=question&watch=" + encodeURIComponent(id));
  });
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
({ identity: showIdentity, "impact-page": showImpact, topics: showTopics, story: showStory, editor: showEditor }[page])?.();
if (page === "member" || page === "follow") memberView = openMember(topics, topic, page, member, publicComments);
if (page === "qa") {
  memberView = () => showPublicQa(topic, publicComments);
  memberView();
}
if (location.hash && (page === "story" || page === "impact-page")) {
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
    const updateClaudeImpact = bindClaudeImpact();
    const db = firestore.getFirestore(firebase);
    if (google) {
      google.disabled = false;
      google.addEventListener("click", async () => {
        google.disabled = true;
        try {
          if (!session.currentUser) await auth.signInWithPopup(session, new auth.GoogleAuthProvider());
          setEntry("google");
          const destination = params.get("return");
          const watch = params.get("watch");
          if (destination === "question" && /^[A-Za-z0-9_-]{1,80}$/.test(watch || "")) {
            try { sessionStorage.setItem("news-radar-pending-question", topic.id + "/" + watch); } catch {}
            location.assign(href("story", topic.id, "#comment-" + watch));
          } else if (destination === "member") location.assign(href("member"));
          else if (destination === "impact") location.assign(href("impact-page", topic.id));
          else location.assign(href("topics"));
        } catch {
          fill("#login-feedback", "登入未完成，請再試一次，或使用讀者端。");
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
    if (memberView) for (const article of (page === "member" ? topics : [topic])) {
      firestoreDiscussion(firestore, db, article.id, null).subscribe(comments => {
        publicComments.set(article.id, comments);
        memberView();
      }, () => {});
    }
    auth.onAuthStateChanged(session, user => {
      const reader = user && !isGuest() ? user.uid : null;
      member.account(reader);
      if (page === "member") {
        pick("#member-login").hidden = Boolean(reader);
        pick("#member-content").hidden = !reader;
      }
      updateClaudeImpact(reader ? user : null);
      logout.hidden = !user;
      fill("#account-status", user ? "Google 帳戶已登入" : "");
      if (google && user) google.textContent = "使用已登入的 Google 帳戶 →";
      discussion?.connect(firestoreDiscussion(firestore, db, topic.id, reader));
    });
  } catch {
    if (google) fill("#login-feedback", "Google 登入暫時無法使用，仍可使用訪客入口。");
  }
}

if (firebaseConfig) connect();
