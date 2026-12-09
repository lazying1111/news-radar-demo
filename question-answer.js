import { primaryAnswer } from "./evidence.js?v=evidence-1";

export const coverageLabels = {
  answered: "報導已有回答",
  partial: "報導只回答一部分",
  "not-found": "報導尚未回答"
};

export const reportExample = {
  coverage: "partial",
  answer: "報導指出，駕駛不足可能造成臨時脫班或排定班次減少，但沒有交代你每天搭的那班車是否會減班。要確認，還需要路線、搭乘時段，以及業者最新的班表或公告。",
  source: 2,
  example: true
};

const exampleRows = {
  "drivers": [
    [
      "彰化的客運也缺司機嗎？",
      "partial",
      "報導指出全台公車駕駛人數比十年前少約一成，也說明人力不足可能造成脫班或減班。這些資料還不足以確認彰化目前的缺額或哪些路線受影響。要判斷彰化的情況，可比對縣府或業者近期的駕駛招募、缺額與班次異動公告。",
      1
    ],
    [
      "脫班和減班有什麼差別？",
      "answered",
      "脫班是原本排好的班次沒有發車，例如臨時找不到備援駕駛。減班則是業者調整時刻表，減少原本排定的車次。",
      2
    ]
  ],
  "marine-debris": [
    [
      "海龜被漁網纏住和誤食垃圾，有什麼差別？",
      "answered",
      "漁網纏住海龜可能限制活動，造成傷口或感染。誤食魚鉤、釣線或垃圾則可能傷害消化道。兩種傷害可能同時發生，個案仍要靠檢查或解剖判斷。",
      1
    ],
    [
      "淨灘能避免海龜再被漁網纏住嗎？",
      "partial",
      "淨灘能清除已上岸的垃圾。報導指出海底和海漂垃圾也需要觀察，還要靠漁具回收及源頭減量。要知道風險是否下降，可比較後續垃圾調查與救援紀錄。",
      1
    ],
    [
      "能查出福隆那張漁網是哪艘船留下的嗎？",
      "not-found",
      "報導記錄了福隆革龜遭漁網纏住的事件，沒有辨識漁網來自哪艘船。要追查來源還需要漁具標記或其他調查紀錄。",
      1
    ]
  ],
  "food-waste": [
    [
      "超商即期品打折，就能確定實際少丟了多少嗎？",
      "partial",
      "折扣售出量不能直接換算成減少的報廢量。有些人原本就會買，只是改在折扣時段購買。要估算減廢效果，需要一起比較進貨、原價售出、折扣售出與實際報廢量。",
      1
    ],
    [
      "調整門市備貨和即期打折有什麼差別？",
      "answered",
      "調整備貨是在商品送到門市前，依照需求減少過量配送。即期折扣則處理已經進到門市、快到期的商品。",
      1
    ]
  ]
};

const familyOffer = "全家「友善食光」：指定鮮食到期前 7 小時打 7 折。當日 17:00 到期的商品從 10:00 開始，當日 24:00 到期的商品從 17:00 開始。";
const sevenOffer = "7-ELEVEN「i珍食」：10:00–17:00 為 65 折；19:00–19:59 為 8 折；20:00–隔日 03:00 為 65 折。適用時段依品項與到期時間，例如 10:00 起是當日 17:00 到期的指定鮮食。";
const scheduleQuestion = "超商的即期食品什麼時候開始打折？";

export function verifiedAnswer(topic, question) {
  const official = primaryAnswer(topic.id, question);
  if (official) return official;
  if (topic.id !== "food-waste") return null;
  const text = question.normalize("NFKC").trim();
  if (!/(什[麼么]時[候間]|何時|幾點|時間|時段|多久|幾小時|幾折|多少折)/.test(text) ||
      !/(折扣|打折|優惠|友善食光|i珍食|幾折|多少折)/i.test(text) ||
      !/(超商|便利商店|全家|family\s*mart|友善食光|7\s*[-‐–]?\s*(?:11|eleven)|小七|統一超商|i珍食|門市)/i.test(text) ||
      /萊爾富|OK\s*超商|來來超商|減廢|報廢|差別|為什[麼么]|怎麼知道/.test(text)) return null;

  const family = /全家|family\s*mart|友善食光/i.test(text);
  const seven = /7\s*[-‐–]?\s*(?:11|eleven)|小七|統一超商|i珍食/i.test(text);
  const offers = [];
  if (family || !seven) offers.push([familyOffer, 2]);
  if (seven || !family) offers.push([sevenOffer, 3]);
  const asksAboutStock = /庫存|買得到|哪[間家]|附近|這家|那家|某家|特定門市/.test(text);
  return {
    coverage: asksAboutStock ? "partial" : "answered",
    answer: offers.map(([answer]) => answer).join("\n\n") + "\n\n" +
      (asksAboutStock ? "以上是品牌公告的優惠時段。指定門市當下有沒有貨，需另查門市庫存。" : "優惠限符合活動條件的品項，庫存以門市現場為準。"),
    source: offers[0][1],
    sources: offers.map(([, source]) => source),
    verified: true
  };
}

export function questionExamples(topic) {
  const examples = (exampleRows[topic.id] || []).map(([question, coverage, answer, source]) => ({ question, coverage, answer, source, example: true }));
  if (topic.id === "food-waste") examples.unshift({ question: scheduleQuestion, ...verifiedAnswer(topic, scheduleQuestion) });
  if (topic.id === "marine-debris") {
    const question = "海保署統計，2025 年有幾隻海龜擱淺？";
    examples.unshift({ question, ...verifiedAnswer(topic, question) });
  }
  if (topic.id === "food-waste") {
    const question = "2025 年全台回收多少廚餘？";
    examples.push({ question, ...verifiedAnswer(topic, question) });
  }
  for (const item of examples) Object.assign(item, verifiedAnswer(topic, item.question) || {});
  if (topic.id === "drivers") examples.unshift({ question: topic.example, ...reportExample });
  return examples;
}

export function readReportAnswers(key) {
  try { return JSON.parse(localStorage.getItem(key + ":answers")) || {}; }
  catch { return {}; }
}

export async function answerFromReports(topic, text) {
  const response = await fetch("https://news-radar-claude.1234567890minnie.workers.dev/question", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ topicId: topic.id, question: text.slice(0, 250) }),
    signal: AbortSignal.timeout(20000)
  });
  const data = await response.json();
  if (!response.ok || !Object.hasOwn(coverageLabels, data.coverage) || typeof data.answer !== "string") {
    throw Object.assign(new Error("Report comparison unavailable"), { code: data.code });
  }
  return data;
}
