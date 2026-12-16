# 取件码自动记录 Pickup Code Recorder

收到取件短信后自动记录取件码，桌面/锁屏小组件一眼看到待取件，点圆圈标记已取。再也不用翻短信找取件码。

## 功能

- 短信自动入库：iPhone 快捷指令自动化监听含「【」的短信，自动提取取件码和驿站
- 验证码短信自动过滤，不会误录
- 重复取件码自动去重（3 天内同码不重复录）
- Scriptable 桌面小组件：待取列表，点圆圈标记已取并消失，右上角手动刷新
- Scriptable 锁屏小组件：锁屏显示待取件数和最近两件
- 放超 2 天的包裹在小组件上红色提醒，免得被驿站退回
- 暖橙主题，取件码加粗大字、驿站小字

## 架构

```
取件短信
│ iPhone 快捷指令自动化（信息包含「【」时触发）
▼
你的服务器 pickup-relay（Python 标准库，零依赖，SQLite 存数据）
│ HTTPS + Bearer 密钥
├── Scriptable 桌面小组件（看列表、点圆圈标记已取）
├── Scriptable 锁屏小组件（看件数）
└── 任意前端/空间（定时拉 /pickup/list 同步展示、统计）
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
server/ 中转服务 relay.py、systemd 单元、Caddy 反代示例
widget/ Scriptable 桌面小组件、锁屏小组件（占位符版）
```

## License

MIT，见 LICENSE。
