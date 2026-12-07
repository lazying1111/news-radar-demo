import { firebaseConfig } from "../firebase-config.js";
import { topics } from "../topics.js";

const roles = ["一般讀者", "學生", "上班族", "家長"];
const ages = ["", "青少年", "成年", "退休生活"];
const areas = ["", "都市", "郊區", "鄉鎮"];
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei", dateStyle: "short" });

const siteOrigin = "https://lazying1111.github.io";
const model = "claude-haiku-4-5-20251001";

async function reserveQuota(database, uid) {
  const day = dayFormat.format(new Date());
  const reader = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(uid))),
    byte => byte.toString(16).padStart(2, "0")).join("");
  const result = await database.prepare(
    "INSERT INTO claude_quota (day, reader, used) " +
    "SELECT ?1, ?2, 1 WHERE (SELECT COALESCE(SUM(used), 0) FROM claude_quota WHERE day = ?1) < 30 " +
    "ON CONFLICT (day, reader) DO UPDATE SET used = used + 1 WHERE used < 5"
  ).bind(day, reader).run();
  return result.meta.changes === 1;
}

async function verifyReader(token, projectId) {
  if (projectId !== firebaseConfig.projectId || !/^[-\w.]+$/.test(token) || token.length > 8192) return null;
  try {
    const pieces = token.split(".");
    if (pieces.length !== 3) return null;
    const claims = JSON.parse(atob(pieces[1].replaceAll("-", "+").replaceAll("_", "/")));
    if (claims.aud !== projectId || claims.iss !== "https://securetoken.google.com/" + projectId) return null;
  } catch { return null; }
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(firebaseConfig.apiKey), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: token }),
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) return null;
  const user = (await response.json()).users?.[0];
  return !user?.disabled && typeof user?.localId === "string" && user.localId ? user.localId : null;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin");
    if (origin !== siteOrigin) return new Response(null, { status: 403 });
    const headers = {
      "access-control-allow-origin": siteOrigin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
      "cache-control": "no-store",
      vary: "Origin"
    };
    const reply = (status, value) => Response.json(value, { status, headers });
    if (new URL(request.url).pathname !== "/impact") return reply(404, { code: "not-found" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply(405, { code: "method-not-allowed" });
    if (!env.ANTHROPIC_API_KEY || !env.QUOTA) return reply(503, { code: "not-configured" });

    const auth = request.headers.get("authorization") || "";
    if (!auth.startsWith("Bearer ")) return reply(401, { code: "unauthenticated" });
    let body;
    try {
      const text = await request.text();
      if (text.length > 1000) return reply(413, { code: "payload-too-large" });
      body = JSON.parse(text);
    } catch {
      return reply(400, { code: "invalid-argument" });
    }
    const { topicId, role, age = "", area = "" } = body || {};
    const topic = topics.find(article => article.id === topicId);
    if (!topic || !roles.includes(role) || !ages.includes(age) || !areas.includes(area)) {
      return reply(400, { code: "invalid-argument" });
    }
    try {
      const uid = await verifyReader(auth.slice(7), firebaseConfig.projectId);
      if (!uid) return reply(401, { code: "unauthenticated" });
      if (!await reserveQuota(env.QUOTA, uid)) return reply(429, { code: "resource-exhausted" });
      const result = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model,
          max_tokens: 350,
          system: "根據報導摘要及讀者選擇的情境，用兩到三句繁體中文說明可能的日常影響。保留不確定性，不編造事實或做個別判定。只輸出純文字。",
          messages: [{ role: "user", content: JSON.stringify({ reportSummary: topic.copy, readingContext: { role, age, area } }) }]
        }),
        signal: AbortSignal.timeout(15000)
      });
      if (!result.ok) {
        console.warn("Claude request failed", { status: result.status });
        return reply(502, { code: "upstream-unavailable" });
      }
      const content = (await result.json()).content || [];
      const summary = content.filter(block => block.type === "text").map(block => block.text).join("").trim();
      if (!summary || summary.length > 500) return reply(502, { code: "upstream-unavailable" });
      return reply(200, { summary });
    } catch {
      return reply(503, { code: "unavailable" });
    }
  }
};
