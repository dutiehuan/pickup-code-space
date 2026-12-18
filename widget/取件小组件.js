// 取件小组件（Scriptable）：点圆圈直接消失，网络后台等
const BASE = "https://你的域名/pickup";
const TOKEN = "把密钥粘贴到这里";
async function api(path, body) {
  const r = new Request(BASE + path);
  r.method = "POST";
  r.timeoutInterval = 6;
  r.headers = { "Authorization": "Bearer " + TOKEN, "Content-Type": "application/json" };
  if (body) r.body = JSON.stringify(body);
  return await r.loadJSON();
}
function sleep(ms) {
  return new Promise(resolve => {
    const t = new Timer();
    t.timeInterval = ms;
    t.repeats = false;
    t.schedule(resolve);
  });
}
// 本地缓存 + 待发送队列：点圆圈先落盘、先消失，pick 在后台发
const CACHE_KEY = "pickup-cache-v1";
const PENDING_KEY = "pickup-pending-v1";
const LAST_ACTION_KEY = "pickup-last-action-v1";
function loadJSONKey(k, fallback) {
  try { return Keychain.contains(k) ? JSON.parse(Keychain.get(k)) : fallback; }
  catch (e) { return fallback; }
}
let items = loadJSONKey(CACHE_KEY, null);
let pending = loadJSONKey(PENDING_KEY, []);
const rawAction = (args.widgetAction && args.widgetAction.id) ? String(args.widgetAction.id) : null;
const PAGE_KEY = "pickup-page-v1";
let page = parseInt(Keychain.contains(PAGE_KEY) ? Keychain.get(PAGE_KEY) : "0") || 0;
if (rawAction === "page-next") page++;
if (rawAction === "page-prev") page--;
if (page < 0) page = 0;
Keychain.set(PAGE_KEY, String(page));
const actionId = (rawAction && /^\d+$/.test(rawAction)) ? parseInt(rawAction) : null;
if (actionId && !pending.includes(actionId)) pending.push(actionId);
if (items) items = items.filter(it => !pending.includes(it.id));
// 先把 pending 和乐观消失后的列表落盘：就算进程被系统杀掉，状态也不丢
Keychain.set(PENDING_KEY, JSON.stringify(pending));
if (items) Keychain.set(CACHE_KEY, JSON.stringify(items));
if (actionId) Keychain.set(LAST_ACTION_KEY, String(Date.now()));
// 发出所有待发送 pick（不阻塞画面）：成功才从 pending 移除并落盘，失败保留下次重试
function firePicks() {
  return pending.map(id =>
    api("/pick", { id })
      .then(() => {
        pending = pending.filter(x => x !== id);
        Keychain.set(PENDING_KEY, JSON.stringify(pending));
      })
      .catch(() => {})
  );
}
const lastAction = parseInt(Keychain.contains(LAST_ACTION_KEY) ? Keychain.get(LAST_ACTION_KEY) : "0");
const justActed = !actionId && items && (Date.now() - lastAction < 4000);
if (actionId && items) {
  // 点圆圈：等 pick 真正落地再渲染消失（2026-12-16 实测 300ms 窗口请求被系统杀、空间不同步）
  // 东京中转往返约 0.7 秒，超时上限 3 秒；失败靠 pending 下次刷新重试（pick 幂等）
  await Promise.race([Promise.all(firePicks()), sleep(3000)]);
} else if (justActed) {
  // 点完圆圈后系统紧接着的重载：直接用缓存渲染，不再等网络，避免消失被拖慢
  firePicks();
} else {
  // 手动刷新/定时刷新/无缓存：先把 pending 补发完，再拉最新列表
  await Promise.all(firePicks());
  try {
    const data = await api("/picklist");
    items = (data.items || []).filter(it => !pending.includes(it.id));
  } catch (e) {
    if (!items) items = [];
  }
  Keychain.set(CACHE_KEY, JSON.stringify(items));
}
function stationOf(it) {
  let st = it.station || "";
  const raw = it.raw || st;
  const m = raw.match(/(?:已到达|已到|到达)([^，,。；;]+)/) || raw.match(/地址[:：]\s*([^，,（(]+)/) || raw.match(/到([^，,。]+?)取/);
  if (m && (st.length > 25 || st.includes("包裹") || st.includes("【"))) st = m[1].trim();
  return st.replace(/^【[^】]*】/, "").trim();
}
function daysOld(it) {
  const t = it.received_at ? new Date(it.received_at).getTime() : 0;
  return t ? Math.floor((Date.now() - t) / 86400000) : 0;
}
const w = new ListWidget();
const grad = new LinearGradient();
grad.colors = [new Color("#fff7ed"), new Color("#ffedd5"), new Color("#fed7aa")];
grad.locations = [0, 0.55, 1];
grad.startPoint = new Point(0, 0);
grad.endPoint = new Point(1, 1);
w.backgroundGradient = grad;
const pageSize = 5;
const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
if (page >= pageCount) { page = pageCount - 1; Keychain.set(PAGE_KEY, String(page)); }
const pageItems = items.slice(page * pageSize, page * pageSize + pageSize);
const compact = pageItems.length >= 4;
const maxShow = pageSize;
w.setPadding(compact ? 10 : 14, 16, compact ? 10 : 14, 16);
const head = w.addStack();
head.layoutHorizontally();
head.centerAlignContent();
const badge = head.addStack();
badge.backgroundColor = new Color("#f97316");
badge.cornerRadius = 12;
badge.setPadding(4, 10, 4, 10);
const bt = badge.addText("📦 待取 " + items.length + " 件");
bt.font = Font.boldSystemFont(14);
bt.textColor = Color.white();
head.addSpacer();
head.addRefreshButton("↻ 刷新");
w.addSpacer(compact ? 8 : 12);
if (!items.length) {
  const card = w.addStack();
  card.backgroundColor = new Color("#ffffff", 0.75);
  card.cornerRadius = 16;
  card.setPadding(18, 16, 18, 16);
  const t = card.addText("🎉 没有待取件，全部取完啦");
  t.font = Font.boldSystemFont(16);
  t.textColor = new Color("#9a3412");
}
for (const it of pageItems) {
  const card = w.addStack();
  card.layoutHorizontally();
  card.centerAlignContent();
  card.backgroundColor = new Color("#ffffff", 0.82);
  card.cornerRadius = 16;
  card.setPadding(compact ? 5 : 10, 12, compact ? 5 : 10, 12);
  card.addToggle("", false, { id: String(it.id) });
  card.addSpacer(10);
  const col = card.addStack();
  col.layoutVertically();
  const top = col.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  const c = top.addText(it.code);
  c.font = Font.boldMonospacedSystemFont(compact ? 16 : 19);
  c.textColor = new Color("#431407");
  c.lineLimit = 1;
  const d = daysOld(it);
  if (d >= 2) {
    top.addSpacer(8);
    const warn = top.addText("⚠️ 已放" + d + "天");
    warn.font = Font.boldSystemFont(12);
    warn.textColor = new Color("#dc2626");
    warn.lineLimit = 1;
  }
  const s = col.addText(stationOf(it));
  s.font = Font.systemFont(compact ? 11 : 13);
  s.textColor = new Color("#9a3412");
  s.lineLimit = 1;
  card.addSpacer();
  w.addSpacer(compact ? 5 : 8);
}
if (pageCount > 1) {
  const nav = w.addStack();
  nav.layoutHorizontally();
  nav.centerAlignContent();
  if (page > 0) nav.addButton("‹ 上一页", { id: "page-prev" });
  nav.addSpacer();
  const pi = nav.addText("第 " + (page + 1) + " / " + pageCount + " 页");
  pi.font = Font.systemFont(12);
  pi.textColor = new Color("#9a3412");
  nav.addSpacer();
  if (page < pageCount - 1) nav.addButton("下一页 ›", { id: "page-next" });
}
w.addSpacer();
// 还有没发出去的 pick 时请求更快刷新重试；否则 60 秒
w.refreshAfterDate = new Date(Date.now() + (pending.length ? 20 : 60) * 1000);
Script.setWidget(w);
Script.complete();
