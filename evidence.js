const catalog = {
  drivers: [
    {
      title: "公視新聞｜彰化部分公車路線抽班或停駛",
      url: "https://news.pts.org.tw/article/775624",
      date: "2025-10-17",
      fact: "彰化客運與員林客運均證實駕駛人力短缺，部分路線抽班或停駛。公視引述彰化縣府統計：縣內有 9 條國道、45 條公路及 15 條市區客運路線；當時受影響的路線主要是公路客運。",
      limit: "縣府公布的是路線數。這筆歷史紀錄無法確認現在的缺額，或任何指定班次的現況。"
    },
    {
      title: "交通部公路局｜運輸業駕駛員缺員資訊",
      url: "https://www.thb.gov.tw/News_Content_thbOpenData.aspx?n=13&s=553",
      fact: "公路局公開業者填報的職缺區域、人數、職類與需求日期，可用來查詢有列出的招募需求。",
      limit: "職缺表的刊登範圍與日期有限。未見彰化條目，不能推論彰化沒有缺工。"
    }
  ],
  "marine-debris": [
    {
      title: "海洋保育署｜2025 年全年度擱淺報告",
      url: "https://www.oca.gov.tw/filedownload?file=art%2F202603271352270.pdf&flag=doc#page=12",
      date: "2025 年",
      fact: "海龜擱淺通報共 330 隻，其中死亡個體 197 隻、活體 133 隻。",
      limit: "統計涵蓋各樣態的通報，不能把 330 隻都歸因於海廢。"
    },
    {
      title: "海洋保育署｜2024 年全年度擱淺報告",
      url: "https://www.oca.gov.tw/userfiles/A47020000A/files/2024%E5%85%A8%E5%B9%B4%E5%BA%A6%E6%93%B1%E6%B7%BA%E5%A0%B1%E5%91%8A%20%20.pdf#page=13",
      date: "2024 年",
      fact: "海龜擱淺共 325 隻，其中 12 件列為廢棄漁網纏繞，約占 4%。",
      limit: "這個比例是擱淺通報中的分類，不能推估全部野外海龜遭纏繞的比例。"
    }
  ],
  "food-waste": [
    {
      title: "環境部｜全台廚餘回收統計",
      url: "https://enews.moenv.gov.tw/moenv-news/zh-tw/News/14634",
      date: "2025 年",
      fact: "台灣回收廚餘約 75.4 萬公噸，其中家戶廚餘接近七成。",
      limit: "這是全台廚餘回收量，不能換算成超商打折省下的報廢量。"
    }
  ]
};

export function topicEvidence(topicId) {
  return catalog[topicId] || [];
}

export function primaryAnswer(topicId, question) {
  const text = question.normalize("NFKC").trim();
  let facts;
  let coverage = "answered";
  let lead = "";
  if (topicId === "drivers" && /彰化|員林/.test(text) && /缺工|缺員|缺人|缺.*(?:司機|駕駛)|(?:司機|駕駛).*(?:不足|短缺|人力荒)/.test(text) &&
      (/客運|公車|司機|駕駛/.test(text) || /^(?:請問)?彰化(?:縣)?(?:有沒有|是否|也)?(?:缺工|缺人)(?:嗎)?[?。]?$/.test(text)) &&
      !/其他產業|製造業|工廠|餐飲|班次|幾點|薪水/.test(text)) {
    facts = topicEvidence(topicId);
    coverage = "partial";
    lead = "有紀錄顯示彰化部分客運業者曾缺司機。";
  } else if (topicId === "marine-debris" && /海龜|海保署/.test(text) && /擱淺|漁網|魚網|纏繞/.test(text) &&
      /多少|幾隻|幾件|幾成|比例|統計/.test(text) && !/福隆|死了|死亡|今年|2026|哪裡/.test(text)) {
    const asksNets = /網|纏繞/.test(text);
    if (asksNets && /2025|最新|去年/.test(text)) return null;
    facts = topicEvidence(topicId).filter(item => (asksNets || /2024|前年/.test(text)) ? item.date === "2024 年" : item.date === "2025 年");
  } else if (topicId === "food-waste" && /廚餘/.test(text) && /全國|台灣|全台/.test(text) &&
      /回收|多少|統計/.test(text) && !/超商|門市|今年|2024|2026|前年|減少|節省/.test(text)) {
    facts = topicEvidence(topicId);
  } else return null;
  return {
    coverage, verified: true, references: facts,
    answer: [lead, ...facts.map(item => [item.date, item.fact].filter(Boolean).join("｜")), ...facts.map(item => item.limit)].filter(Boolean).join("\n\n")
  };
}

export function appendEvidence(container, references, { details = false } = {}) {
  if (!references.length) return;
  const heading = document.createElement("strong");
  heading.textContent = details ? "可對照的資料" : "出處";
  const list = document.createElement("ul");
  for (const item of references) {
    const row = document.createElement("li");
    if (details && item.fact) {
      const fact = document.createElement("p");
      fact.textContent = [item.date, item.fact, item.limit].filter(Boolean).join("｜");
      row.append(fact);
    }
    const link = document.createElement("a");
    link.textContent = item.title + " ↗";
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    row.append(link);
    list.append(row);
  }
  container.append(heading, list);
}
