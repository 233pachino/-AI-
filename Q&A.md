# Q&A：NPC 档案功能答疑（新手向）

> 针对 NpcDetail 实现后提出的 4 个问题，尽量不用术语堆砌，讲人话。
> 配套文档：`方案.md`。

---

## Q1：我的存档数据都放在 localStorage 里，对吗？我叫它 "application" 是因为 F12 里那个面板？

**对，你的理解完全正确。** 所有存档确实都存在浏览器内置的 **localStorage** 里：

| 数据 | localStorage 的 key | 内容 |
|---|---|---|
| 论坛设置 | `ai_forum_settings` | API Key、模型、baseURL… |
| **全部论坛存档** | `ai_forums_data` | 所有帖子、回复、`followedNPCs` 监视名单、`npcProfiles` NPC 档案 |
| 预设 Prompt | `ai_forum_presets` | 你编辑的那些"世界观/规则"预设 |
| 玩家身份 | `ai_forum_identities` | 皮套 |
| 用量统计 | `llm_usage_stats` | 调用次数、token 估算 |

**关于名字**：你在 F12 开发者工具里看到的 **Application** 面板，只是浏览器"给你看的窗口"；它里面的 *Local Storage* 才是真正的存储，全名就叫 **localStorage**。所以你说"放在 application 里"= "放在 localStorage 里"，是同一回事。

**localStorage 的特点（为什么叫 local）：**
- 纯本地存储，**不会发给服务器**（不像 Cookie 会跟着请求到处跑）
- 按"网址"（origin）隔离：`http://localhost:5173` 的数据，别的网址看不到
- 刷新页面、关掉浏览器**数据都还在**，除非手动清
- 容量约 5MB，够放文字论坛数据

---

## Q2：给每个帖子默默贴"用了哪个 preset"的标签，对吗？

**思路完全认可，这正是把"世界观知识"对齐的正确做法。** 落地细节：

**① 打在哪：**
- 帖子生成/续写时 → 给 `thread` 加一个 `presetId` 字段（比如 `"preset_1"`）
- 回复生成时 → 顺手也给 `reply.presetId` 打上（或直接继承所属帖子的，更省事）

**② 谁去打（后台默默贴，用户无感）：**
- 现在生成帖子的地方是 App.vue 的 `generateThread` / `submitContinue` / AI 回复流程，它们调用 `addThreadToForum` 时把"当前选中的预设 id"一起写进去即可。

**③ 谁去读（生成 NPC 档案时用）：**
- NpcDetail 挖矿统计时，数一下**该 NPC 的帖子里出现次数最多的 `presetId`** → 就用那个预设的 `core` 型 prompts 当世界观。
- 这样生成 NPC JSON 时，模型拿到的世界观规则就**和原帖生成时是同一套**，人物设定不会跑偏。

**④ 提醒（踩坑预警）：**
- 这个标签要写在 **App.vue 生成链路**里（数据在 App.vue 自己手里，最稳），而 App.vue 不在"上次只改两个文件"的范围内，所以它已经记在 `方案.md §11.2` 待办 #2/#3。

---

## Q3：E-生成 NPC JSON 有没有"显式传输"的必要？

**先拆开"显式传输"这个词，它其实是两件不同的事：**

| 你担心的事 | 实际情况 |
|---|---|
| 把证据文本传给 llm-profile 函数 | 这只是**同一个页面内的普通函数传参**，不是网络传输，瞬时完成 |
| `await` 等待 | 只有 **OpenAI 的网络请求**才是异步的，才需要 `await`。localStorage 读取本身是**同步、瞬间**的，永远不需要 await |

**你的时间线判断是对的：** 确实是"先生成帖子 → 帖子落进 localStorage → 才生成 NPC JSON"，所以生成档案那一刻，数据**必然已经躺在 localStorage 里**，同步一读就到手，不存在"要等它到位"的问题。

**那为什么还要"显式传参"，而不是让 llm-profile 自己读 localStorage？**

不是"必须"，而是**设计选择**，而且是个更好的选择：

1. **模型是瞎的**：OpenAI 的接口只能看到 prompt 文本，它看不到你的 localStorage。所以"把帖子转成文字塞进 prompt"这件事**总得有人做**——不管是在 NpcDetail 做（现状）还是挪到 llm-profile 里做，这一步躲不掉。
2. **让 llm-profile 保持"纯函数"**：`收文本 → 出 JSON`，它不需要知道论坛数据结构、不需要知道 localStorage。好处是：能单独测试、职责单一、prompt 长什么样一目了然。
3. 如果反过来（函数内部自己读库），功能上也能跑，但 llm-profile 就被迫"懂业务"了，以后改数据格式还得改它，很脏。

**一句话结论**：必要性 ≈ 0（性能/功能角度无所谓）；设计价值 = 100 分（可维护性角度，值得保留）。

---

## Q4：Delete 我已经做到了？原理是啥？emit 跳转因为权限做不到，对吗？

### 4.1 Delete 是怎么"内部"做到的（新手版）

先理解一个关键背景：**同一份论坛数据，存在两个"地方"**：

```
┌─ localStorage（仓库，持久保存）─────────────┐
│  ai_forums_data = [论坛{帖子, followedNPCs,  │
│                      npcProfiles 档案}…]     │
└───────────────────────────────────────────┘
┌─ App.vue 内存（页面打开时从仓库拷一份副本）──┐
│  dbStore.forums（左侧监视网列表看的是这一份） │
└───────────────────────────────────────────┘
```

App.vue 只在启动时读一次仓库（`dbStore.forums = getForums()`），之后它操作的都是**内存副本**，改完再整份写回仓库。

你点 Delete 时，NpcDetail 干了两件事：

```
① 直接去仓库（localStorage）：
   删掉 forum.npcProfiles[npc]（档案没了）
   + 把 npc 从 followedNPCs 里划掉
   → 数据层面：删干净了

② 向爸爸喊话：emit('unfollow', npc)
   → App.vue 早就接了这根电话线（@unfollow="toggleFollowNPC"）
   → 爸爸听到后立刻更新自己的内存副本
   → 左侧监视网列表马上刷新（这个 NPC 消失了）
```

**为什么必须有 ②？** 因为 NpcDetail 改的是仓库（localStorage），**App.vue 内存里的副本不会自己跟着变**。不喊话，左侧列表要等刷新页面才更新。

**为什么 NpcDetail 能"直接碰" localStorage？** 因为 `getForums() / saveForums()` 是 db.js 里的公共工具函数，谁 import 谁用，**不涉及权限**。权限只对"别人组件内部的私有状态"存在，对公共存储不存在。

### 4.2 emit 跳转为什么"做不到"（权限/辈分版）

**你说得对。** 在"只改两个文件"的约束下，跳转确实做不到。原因：

- `currentThread`（当前看的帖子）、`currentMainView`（当前在哪个视图）这些"方向盘"都在 **App.vue 的私人房间里**（`<script setup>` 作用域的私有变量）。
- NpcDetail 是子组件，**没有钥匙**——既没作为 props 传下来，也不在 window 上，物理上摸不到。

但注意一个精确的说法：**不是 emit 本身没权限！** emit 恰恰是子组件唯一合法的"喊话通道"，我们已经喊了（`emit('jump-to-thread')`）。缺的是：

```
儿子喊：emit('jump-to-thread', threadId)   ← NpcDetail 已经在喊了
爸爸听：@jump-to-thread="…"                 ← App.vue 还没接这根线（待办 #4）
```

一句话：**儿子喊了，爸爸没回话。** 等 App.vue 那边加一行监听（收到后执行"切到论坛视图 + 设置 currentThread"），跳转就通了——技术上一行的事，只是超出了上次的修改范围。

**为什么不 hack？** 理论上可以"直接改 localStorage + `location.reload()` 整页刷新"来强行跳转，但整页刷新会白屏闪一下、所有状态重置，体验极差，不值得。

---

## ⚠️ 顺带提醒（很重要，跟 Q4 直接相关）

上面 4.1 讲的"两个副本"，藏着一个**隐患**：

> NpcDetail 把档案写进 localStorage 后，**只要 App.vue 再做任何一次 `saveForums(dbStore.forums)`（比如发新帖、Follow 别人、删帖），它就会用"内存里那份旧副本"整份覆盖仓库**——而旧副本里根本没有 npcProfiles，档案就悄悄丢了。

这也是"子组件绕过父组件直接写仓库"这种做法的代价。**正确解法**（记入待办）：
1. 让 App.vue 在每次 `saveForums` 前重新 `getForums()` 合并一次；或
2. 把"当前选中预设 + 当前论坛数据"作为 props 下传，让 NpcDetail 不直接碰仓库；或
3. 抽一个统一的数据 Store（vue reactive + 事件），大家读写同一个对象。

顺带：Q2 的 `presetId` 标签恰好不会有这个问题——因为那是 App.vue 在自己生成链路里写的，写在它自己的副本上，天然同步。

---

## 下一步建议

按 `方案.md §11.2` 待办顺序来：

| # | 事项 | 需要动的文件 | 难度 |
|---|---|---|---|
| 1 | ✏ 修改按钮（就地编辑档案） | NpcDetail.vue | ⭐ 纯内部 |
| 2 | `thread.presetId` 打戳 | App.vue + db.js 生成链路 | ⭐⭐ |
| 3 | 档案世界观改用"NPC 高频 preset" | NpcDetail.vue + llm-profile.js | ⭐⭐ 依赖 #2 |
| 4 | 统一数据同步（修隐患） | App.vue / 数据层 | ⭐⭐⭐ |
| 5 | `jump-to-thread` / `delete-npc` 接线 | App.vue | ⭐ |

推荐从 #1 开始（不碰 App.vue 就能交付），然后 #2/#4 一起做（都动生成链路和数据层，一次改完顺手把隐患修了）。

---

## Q5：thread_list / thread_detail 要不要也拆成子组件？（“NPC profile 作为发帖风格 preset”的伏笔）

**结论：拆，但不要照抄 NpcDetail 的“自取自存”模式，要学 ContactsList 的“props 下传 + emit 上报”模式。**

### 5.1 为什么值得拆

1. App.vue 已经 **2000+ 行**，一个文件里塞了 7 块区域（侧栏 / 帖子列表 / 帖子详情 / 底部控制台 / 4 个弹窗）+ 全部生成逻辑。每加一个功能都要在一大坨里找位置。
2. 帖子列表（中间栏）和帖子详情（右侧栏）本来就是两个独立 UI 域，拆开后各自的模板、computed、CSS 就近维护。
3. **关键：“把 NPC profile 载入为发帖风格 preset”这个未来需求，正好卡在“帖子详情”和“生成引擎”中间** —— 触发按钮要长在详情页（“以 TA 的风格发帖”），执行逻辑在生成链路。**有组件边界，才有干净的接缝。**

### 5.2 拆完的边界长这样

```
App.vue（导演：状态机 + 生成引擎 + 弹窗，方向盘全留在它手里）
├── ThreadList.vue     纯展示：分区 tabs + 帖子卡片
│     props: threads / sections / currentSection
│     emits: select-thread / change-section / delete-thread / switch-view
├── ThreadDetail.vue   纯展示：楼主帖 + 回复流
│     props: thread / followedNPCs
│     emits: toggle-follow / edit-section / open-reply / open-continue / delete-thread
├── ContactsList.vue（已有，就是标准答案）
├── NpcDetail.vue（已有，特殊模式）
└── BaseArea / 弹窗（暂留 App.vue，可后拆）
```

子组件只干两件事：**照着 props 渲染、把用户动作 emit 出去**。`currentThread / currentSection / currentMainView / selectedPresetId` 这些“方向盘”留在 App.vue（它们要持久化 + 联动生成引擎）。

### 5.3 为什么不能照抄 NpcDetail 的“自取自存”

NpcDetail 能“自取自存”，是因为它是**叶子页面**——档案数据只有它自己读写，没有第二个写者抢。但 Q&A 前面已经记过它的代价（双副本覆盖隐患）。

如果帖子列表/详情也“自己读 localStorage、自己改”，会踩进同一个坑而且更严重：

- 帖子数据是**主战场**：发帖、回复、删除、Follow 全在改它。**两个写者抢一份数据，必出覆盖事故**；
- 列表和详情要**实时联动**（列表点开 → 详情显示，详情回复 → 列表刷新）。走 localStorage 中转是“写后读、靠刷新”，不可控；
- props/emits 走的是**同一份内存对象引用**——改一处处处同步，天然一致。

注意：这不推翻前面“谁显示谁读”的结论。NpcDetail 是例外，不是标准。

### 5.4 未来 feature 的具体接法（为什么拆了更顺）

“把 profile 载入为发帖风格 preset”会自然拆成三段：

```
① 触发（ThreadDetail.vue）：作者区加按钮 → emit('post-as-npc', npcName)
   子组件完全不碰 preset 逻辑，保持“哑”
② 转换（新纯函数，如 utils/profileToPrompt.js）：
   profile → 一段 system prompt 文本
   收档案 JSON 出提示词，与 UI/组件无关，可单测
③ 编排（App.vue 生成引擎）：
   generateThread 时若带 npcName：
     读 forum.npcProfiles[npcName] → ② 转 prompt 块
     → 与当前预设 promptList 合并 → 正常发帖
```

好处：预设怎么加载/合并是 App.vue 的事；转换函数 NpcDetail 生成档案时也能复用；将来想把“某 NPC 风格”导出成独立预设，② 就是现成素材源。

### 5.5 迁移时的三个坑

1. **CSS 别搬错**：`.thread-detail-area` / `.post-main` 的**基础样式 NpcDetail 也在用**（它根元素就带这个 class，靠 App.vue scoped 样式渗透进去）。拆 ThreadDetail 时这两段留在公共层（App.vue 全局或独立 css），只搬各自特有的卡片/回复样式进子组件。
2. **滚动定位**：`finishAndFocusThread` 里 `document.querySelector('.thread-detail-area')` 拆完仍能找到（class 没变），但更稳的是给 ThreadDetail 挂 ref，或让它自己 watch `props.thread` 变化后滚到底部。
3. **currentSection 别顺手挪进子组件**：它被 `cursor` 的 deep watch 持久化（刷新还原），挪进子组件局部状态会丢持久化。留在 App.vue 当“受控 props”，子组件只 emit 变更。

### 5.6 更进一步（可选）

将来 App.vue 再长胖，可把生成链路抽成 `src/composables/useForumEngine.js`，甚至把论坛数据抽成全局 reactive store（`useForumStore`），一劳永逸修掉双副本隐患。这属于“想清楚再上”的进阶项，先拆两个组件就够用了。
