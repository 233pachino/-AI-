# NPC 活化 · M1–M6 实施流程图

> 依据 `NPC活化方案.md` 制作。每个里程碑含：流程图（mermaid，支持 GitHub/VSCode/Obsidian 渲染）、
> 输入→输出、验收标准。
> ASCII 版总览见文末（任何环境可读）。

---

## 总览：里程碑依赖关系

```mermaid
flowchart LR
    M1["M1 工具层<br/>characterPool.js<br/>骰子/入库/共现"]
    M2["M2 LLM层<br/>种子池工厂<br/>演员表注入"]
    M3["M3 数据层<br/>db.js 字段<br/>老存档兜底"]

    M1 --> M4
    M2 --> M4
    M3 --> M4

    M4["M4 编排层<br/>App.vue 发帖链路<br/>掷骰→注入→记账<br/>角色池弹窗 UI"]
    M4 --> M5["M5 回填层<br/>Profile→池子回填<br/>speech 激活"]
    M5 --> M6["M6 验证清单<br/>行为回归 + 构建"]

    classDef done fill:#d1fae5,stroke:#059669,color:#064e3b;
    classDef wip fill:#fef3c7,stroke:#d97706,color:#78350f;
    class M1,M2,M3 wip
    class M4,M5,M6 wip
```

```
M1 工具层 ──────────┐
M2 LLM 层 ──────────┼──▶ M4 编排层 ──▶ M5 回填层 ──▶ M6 验证
M3 数据层 ──────────┘   （M1/M2/M3 可并行，M4 聚合）
```

---

## M1 · 工具层 `src/utils/characterPool.js`（新建）

```mermaid
flowchart TD
    A["新建 characterPool.js<br/>（纯函数，零依赖）"] --> B["normalizePool<br/>字段校验兜底<br/>id/speech/traits/tags/weight"]
    B --> C["ensurePool<br/>老存档无字段 → 空池结构<br/>{seedBuiltAt:0, characters:[], relations:{}}"]
    C --> D["rollActors 骰子算法<br/>（纯前端 random，零 token）"]
    D --> D1["基础权重 = c.weight<br/>（0 = 沉睡不参抽）"]
    D1 --> D2["关注加成<br/>followedNPCs 含此人 → ×3"]
    D2 --> D3["冷却惩罚<br/>lastSeenAt 在 3 帖窗口内 → ×0.2"]
    D3 --> D4["题材匹配<br/>卡片tags ∩ 角色tags 重合 n 个<br/>→ ×(1 + 0.5n)"]
    D4 --> D5["Math.random() 加权抽 3~8 人<br/>不重复"]
    D5 --> E["增量入库<br/>scanThreadForNewChars(thread)<br/>作者不在池 → 入库 weight=5"]
    E --> E1{池满 100?}
    E1 -->|是| E2["淘汰 weight 最低<br/>且最久未露面者"]
    E1 -->|否| E3["直接追加"]
    E2 --> F["共现矩阵 updateRelations<br/>同帖登场角色两两 +1<br/>只保留 Top N 对"]
    E3 --> F
    F --> G["✅ 验收：<br/>node 单测权重分布/去重/冷却/入库/淘汰"]

    classDef f fill:#dbeafe,stroke:#2563eb;
    classDef op fill:#fef3c7,stroke:#d97706;
    classDef d fill:#fee2e2,stroke:#dc2626;
    class A,B,C f
    class D,D1,D2,D3,D4,D5,E,E2,E3,F op
    class E1 d
```

| 项 | 内容 |
|---|---|
| 输入 | forum 对象 + 可选 cardTags / followedNPCs |
| 输出 | 演员名单 `[{name, authorTag, speech, traits}]`、更新后的池子 |
| 验收 | ① 加权分布符合预期 ② 无重复抽人 ③ 冷却角色概率骤降 ④ 池满淘汰生效 ⑤ 新角色自动入库 |

---

## M2 · LLM 层 `src/services/llm.js`

```mermaid
flowchart TD
    A["新增 generateCharacterSeedPool(preset)<br/>（走统一管道：getSettings + createConfiguredEngine + executeLlmCall）"] --> B["遍历 preset.promptList<br/>提取世界知识（序列化全部块）"]
    B --> C{存在命名规则块?<br/>name_rule / name_rules<br/>/ 含'命名'的 core 块}
    C -->|是| D["规则原文塞入生成 prompt<br/>⚠️ 一次性消费<br/>入库后名字为定值"]
    C -->|否| E["通用命名要求<br/>（避开网文高频字）"]
    D --> F["组装 System Prompt：<br/>世界知识 + 命名规则 +<br/>输出 30~50 个角色<br/>{name, authorTag, speech, traits, tags}"]
    E --> F
    F --> G["executeLlmCall 记用量"]
    G --> H{解析成功且<br/>角色数 30~50?}
    H -->|否| I["抛错提示重试"]
    H -->|是| J["normalize 补字段<br/>id / weight=10 / tags 数组化"]
    J --> K["generateForumThread / generateAIReplies<br/>新增 actorList 参数"]
    K --> L["演员表注入 user_trigger 开头<br/>每人一行: 名字|简介|口头禅|性格"]
    L --> M["bottom_anchor 追加:<br/>【演员表角色必须自然登场】"]

    classDef f fill:#dbeafe,stroke:#2563eb;
    classDef op fill:#fef3c7,stroke:#d97706;
    classDef d fill:#fee2e2,stroke:#dc2626;
    class A,B,D,E,F,J,K,L,M f
    class G op
    class C,H d
```

| 项 | 内容 |
|---|---|
| 输入 | 当前选中预设（含 name_rules 块时自动携带） |
| 输出 | `generateCharacterSeedPool → {characters:[...]}`；生成/回复函数支持 actorList |
| 验收 | ① 种子池名字风格贴合命名规则 ② 无网文塑料名 ③ 演员表出现在 user_trigger 头部 ④ 旧调用（无 actorList）不破坏 |

---

## M3 · 数据层 `src/utils/db.js`

```mermaid
flowchart TD
    A["createForum() 初始化"] --> B["newForum 新增字段:<br/>characterPool = {<br/>  seedBuiltAt: 0,<br/>  characters: [],<br/>  relations: {}<br/>}"]
    B --> C["老存档兼容：<br/>无字段时 ensurePool 空池兜底<br/>（getForums 深拷贝天然支持）"]
    C --> D["持久化零改动:<br/>随 forums.json 整体落盘"]
    D --> E["✅ 验收：<br/>新建存档含空池字段<br/>老存档读取不报错"]

    classDef f fill:#dbeafe,stroke:#2563eb;
    classDef op fill:#fef3c7,stroke:#d97706;
    class A,B,C,D f
    class E op
```

---

## M4 · 编排层 `src/App.vue`（最重里程碑）

```mermaid
flowchart TD
    A["发帖链路改造<br/>generateThread / submitReply"] --> B{帖子来源?}
    B -->|自动发帖| C["pickAutoPostCard 抽分区卡"]
    B -->|人工发帖| D["小演员表 3 人<br/>（可在弹窗关闭）"]
    C --> E["rollActors 掷骰<br/>卡tags × 角色tags 联动"]
    D --> E
    E --> F["演员表注入 userTrigger<br/>（user_trigger 开头）"]
    F --> G["generateForumThread<br/>带 actorList"]
    G --> H["帖子落地 addThreadToForum"]
    H --> I["账本更新:<br/>scanThreadForNewChars 入库<br/>登场角色 appearsCount+1 / lastSeenAt=now"]
    I --> J["updateRelations 共现矩阵"]
    J --> K["角色池管理弹窗 UI<br/>（独立入口按钮 👥）"]
    K --> K1["列表: 搜索/排序/只看关注<br/>weight 编辑/启用开关/删除"]
    K --> K2["🧬 读取世界知识生成角色池<br/>→ M2 工厂 → 覆盖确认"]
    K --> K3["➕ 手动添加角色"]
    K --> K4["🗑 清空角色池"]
    K --> K5["⚙ 骰子参数:<br/>参与人数 3~8 / 关注倍率 / 冷却窗口"]

    classDef f fill:#dbeafe,stroke:#2563eb;
    classDef op fill:#fef3c7,stroke:#d97706;
    classDef d fill:#fee2e2,stroke:#dc2626;
    class A,C,D,E,F,G,H,I,J,K,K1,K2,K3,K4,K5 f
    class B d
```

| 项 | 内容 |
|---|---|
| 输入 | 存档 + 卡池 + 角色池 + 玩家操作 |
| 输出 | 带演员表的帖子；更新后的池子与关系矩阵；角色池弹窗 |
| 验收 | ① 发帖后演员表中角色出现在回复里 ② 新角色入库 ③ 关注 NPC 冒泡率明显高 ④ 弹窗编辑即时落盘 ⑤ 人工发帖不崩 |

---

## M5 · 回填层 `NpcDetail.vue` + `llm-profile.js`

```mermaid
flowchart TD
    A["NpcDetail 一键生成 Profile"] --> B{角色池中存在该 NPC?}
    B -->|是| C["speech / personality / traits<br/>回填池子对应角色<br/>（speech 从此被演员表消费）"]
    B -->|否| D["以 profile 为底新增入库<br/>weight=8 起步"]
    C --> E["followedNPCs 中的角色<br/>weight +10 关注加成"]
    D --> E
    E --> F["✅ 验收：<br/>生成 profile 后再发帖<br/>该角色开口带口头禅"]

    classDef f fill:#dbeafe,stroke:#2563eb;
    classDef d fill:#fee2e2,stroke:#dc2626;
    class A,C,D,E,F f
    class B d
```

---

## M6 · 验证清单

```mermaid
flowchart TD
    A["启动 dev 服务<br/>选择存档"] --> B["👥 角色池弹窗<br/>🧬 生成种子池"]
    B --> C{生成成功且<br/>30~50 人?}
    C -->|否| D["检查 API/预设/命名规则块<br/>重试"]
    C -->|是| E["连续自动发帖 10 帖<br/>（卡片池随机）"]
    E --> F{池中角色反复登场<br/>且无重名路人?}
    F -->|否| G["检查演员表注入位置<br/>/ 权重是否过低"]
    F -->|是| H{关注 NPC 冒泡频率<br/>明显高于路人?}
    H -->|否| I["调关注倍率 ×3→×5"]
    H -->|是| J{同一角色不连续<br/>两帖露脸?}
    J -->|否| K["调冷却窗口"]
    J -->|是| L{上班摸鱼吐槽区帖<br/>社畜标签角色更多?}
    L -->|否| M["检查 tags 与卡片联动"]
    L -->|是| N["关系矩阵累积<br/>（二期可画关系图）"]
    N --> O["回归: 人工发帖 / 续写 / 回复<br/>全部正常"]
    O --> P["npm run build 通过<br/>✅ 交付"]

    classDef f fill:#dbeafe,stroke:#2563eb;
    classDef op fill:#fef3c7,stroke:#d97706;
    classDef d fill:#fee2e2,stroke:#dc2626;
    class A,B,E,H,J,L,N,O,P f
    class C,F,I,K,M d
```

---

## 里程碑依赖与并行建议

| 里程碑 | 依赖 | 并行性 |
|---|---|---|
| M1 工具层 | 无 | ✅ 可与 M2/M3 并行 |
| M2 LLM 层 | 无（工厂独立；演员表签名需与 M1 的 rollActors 输出对齐，约定好即可并行） | ✅ |
| M3 数据层 | 无 | ✅ |
| M4 编排层 | M1 + M2 + M3 | 串行聚合 |
| M5 回填层 | M4（依赖发帖链路产生池数据） | 可穿插 |
| M6 验证 | 全部 | 收尾 |

## 变更文件一览

| 文件 | 里程碑 |
|---|---|
| `src/utils/characterPool.js`（新建） | M1 |
| `src/services/llm.js` | M2 |
| `src/utils/db.js` | M3 |
| `src/App.vue` | M4 |
| `src/components/NpcDetail.vue` / `src/services/llm-profile.js` | M5 |
| `data/forums.json`（运行时自动） | M4/M5 |
| `预设 - 简单存档/preset - name_rules.txt` | M2 建池时自动携带（只读消费） |
