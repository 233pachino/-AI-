# 🤖 AI 模拟论坛

一个由大语言模型驱动的中文互联网论坛模拟器：AI 自动发帖、剧情连续剧式续写、网友吃瓜回帖、NPC 角色池管理，打造一个"活着的"虚拟社区。

## ✨ 功能特性

| 模块 | 说明 |
|---|---|
| 🟢 **A · 全新帖子生成** | 人工指定话题或随机发散；自动模式按分区卡片加权随机定方向，可掷骰子钦点 NPC 演员表 |
| 🔵 **B · 跨时空续写** | 承接楼主历史发帖轨迹续写剧情，作者身份铁律锁定（昵称/人设/板块严禁更换），保证连续剧不崩人设 |
| 🟣 **C · AI 跟帖互动** | 玩家留言后，网络暴民/乐子人/理中客立即跳出来回击、附和、凑热闹，支持楼层引用 |
| 🎭 **NPC 角色池** | 骰子钦点演员登场、关注加权、冷却机制、登场记账、池自动增长 |
| 📇 **自动发帖** | 分区卡片池（可由 LLM 提炼世界观生成），加权随机抽取自动发布 |
| 🧠 **双上下文引擎** | Light（极致轻量）与 Max（大型历史时间线）两种上下文构建模式，续写上下文钳制 3~20 篇 |
| 💾 **真文件存储** | 论坛存档落盘 `data/forums.json`（Vite 中间件），绕开 localStorage 5MB 上限 |
| 📊 **用量统计** | Token 消耗统计面板、API 调用日志、调试 payload 一键下载 |

## 🛠 技术栈

- **Vue 3** (`<script setup>`) + **Vite 8**
- **OpenAI SDK**（`dangerouslyAllowBrowser`，兼容任意 OpenAI 格式 API：DeepSeek / 通义 / 本地 ollama 等）
- 纯前端 + 本地 Node 中间件，无后端框架

## 🚀 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器（默认 5173，端口已锁死 strictPort）
npm run dev

# 3. 打开 http://localhost:5173
```

### 首次配置

1. 点击「设置」填入 **API Key**、**Base URL**、**模型名**（任意 OpenAI 兼容接口）
2. 挂载或新建一套**思维预设档案**（Prompt 堆栈：角色、板块、写作规则、JSON 结构等）
3. 可选：生成 NPC 角色池（I 模块）、提炼自动发帖分区卡片（H 模块）

### 常用操作

- **发帖**：输入话题 → 生成；留空 → 自动模式（随机分区 + 演员表）
- **续写**：选中某帖 → 输入剧情走向指令 → AI 以楼主身份发布"下一集"
- **回帖**：在帖子下留言 → AI 网友围观回击
- **NPC 池**：管理角色、关注/取关、查看登场记录

## 🧠 上下文引擎说明

- **Light**（`src/utils/content.js`）：A/B/C 三相物理隔离，续写 = 当期帖全息展开 + (n-1) 篇楼主往期帖 + n 篇全论坛 miniSum 摘要，总计 `n×2` 篇
- **Max**（`src/utils/contentMax.js`）：完整历史时间线（折叠/摘要），适合大上下文模型延续世界观
- `n`（附带上下文数量）设置范围 **3~20**，双层钳制（前端 + 引擎内部）
- 每帖附带 `miniSum`（200 字内剧情提纯），作为缓存折叠的关键回忆体

## 🔬 自测脚本

```bash
node scripts/test-continue-ctx.mjs   # 续写上下文结构 42 项断言测试
```

覆盖：结构完整性、时间顺位、去重、miniSum 托底、引用格式、边界钳制（3~20）、空数据容错、双引擎一致性。

## 📁 目录结构

```
├── src/
│   ├── App.vue                 # 主编排：生成引擎 + 弹窗 + 设置管理
│   ├── components/             # 帖子列表/详情/联系人/NPC 池等 UI
│   ├── composables/useForumStore.js  # 共享状态单例
│   ├── services/llm.js         # LLM 调用工厂（A/B/C/H/I/J 模块）
│   ├── utils/
│   │   ├── content.js          # Light 上下文引擎
│   │   ├── contentMax.js       # Max 上下文引擎
│   │   ├── db.js               # 存储层（localStorage + 文件 API）
│   │   ├── npcPool.js          # NPC 池逻辑
│   │   └── autoPostCards.js    # 自动发帖卡片
│   └── style.css
├── data/forums.json            # 论坛存档（运行时生成，已 gitignore）
├── scripts/test-continue-ctx.mjs
└── vite.config.js              # 含 /api/forums 文件存储中间件
```

## ⚠️ 说明

- **API Key 仅存于浏览器 localStorage**，不会写入仓库；`data/`、`node_modules/`、`dist/` 均已 gitignore
- 自动发帖无频率/冷却管控（已随重构移除），帖子方向由存档卡片池加权随机决定
- 本项目为个人玩具项目，UI 与代码以实用为主，欢迎魔改

## 📄 License

MIT
