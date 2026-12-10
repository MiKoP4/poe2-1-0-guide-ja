const dateTime = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  timeZone: "Asia/Tokyo"
});

function element(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}

function svgNode(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text != null) node.textContent = text;
  return node;
}

// data.json holds one league. Each observation is {observedAt: ISO 8601 with offset, amount: number, currency: string}.
function historyChart(currency, points) {
  const figure = element("figure");
  const caption = element("figcaption", `出品価格（${currency}） · ${points.length}件 · 日本時間`);
  const svg = svgNode("svg", {viewBox: "0 0 480 120", role: "img", "aria-label": caption.textContent});
  const first = points[0].time;
  const last = points.at(-1).time;
  const peak = points.reduce((max, point) => Math.max(max, point.amount), 0);
  const coords = points.map(point => [
    first === last ? 260 : 60 + 408 * (point.time - first) / (last - first),
    104 - 90 * point.amount / (peak || 1)
  ]);
  svg.append(svgNode("path", {d: "M60 10V104H468", class: "axis"}),
    svgNode("text", {x: 54, y: 108, "text-anchor": "end"}, "0"));
  if (peak) svg.append(svgNode("text", {x: 54, y: 18, "text-anchor": "end"}, peak));
  svg.append(svgNode("polyline", {points: coords.map(pair => pair.join(",")).join(" "), class: "series"}));
  coords.forEach(([cx, cy], i) => {
    const dot = svgNode("circle", {cx, cy, r: 3});
    dot.append(svgNode("title", {}, `${dateTime.format(points[i].time)} · ${points[i].amount} ${currency}`));
    svg.append(dot);
  });
  const range = element("div");
  range.className = "range";
  range.append(element("span", dateTime.format(first)));
  if (last !== first) range.append(element("span", dateTime.format(last)));
  figure.append(caption, svg, range);
  return figure;
}

function field(label, value) {
  const list = element("dl");
  const description = element("dd");
  description.append(value);
  list.append(element("dt", label), description);
  return list;
}

function renderItem(item) {
  const article = element("article");
  article.id = item.id;
  const name = element("div");
  name.className = "name";
  name.append(element("h2", item.name), element("small", item.alias));
  const points = item.observations.map(p => ({...p, time: Date.parse(p.observedAt)}));
  if (points.some(p => !Number.isFinite(p.time) || !Number.isFinite(p.amount) || p.amount < 0 || !p.currency)) {
    throw new Error("Invalid price observation");
  }
  points.sort((a, b) => a.time - b.time);
  const latest = points.at(-1);
  const price = element("div", latest ? `${latest.amount} ${latest.currency}` : "未観測");
  if (latest) price.append(element("small", `${dateTime.format(latest.time)} JST`));
  let trade = "未設定";
  if (item.tradeUrl) {
    const url = new URL(item.tradeUrl);
    if (url.protocol === "https:" && /^(?:www\.|jp\.)?pathofexile\.com$/.test(url.hostname) && url.pathname.startsWith("/trade2/")) {
      trade = element("a", "出品を見る ↗");
      trade.href = url.href;
    }
  }
  const history = element("details");
  const toggle = element("summary", "価格グラフ");
  toggle.setAttribute("aria-label", `${item.name}の価格グラフ`);
  history.append(toggle);
  const groups = new Map();
  for (const point of points) {
    if (!groups.has(point.currency)) groups.set(point.currency, []);
    groups.get(point.currency).push(point);
  }
  for (const [currency, group] of groups) history.append(historyChart(currency, group));
  if (!points.length) history.append(element("p", "観測データが入ると、ここに価格推移が表示されます。"));
  article.append(name, field("最新出品価格", price), field("公式トレード", trade), history);
  return article;
}

const status = document.getElementById("status");
try {
  const response = await fetch("./data.json", {cache: "no-cache"});
  if (!response.ok) throw new Error(String(response.status));
  const {league, items} = await response.json();
  document.getElementById("items").replaceChildren(...items.map(renderItem));
  document.getElementById("league").textContent = league || "1.0 リーグ · 観測開始前";
  status.hidden = true;
} catch {
  status.textContent = "監視リストを読み込めませんでした。時間をおいて再読み込みしてください。";
}
