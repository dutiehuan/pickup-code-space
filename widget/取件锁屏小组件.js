// 取件锁屏小组件（Scriptable）：锁屏显示待取件数与最近一件
// 用法：把本脚本粘进 Scriptable 新建脚本，锁屏长按→自定义→添加 Scriptable 小组件→选本脚本
const BASE = "https://你的域名/pickup";
const TOKEN = "把服务器 token.txt 里的密钥粘贴到这里";
async function api(path) {
  const r = new Request(BASE + path);
  r.timeoutInterval = 8;
  r.headers = { "Authorization": "Bearer " + TOKEN, "Content-Type": "application/json" };
  return await r.loadJSON();
}
let items = [];
try {
  const data = await api("/picklist");
  items = (data.items || data || []).filter(it => !it.picked);
} catch (e) {
  try { items = JSON.parse(Keychain.get("pickup-cache-v1") || "[]"); } catch (_) {}
}
try { Keychain.set("pickup-cache-v1", JSON.stringify(items)); } catch (_) {}
function stationOf(it) {
  let st = it.station || "";
  const raw = it.raw || st;
  const m = raw.match(/(?:已到达|已到|到达)([^，,。；;]+)/) || raw.match(/地址[:：]\s*([^，,（(]+)/) || raw.match(/到([^，,。]+?)取/);
  if (m && (st.length > 25 || st.includes("包裹") || st.includes("【"))) st = m[1].trim();
  return st.replace(/^【[^】]*】/, "").trim();
}
const w = new ListWidget();
const family = config.widgetFamily || "accessoryRectangular";
if (family === "accessoryCircular") {
  const t = w.addText(String(items.length));
  t.font = Font.boldSystemFont(28);
  t.centerAlignText();
  const s = w.addText("待取");
  s.font = Font.systemFont(10);
  s.centerAlignText();
} else if (family === "accessoryInline") {
  w.addText(items.length ? ("📦 待取 " + items.length + " 件 · " + items[0].code) : "📦 没有待取件");
} else {
  const title = w.addText(items.length ? ("📦 待取 " + items.length + " 件") : "📦 没有待取件 🎉");
  title.font = Font.boldSystemFont(15);
  for (const it of items.slice(0, family.startsWith("accessory") ? 2 : 6)) {
    const line = w.addText(it.code + "  " + stationOf(it));
    line.font = Font.systemFont(12);
    line.lineLimit = 1;
  }
}
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
Script.setWidget(w);
Script.complete();
