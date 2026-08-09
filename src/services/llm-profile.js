// src/services/llm-profile.js
// =========================================================
// 🎭 NPC 角色档案生成器（独立于 llm.js，专用管道）
// 职责：根据帖子证据 + 世界观辅助，产出结构化 NPC Profile
// =========================================================

import OpenAI from "openai";
import { getSettings } from '../utils/db.js';
import { recordLlmCall } from '../utils/useStats.js';

// [1] 标准安检门（与 llm.js 同款）
function createConfiguredEngine() {
  const settings = getSettings();
  if (!settings.apiKey) throw new Error("没带 API Key 就想闯关！本神喵命令你先把钥匙填好！");
  return new OpenAI({
    baseURL: settings.baseURL,
    apiKey: settings.apiKey,
    dangerouslyAllowBrowser: true
  });
}

// [2] 玩家皮套更衣室（与 llm.js 同款）
function buildIdentityAnchor(playerIdentity) {
  if (!playerIdentity) return null;
  return {
    role: "system",
    content: `<global_rule>\n当前正在屏幕外操控、发号施令或准备互动的人类玩家，其在论坛里的代号为【${playerIdentity.name}】，TA的具体人设是：${playerIdentity.desc}。后续如果有提到此人，请务必符合其人设。\n</global_rule>`
  };
}

// =======================
// 【E】NPC 角色档案生成
// =======================
// 输入：
//   npcName         - 目标 NPC 的论坛昵称
//   evidenceText    - 硬证据（其发帖摘要 + 回复实录 + 引用关系）
//   selectedPrompts - 用户勾选的预设提示项 [{ id, name, content }]（仅这些作为世界观）
//   playerIdentity  - 玩家身份（可选，默认 null，可有可无）
// 输出：结构化 Profile JSON（见 system 提示里的 schema）
export async function generateNpcProfile({ npcName, evidenceText, selectedPrompts = [], playerIdentity }) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  const identityAnchor = buildIdentityAnchor(playerIdentity);
  if (identityAnchor) messages.push(identityAnchor);

  // [a] 世界观辅助层：只采纳用户勾选的提示项（role / 自定义规则等）
  //     帖子专用提示（json_structure / bottom_anchor / writing_rules 等）由弹窗默认排除，避免污染档案输出
  const worldBlock = selectedPrompts.length > 0
    ? selectedPrompts.map(p => `<${p.name}>\n${p.content}\n</${p.name}>`).join('\n\n')
    : '（用户未勾选任何预设提示，请完全依据帖子证据推断，缺失字段保持简洁中性。）';
  messages.push({
    role: "system",
    content: `<world_view>\n${worldBlock}\n</world_view>`
  });

  // [b] 硬证据层 + 任务层
  messages.push({
    role: "user",
    content: `<evidence>\n${evidenceText || '（暂未挖掘到该网友的任何发言证据，全部字段请按世界观合理补全。）'}\n</evidence>\n<current_task>\n【当前任务：为论坛网友「${npcName}」制作一份角色档案 Profile】\n铁律：\n1. 证据里明确出现过的信息（外貌、性格、喜好、厌恶、说话方式、与其他人的关系等）必须直接采用，并在 _evidence 字段标注来源（出自哪篇帖/哪条回复）。\n2. 证据未提及的字段才允许按 <world_view> 世界观合理补全，严禁与证据内容相互矛盾。\n3. relationship 请结合该网友与玩家、其他网友的互动情况描述；若无互动则留空字符串。\n4. kinks 与 nsfw 部分仅用含蓄克制的词汇概括基调（如“控制感/命令式互动”），不做露骨描写。\n5. 只输出 JSON，禁止 Markdown 代码块，禁止任何多余文字。\n</current_task>`
  });

  // [c] 输出结构层
  messages.push({
    role: "system",
    content: `【输出格式】必须且只能输出一个合法 JSON 对象：
{
  "name": "NPC昵称",
  "aliases": ["称号1", "称号2"],
  "basic": { "species": "种族/物种", "age": "年龄", "gender": "性别", "sexuality": "性向" },
  "appearance": "外貌描写（一段话，无证据则按世界观补全或简述）",
  "personality": "性格核心（一段话）",
  "likes": ["喜好1", "喜好2"],
  "dislikes": ["厌恶1", "厌恶2"],
  "speech": { "style": "说话方式描述", "examples": ["口头禅/例句1", "例句2"] },
  "relationship": "与其他NPC/玩家的关系概述（无则空字符串）",
  "history": "人物背景与故事线（从历史帖子提炼）",
  "kinks": ["亲密基调关键词（含蓄）"],
  "nsfw": { "tone": "整体基调 轻度/中度/重度/无", "notes": "注意事项（可选）" },
  "_evidence": ["来源标注1：出自《某帖》", "来源标注2：出自某帖 #3 楼回复"]
}`
  });

  return await executeLlmCall(openai, settings, messages, "E_NpcProfile");
}

// =======================
// 【F】NPC 私信回复生成（WhatsApp 式聊天）
// =======================
// 输入：
//   npcName        - NPC 昵称
//   profileText    - 档案 JSON 文本（已剔除头像等大字段），作为人设
//   historyText    - 聊天记录文本（玩家/NPC 交替）
//   playerIdentity - 玩家身份（可选）
// 输出：{ content: "回复内容" }
export async function generateNpcDmReply({ npcName, profileText, historyText, playerIdentity }) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  const identityAnchor = buildIdentityAnchor(playerIdentity);
  if (identityAnchor) messages.push(identityAnchor);

  // [a] 人设层：直接吃 NPC 档案
  messages.push({
    role: "system",
    content: `<npc_profile>\n${profileText || '（该 NPC 暂无档案，请按普通网友风格自然发挥。）'}\n</npc_profile>\n【规则】你现在就是论坛网友「${npcName}」，正在和玩家进行私信聊天（像微信/WhatsApp 一样发短消息）。\n1. 严格保持档案里的人设、性格、说话方式（speech.style / examples），档案没写的按世界观合理发挥；\n2. 回复 1~3 条短消息，每条默认 20 字以内，口语化，不啰嗦；\n3. 连发规则：常规话题只发 1 条；只有情绪激动、话题刺激或有话直说不吐不快时，才允许连发 2~3 条（比例大致 1条:2条:3条 = 7:2:1，情绪越激动条数越多）；\n4. 根据对话上下文推进剧情，绝不替玩家说话；\n5. 只输出合法 JSON 对象，禁止 Markdown 代码块。`
  });

  // [b] 聊天记录层
  messages.push({
    role: "user",
    content: `<dm_history>\n${historyText || '（这是你们私信的起点，还没有历史消息）'}\n</dm_history>\n请以「${npcName}」的身份，自然地回复玩家刚刚发来的消息。`
  });

  // [c] 输出结构层
  messages.push({
    role: "system",
    content: `【输出格式】必须且只能输出合法 JSON 对象：\n{\n  "_thought": "一句话思考该回什么、发几条",\n  "messages": ["第一条短消息", "第二条短消息（可选）", "第三条短消息（可选）"]\n}`
  });

  return await executeLlmCall(openai, settings, messages, "F_NpcDm");
}

// =======================
// 【核心执行器与格式解析】（与 llm.js 同款，独立副本）
// =======================
async function executeLlmCall(openai, settings, messages, debugLabel = "Task") {
  const currentSendLen = messages.reduce((acc, cur) => acc + cur.content.length, 0);
  try {
    const requestParams = {
      messages,
      model: settings.model,
      stream: false,
      reasoning_effort: "max"
    };

    console.groupCollapsed(`🎭 [${debugLabel} 发射] 发送往 AI 的角色档案请求`);
    messages.forEach((m, idx) => console.log(`[${m.role}]`, m.content));
    console.groupEnd();

    if (settings.enableDebugDownload && typeof downloadDebugJSON === 'function') {
      const timeMark = new Date().toLocaleTimeString().replace(/:/g, '-');
      downloadDebugJSON(requestParams, `debug_llm_payload_${debugLabel}_${timeMark}.json`);
    }

    const completion = await openai.chat.completions.create(requestParams);
    const rawContent = completion.choices[0].message.content;
    const tokenUsed = completion.usage?.total_tokens || 0;

    window.dispatchEvent(new CustomEvent('ds-api-usage', {
      detail: { usage: completion.usage, model: settings.model, apiKey: settings.apiKey }
    }));

    recordLlmCall(true, tokenUsed, currentSendLen, rawContent.length);
    return extractJSON(rawContent);
  } catch (error) {
    recordLlmCall(false, 0, currentSendLen, 0);
    throw new Error(error.message);
  }
}

function extractJSON(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    const match = text.match(/[\{\[][\s\S]*[\}\]]/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (err) {
        throw new Error("AI 生成的 JSON 格式有误，解析失败！");
      }
    }
    throw new Error("未能从 AI 的回复中提取到有效的 JSON。");
  }
}
