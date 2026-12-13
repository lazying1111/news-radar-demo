import { appendEvidence, topicEvidence } from "./evidence.js?v=evidence-1";
import { answerFromReports, coverageLabels, questionExamples, readReportAnswers, verifiedAnswer } from "./question-answer.js?v=evidence-1";
import { readEditorialState } from "./editor.js?v=editor-samples-1";

const rootKey = "news-radar-discussion-v1";

function node(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

export function startDiscussion(topic, member, loginToWatch) {
  const list = document.querySelector("#discussion");
  const form = document.querySelector("#comment-form");
  const input = form.querySelector("textarea");
  const submit = form.querySelector('button[type="submit"]');
  const status = document.querySelector("#comment-status");
  const replyTo = document.querySelector("#reply-target");
  const key = rootKey + ":" + topic.id;
  const seed = { id: "sample", text: topic.example, parentId: "", likeCount: 0, sample: true };
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(key) || "{}");
  } catch {
    stored = {};
  }
  let entries = Array.isArray(stored.entries) ? stored.entries : [];
  let likes = new Set(Array.isArray(stored.likes) ? stored.likes : []);
  const answerKey = key + ":answers";
  let answers = readReportAnswers(key);
  const examples = questionExamples(topic);
  const answerFor = entry => {
    const saved = answers[entry.id];
    return (!entry.parentId && verifiedAnswer(topic, entry.text)) || saved ||
      (entry.sample ? examples.find(item => item.question === entry.text) : null);
  };
  const examplesBox = document.querySelector("#question-examples");
  for (const example of examples) {
    const button = node("button", example.question, "quiet");
    button.type = "button";
    button.addEventListener("click", () => {
      choose(null);
      input.value = example.question;
      input.focus();
    });
    examplesBox.append(button);
  }
  const pendingAnswers = new Set();
  let remote = [];
  let chosen = null;
  let linkedCommentShown = false;
  let cloud = null;
  let stop = () => {};

  function persist(nextEntries, nextLikes) {
    localStorage.setItem(key, JSON.stringify({ entries: nextEntries, likes: Array.from(nextLikes) }));
    entries = nextEntries;
    likes = nextLikes;
  }

  function choose(entry) {
    chosen = entry;
    replyTo.hidden = !entry;
    replyTo.querySelector("span").textContent = entry ? "回覆：" + entry.text.slice(0, 46) : "";
    input.placeholder = entry ? "寫下你的回覆" : "寫下你的留言";
    if (entry) input.focus();
  }

  replyTo.querySelector("button").addEventListener("click", () => choose(null));

  function card(entry, thread) {
    const article = node("article", "", entry.parentId ? "comment reply" : "comment");
    article.id = "comment-" + entry.id;
    const localEntry = entry.sample || entry.local;
    const active = localEntry ? likes.has(entry.id) : Boolean(entry.liked);
    const name = entry.sample ? "示範提問" : localEntry ? "讀者 · 此瀏覽器" : "讀者";
    const answer = answerFor(entry);
    const like = node("button", (active ? "♥" : "♡") + " " + (entry.likeCount || 0), "quiet");
    const reply = node("button", "回覆", "quiet");
    like.type = reply.type = "button";
    like.setAttribute("aria-label", active ? "取消讚" : "按讚");
    like.setAttribute("aria-pressed", String(active));
    like.addEventListener("click", async () => {
      like.disabled = true;
      try {
        if (!localEntry && !cloud) throw new Error("login");
        if (localEntry) {
          const next = new Set(likes);
          if (next.has(entry.id)) next.delete(entry.id);
          else next.add(entry.id);
          const updated = entries.map(comment => comment.id === entry.id
            ? { ...comment, likeCount: comment.likeCount + (active ? -1 : 1) }
            : comment);
          persist(updated, next);
          render();
        } else await cloud.toggle(entry.id);
      } catch {
        status.textContent = cloud || localEntry ? "目前無法更新按讚，請稍後再試。" : "請先從首頁登入 Google，即可對公開留言按讚。";
      } finally {
        like.disabled = false;
      }
    });
    reply.addEventListener("click", () => choose({ ...thread, text: entry.text }));
    const actions = node("div", "", "comment-actions");
    const watching = Object.hasOwn(member.read().questions, topic.id + "/" + entry.id);
    const watch = node("button", watching ? "取消追蹤問題" : "追蹤問題", "quiet");
    watch.type = "button";
    watch.setAttribute("aria-pressed", String(watching));
    watch.addEventListener("click", () => {
      if (!member.signedIn()) return loginToWatch(entry.id);
      if (watching) member.unwatch(topic, entry.id);
      else member.watch(topic, { ...entry, coverage: answer?.coverage });
      status.textContent = watching ? "已取消追蹤。" : "已加入會員專區。";
    });
    actions.append(like, reply, watch);
    article.append(node("b", name, "comment-name"), node("p", entry.text), actions);
    const note = localEntry ? readEditorialState(topic.id)[entry.id] : null;
    if (note?.status === "published") {
      const preview = node("aside", "", "ai-reply");
      const citation = node("a", "核對來源 ↗");
      citation.href = note.source;
      citation.target = "_blank";
      citation.rel = "noopener noreferrer";
      preview.append(node("b", "編輯回覆 · 示範"), node("p", note.text), citation);
      article.append(preview);
    }
    if (answer) {
      const panel = node("aside", "", "ai-reply");
      const label = answer.verified ? "官方資料查證" : answer.example ? "報導對照 · 示範" : "AI 報導對照 · Claude";
      panel.append(node("b", label + "｜" + coverageLabels[answer.coverage]), node("p", answer.answer));
      const citations = (answer.sources || [answer.source]).map(number => topic.sources[number - 1])
        .filter(Boolean).map(([title, url]) => ({ title, url }));
      appendEvidence(panel, answer.references || citations);
      if (!answer.verified && !answer.example) appendEvidence(panel, topicEvidence(topic.id).filter(item => !answer.references?.some(reference => reference.url === item.url)), { details: true });
      article.append(panel);
    } else if (pendingAnswers.has(entry.id)) {
      const loading = node("p", "正在比對既有報導…", "muted");
      loading.setAttribute("role", "status");
      article.append(loading);
    }
    if (!answer && entry.aiReply) {
      const ai = node("aside", "", "ai-reply");
      ai.append(node("b", "AI 回覆 · Claude"), node("p", entry.aiReply));
      appendEvidence(ai, topicEvidence(topic.id), { details: true });
      article.append(ai);
    }
    return article;
  }

  function render() {
    const all = [{ ...seed, likeCount: Number(likes.has(seed.id)) }, ...entries, ...remote];
    const ids = new Set(all.map(entry => entry.id));
    const roots = all.filter(entry => !entry.parentId || !ids.has(entry.parentId));
    const children = new Map();
    for (const entry of all) {
      if (!entry.parentId) continue;
      if (!children.has(entry.parentId)) children.set(entry.parentId, []);
      children.get(entry.parentId).push(entry);
    }
    const groups = roots.map(entry => {
      const group = node("div", "", "thread");
      group.append(card(entry, entry));
      for (const reply of children.get(entry.id) || []) group.append(card(reply, entry));
      return group;
    });
    list.replaceChildren(...groups);
    const target = location.hash.startsWith("#comment-") && document.getElementById(location.hash.slice(1));
    if (target && !linkedCommentShown) {
      target.scrollIntoView({ block: "center" });
      linkedCommentShown = true;
    }
    document.querySelector("#comment-mode").textContent = cloud
      ? "新留言會公開顯示。可查證的問題會先顯示官方資料，其他含問號的主留言會由 Claude 比對報導，請勿填寫個人資料。"
      : "讀者留言儲存在此瀏覽器。含問號的主留言會交給 Claude 比對報導，請勿填寫個人資料。追蹤問題時需登入。";
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const parent = chosen;
    submit.disabled = true;
    try {
      const payload = { text, parentId: parent?.id || "", likeCount: 0 };
      const example = !parent && examples.find(item => item.question === text);
      const directAnswer = !parent && (verifiedAnswer(topic, text) || example);
      let saved;
      if (cloud && !directAnswer && !parent?.local && !parent?.sample) {
        saved = { ...payload, id: (await cloud.post(payload)).id };
        if (!remote.some(entry => entry.id === saved.id)) remote = [saved, ...remote];
      } else {
        saved = { ...payload, id: crypto.randomUUID(), local: true };
        persist([...entries, saved], likes);
      }
      input.value = "";
      choose(null);
      status.textContent = parent ? "已送出回覆。" : "已送出留言。";
      if (directAnswer) {
        saveAnswer(saved, directAnswer);
        render();
      } else if (!parent && /[？?]/.test(text)) void addAnswer(saved);
      else render();
    } catch {
      status.textContent = "目前無法發布，請稍後再試。";
    } finally {
      submit.disabled = false;
    }
  });

  function saveAnswer(entry, answer) {
    answers = { ...readReportAnswers(key), ...answers, [entry.id]: answer };
    try { localStorage.setItem(answerKey, JSON.stringify(answers)); } catch {}
    member.updateQuestionCoverage(topic, entry.id, answer.coverage);
  }

  async function addAnswer(entry) {
    pendingAnswers.add(entry.id);
    render();
    try {
      saveAnswer(entry, await answerFromReports(topic, entry.text));
    } catch (error) {
      status.textContent = error.code === "resource-exhausted"
        ? "今天的 AI 提問已達上限，仍可追蹤這則問題。"
        : "AI 暫時無法比對這則問題，仍可追蹤。";
    } finally {
      pendingAnswers.delete(entry.id);
      render();
    }
  }

  function restoreWatch() {
    if (!member.signedIn()) return;
    let pending;
    try { pending = sessionStorage.getItem("news-radar-pending-question"); } catch {}
    const entry = [seed, ...entries, ...remote].find(item => pending === topic.id + "/" + item.id);
    if (!entry) return;
    try { sessionStorage.removeItem("news-radar-pending-question"); } catch {}
    const answer = answerFor(entry);
    member.watch(topic, { ...entry, coverage: answer?.coverage });
    status.textContent = "已加入會員專區。";
  }

  member.subscribe(() => { render(); restoreWatch(); });
  render();
  return {
    connect(reader) {
      stop();
      cloud = reader.writer;
      stop = reader.subscribe(records => {
        remote = records;
        render();
        restoreWatch();
      }, () => {
        status.textContent = "公開留言目前無法載入。";
      });
      render();
    }
  };
}

export function firestoreDiscussion(firestore, db, topicId, uid) {
  const { collection, doc, query, orderBy, limit, onSnapshot, getDoc, addDoc, runTransaction, serverTimestamp } = firestore;
  const comments = collection(db, "discussions", topicId, "comments");
  const marker = ref => doc(ref, "likes", uid);
  return {
    writer: uid ? {
      post(payload) {
        return addDoc(comments, { ...payload, createdAt: serverTimestamp() });
      },
      toggle(id) {
        const ref = doc(comments, id);
        const like = marker(ref);
        return runTransaction(db, async tx => {
          const existing = await tx.get(ref);
          const vote = await tx.get(like);
          if (!existing.exists()) throw new Error("Missing comment");
          const current = existing.data().likeCount;
          if (vote.exists()) tx.delete(like);
          else tx.set(like, {});
          tx.update(ref, { likeCount: current + (vote.exists() ? -1 : 1) });
        });
      }
    } : null,
    subscribe(update, error) {
      let generation = 0;
      let stopped = false;
      const unbind = onSnapshot(query(comments, orderBy("createdAt", "desc"), limit(80)), async snapshot => {
        const current = ++generation;
        try {
          const records = await Promise.all(snapshot.docs.map(async item => ({
            ...item.data(),
            id: item.id,
            liked: uid ? (await getDoc(marker(item.ref))).exists() : false
          })));
          if (!stopped && current === generation) update(records);
        } catch (cause) {
          if (!stopped && current === generation) error(cause);
        }
      }, error);
      return () => {
        stopped = true;
        unbind();
      };
    }
  };
}
