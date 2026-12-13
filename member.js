import { appendEvidence, topicEvidence } from "./evidence.js?v=evidence-1";
import { readEditorialState } from "./editor.js?v=editor-samples-1";

const storagePrefix = "news-radar-members-v1:";
const channels = { instant: "即時", daily: "每日摘要", weekly: "每週摘要" };

export function createMembership() {
  let owner = "browser";
  let state = load();
  const listeners = new Set();

  function load() {
    try {
      const stored = JSON.parse(localStorage.getItem(storagePrefix + owner) || "{}");
      return { followed: {}, questions: {}, frequency: "instant", ...stored };
    } catch {
      return { followed: {}, questions: {}, frequency: "instant" };
    }
  }

  function save() {
    try { localStorage.setItem(storagePrefix + owner, JSON.stringify(state)); }
    catch { /* Keep the current session usable if the browser blocks storage. */ }
    for (const listener of listeners) listener();
  }

  return {
    account(uid) {
      const key = uid || "browser";
      if (key === owner) return;
      owner = key;
      state = load();
      for (const listener of listeners) listener();
    },
    read: () => state,
    signedIn: () => owner !== "browser",
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    follow(topic) {
      state.followed[topic.id] = { seen: topic.dates.length, archived: false };
      save();
    },
    unfollow(id) { delete state.followed[id]; save(); },
    archive(id, archived) {
      if (!state.followed[id]) return;
      state.followed[id].archived = archived;
      save();
    },
    markSeen(topic) {
      if (!state.followed[topic.id]) return;
      state.followed[topic.id].seen = topic.dates.length;
      save();
    },
    watch(topic, comment) {
      const key = topic.id + "/" + comment.id;
      if (!state.questions[key]) state.questions[key] = {
        topicId: topic.id, id: comment.id, text: comment.text, remote: !comment.sample && !comment.local, coverage: comment.coverage || ""
      };
      save();
    },
    updateQuestionCoverage(topic, id, coverage) {
      const record = state.questions[topic.id + "/" + id];
      if (record && record.coverage !== coverage) {
        record.coverage = coverage;
        save();
      }
    },
    unwatch(topic, id) { delete state.questions[topic.id + "/" + id]; save(); },
    frequency(value) { if (Object.hasOwn(channels, value)) { state.frequency = value; save(); } },
    examples(topics) {
      for (const [index, topic] of topics.entries()) {
        if (!state.followed[topic.id]) state.followed[topic.id] = {
          seen: topic.dates.length - Number(index < 2), archived: false
        };
      }
      const topic = topics[0];
      const key = topic.id + "/sample";
      if (!state.questions[key]) state.questions[key] = { topicId: topic.id, id: "sample", text: topic.example, remote: false };
      save();
    }
  };
}

export function watchStatus(question, publicComments) {
  if (question.remote && publicComments.get(question.topicId)?.find(item => item.id === question.id)?.aiReply) return "已回覆";
  const status = readEditorialState(question.topicId)[question.id]?.status;
  if (status === "published") return "已補充";
  if (status === "archived") return "已結案";
  if (question.coverage === "answered") return "已有報導回答";
  if (question.coverage === "partial") return "部分回答 · 待追蹤";
  return "處理中";
}

export function bindFollow(topic, member) {
  const button = document.getElementById("follow-topic");
  if (!button) return;
  const render = () => {
    const followed = Object.hasOwn(member.read().followed, topic.id);
    button.textContent = followed ? "取消追蹤" : "追蹤議題";
    button.setAttribute("aria-pressed", String(followed));
  };
  button.addEventListener("click", () => {
    if (member.read().followed[topic.id]) member.unfollow(topic.id);
    else member.follow(topic);
  });
  member.subscribe(render);
  render();
}

const E = (tag, text, className) => {
  const element = document.createElement(tag);
  element.textContent = text || "";
  if (className) element.className = className;
  return element;
};
const q = id => document.getElementById(id);
const address = (page, topic, anchor = "") => "?page=" + page + (topic ? "&topic=" + encodeURIComponent(topic) : "") + anchor;
function link(text, href, className) {
  const anchor = E("a", text, className);
  anchor.href = href;
  return anchor;
}
function control(text, action) {
  const button = E("button", text, "quiet");
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function questionRow(question, publicComments) {
  const item = E("li", "");
  item.append(link(question.text, address("story", question.topicId, "#comment-" + question.id)), E("span", watchStatus(question, publicComments), "status-pill"));
  return item;
}

export function openMember(topics, topic, page, member, publicComments) {
  const questions = () => Object.values(member.read().questions);

  function renderDashboard() {
    const state = member.read();
    const followed = topics.filter(article => state.followed[article.id]);
    const countNew = article => Math.max(0, article.dates.length - state.followed[article.id].seen);
    const hasReply = article => questions().some(item => item.topicId === article.id && ["已回覆", "已補充"].includes(watchStatus(item, publicComments)));
    const active = followed.filter(article => !state.followed[article.id].archived)
      .sort((a,b) => countNew(b) - countNew(a) || Number(hasReply(b)) - Number(hasReply(a)));
    q("member-summary").textContent = "你追蹤的 " + followed.length + " 個議題中，" + active.filter(x => countNew(x) > 0).length + " 個有新進展。";
    const items = articles => articles.map(article => {
      const card = E("article", "", "member-card");
      const info = E("div", "");
      info.append(link(article.title, address("follow", article.id)), E("p", "最後更新 " + article.date, "muted"));
      const watched = questions().filter(item => item.topicId === article.id);
      if (watched.length) info.append(E("p", "我的問題 · " + Array.from(new Set(watched.map(item => watchStatus(item, publicComments)))).join("、"), "muted"));
      card.append(info);
      if (countNew(article)) card.append(E("span", countNew(article) + " 則新進展", "status-pill new-dot"));
      const archived = state.followed[article.id].archived;
      card.append(control(archived ? "移回追蹤中" : "收合議題", () => member.archive(article.id, !archived)));
      return card;
    });
    q("follow-list").replaceChildren(...(active.length ? items(active) : [E("p", "還沒有追蹤中的議題。可以從下方挑選。")]));
    const archived = followed.filter(article => state.followed[article.id].archived);
    q("archive-topics").hidden = !archived.length;
    q("archived-list").replaceChildren(...items(archived));
    const tracked = questions();
    q("member-questions").replaceChildren(...(tracked.length ? tracked.map(item => questionRow(item, publicComments)) : [E("li", "你追蹤的問題會列在這裡。")]));
    const popularity = article => (publicComments.get(article.id)?.length || 0) + tracked.filter(item => item.topicId === article.id).length;
    const offered = [...topics].sort((a,b) => popularity(b) - popularity(a));
    q("member-popular").replaceChildren(...offered.map(article => {
      const row = E("li", "");
      row.append(link(article.title, address("story", article.id)));
      if (!state.followed[article.id]) row.append(control("追蹤", () => member.follow(article)));
      return row;
    }));
    q("member-frequency").value = state.frequency;
    const answered = tracked.filter(item => ["已回覆", "已補充"].includes(watchStatus(item, publicComments)));
    q("member-inbox").replaceChildren(...(answered.length
      ? answered.map(item => questionRow(item, publicComments))
      : [E("li", "有回覆的追蹤問題會顯示在這裡。")]));
  }

  function renderFollow() {
    const state = member.read();
    const tracked = state.followed[topic.id];
    q("follow-title").textContent = topic.title;
    q("follow-situation").textContent = topic.copy.split("\n")[0];
    q("follow-source").href = topic.sources[0][1];
    q("follow-date").textContent = "資料更新 " + topic.date;
    const progress = tracked ? topic.dates.slice(tracked.seen) : [];
    const timeline = entries => entries.map(([date, text]) => {
      const row = E("li", "");
      const index = topic.dates.findIndex(entry => entry[0] === date);
      row.append(E("strong", date), " · " + text, " ", link("報導 ↗", topic.sources[Math.min(index, topic.sources.length - 1)][1]));
      return row;
    });
    q("follow-new").replaceChildren(...(progress.length ? timeline(progress) : [E("li", "目前沒有未讀進展。")]));
    q("follow-read").hidden = !progress.length;
    q("follow-timeline").replaceChildren(...timeline(topic.dates));
    const questionsForTopic = questions().filter(item => item.topicId === topic.id);
    q("follow-questions").replaceChildren(...(questionsForTopic.length ? questionsForTopic.map(item => questionRow(item, publicComments)) : [E("li", "尚未追蹤此議題的問題。")]));
    q("follow-discussion").href = address("story", topic.id, "#questions");
    q("follow-qa").href = address("qa", topic.id);
    const counts = Object.values(readEditorialState(topic.id));
    q("follow-editor-status").textContent = "這個瀏覽器的示範編輯紀錄有 " + counts.filter(x => x.status === "assigned").length + " 則待查核、" + counts.filter(x => x.status === "published").length + " 則已整理成問答。";
    q("follow-related").replaceChildren(...topic.sources.map(([title, href]) => {
      const row = E("li", "");
      row.append(link(title, href));
      return row;
    }));
  }

  if (page === "member") {
    q("member-frequency").addEventListener("change", event => member.frequency(event.target.value));
    q("member-demo").addEventListener("click", () => member.examples(topics));
    member.subscribe(renderDashboard);
    renderDashboard();
    return renderDashboard;
  }
  q("follow-read").addEventListener("click", () => member.markSeen(topic));
  bindFollow(topic, member);
  member.subscribe(renderFollow);
  renderFollow();
  return renderFollow;
}

export function showPublicQa(topic, publicComments) {
  q("qa-topic").textContent = topic.title;
  q("qa-story").href = address("story", topic.id, "#questions");
  const entries = [{ text: topic.myth, reply: topic.correction, source: topic.sources[0][1], label: "專題問答" },
    ...(publicComments.get(topic.id) || []).filter(item => item.aiReply).map(item => ({
      text: item.text, reply: item.aiReply, source: topic.sources[0][1], label: "AI 整理"
    }))];
  q("qa-list").replaceChildren(...entries.map(item => {
    const card = E("article", "", "panel");
    card.append(E("p", item.label, "eyebrow"), E("h2", item.text), E("p", item.reply), link("相關原始報導 ↗", item.source));
    if (item.label === "AI 整理") appendEvidence(card, topicEvidence(topic.id), { details: true });
    return card;
  }));
}
