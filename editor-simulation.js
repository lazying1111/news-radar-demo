const prompts = {
  drivers: ["彰化的客運也缺司機嗎？", "如何分辨脫班與減班？", "哪些路線缺少備援駕駛？", "偏鄉學生有什麼替代路線？", "招募後班次恢復了嗎？", "縣府缺員統計在哪裡查？"],
  "marine-debris": ["2025 年有幾隻海龜擱淺？", "廢棄漁網纏繞占多少？", "能查到漁網的來源嗎？", "風季是否影響通報？", "淨灘與源頭減量有何差異？", "擱淺數等於死亡數嗎？"],
  "food-waste": ["全家幾點打折？", "2025 年全台回收多少廚餘？", "店與店的報廢量能比較嗎？", "怎麼知道折扣真的減廢？", "折扣時間是否依品項而異？", "備貨與折扣各處理什麼問題？"]
};
const angles = ["讀者提問", "追問統計口徑", "索取原始來源", "追問區域差異", "補充查核", "比較前後變化", "確認資料期間", "區分因果", "核對個案", "比較執行方式", "追問未回答處", "要求具體例子"];
const steps = ["assigned", "assigned", "assigned", "assigned", "assigned", "published", "archived"];
const outcomes = ["answered", "partial", "not-found", "unreviewed"];
const actions = ["已找到來源，仍需核對原文。", "補查時間、地區與統計定義。", "找主管機關或原始報導交叉核對。", "排入待查核，補上原始資料。"];

export function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function simulateRow(topicId, index, random) {
  const questions = prompts[topicId];
  const coverage = outcomes[Math.floor(random() * outcomes.length)];
  const status = steps[Math.floor(random() * steps.length)];
  return {
    id: "simulation-" + topicId + "-" + index,
    text: angles[Math.floor(index / questions.length) % angles.length] + "｜" + questions[index % questions.length],
    demoStatus: status,
    demoCoverage: coverage,
    kind: { answered: "covered", partial: "gap", "not-found": "gap", unreviewed: "review" }[coverage],
    signals: 1 + Math.floor(random() * 35),
    source: "模擬資料",
    context: actions[outcomes.indexOf(coverage)],
    sample: true
  };
}

export function demoRows(topicId) {
  const random = randomSource(20261209 + topicId.length);
  return Array.from({ length: 72 }, (_, index) => simulateRow(topicId, index, random));
}

export function editorCounts(rows, status, coverage) {
  const count = { all: rows.length, new: 0, assigned: 0, published: 0, archived: 0, partial: 0, "not-found": 0 };
  for (const row of rows) {
    count[status(row)] += 1;
    const result = coverage(row);
    if (result === "partial" || result === "not-found") count[result] += 1;
  }
  return count;
}

export function visibleRows(rows, filter, search, status, category, coverage) {
  return rows.filter(row =>
    (filter === "all" || [status(row), row.kind, category(row), coverage(row)].includes(filter)) &&
    row.text.includes(search)
  ).sort((first, second) => Number(status(second) === "assigned") - Number(status(first) === "assigned") ||
    second.signals - first.signals);
}
