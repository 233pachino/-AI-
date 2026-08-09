# NPC 活化方案：NPC 生成矩阵 + 骰子机制（存档绑定版 · V2）

> 目标：让论坛 NPC 真正"活"起来——帖间关联、重点 NPC 反复冒泡、speech_style 有辨识度。
> V2 更新（按玩家反馈）：NPC 档案收敛为单字段 description（50~100 字，含背景+speech_style）；
> 默认生成 25 个；每次发帖随机抓取 3~12 人；重点 NPC = 玩家 follow 的目标。
> 启发来源：`预设 - 狐神/技术讲解.md`（阶段一/二分离、按卡缓存、注入双路径）、
> `预设 - 简单存档/preset - name_rules.txt`（命名规则一次性结构化消费）。

---

## 一、现状痛点与根因

| 痛点 | 根因 | 结构性解法 |
|------|------|-----------|
| name_rule 写了没用 | 命名规则在每轮提示词里"靠 LLM 自觉遵守"，是软约束 | 规则只消费一次（建池时），入库后名字是**定值** |
| 帖与帖无关联、重复类型角色 | 每轮发帖 LLM 从零"造人"，无记忆 | NPC 池：发帖只**选人**，不造人 |
| 关注的重点 NPC 不冒泡 | 无机制把 NPC 带回场 | 骰子 + 关注加成（followedNPCs ×3） |
| profile.speech 是死数据 | 生成档案后无人消费 | description 含 speech_style，每轮进 prompt |

---

## 二、数据模型（轻量版）

### 2.1 NPC 池（挂在 forum 上，随存档持久化）

```js
forum.npcPool = {
  generatedAt: 0,          // 生成矩阵时间戳（0 = 未生成）
  characters: [            // 上限 100，饱和后不增长
    {
      id: 'npc_xxx',
      name: '无望思归·吴穹',        // ⚠️ 定值：LLM 禁止改名
      description: '洗剑阁守剑人，沉默寡言，只对剑话多。口头禅："风起了，剑要回鞘了。"',  // 50~100字：背景+speech_style
      lastSeenAt: 0,       // 最后登场时间戳（冷却用，不连续两帖）
      appearsCount: 0,     // 累计登场次数（展示排序用）
    },
  ],
}
```

- **重点 NPC** = `followedNPCs` 名单中的角色（玩家 follow 即重点，**生成时默认全部非重点**）
- 没有 tags / traits / weight 字段——权重完全由「follow 加成 × 冷却惩罚」决定，保持最简

### 2.2 NPC 生成预设（全局存储，跨存档复用）

```js
// localStorage: 'ai_forum_npc_gen_preset'（textarea 可编辑，参考预设编辑器风格）
```
- 默认内容为一段引导语（可改），生成矩阵时自动拼接：
  1. 玩家编辑的 NPC 生成预设原文
  2. 当前选中预设的世界知识（自动附加）
  3. 当前选中预设中的命名规则块（name_rules 等，**一次性消费**）

---

## 三、生成矩阵（LLM 一次性构建，按钮触发）

- 按钮：「🧬 读取预设，生成 NPC 生成矩阵」
- 参数：生成数量（**默认 25**，可选 10~50）+ 可编辑生成预设
- 输出：`{ "characters": [ { "name": "...", "description": "..." } ] }`
  - description 严格 50~100 字，必须包含：背景一句话 + speech_style（口头禅/说话风格）
- 写入 `forum.npcPool`（覆盖需 confirm），`generatedAt = now`
- 成本：25 人 ≈ 2~2.5k tokens 输出，一次性，按存档缓存

---

## 四、骰子机制（纯前端 random，零 token）

```js
function rollActors(forum, { min = 3, max = 12 }) {
  const pool = forum.npcPool.characters;
  const now = Date.now();
  // 权重 = 关注加成 × 冷却惩罚
  const weighted = pool.map(c => {
    let w = 1;
    if (followedNPCs.includes(c.name)) w *= 3;        // 重点 NPC 常冒泡
    if (now - c.lastSeenAt < COOL_DOWN_MS) w *= 0.2;  // 刚露脸 → 冷却
    return { c, w };
  });
  const targetCount = min + Math.floor(Math.random() * (max - min + 1)); // 3~12 随机
  // 加权随机抽 targetCount 个不重复
  ...
}
```

- 抓取人数：每帖随机 3~12 人（≈ 300~900 字注入，预算可控）
- 参数可在弹窗内调整（范围 / 关注倍率 / 冷却窗口）

---

## 五、注入方式（放 user_trigger 开头，不放结尾 recall）

```xml
<current_task>
【当前任务：发布新帖】
请生成一篇属于【上班摸鱼吐槽区】分区的帖子。
分区说明：社畜集结地：老板、KPI、加班、职场奇葩事。

【本贴演员表】（骰子钦点 3~12 人，以下角色必须自然登场，楼主或回复者皆可）：
- 无望思归·吴穹：洗剑阁守剑人，沉默寡言，只对剑话多。口头禅："风起了，剑要回鞘了。"
- 三指抠门·陈瞎子：江湖郎中，精于算计。口头禅："三文钱，包好。"
- 铁口直断·秦九：摆摊算命，毒舌但准。口头禅："此卦，凶。"

说话必须贴合各自人设与口头禅，禁止演员表之外的角色抢戏。
</current_task>
```

- 底部锚点（bottom_anchor）追加"演员表角色必须登场"，双保险
- 生成后软校验（可选二期）：统计登场率，低登场角色微调

---

## 六、帖子落地后的账本更新

1. 登场角色：`appearsCount + 1`、`lastSeenAt = now`
2. **增量入库（开关，默认关）**：作者不在池 → 自动入池（description 占位"待完善档案"，上限 100）
3. 存档持久化（saveForums）

---

## 七、UI 设计（NPC 矩阵弹窗，入口在 [自动发帖] 下方）

```
🧬 NPC 生成矩阵（参考系统设置风格，上下定格 + 中部滚动）   [关闭]
────────────────────────────────────────────────
┌─ 生成控制区 ────────────────────────────────────┐
│ NPC 生成预设（可编辑 textarea，4~6 行）           │
│ 生成数量: [25]（10~50）                          │
│ [🧬 读取预设，生成 NPC 生成矩阵]                   │
└────────────────────────────────────────────────┘
────────────────────────────────────────────────
📊 统计条：共 25 位 ｜ 重点 2 ｜ 上限 100 ｜ 生成于 yyyy-mm-dd
────────────────────────────────────────────────
🔍 [搜索]  ☑ 只看重点  排序: [登场次数/最近登场/名字]
────────────────────────────────────────────────
☆ 重点 NPC（follow 目标）：                        ← 分组一
  [无望思归·吴穹] description 摘要...  [登场 12] [取消follow] [删]
  ...
○ 非重点 NPC：                                     ← 分组二
  [三指抠门·陈瞎子] description 摘要...  [登场 5] [follow] [删]
  ...
────────────────────────────────────────────────
[➕ 手动添加 NPC]  [🧬 重新生成矩阵]  [🗑 清空]
────────────────────────────────────────────────
⚙ 骰子参数：抓取范围 [3]~[12] ｜ 关注倍率 [3] ｜ 冷却窗口 [3帖]
[保存并关闭]
```

- **重点/非重点分组**：重点 = followedNPCs 命中（与通讯录/NpcDetail 同一数据源，双向同步）
- 列表内可直接 follow / 取消 follow（同步现有 followedNPCs 机制）
- description 过长在列表折叠显示，点击展开全量

---

## 八、涉及文件（实施清单）

| 文件 | 改动 |
|------|------|
| `src/utils/npcPool.js`（新） | normalize、ensure、rollActors 骰子、增量入库（开关）、冷却 |
| `src/services/llm.js` | 新增 `generateNpcMatrix(preset, npcGenPreset, count)`；`generateForumThread` / `generateAIReplies` 增 `actorList` 参数 |
| `src/utils/db.js` | `createForum` 初始化 `npcPool` 空结构；NPC 生成预设存取（`ai_forum_npc_gen_preset`） |
| `src/App.vue` | 左侧栏 [自动发帖] 下方加 [🧬 NPC矩阵] 按钮；发帖/跟帖链路接入 rollActors + 注入；落地记账；NPC 矩阵弹窗 UI |
| `src/components/NpcDetail.vue` / `llm-profile.js` | profile 生成后回填池子 description（可选 M5） |

---

## 九、实施里程碑（M1~M6）

1. **M1 工具层**：`npcPool.js`（normalize / ensure / rollActors / 冷却 / 增量入库开关）
2. **M2 LLM 层**：`generateNpcMatrix(preset, npcGenPreset, count)`（自动携带命名规则块）；生成/回复函数支持 actorList
3. **M3 数据层**：db.js 默认字段 + 全局 NPC 生成预设存取 + 老存档兜底
4. **M4 编排层**：App.vue 发帖/跟帖链路接入（掷骰 → 注入 → 落地记账）；NPC 矩阵弹窗 UI（生成控制区 + 分组预览 + follow 同步 + 骰子参数）
5. **M5 回填层**：profile → 池子 description 回填（可选，激活 profile 消费）
6. **M6 验证清单**：生成矩阵 → 连续发 10 帖 → 池中角色反复登场 / 重点 NPC 冒泡率高 / 冷却生效 / 回归人工发帖续写回复 / build 通过

---

## 十、风险与权衡

1. **演员不登场**：LLM 可能无视演员表 → user_trigger 开头 + 底部锚点双保险；不做硬校验重试（成本优先）
2. **Token 成本**：生成矩阵一次性 ~2.5k；每轮演员表 300~900 字；可控
3. **与自动发帖卡片叠加**：卡片分区 → 演员表（可选按卡片描述过滤 npc 池，V3 增强）
4. **人工发帖**：默认注入小演员表（3~5 人），可在弹窗关闭
5. **老存档**：无 npcPool → 空池兜底，行为不变，点「生成矩阵」即激活
