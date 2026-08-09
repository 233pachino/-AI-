// src/utils/db.js
const SETTINGS_KEY = 'ai_forum_settings';
const FORUMS_KEY = 'ai_forums_data';
const PRESETS_KEY = 'ai_forum_presets';
const IDENTITIES_KEY = 'ai_forum_identities';
const NPC_GEN_PRESET_KEY = 'ai_forum_npc_gen_preset';

// NPC 生成预设（全局，跨存档复用，弹窗内可编辑）
const defaultNpcGenPreset = `请生成真实、有趣、接地气的论坛 NPC，人物形象需贴合当前论坛的世界观与文风。\n（提示：生成时会自动附加当前选中预设的世界知识与命名规则块；如你有自定义命名规则，可直接粘贴在此处。）`;

export function getNpcGenPreset() {
  const data = localStorage.getItem(NPC_GEN_PRESET_KEY);
  return data !== null ? data : defaultNpcGenPreset;
}

export function saveNpcGenPreset(text) {
  localStorage.setItem(NPC_GEN_PRESET_KEY, text);
}

// ⚙️ NPC 生成 System 指令（全局可编辑，默认值见 llm.js 的 DEFAULT_NPC_MATRIX_SYSTEM）
const NPC_SYSTEM_KEY = 'ai_forum_npc_system';
const NPC_GUIDE_SYSTEM_KEY = 'ai_forum_npc_guide_system';

const defaultNpcSystem = `你现在是一位论坛角色设计师，负责为一个 AI 模拟论坛设计 NPC 角色矩阵。
【输入】：1. 玩家编写的 NPC 生成预设（可能是任何奇怪的自然语言）2. 论坛预设的世界知识（用户勾选的模块）3. 命名规则（若提供）。
【任务】：依据以上输入，生成数量不定的互不重复、有辨识度的 NPC。
【硬性要求】：
1. 每个 NPC 输出两个字段：name（NPC 名字，一旦生成即为定值）与 description（50~100 字，必须包含【背景】与【说话风格/口头禅】两部分）。
2. 人物必须多样化：不同职业、性格、口头禅，避免同质化。
3. 若提供命名规则，必须严格遵守；禁止网文塑料名（傲天/霸刀/凌风等）。
4. 只输出合法 JSON，禁止 Markdown 代码块，禁止多余文字。
【输出格式】：
{
  "characters": [
    { "name": "无望思归·吴穹", "description": "洗剑阁守剑人，沉默寡言，只对剑话多。口头禅：\"风起了，剑要回鞘了。\"" },
    { "name": "三指抠门·陈瞎子", "description": "江湖郎中，精于算计，三句话不离钱。口头禅：\"三文钱，包好。\"" }
  ]
}`;

const defaultNpcGuideSystem = `你现在是一位论坛角色设计顾问，负责为 AI 模拟论坛撰写一份《NPC 生成指导》。
【输入】：论坛预设的世界知识（用户勾选的模块）。
【任务】：阅读世界观，输出一份简洁实用的 NPC 设计指导，帮助后续批量生成 NPC。
【要求】：
1. 指导正文 200~300 字，必须覆盖：命名风格建议（含禁忌字词）、职业/身份分布、3~5 种典型人设原型、口头禅与说话风格设计要点。
2. 只输出一个合法 JSON 对象，禁止 Markdown 代码块，禁止多余文字。
【输出格式】：
{ "guide": "指导全文" }`;

export function getNpcSystemPrompt() {
  const data = localStorage.getItem(NPC_SYSTEM_KEY);
  return data !== null ? data : defaultNpcSystem;
}

export function saveNpcSystemPrompt(text) {
  localStorage.setItem(NPC_SYSTEM_KEY, text);
}

export function getNpcGuideSystemPrompt() {
  const data = localStorage.getItem(NPC_GUIDE_SYSTEM_KEY);
  // 旧版默认指令带「① 命名风格」坏示例（诱导非法 JSON 输出）→ 自动回退新默认
  if (data !== null && !data.includes('① 命名风格')) return data;
  return defaultNpcGuideSystem;
}

export function saveNpcGuideSystemPrompt(text) {
  localStorage.setItem(NPC_GUIDE_SYSTEM_KEY, text);
}

// ================= X. 玩家身份管理 =================
const defaultIdentities = [
  { id: 'id_1', name: '平平无奇的路人', desc: '默认身份，19岁大学生。' },
];

export function getIdentities() {
  const data = localStorage.getItem(IDENTITIES_KEY);
  return data ? JSON.parse(data) : defaultIdentities;
}

export function saveIdentities(identities) {
  localStorage.setItem(IDENTITIES_KEY, JSON.stringify(identities));
}

// ================= 1. API 设置 =================
export function getSettings() {
  const defaultSettings = {
    apiKey: '', baseURL: 'https://api.deepseek.com', model: 'deepseek-chat', 
    contextThreadCount: 10,
    enableDebugDownload: false,
    useContentMax: false,
    // 🎲 NPC 骰子参数
    npcActorMin: 3,        // 每帖抓取最少人数
    npcActorMax: 12,       // 每帖抓取最多人数
    npcManualMin: 3,       // 人工发帖/回帖注入最少人数
    npcManualMax: 5,       // 人工发帖/回帖注入最多人数
    npcFollowBoost: 3,     // 重点 NPC 关注倍率
    npcCoolDownPosts: 3,   // 冷却窗口（帖数，同一 NPC 窗口内权重骤降）
    npcCoolDownFactor: 0.2,// 冷却倍率（窗口内权重 ×0.2；1 = 无惩罚）
    npcInjectManual: true, // 人工发帖/回帖也注入演员表
    npcAutoGrow: false,    // 增量入库开关（帖中新作者自动进池）
  };
  const data = localStorage.getItem(SETTINGS_KEY);
  return data ? { ...defaultSettings, ...JSON.parse(data) } : defaultSettings;
}
export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

// ================= 2. 预设 Prompt 管理 =================
const defaultPreset = {
  id: 'preset_1',
  name: '日常生活',
  promptList: [
    {
      id: 'p1', name: 'role', role: 'system', enabled: true, type: 'core',
      content: '你是一个高拟真度的中文互联网论坛模拟器。你需要生成真实、有趣、接地气的论坛帖子与回复，完美模拟当代网友的精神状态。'
    },
    {
      id: 'p2', name: 'sections', role: 'system', enabled: true, type: 'core',
      content: '支持的板块：血缘区（家庭故事）、搞笑生活区（趣事囧事）、修仙界（玄幻幻想）、综合区（杂谈讨论）。'
    },
    {
      id: 'p3', name: 'writing_rules', role: 'system', enabled: true, type: 'core',
      content: '1. 细节与画面感：楼主的正文禁止通篇大论，必须包含具体的事件细节、心理活动或动作描写。\\n2. 网友画像：回复不要千篇一律的夸赞，包含暴躁老哥、理中客、复读机等多样人设。\\n3. 文本禁令：禁止使用“一丝”、“不易察觉”等AI翻译腔词汇。禁止输出任何Markdown代码块前缀。\\n4. 长度控制：回复数量必须严格保持在 6 到 12 条之间。'
    },
    {
      id: 'json_safe_default', name: 'json_structure', role: 'system', enabled: true, type: 'core',
      content: `你必须且只能输出合法的 JSON 对象，格式如下：
{
  "_thought": "1. 总结当前 user_trigger 要求的主题与风格。2. 对比上文历史，明确每个帖子的独立性，摈弃非相关设定内容与情节。3. 思考帖内的戏剧性冲突、楼主的人设，以及规划哪几种网友来回复。（此项必须最先输出！）",
  "title": "帖子标题",
  "author": "楼主昵称",
  "authorTag": "可选简介",
  "section": "板块名",
  "timestamp": "YYYY-MM-DD HH:mm:ss",
  "content": "楼主正文内容",
  "miniSum": "对本帖的核心剧情脉络与核心人物状态做精简摘要（200字以内），作为后期缓存折叠的关键回忆体。",
  "stats": {"likes":123,"comments":12,"shares":5},
  "replies": [
    {
      "floor": 1,
      "author": "网友昵称",
      "timestamp": "YYYY-MM-DD HH:mm:ss",
      "content": "评论内容",
      "quote": null
    },
    {
      "floor": 2,
      "author": "另一个网友",
      "timestamp": "YYYY-MM-DD HH:mm:ss",
      "content": "回复内容",
      "quote": {
        "floor": 目标楼层数字,
        "author": "目标作者名",
        "content": "目标发言的简短截取..."
      } 
    }
  ]
}`
    },
    {
      id: 'ph_history', name: 'history', role: 'user', enabled: true, type: 'placeholder', content: ''
    },
    {
      id: 'ph_trigger', name: 'user_trigger', role: 'user', enabled: true, type: 'placeholder', content: ''
    },
    {
      id: 'anchor_default', name: 'bottom_anchor', role: 'system', enabled: true, type: 'core',
      content: '禁止使用“一丝”、“不易察觉”等AI翻译腔词汇。禁止输出任何Markdown代码块前缀。\n正文：回复 大约为 7 ：3。\n正文+回复不要超过1500字！'
    }
  ]
};

export function getPresets() {
  const data = localStorage.getItem(PRESETS_KEY);
  if (data) {
    const parsed = JSON.parse(data);
    // 兼容防报错：如果发现本地预设没有 promptList 字段，直接用新格式覆盖
    if (!parsed[0] || !parsed[0].promptList) {
      console.warn("检测到旧版预设格式，自动重置为新版模块化预设");
      savePresets([defaultPreset]);
      return [defaultPreset];
    }
    // 静默迁移：剔除旧版 topic_guide 残留块（自动发帖已不再依赖大纲标引库）
    let changed = false;
    parsed.forEach(p => {
      if (p.promptList && p.promptList.some(x => x.name === 'topic_guide')) {
        p.promptList = p.promptList.filter(x => x.name !== 'topic_guide');
        changed = true;
      }
      // 静默修复：json_structure 模板里 replies 首对象缺 '}' 的语法错误（会诱导 LLM 输出坏 JSON）
      if (p.promptList) {
        p.promptList.forEach(x => {
          if (x.name === 'json_structure' && typeof x.content === 'string') {
            const fixed = x.content.replace(
              '"content": "评论内容",\n      "quote": null\n    {\n      "floor": 2,'.replace(/\\n/g, '\n'),
              '"content": "评论内容",\n      "quote": null\n    },\n    {\n      "floor": 2,'.replace(/\\n/g, '\n')
            );
            if (fixed !== x.content) { x.content = fixed; changed = true; }
          }
        });
      }
    });
    if (changed) savePresets(parsed);
    return parsed;
  }
  return [defaultPreset];
}

export function savePresets(presets) {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
}

// ================= 3. 论坛数据管理（真文件存储版） =================
// 论坛数据是"资产"（含头像图片，会突破 localStorage 5MB 上限），
// 落盘到项目根目录 data/forums.json；其余小数据（设置/预设/皮套/用量）继续留 localStorage。
// 对外签名保持不变：getForums() 同步返回、saveForums() 同步接收，
// 内部实现为"内存缓存 + 异步 POST 落盘"，所有调用方零改动。

let forumsCache = null; // null = 尚未从文件加载

// 启动时调用一次：从 data/forums.json 加载
// 首次启动若文件为空而 localStorage 有老数据，自动一次性迁移进文件
// 若文件存储不可用（如纯静态部署），退化为 localStorage 兜底
export async function loadForumsFromDisk() {
  try {
    const res = await fetch('/api/forums', { cache: 'no-store' });
    const text = await res.text();
    if (res.ok && text.trim() && text.trim() !== '[]') {
      forumsCache = JSON.parse(text);
    } else {
      // 文件为空：一次性把老 localStorage 数据搬进文件
      const legacy = localStorage.getItem(FORUMS_KEY);
      forumsCache = legacy ? JSON.parse(legacy) : [];
      if (legacy) {
        await persistForums();
        localStorage.removeItem(FORUMS_KEY); // 迁移完成，清掉老副本
        console.log('[db] 已将老 localStorage 论坛数据迁移到 data/forums.json');
      }
    }
  } catch (e) {
    console.warn('[db] 文件存储不可用，回退 localStorage:', e.message);
    const legacy = localStorage.getItem(FORUMS_KEY);
    forumsCache = legacy ? JSON.parse(legacy) : [];
  }
  return forumsCache;
}

// 异步落盘（fire-and-forget，不阻塞调用方）
async function persistForums() {
  try {
    await fetch('/api/forums', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(forumsCache)
    });
  } catch (e) {
    console.warn('[db] 写入 data/forums.json 失败，已退化到 localStorage:', e.message);
    try { localStorage.setItem(FORUMS_KEY, JSON.stringify(forumsCache)); } catch (_) { }
  }
}

export function getForums() {
  // ⚠️ 必须返回全新深拷贝：与老版本 JSON.parse(localStorage) 语义一致。
  // 若直接返回缓存引用，App.vue 的 dbStore.forums = getForums() 会因"引用没变"
  // 而不触发 Vue 响应式更新，导致生成/删除帖子后界面不刷新。
  let source = forumsCache;
  if (source === null) {
    // 加载完成前被调用时用 localStorage 兜底（正常不会发生：boot 会先 await 加载）
    const data = localStorage.getItem(FORUMS_KEY);
    source = data ? JSON.parse(data) : [];
  }
  return JSON.parse(JSON.stringify(source));
}

export function saveForums(forums) {
  forumsCache = forums;
  persistForums(); // 同步返回，异步写盘
}

// 创建新论坛（新存档）
export function createForum(name) {
  const forums = getForums();
  const newForum = { id: Date.now().toString(), name, threads: [], followedNPCs: [], autoPostCards: [], npcPool: { generatedAt: 0, characters: [] } };
  forums.unshift(newForum);
  saveForums(forums);
  return newForum;
}

// 向指定论坛添加一个帖子
export function addThreadToForum(forumId, threadData) {
  const forums = getForums();
  const forum = forums.find(f => f.id === forumId);
  if (forum) {
    threadData.id = 'thread_' + Date.now().toString();
    forum.threads.unshift(threadData);
    saveForums(forums);
  }
}

// 删除论坛
export function deleteForum(forumId) {
  const forums = getForums().filter(f => f.id !== forumId);
  saveForums(forums);
}

// 向帖子中追加回复
export function addRepliesToThread(forumId, threadId, newReplies) {
  const forums = getForums();
  const forum = forums.find(f => f.id === forumId);
  if (!forum) return;
  const thread = forum.threads.find(t => t.id === threadId);
  if (!thread) return;

  if (!thread.replies) {
    thread.replies = [];
  }

  let currentFloor = thread.replies.length > 0 ? Math.max(...thread.replies.map(r => r.floor)) : 0;

  newReplies.forEach(reply => {
    currentFloor += 1;
    reply.floor = currentFloor;
    if (!reply.timestamp) {
      reply.timestamp = new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-');
    }
    thread.replies.push(reply);
  });

  saveForums(forums);
  return thread.replies;
}