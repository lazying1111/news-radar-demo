import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { topics } from "../topics.js";
import { verifiedAnswer } from "../question-answer.js";
import { demoRows, editorCounts, randomSource, simulateRow, visibleRows } from "../editor-simulation.js";
import worker from "../worker/index.js";

const trials = 10_000;
const random = randomSource(20261209);
const status = row => row.demoStatus;
const coverage = row => row.demoCoverage;
const category = row => row.kind;
const pick = items => items[Math.floor(random() * items.length)];
const subjects = [
  { id: "drivers", question: "彰化的客運也缺司機嗎？", pattern: /2025-10-17/, coverage: "partial" },
  { id: "marine-debris", question: "2025年有幾隻海龜擱淺？", pattern: /330/, coverage: "answered" },
  { id: "food-waste", question: "2025年全台回收多少廚餘？", pattern: /75.4/, coverage: "answered" }
];
const start = performance.now();
const groups = { editor: 0, verifiedQuestion: 0, invalidQuestion: 0, fallback: 0 };
let passed = 0;
const failures = [];
let providerCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  providerCalls += 1;
  throw new Error("Monte Carlo must not use the network");
};

const env = {
  ANTHROPIC_API_KEY: "test",
  QUOTA: { prepare: () => ({ bind: () => ({ run: async () => ({ meta: { changes: 0 } }) }) }) }
};
const request = question => new Request("https://local.test/question", {
  method: "POST",
  headers: { origin: "https://lazying1111.github.io", "CF-Connecting-IP": "192.0.2.1" },
  body: JSON.stringify(question)
});

for (let i = 0; i < trials; i += 1) {
  const group = pick(Object.keys(groups));
  groups[group] += 1;
  const subject = pick(subjects);
  const topic = topics.find(item => item.id === subject.id);
  try {
    if (group === "editor") {
      const rows = [...demoRows(topic.id), simulateRow(topic.id, 72 + i, random)];
      const filter = pick(["all", "partial", "not-found", "new", "assigned", "published", "archived", "covered", "gap"]);
      const search = pick(["", "讀者", "查核", "找不到的字"]);
      const selected = visibleRows(rows, filter, search, status, category, coverage);
      const totals = editorCounts(rows, status, coverage);
      assert.equal(totals.new + totals.assigned + totals.published + totals.archived, rows.length);
      assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
      const expected = rows.filter(row => row.text.includes(search) && (filter === "all" || row.demoCoverage === filter || row.demoStatus === filter || row.kind === filter));
      assert.deepEqual(selected.map(row => row.id).sort(), expected.map(row => row.id).sort());
      for (let j = 1; j < selected.length; j += 1) {
        const previous = selected[j - 1], current = selected[j];
        assert.ok(current.demoStatus !== "new" || previous.demoStatus === "new");
        if ((previous.demoStatus === "new") === (current.demoStatus === "new")) assert.ok(previous.signals >= current.signals);
      }
    } else if (group === "verifiedQuestion") {
      const question = pick([subject.question, subject.question.replace("？", ""), " " + subject.question + " "]);
      const expected = verifiedAnswer(topic, question);
      assert.ok(expected.verified);
      assert.match(expected.answer, subject.pattern);
      assert.equal(expected.coverage, subject.coverage);
      const result = await worker.fetch(request({ topicId: topic.id, question }), env);
      assert.equal(result.status, 200);
      assert.deepEqual((await result.json()).references, expected.references);
    } else if (group === "invalidQuestion") {
      const question = pick(["", " ", null, "x".repeat(251)]);
      assert.equal((await worker.fetch(request({ topicId: topic.id, question }), env)).status, 400);
    } else {
      const question = pick(["這件事和我的經驗一樣嗎？", "有哪些領域可以再追蹤？", "可以提供指定門市的即時庫存嗎？"]);
      assert.equal(verifiedAnswer(topic, question), null);
      assert.equal((await worker.fetch(request({ topicId: topic.id, question }), env)).status, 429);
    }
    passed += 1;
  } catch (error) {
    if (failures.length < 5) failures.push({ trial: i, group, message: error.message });
  }
}
globalThis.fetch = originalFetch;
console.log(JSON.stringify({ trials, passed, groups, providerCalls, failures, elapsedMs: Math.round(performance.now() - start), seed: 20261209, node: process.version }, null, 2));
if (passed !== trials || providerCalls !== 0) process.exitCode = 1;
