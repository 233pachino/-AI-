# Q&A2：预设/模块自主选择入口全盘点

> 用途：梳理当前代码中所有"自主选择 preset / 勾选预设模块"的 UI 入口，
> 及其对应的按钮、函数、生效范围。配套文档：`Q&A.md`、`NPC活化方案.md`。

---

## 一、总览：4 个勾选入口 + 1 个预设下拉 + 1 个无勾选按钮

| # | 入口（UI 位置） | 勾选对象 | 默认 | 存储位置 | 影响的按钮 / 函数 |
|---|---|---|---|---|---|
| A | 自动发帖弹窗 · 📚 预设模块 | 预设模块（enabled 且非占位符） | 全选 | `forum.autoPostBlockIds`（存档绑定） | 「🚀 确认执行」→ `startAutoPostSequence` → `generateThread`(自动模式) → `generateForumThread(blockFilter)` → `assemblePromptPipeline` |
| B1 | NPC 弹窗 · 📖 NPC 生成指导页 · 📚 预设模块 | 同上（自动排除 json_structure / bottom_anchor） | 全选 | 临时（每次生成携带） | 「📖 生成NPC指导」→ `handleGenerateNpcGuide` → `generateNpcGuide(preset, system, blocks)` → `serializePresetForLlm(onlyIds)` |
| B2 | NPC 弹窗 · 🧬 NPC 生成页 · 📚 预设模块 | 同上（与 B1 共享勾选状态） | 全选 | 临时 | 「🧬 生成NPC」→ `handleGenerateNpcMatrix` → `generateNpcMatrix(preset, npcGenPreset, count, system, blocks)` |
| C | NpcDetail 弹窗 · 🎭 生成 NPC 档案 | 预设模块（全部，含占位符展示） | 仅 role + history | 临时 | 「✨ 生成档案」→ `confirmGenerate` → `doGenerate` → `generateNpcProfile({selectedPrompts})`（独立链路，不走 pipeline） |
| D | 系统设置 · 预设编辑器 | 每个 prompt 项的 `enabled` 开关 | 预设自带 | `localStorage`（预设本体） | **全局生效**：所有链路的 `filter(p => p.enabled)` 基础过滤 |
| E | NPC 弹窗 / 自动发帖弹窗 顶部信息条 · 📖 读取预设 | 选择**预设本身**（不是模块） | 当前预设 | 全局 `selectedPresetId` | 决定 A/B1/B2 读取哪一套 promptList |
| F | 自动发帖弹窗 · 🧠 读取世界知识生成分区 | **无勾选**，全量序列化 | — | — | → `generateAutoPostCards(preset)`（`serializePresetForLlm(preset)` 全部块） |

---

## 二、逐入口详解

### A. 自动发帖弹窗「📚 预设模块」
```
UI：自动发帖弹窗 → 折叠区「📚 预设模块（x/y · 点击展开，选择发帖读取的知识）」
勾选：preset.promptList.filter(b => b.enabled && b.type !== 'placeholder')   ← 含 json_structure / bottom_anchor / writing_style
默认：全选（首次）或存档已保存的勾选
存储：forum.autoPostBlockIds（随存档，各存档独立）
生效：仅【自动发帖】（话题框留空）—— generateThread 中
      blockFilter = isAutoMode ? forum.autoPostBlockIds : null
链路：generateForumThread(..., blockFilter) → assemblePromptPipeline
      → 过滤检查在 bottom_anchor 特殊处理【之前】：勾选什么就发送什么，取消的块（含 bottom_anchor）绝不注入
隔离：人工发帖 / 续写 / AI 跟帖 一律 blockFilter=null（全量），不受本勾选影响
```

### B. NPC 生成矩阵弹窗（B1 指导 / B2 生成，共享勾选）
```
UI：NPC 弹窗 → 左导航「📖 NPC 生成指导」或「🧬 NPC 生成」→「📚 预设模块」
勾选：preset.promptList.filter(b => b.enabled && b.type !== 'placeholder'
      && !['json_structure', 'bottom_anchor'].includes(b.name))        ← 发帖格式块自动排除
默认：全选（切换预设时重置）
存储：临时（不落盘，随 generate emit 携带）
B1 链路：emit('generate-guide', { system, blocks }) → handleGenerateNpcGuide
        → generateNpcGuide(preset, system, blocks) → serializePresetForLlm(onlyIds)
B2 链路：emit('generate', { count, system, blocks }) → handleGenerateNpcMatrix
        → generateNpcMatrix(preset, npcGenPreset, count, system, blocks) → serializePresetForLlm(onlyIds)
附带：两页各有一个可编辑 System 指令（全局存储 ai_forum_npc_system / ai_forum_npc_guide_system）
```

### C. NpcDetail「🎭 生成 NPC 档案 · 选择世界观来源」（原有功能）
```
UI：NPC 档案页 → 生成档案按钮 → 弹窗（预设下拉 + prompts 勾选）
默认：role + history（推荐项，其余用户自选）
链路：confirmGenerate → doGenerate → generateNpcProfile({ selectedPrompts })
      llm-profile.js 独立实现，不走 assemblePromptPipeline
注意：占位符（history/user_trigger）也展示，但 content 为空时不会被发送
```

### D. 系统设置 · 预设编辑器（全局基础开关）
```
UI：系统设置 → 预设管理 → 选中预设 → 提示词发送流 每项的 enabled ✔
生效：所有链路的底层过滤 ——
  · assemblePromptPipeline:  activePrompts = promptList.filter(p => p.enabled)
  · A/B 勾选区:               b.enabled 过滤（disabled 的模块根本不进入勾选区）
  · C 档案弹窗:                p.enabled 为 false 时 checkbox 置灰不可选
```

### E. 顶部信息条「📖 读取预设」下拉
```
位置：NPC 弹窗 / 自动发帖弹窗 顶部（📦 绑定存档 ｜ 📖 读取预设）
对象：预设本身（非模块）
绑定：全局 selectedPresetId —— 弹窗内切换与主界面「当前预设」同步
作用：决定 A/B1/B2 读取哪一套 promptList 做勾选与发送
```

### F. 自动发帖弹窗「🧠 读取世界知识生成分区」（无勾选）
```
UI：自动发帖弹窗 → 卡片池工具行 → 「🧠 读取世界知识生成分区」
链路：generateAutoPostCards(preset) → serializePresetForLlm(preset)  ← 全量序列化，无模块过滤
说明：当前唯一"全量读取"的知识提取功能；B1/B2 已有勾选，本功能暂无
```

---

## 三、LLM 层函数签名一览（谁接收模块选择）

| 函数 | 模块选择参数 | 过滤方式 | 是否受 D(enabled) 影响 |
|---|---|---|---|
| `generateForumThread` | `blockFilter`（自动发帖用） | pipeline 过滤（bottom_anchor 也受控） | 是 |
| `generateAIReplies` | `blockFilter`（当前恒 null 全量） | 同上 | 是 |
| `generateContinuationThread` | 无（全量） | — | 是 |
| `generateNpcMatrix` | `selectedBlockIds` | serialize 过滤 | 是 |
| `generateNpcGuide` | `selectedBlockIds` | serialize 过滤 | 是 |
| `generateAutoPostCards` | 无（全量序列化） | — | 是 |
| `generateNpcProfile`（llm-profile.js） | `selectedPrompts` | 只发勾选项 | 是（checkbox 置灰） |

---

## 四、当前隔离规则速查

| 路径 | 发送内容 |
|---|---|
| 🤖 自动发帖 | **全部** enabled 模块（与人工发帖一致，不受任何勾选影响） |
| ✍️ 人工发帖 / 📖 续写 / 💬 AI 跟帖 | 全部 enabled 模块 |
| 🧠 生成分区卡片 | **A 勾选的模块**（勾选区唯一归属：`generateAutoPostCards(preset, autoPostBlockIds)`） |
| 🧬 NPC 生成 / 📖 NPC 指导 | B 勾选的模块（格式块不可选）+ 命名规则块自动附加 |
| 🎭 NPC 档案 | C 勾选的模块（默认 role+history） |

> ✅ 定稿：自动发帖弹窗的「📚 预设模块」勾选区**只代表**「🧠 读取世界知识生成分区」——
> 发帖（自动/人工/续写/跟帖）一律全量发送，勾选不再影响发帖。

## 五、勾选 → 按钮绑定核查（2024 实查）

| # | 勾选区 | 绑定的按钮 / 函数 | 链路是否独立 | 勾选状态是否独立 |
|---|---|---|---|---|
| 1 | NPC 弹窗 · 📖 指导页「📚 预设模块」 | 「📖 生成NPC指导」→ `emitGuide` → `generateNpcGuide(blocks)` | ✅ 仅指导按钮消费 | ✅ **已拆分** `guideBlockIds`（2024 修正） |
| 2 | NPC 弹窗 · 🧬 生成页「📚 预设模块」 | 「🧬 生成NPC」→ `emitGenerate` → `generateNpcMatrix(blocks)` | ✅ 仅生成按钮消费 | ✅ **已拆分** `matrixBlockIds`（2024 修正） |
| 3 | NpcDetail · 🎭 档案弹窗「勾选 prompts」 | 「✨ 生成档案」→ `confirmGenerate` → `generateNpcProfile(selectedPrompts)` | ✅ 仅档案功能消费 | ✅ **完全独立**（`checkedPromptIds` 仅此弹窗使用） |
| 4 | 自动发帖弹窗「📚 预设模块」 | 「🧠 读取世界知识生成分区」→ `generateAutoPostCards(preset, autoPostBlockIds)` | ✅ 仅生成分区消费（发帖全量） | ✅ **独立**（`autoPostBlockIds` 存档绑定） |

> ✅ 全量核查（2024）：所有「预设自主选择✔」入口均已一一对应各自功能，无共享状态。
> 非模块勾选（系统设置开关 / 预设编辑器 enabled / 卡片池开关 / 骰子开关 / 只看重点）语义独立，不属本表。
