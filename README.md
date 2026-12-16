# Muse 取件码空间 Pickup Code Space

用 Muse 做的一个取件码空间：取件短信一来自动进空间，待取列表一目了然，点「已取」立刻消失；桌面/锁屏小组件同步显示，点圆圈就能标记取走；每天下午五点前 Muse 还会提醒你还有几件没取。再也不用翻短信找取件码。

**重点是空间本身**——它是 Muse 的 Space（个人小应用），中转服务和小组件只是给它供数和提醒的配套。空间没法导出成文件，所以本仓库给的是复刻全套：照 `space/提示词全集.md` 把提示词按顺序发给你的 Muse 建空间，再部署本仓库的中转和小组件，就能得到一模一样的一套。

## 空间功能

- App 式底部导航：待取 / 统计 / 已取 / 设置，全中文，暖橙主题
- 待取页：第一屏就是列表，取件码大字加粗、驿站和收到时间一目了然；每件橙色大「已取」按钮，点哪个哪个立刻消失进已取历史；放超 48 小时红色徽章提醒尽快取，免得被退回
- 已取页：历史列表，点错了能「改回未取」，左滑删除（二次确认）
- 统计页：日/周/月取件数量曲线
- 截图/粘贴短信识别取件码，先核对再入库；重复录入提示；验证码短信不误录
- 打开自动同步、可见时每 15 秒静默同步、下拉手动同步
- 对话里直接问 Muse「还有几件没取」，它读空间数据回答；每天五点前有未取件自动提醒

配套：

- 短信自动入库：iPhone 快捷指令自动化监听含「【」的短信，自动提取取件码和驿站
- Scriptable 桌面小组件：待取列表，点圆圈标记已取并消失，右上角手动刷新
- Scriptable 锁屏小组件：锁屏显示待取件数和最近两件

## 架构

```
取件短信
│ iPhone 快捷指令自动化（信息包含「【」时触发）
▼
你的服务器 pickup-relay（Python 标准库，零依赖，SQLite 存数据）
│ HTTPS + Bearer 密钥
├── Muse 取件码空间（主角：待取/统计/已取/设置，每分钟同步）
├── Scriptable 桌面小组件（看列表、点圆圈标记已取）
└── Scriptable 锁屏小组件（看件数）
```

需要：一台能跑 Python3 的服务器（免费云服务器即可）、一个域名（HTTPS 反代）。

## 部署步骤

1. 把 `server/relay.py` 放到服务器 `~/pickup-relay/`，运行 `python3 relay.py`。首次运行自动生成密钥文件 `token.txt`（权限 600）和数据库 `pickup.db`，监听 `127.0.0.1:3104`。
2. 用 systemd 守护：参考 `server/pickup-relay.service`，改掉用户名和路径后 `systemctl enable --now pickup-relay`。
3. 用 Caddy/Nginx 把域名反代到 3104，参考 `server/Caddyfile.example`。接口路径为 `/pickup/*`。
4. 记下 `token.txt` 里的密钥，下面快捷指令和小组件都要填。

接口一览（全部需要请求头 `Authorization: Bearer <密钥>`）：

| 接口 | 方法 | 说明 |
|---|---|---|
| `/pickup/add` | POST | 新增取件码，body：`{"code","station","raw"}`，raw 为短信原文 |
| `/pickup/picklist` | POST | 待取列表（小组件用） |
| `/pickup/pick` | POST | 标记已取，body：`{"id"}` |
| `/pickup/unpick` | POST | 改回未取，body：`{"id"}` |
| `/pickup/picklatest` | POST | 标记最新一件已取 |
| `/pickup/delete` | POST | 删除，body：`{"id"}` |
| `/pickup/list` | GET | 全部记录（前端同步用） |

## 快捷指令自动化设置

1. 打开「快捷指令」→「自动化」→「+」→「信息」。
2. 条件选「信息包含」，填 `【`（取件短信基本都以开头）；选「立即运行」，关掉「运行前询问」。
3. 动作：用正则从短信提取取件码（如 `[0-9]+-[0-9]+-[0-9]+` 或「取件码」后的数字）和驿站（如「已到…，凭码提货」中间部分），然后「获取 URL 内容」POST 到你的接口，请求头带 `Authorization: Bearer <密钥>`，JSON body 带 code、station、raw（短信原文）。

## Scriptable 小组件安装

1. App Store 安装 Scriptable（免费）。
2. 打开 `widget/取件小组件.js`，把 `BASE` 改成 `https://你的域名/pickup`，`TOKEN` 改成服务器 `token.txt` 里的密钥。
3. Scriptable 里点「+」新建脚本，粘贴全部内容，名字改「取件」。
4. 桌面长按空白处 → 添加小组件 → Scriptable 大号 → 长按小组件「编辑小组件」→ Script（脚本）选「取件」，When Interacting（点按时）选 Run Script（运行脚本）。
5. 锁屏小组件同理：用 `widget/取件锁屏小组件.js` 单独建一个脚本「取件锁屏」，锁屏长按 → 自定义 → 添加 Scriptable 小组件 → 选它。注意不要把锁屏脚本粘进桌面脚本里。

小组件刷新节奏由 iOS 系统决定，新短信可能延迟几分钟显示；点右上角「↻ 刷新」可手动刷新。

## 隐私说明

- 取件数据只存在你自己的服务器 SQLite 里，密钥只在你的服务器、快捷指令和小组件脚本中，不经过任何第三方。
- 含密钥的脚本文件不要外发、不要提交到公开仓库。

## 目录结构

```
space/ 提示词全集（起步/建空间/中转/快捷指令/小组件/定时任务，按顺序发给你的 Muse）+ 复刻说明
server/ 中转服务 relay.py、systemd 单元、Caddy 反代示例
widget/ Scriptable 桌面小组件、锁屏小组件（占位符版）
```

## License

MIT，见 LICENSE。
