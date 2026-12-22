# 个人工作台 · Personal Workbench

基于 [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) 的产品形态定制的个人工作台，面向运维岗位，覆盖五个核心需求：每日清单、周期任务提醒、工作痛点库、学习计划、运维知识库（可导出接入飞书智能体）。

> **为什么不是直接改 AppFlowy 源码？**
> AppFlowy 是 92MB 的 Flutter(Dart) + Rust 项目，其原生能力里**没有**循环任务（官方 issue #8823 至今 open）和飞书知识库智能体。在你的环境里硬改源码既无法编译验证，也实现不了这两项需求。本仓库保留 AppFlowy 的交互形态（侧边栏 + 看板/数据库/文档三视图），用零依赖的 Node 实现，做到开箱即用、数据自主、可随时二次开发。

## 功能

| 模块 | 说明 |
|---|---|
| ☑ 每日清单 | 看板四列（待办/进行中/待验证/已完成），前一天晚上或当天早上预写任务，勾选完成，拖拽改状态，支持优先级/分类 |
| 🔁 周期任务 | 每月 / 每半月 / 每周 / 每天规则，到期通过飞书提醒（月中审批单、半月重启服务器等） |
| 🧩 工作痛点库 | 痛点 → 多条解决方案 → 落地情况的树形沉淀，可持续追加，标记"当前采用"方案 |
| 📚 学习计划 | 看板四列（想学/学习中/已掌握/搁置），进度条、资料链接、目标日期、笔记 |
| 🧠 运维知识库 | 条目沉淀 + 全文搜索，一键导出 Markdown 训练语料，供 MaxKB 建库 → 嵌入飞书问答 |
| ⚙ 设置 | 工作台名称、17:30 收尾时间、飞书 webhook、时区、提醒日志 |

## 快速开始

环境：**Node.js 18+**（本机已验证 Node v22）。无需 `npm install`，零第三方依赖。

```bash
# 克隆后进入目录
cd appflowy-workbench

# 启动（默认 3000 端口）
node server.js

# 自定义端口
PORT=8080 node server.js
```

浏览器打开 **http://localhost:3000** 即可使用。

数据保存在 `data/db.json`，自动原子写入。换机器或清缓存前用页面右上角的「导出」备份 JSON，新环境用「导入」恢复。

## 提醒如何工作

- 服务需保持运行（可挂 systemd / Windows 服务 / 后台进程）才会触发提醒。
- 引擎每 30 秒检查一次：到 `reminderTime`（默认 17:30）扫描当天未完成项，按周期规则扫描到期任务，通过飞书群机器人 webhook 推送。
- 未配置 webhook 时，提醒仅记录在「设置 → 提醒日志」，不会推送。
- 页面右上角「🔔 检查提醒」可手动触发一次，方便验证。

飞书接入步骤见 [docs/飞书接入指南.md](docs/飞书接入指南.md)。

## 目录结构

```
appflowy-workbench/
├── server.js              # HTTP 服务 + REST API
├── lib/
│   ├── store.js           # JSON 持久化（原子写入）
│   ├── feishu.js          # 飞书机器人推送（支持加签）
│   └── reminder.js        # 定时提醒引擎（17:30 + 周期任务）
├── public/
│   ├── index.html         # 页面骨架
│   ├── css/app.css        # AppFlowy 风格样式
│   └── js/                # api / ui / views / app
├── data/db.json           # 运行数据（自动生成）
├── docs/飞书接入指南.md
└── README.md
```

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/state` | 全量数据 + 提醒日志 |
| GET | `/api/:coll` | 列出集合（tasks/recurring/painpoints/learning/knowledge） |
| POST | `/api/:coll` | 新增 |
| PATCH | `/api/:coll/:id` | 更新 |
| DELETE | `/api/:coll/:id` | 删除 |
| GET/PUT | `/api/settings` | 读取/保存设置 |
| POST | `/api/reminder/check` | 手动触发提醒检查 |

## 技术说明

- 用户输入全部经 HTML 转义，防 XSS；请求体 2MB 上限；静态服务带目录穿越防护。
- 数据写入串行化 + 临时文件原子替换，避免并发覆盖与写坏。
- 协议：本项目为个人定制工具，可自由使用；AppFlowy 本体为 AGPL-3.0，本仓库未包含其源码。
