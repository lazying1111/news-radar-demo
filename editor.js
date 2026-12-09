import { demoRows, editorCounts, visibleRows } from "./editor-simulation.js?v=1";
import { readReportAnswers, verifiedAnswer } from "./question-answer.js?v=evidence-1";

const stateKey = topic => "news-radar-editor-v1:" + topic;
const states = { new: "待分流", assigned: "待查核", published: "已整理成問答", archived: "已略過" };

const categories = { unclear: "名詞不清", sourcing: "取材疑問", experience: "不同經驗", missing: "未涵蓋情境", viewpoint: "立場不同", correction: "內容錯誤", unclassified: "待判讀" };
const coverage = { answered: "已有答案", partial: "部分回答", "not-found": "本次未找到", unreviewed: "待查核" };

function suggestedCategory(text) {
  if (/錯誤|更正|有誤|寫錯/.test(text)) return "correction";
  if (/不同意|反對|不認同/.test(text)) return "viewpoint";
  if (/什麼意思|何謂|有什麼差別|定義/.test(text)) return "unclear";
  if (/來源|出處|依據|怎麼統計|在哪裡能/.test(text)) return "sourcing";
  if (/我遇過|我的經驗|我搭過|我看過/.test(text)) return "experience";
  if (/哪些|哪裡|有沒有|怎麼知道|如果/.test(text)) return "missing";
  return "unclassified";
}

const examples = {
  drivers: [
    ["哪些班次在招募新駕駛後恢復？", "gap", 8, "缺少各路線在招募前後的發車與缺班資料。向業者與主管機關比對班表、實際發車數及新進駕駛上線日期。"],
    ["脫班與減班有什麼差別？", "covered", 5, "脫班是排定的班次沒有依計畫發車；減班是先調整班表、減少排定班次。個別路線的異動可查業者公告。"]
  ],
  "marine-debris": [
    ["福隆發現的廢棄漁網從哪裡來？", "gap", 6, "報導記錄了海龜遭漁網纏繞，但現有資料沒有鑑別這件漁網的來源。可查清理紀錄及漁具識別資料。"],
    ["淨灘和源頭減量分別做了什麼？", "covered", 4, "淨灘清理已堆積在岸上的垃圾；源頭減量是在垃圾進海之前，減少廢棄或流失。兩者針對不同環節。"]
  ],
  "food-waste": [
    ["哪些門市的折扣最能減少報廢？", "gap", 7, "目前未有可直接比較的各店前後資料。請比對進貨、折扣售出和報廢，並納入商圈差異。"],
    ["即期折扣和改善供應鏈有什麼不同？", "covered", 5, "即期折扣處理已送到門市、接近期限的庫存；改善供應鏈從估計需求、調整備貨下手，以減少供過於求。"]
  ]
};

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
  catch { return fallback; }
}

export function readEditorialState(topic) {
  return read(stateKey(topic), {});
}

function node(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function seeded(topic) {
  return [
    ...examples[topic.id].map(([text, kind, signals, context], i) => ({
      id: "example-" + i, text, kind, signals, context, source: "情境示範", sample: true
    })),
    {
      id: "sample", text: topic.example, kind: "review", signals: 2, source: "讀者端示範", sample: true,
      context: "與讀者頁的示範留言相連。可核對原文後，在這個瀏覽器預覽回覆。"
    }
  ];
}

export function openEditor(topics, topic) {
  const q = id => document.getElementById(id);
  const selector = q("editor-topic");
  selector.replaceChildren(...topics.map(article => new Option(article.title, article.id)));
  selector.value = topic.id;
  const simulationToggle = q("editor-simulation");
  simulationToggle.checked = new URLSearchParams(location.search).get("simulation") === "1";
  selector.addEventListener("change", () => {
    const query = new URLSearchParams({ page: "editor", topic: selector.value });
    if (simulationToggle.checked) query.set("simulation", "1");
    location.assign("?" + query);
  });
  q("editor-story").href = "?page=story&topic=" + encodeURIComponent(topic.id) + "#questions";
  q("editor-myth").href = "?page=story&topic=" + encodeURIComponent(topic.id) + "#myths";

  let saved = readEditorialState(topic.id);
  let selected = "";
  let shared = [];
  const sample = seeded(topic);
  const simulation = demoRows(topic.id);
  let limit = 12;
  const discussionKey = "news-radar-discussion-v1:" + topic.id;
  const rows = () => {
    const localData = read(discussionKey, {});
    const local = Array.isArray(localData.entries) ? localData.entries : [];
    const answers = readReportAnswers(discussionKey);
    if (simulationToggle.checked) return simulation;
    return [
      ...sample,
      ...local.map(item => ({ ...item, kind: "review", signals: 1, source: "此瀏覽器留言", context: "請先核對報導是否足以回答。" })),
      ...shared.map(item => ({
        ...item, kind: item.aiReply ? "covered" : "review", signals: (item.likeCount || 0) + 1,
        source: "公開留言", context: item.aiReply || "公開留言已匯入，請核對原文後再決定下一步。", readOnly: true
      }))
    ].map(item => {
      const stored = answers[item.id];
      const report = (!item.parentId && verifiedAnswer(topic, item.text)) || stored;
      return report ? { ...item, report, context: report.answer, kind: { answered: "covered", partial: "gap", "not-found": "gap" }[report.coverage] || item.kind } : item;
    });
  };
  const status = item => saved[item.id]?.status || item.demoStatus || "new";
  const aiCategory = item => Object.hasOwn(categories, item.aiTriage?.category) ? item.aiTriage.category : null;
  const aiCoverage = item => Object.hasOwn(coverage, item.aiTriage?.coverage) ? item.aiTriage.coverage : null;
  const category = item => saved[item.id]?.category || aiCategory(item) || (item.kind === "covered" && item.sample ? "unclear" : suggestedCategory(item.text));
  const answer = item => saved[item.id]?.coverage || item.demoCoverage || item.report?.coverage || aiCoverage(item) || ({ covered: "answered", gap: "not-found" }[item.kind] || "unreviewed");
  const form = q("editor-form");
  const sourcesFor = item => [...topic.sources, ...(item?.report?.references || []).map(({ title, url }) => [title, url])];

  function refreshDraft() {
    const item = rows().find(entry => entry.id === selected);
    const work = saved[selected] || {};
    if (!item) return;
    q("case-title").textContent = item.text;
    q("case-context").textContent = item.context;
    q("case-state").textContent = states[status(item)];
    q("case-kind").textContent = categories[category(item)];
    q("case-coverage").textContent = coverage[answer(item)];
    q("case-category").value = category(item);
    q("case-answer").value = answer(item);
    q("case-private").textContent = item.readOnly
      ? "此處可做編輯整理。預覽回覆只保存在這個瀏覽器的編輯工作台。"
      : "示範回覆保存在這個瀏覽器，從讀者頁回看可對照對應的留言。";
    q("case-disposition").value = work.status || item.demoStatus || "assigned";
    q("case-source").replaceChildren(new Option("請選擇已核對來源", ""), ...sourcesFor(item).map(([title, url]) => new Option(title, url)));
    q("case-source").value = work.source || "";
    q("case-note").value = work.text || "";
  }

  function render(updateCase = false) {
    const all = rows();
    const visible = visibleRows(all, q("queue-filter").value, q("queue-search").value.trim(), status, category, answer);
    const counts = editorCounts(all, status, answer);
    q("editor-pending").textContent = counts.new;
    q("editor-checking").textContent = counts.assigned;
    q("editor-published").textContent = counts.published;
    q("editor-total").textContent = "線索 " + counts.all + " 筆｜部分回答 " + counts.partial +
      " 筆｜未找到 " + counts["not-found"] + " 筆｜已略過 " + counts.archived + " 筆";
    q("editor-list-count").textContent = "顯示 " + Math.min(limit, visible.length) + "／" + visible.length + " 筆";
    q("editor-more").hidden = visible.length <= limit;
    const first = selected;
    if (!all.some(item => item.id === selected)) selected = visible[0]?.id || all[0]?.id || "";

    const queue = visible.slice(0, limit).map(item => {
      const button = node("button", "", "queue-card quiet");
      button.type = "button";
      button.setAttribute("aria-pressed", String(item.id === selected));
      button.append(
        node("span", [categories[category(item)], coverage[answer(item)], states[status(item)]].join(" · "), "queue-label"),
        node("strong", item.text),
        node("small", item.source + (item.report?.verified ? " · 官方資料查證" : item.report?.example ? " · 報導對照示範" : item.report || aiCategory(item) ? " · Claude 建議" : "") + " · " + item.signals + (item.sample ? " 則示範訊號" : " 則互動訊號"))
      );
      button.addEventListener("click", () => {
        selected = item.id;
        q("editor-feedback").textContent = "";
        render(true);
        q("case-title").focus();
      });
      return button;
    });
    q("editor-queue").replaceChildren(...(queue.length ? queue : [node("p", "這個條件沒有線索。")]));
    if (updateCase || first !== selected) refreshDraft();

    const published = all.filter(item => saved[item.id]?.status === "published").map(item => {
      const entry = saved[item.id];
      const row = node("article", "", "editor-answer");
      const source = node("a", "核對來源 ↗");
      source.href = entry.source;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      row.append(node("h3", item.text), node("p", entry.text), source);
      return row;
    });
    q("editor-preview").replaceChildren(...(published.length ? published : [node("p", simulationToggle.checked ? "模擬的已整理筆數用於展示流程統計。在此儲存示範線索後，可預覽編輯回覆。" : "整理完成的問答會出現在這裡。")]));
  }

  window.addEventListener("storage", event => {
    if (event.key !== discussionKey && event.key !== discussionKey + ":answers") return;
    render();
    const item = rows().find(entry => entry.id === selected);
    if (item?.report) {
      q("case-context").textContent = item.context;
      q("case-coverage").textContent = coverage[answer(item)];
    }
  });
  q("queue-filter").addEventListener("change", () => { limit = 12; render(); });
  q("queue-search").addEventListener("input", () => { limit = 12; render(); });
  q("editor-more").addEventListener("click", () => { limit += 12; render(); });
  simulationToggle.addEventListener("change", () => {
    const url = new URL(location.href);
    if (simulationToggle.checked) url.searchParams.set("simulation", "1");
    else url.searchParams.delete("simulation");
    history.replaceState(null, "", url);
    limit = 12;
    selected = "";
    q("queue-filter").value = "all";
    q("queue-search").value = "";
    q("editor-feedback").textContent = "";
    render(true);
  });
  q("case-suggest").addEventListener("click", () => {
    const item = rows().find(entry => entry.id === selected);
    if (item?.report) {
      q("case-note").value = item.report.answer;
      q("case-source").value = item.report.references?.[0]?.url || topic.sources[item.report.source - 1]?.[1] || "";
      q("case-answer").value = answer(item);
    } else if (item?.kind === "covered") {
      q("case-note").value = item.context;
      q("case-source").value = topic.sources[0][1];
    } else {
      q("case-note").value = item?.context || "";
    }
    q("case-note").focus();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const value = q("case-disposition").value;
    const text = q("case-note").value.trim();
    const source = q("case-source").value;
    const feedback = q("editor-feedback");
    if (!text || (value === "published" && !sourcesFor(rows().find(item => item.id === selected)).some(([, url]) => url === source))) {
      feedback.textContent = "請填寫處理紀錄。整理成問答時，也要選一則核對過的來源。";
      return;
    }
    const next = { ...saved, [selected]: { status: value, text, source, category: q("case-category").value, coverage: q("case-answer").value, updatedAt: Date.now() } };
    try {
      localStorage.setItem(stateKey(topic.id), JSON.stringify(next));
      saved = next;
      feedback.textContent = "已儲存 · " + states[value];
      render(true);
    } catch {
      feedback.textContent = "這個瀏覽器目前無法儲存編輯紀錄。";
    }
  });
  render(true);
  return records => {
    shared = records;
    render();
  };
}
