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
