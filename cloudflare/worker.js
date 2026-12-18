// 取件码中转（Cloudflare Workers 免费版）
// 与服务器版 relay.py 接口完全一致：空间、小组件、快捷指令只换网址即可。
// 部署前在 Worker 设置里加两个东西（见同目录 部署说明.md）：
//   1. KV 命名空间绑定，变量名 PICKUP
//   2. 环境变量 TOKEN = 你自己编的一串密钥（和快捷指令/小组件/空间里填的一致）
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
async function load(env) {
  const raw = await env.PICKUP.get("codes");
  return raw ? JSON.parse(raw) : [];
}
async function save(env, codes) {
  await env.PICKUP.put("codes", JSON.stringify(codes.slice(-500)));
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (req.headers.get("Authorization") !== "Bearer " + env.TOKEN) {
      return json({ error: "unauthorized" }, 401);
    }
    let data = {};
    if (req.method === "POST") {
      try { data = await req.json(); } catch (e) { data = {}; }
    }
    const now = Math.floor(Date.now() / 1000);
    const codes = await load(env);
    if (path === "/pickup/add" && req.method === "POST") {
      let code = String(data.code || "").trim();
      const station = String(data.station || "").trim();
      const raw = String(data.raw || "").trim();
      const pickupWords = ["取件", "包裹", "快递", "驿站", "提货", "代收"];
      if (raw.includes("验证码") && !pickupWords.some((k) => raw.includes(k))) {
        return json({ ok: true, skipped: "verification" });
      }
      if (raw && !pickupWords.some((k) => raw.includes(k))) {
        return json({ ok: true, skipped: "not-pickup" });
      }
      if (raw && (!code || code.length > 20)) {
        const m = raw.match(/(\d{1,2}-\d{1,2}-\d{3,5})/)
          || raw.match(/取件码[:：]?\s*([0-9A-Za-z-]{4,12})/)
          || raw.match(/(?<![0-9])([0-9]{4,8})(?![0-9])/);
        code = m ? m[1] : "";
      }
      if (!code) return json({ error: "no code" }, 400);
      const dup = codes.find((c) => c.code === code && !c.picked && c.created_at > now - 86400 * 3);
      if (dup) return json({ ok: true, dup: true, id: dup.id });
      const id = codes.reduce((mx, c) => Math.max(mx, c.id), 0) + 1;
      codes.push({ id, code, station, raw, created_at: now, picked: 0, picked_at: null });
      await save(env, codes);
      return json({ ok: true, id, code });
    }
    if (path === "/pickup/pick" && req.method === "POST") {
      const it = codes.find((c) => c.id === Number(data.id));
      if (it) { it.picked = 1; it.picked_at = now; await save(env, codes); }
      return json({ ok: true });
    }
    if (path === "/pickup/unpick" && req.method === "POST") {
      const it = codes.find((c) => c.id === Number(data.id));
      if (it) { it.picked = 0; it.picked_at = null; await save(env, codes); }
      return json({ ok: true });
    }
    if (path === "/pickup/picklatest" && req.method === "POST") {
      const it = [...codes].filter((c) => !c.picked).sort((a, b) => b.created_at - a.created_at)[0];
      if (it) { it.picked = 1; it.picked_at = now; await save(env, codes); return json({ ok: true, code: it.code }); }
      return json({ ok: true, code: null });
    }
    if (path === "/pickup/picklist" && req.method === "POST") {
      const items = codes.filter((c) => !c.picked)
        .sort((a, b) => b.created_at - a.created_at)
        .map((c) => ({ id: c.id, code: c.code, station: c.station, raw: c.raw, created_at: c.created_at }));
      return json({ ok: true, items });
    }
    if (path === "/pickup/delete" && req.method === "POST") {
      await save(env, codes.filter((c) => c.id !== Number(data.id)));
      return json({ ok: true });
    }
    if (path === "/pickup/list" && req.method === "GET") {
      const items = [...codes].sort((a, b) => a.picked - b.picked || b.created_at - a.created_at).slice(0, 300);
      return json({ ok: true, items, unpicked: items.filter((c) => !c.picked).length });
    }
    return json({ error: "not found" }, 404);
  },
};
