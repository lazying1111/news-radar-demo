import { demoRows, editorCounts, visibleRows } from "./editor-simulation.js?v=auto-triage-1";
import { readReportAnswers, verifiedAnswer } from "./question-answer.js?v=evidence-1";

const stateKey = topic => "news-radar-editor-v1:" + topic;
const states = { assigned: "待查核", published: "已整理成問答", archived: "已略過" };

const categories = { unclear: "名詞不清", sourcing: "取材疑惑", experience: "不同經驗", missing: "未涵蓋情景", viewpoint: "立場不同", correction: "內容錯誤" };
const coverage = { answered: "已有答案", partial: "部分回答", "not-found": "本次未找到", unreviewed: "待查核" };

function categoryLabel(category) {
  return categories[category] || "待人工判讀";
}

function hasTriage(result) {
  return Object.hasOwn(coverage, result?.coverage) &&
    (result.category === null || result.category === "unclassified" || Object.hasOwn(categories, result.category));
}

function suggestedCategory(text) {
  if (/錯誤|更正|有誤|寫錯/.test(text)) return "correction";
  if (/不同意|反對|不認同/.test(text)) return "viewpoint";
  if (/什麼意思|何謂|有什麼差別|定義/.test(text)) return "unclear";
  if (/來源|出處|依據|怎麼統計|在哪裡能/.test(text)) return "sourcing";
  if (/我遇過|我的經驗|我搭過|我看過/.test(text)) return "experience";
  if (/哪些|哪裡|有沒有|怎麼知道|如果/.test(text)) return "missing";
  return null;
}

const examples = {
  drivers: [
    ["哪些班次在招募新駕駛後恢復？", "gap", 8, "缺少各路線在招募前後的發車與缺班資料。向業者與主管機關比對班表、實際發車數及新進駕駛上線日期。"],
    ["脫班與減班有什麼差別？", "covered", 5, "脫班是排定的班次沒有依計畫發車；減班是先調整班表、減少排定班次。個別路線的異動可查業者公告。"],
    ["彰化的客運也缺司機嗎？能查到彰化縣或在地業者近一年的資料嗎？", "partial", 19, "比對交通部公路局的客運統計、彰化縣公車營運資料及業者招募資訊。分開註明全國趨勢、在地招募訊號與可核對的缺額。", "sourcing"],
    ["我每天搭的末班車會不會減班？要去哪裡查最新班表？", "partial", 16, "請讀者補上路線、方向和搭乘日期。核對主管機關及業者公告，區分平日、假日和臨時停駛。", "missing"],
    ["App 顯示公車快到了，最後卻沒來，這樣算脫班嗎？", "partial", 13, "整理脫班的定義，並查該時段的實際發車紀錄與即時資訊紀錄。單靠 App 畫面無法判定原因。", "unclear"],
    ["報導說缺司機，缺額是用徵才廣告算的，還是業者有回報人數？", "gap", 11, "向主管機關確認缺額的統計口徑、時間範圍和業者覆蓋率，分開呈現徵才職缺與實際缺額。", "sourcing"],
    ["我們這邊班次沒變，但下課後公車客滿，上不了車。有人有一樣的經驗嗎？", "review", 10, "蒐集路線、站點與發生時段，對照上車人數、車輛容量及班距。保留讀者經驗的地點與時間。", "experience"],
    ["文中提到的『脫班』，跟班表少了一班的『減班』怎麼分？", "covered", 9, "脫班指排定班次未依計畫發車。減班指業者先調整班表、減少排定班次。", "unclear"],
    ["如果司機人數回升，為什麼有些路線還是要等很久？", "partial", 8, "除司機人力，也向業者查證路線配置、車輛調度與人力上線時間。", "missing"],
    ["偏鄉路線乘客比較少，可是那班車是長輩去看診唯一的交通工具。", "review", 7, "訪問偏鄉乘客與交通主管機關，補充看診需求、替代運具和可及性。", "viewpoint"],
    ["假日班距好像跟文章舉的例子不同，可以核對一次嗎？", "review", 6, "確認文章引用的日期與班表版本，分別核對平日、假日及特殊日期的時刻。", "correction"],
    ["如果要轉車，哪裡能看跨縣市兩段路線的最新異動？", "gap", 5, "採訪交通主管機關並實查轉乘，整理兩段路線的公告入口、方向與轉乘緩衝。", "missing"]
  ],
  "marine-debris": [
    ["福隆發現的廢棄漁網從哪裡來？", "gap", 6, "報導記錄了海龜遭漁網纏繞，但現有資料沒有鑑別這件漁網的來源。可查清理紀錄及漁具識別資料。"],
    ["淨灘和源頭減量分別做了什麼？", "covered", 4, "淨灘清理已堆積在岸上的垃圾；源頭減量是在垃圾進海之前，減少廢棄或流失。兩者針對不同環節。"],
    ["沙灘上都是漁網，這代表附近港口的漁船是主要來源嗎？", "partial", 17, "區分垃圾種類與產地判定，查閱漁具標記、清理紀錄及漂流調查。只看到漁網無法指認來源。", "sourcing"],
    ["『源頭減量』是撿垃圾，還是讓垃圾一開始就進不了海？", "covered", 14, "源頭減量著眼於避免廢棄物進入海洋。淨灘清理已累積在岸上的垃圾。", "unclear"],
    ["我每次去淨灘都撿到保麗龍碎屑，海廢統計是秤重還是數件數？", "partial", 12, "查原始調查的記錄方式與分類規則，確認碎片是否計件、是否另列重量。", "sourcing"],
    ["我在岸邊看到海龜被線纏住，通報前要記下哪些資訊？", "gap", 11, "請海保主管機關確認正確的通報管道與現場處置指引，再整理可核對的聯絡方式。", "missing"],
    ["下雨後我們附近出海口垃圾會突然變多，可以看看是不是從上游來的嗎？", "review", 9, "記下日期、降雨與位置，比對河川巡查和降雨資料，再追查上游來源。", "experience"],
    ["破掉的漁網能送回港口回收嗎？附近港口的作法都一樣嗎？", "gap", 8, "向各港口管理單位確認回收點、收受對象、材料限制及開放時間。", "missing"],
    ["海灘清了好幾次還是有垃圾回來，為什麼不優先改善回收設施？", "review", 7, "訪問港口管理方、清理團體與漁民，補充各方案涵蓋的來源、成本和成效指標。", "viewpoint"],
    ["文中福隆的海龜案例，是在沙灘上發現還是海上？希望講清楚。", "review", 6, "查原始救援紀錄和通報時間，核對發現地點與後續處置地點。", "correction"],
    ["淨灘成果能拿不同海岸的垃圾總重量直接比較嗎？", "partial", 5, "補查各點調查長度、採樣頻率與日期，並說明重量對材質與含水量的敏感性。", "sourcing"],
    ["我想參加淨灘，報到前要自備哪些裝備？", "gap", 4, "引用活動主辦單位公告，逐場核對裝備、保險及取消條件。", "missing"]
  ],
  "food-waste": [
    ["哪些門市的折扣最能減少報廢？", "gap", 7, "目前未有可直接比較的各店前後資料。請比對進貨、折扣售出和報廢，並納入商圈差異。"],
    ["即期折扣和改善供應鏈有什麼不同？", "covered", 5, "即期折扣處理已送到門市、接近期限的庫存；改善供應鏈從估計需求、調整備貨下手，以減少供過於求。"],
    ["超商鮮食每天幾點開始打折？七點去會不會已經賣完？", "partial", 20, "逐品牌查官方活動頁，列出優惠時段、適用品項與門市限制。庫存另以店內或官方即時資訊確認。", "sourcing"],
    ["『即期折扣』跟店家少進貨，有什麼差別？", "covered", 15, "即期折扣處理已到店且接近期限的商品。調整備貨是按需求減少原本可能賣不掉的庫存。", "unclear"],
    ["我家附近晚上很少看到貼折扣標籤，店員說那時便當早賣完了。", "review", 12, "請讀者提供商圈和時段，詢問門市是否因售罄、品項限制或活動條件而沒有折扣商品。", "experience"],
    ["說有減少報廢，是用重量算，還是算少丟掉幾個便當？", "partial", 11, "核對品牌或主管機關使用的指標，註明期間、計量單位與分母，避免混用重量和件數。", "sourcing"],
    ["網友說每個品項都會打折，但我看到有飯糰沒貼，可以查一下嗎？", "review", 10, "核對品牌活動條款，確認品項、標示及門市限制，再比對讀者看到的商品。", "correction"],
    ["離店前把賣不掉的麵包捐出去，會碰到哪些保存和運送問題？", "gap", 8, "向食物銀行及店家查證供應時間、冷鏈要求與交接流程，援引主管機關指引。", "missing"],
    ["我擔心大家看到打折反而多買，最後在家裡吃不完。這樣有減少浪費嗎？", "partial", 7, "分開查門市端報廢與家庭端丟棄。向研究者確認現有資料是否能衡量折扣後的總變化。", "viewpoint"],
    ["不同商圈的門市，賣剩的食品類型會差很多嗎？", "gap", 6, "爭取多店的品項別銷售與報廢紀錄，並依商圈、星期和供貨量比對。", "missing"],
    ["『報廢』的便當一定會丟掉嗎？捐贈品也會被算進去嗎？", "partial", 5, "先釐清店家的報廢定義，再核對捐贈、退貨、回收與廢棄是否分開記帳。", "unclear"],
    ["我們學校福利社也有賣不完的餐盒，可以用同一套折扣方式嗎？", "gap", 4, "比較學校與超商的販售時段、訂貨方式及保存條件，再請校方說明可行做法。", "missing"]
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
    ...examples[topic.id].map(([text, kind, signals, context, demoCategory], i) => ({
      id: "example-" + i, text, kind: kind === "partial" ? "gap" : kind, signals, context, demoCategory,
      demoCoverage: kind === "partial" ? "partial" : undefined, source: "情境示範", sample: true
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
  const triageKey = "news-radar-triage-v1:" + topic.id;
  let triage = read(triageKey, {});
  let triaging = false;
  let retryAfter = 0;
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
      const cached = triage[item.id];
      if (!item.aiTriage && cached?.text === item.text) item = { ...item, aiTriage: cached.result };
      const stored = answers[item.id];
      const report = (!item.parentId && verifiedAnswer(topic, item.text)) || stored;
      const kind = { answered: "covered", partial: "gap", "not-found": "gap" };
      if (report) return { ...item, report, context: report.answer, kind: kind[report.coverage] || item.kind };
      return { ...item, kind: kind[item.aiTriage?.coverage] || item.kind };
    });
  };
  const status = item => {
    const value = saved[item.id]?.status || item.demoStatus;
    return Object.hasOwn(states, value) ? value : "assigned";
  };
  const aiCategory = item => Object.hasOwn(categories, item.aiTriage?.category) ? item.aiTriage.category : null;
  const aiCoverage = item => Object.hasOwn(coverage, item.aiTriage?.coverage) ? item.aiTriage.coverage : null;
  const category = item => {
    const savedCategory = saved[item.id]?.category;
    if (savedCategory === "" || savedCategory === "unclassified") return null;
    if (Object.hasOwn(categories, savedCategory)) return savedCategory;
    if (hasTriage(item.aiTriage)) return aiCategory(item);
    return item.demoCategory || (item.kind === "covered" && item.sample ? "unclear" : suggestedCategory(item.text));
  };
  const answer = item => saved[item.id]?.coverage || item.report?.coverage || item.demoCoverage || aiCoverage(item) || ({ covered: "answered", gap: "not-found" }[item.kind] || "unreviewed");
  const form = q("editor-form");
  const sourcesFor = item => [...topic.sources, ...(item?.report?.references || []).map(({ title, url }) => [title, url])];

  function refreshDraft() {
    const item = rows().find(entry => entry.id === selected);
    const work = saved[selected] || {};
    if (!item) return;
    q("case-title").textContent = item.text;
    q("case-context").textContent = item.context;
    q("case-state").textContent = states[status(item)];
    q("case-kind").textContent = categoryLabel(category(item));
    q("case-coverage").textContent = coverage[answer(item)];
    q("case-category").value = category(item) ?? "";
    q("case-answer").value = answer(item);
    q("case-private").textContent = item.readOnly
      ? "此處可做編輯整理。預覽回覆只保存在這個瀏覽器的編輯工作台。"
      : "示範回覆保存在這個瀏覽器，從讀者頁回看可對照對應的留言。";
    q("case-disposition").value = status(item);
    q("case-source").replaceChildren(new Option("請選擇已核對來源", ""), ...sourcesFor(item).map(([title, url]) => new Option(title, url)));
    q("case-source").value = work.source || "";
    q("case-note").value = work.text || "";
  }

  function render(updateCase = false) {
    const all = rows();
    const visible = visibleRows(all, q("queue-filter").value, q("queue-search").value.trim(), status, item => category(item) ?? "uncategorized", answer);
    const counts = editorCounts(all, status, answer);
    q("editor-covered").textContent = all.filter(item => answer(item) === "answered").length;
    q("editor-checking").textContent = counts.assigned;
    q("editor-published").textContent = counts.published;
    q("editor-triage-note").hidden = simulationToggle.checked;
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
        node("span", [categoryLabel(category(item)), coverage[answer(item)], states[status(item)]].join(" · "), "queue-label"),
        node("strong", item.text),
        node("small", item.source + (item.report?.verified ? " · 官方資料查證" : item.report?.example ? " · 報導對照示範" : item.report ? " · Claude 回覆" : "") + (aiCategory(item) ? " · Claude 分流" : "") + " · " + item.signals + (item.sample ? " 則示範訊號" : " 則互動訊號"))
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

  function syncCaseLabels() {
    const item = rows().find(entry => entry.id === selected);
    if (!item) return;
    const previousCategory = q("case-kind").textContent;
    const previousCoverage = q("case-coverage").textContent;
    const type = category(item);
    const result = answer(item);
    if (categoryLabel(q("case-category").value) === previousCategory) q("case-category").value = type ?? "";
    if (coverage[q("case-answer").value] === previousCoverage) q("case-answer").value = result;
    q("case-kind").textContent = categoryLabel(type);
    q("case-coverage").textContent = coverage[result];
    q("case-context").textContent = item.context;
  }

  async function autoTriage() {
    if (triaging || simulationToggle.checked || Date.now() < retryAfter) return;
    const batch = rows().filter(item =>
      !item.sample && !hasTriage(item.aiTriage) && item.text.trim() && item.text.length <= 500 &&
      !/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}|(?:\+886|09)[\s-]*\d(?:[\s-]*\d){7,}|https?:\/\//i.test(item.text)
    ).slice(0, 6);
    if (!batch.length) return;

    triaging = true;
    try {
      const response = await fetch("https://news-radar-claude.1234567890minnie.workers.dev/triage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topicId: topic.id, comments: batch.map(item => item.text) }),
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Triage unavailable");
      const { results } = await response.json();
      if (!Array.isArray(results) || results.length !== batch.length ||
          results.some(result => !hasTriage(result))) {
        throw new Error("Invalid triage response");
      }
      triage = { ...read(triageKey, {}), ...triage, ...Object.fromEntries(batch.map((item, index) =>
        [item.id, { text: item.text, result: results[index] }])) };
      try { localStorage.setItem(triageKey, JSON.stringify(triage)); } catch {}
      q("editor-triage-note").textContent = "";
      render();
      syncCaseLabels();
    } catch {
      retryAfter = Date.now() + 60000;
      q("editor-triage-note").textContent = "Claude 暫時無法分流部分留言，先依既有資料列入待查核。";
    } finally {
      triaging = false;
    }
    if (!retryAfter || Date.now() >= retryAfter) void autoTriage();
  }

  window.addEventListener("storage", event => {
    if (![discussionKey, discussionKey + ":answers", triageKey].includes(event.key)) return;
    if (event.key === triageKey) triage = read(triageKey, {});
    render();
    syncCaseLabels();
    void autoTriage();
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
    void autoTriage();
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
  void autoTriage();
  return records => {
    shared = records;
    render();
    syncCaseLabels();
    void autoTriage();
  };
}
