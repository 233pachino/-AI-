// src/services/llm.js

import OpenAI from "openai";
import { getSettings } from '../utils/db.js';
import { recordLlmCall } from '../utils/useStats.js';

// ==========================================
// 🛠️ 公共组件舱
// ==========================================

// 默认 System 指令（前端可见可编辑，作为默认值存全局；此处为 llm 层兜底）
const DEFAULT_NPC_MATRIX_SYSTEM = `你现在是一位论坛角色设计师，负责为一个 AI 模拟论坛设计 NPC 角色矩阵。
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

const DEFAULT_NPC_GUIDE_SYSTEM = `你现在是一位论坛角色设计顾问，负责为 AI 模拟论坛撰写一份《NPC 生成指导》。
【输入】：论坛预设的世界知识（用户勾选的模块）。
【任务】：阅读世界观，输出一份简洁实用的 NPC 设计指导，帮助后续批量生成 NPC。
【要求】：
1. 指导正文 200~300 字，必须覆盖：命名风格建议（含禁忌字词）、职业/身份分布、3~5 种典型人设原型、口头禅与说话风格设计要点。
2. 只输出一个合法 JSON 对象，禁止 Markdown 代码块，禁止多余文字。
【输出格式】：
{ "guide": "指导全文" }`;

// [1] 标准安检门
function createConfiguredEngine() {
  const settings = getSettings();
  if (!settings.apiKey) throw new Error("没带 API Key 就想闯关！本神喵命令你先把钥匙填好！");
  return new OpenAI({
    baseURL: settings.baseURL,
    apiKey: settings.apiKey,
    dangerouslyAllowBrowser: true
  });
}

// [2] 玩家皮套更衣室
function buildIdentityAnchor(playerIdentity) {
  if (!playerIdentity) return null;
  return {
    role: "system",
    content: `<global_rule>\n当前正在屏幕外操控、发号施令或准备互动的人类玩家，其在论坛里的代号为【${playerIdentity.name}】，TA的具体人设是：${playerIdentity.desc}。后续如果有提到此人，请务必符合其人设。\n</global_rule>`
  };
}

// [3] 万能预设压缩罐
// blockFilter：用户勾选的预设模块 id 数组（空/null = 全部注入）
// ⚠️ 过滤优先于一切特殊处理：勾选什么就发送什么，取消的块（含 bottom_anchor）绝不注入
function assemblePromptPipeline(preset, contextPayload, blockFilter = null) {
  const { historyString, userTriggerContent, finalInstructionBase, extraBottomWarning } = contextPayload;
  const messages = [];
  const activePrompts = preset.promptList.filter(p => p.enabled);
  const coreTagsToRecall = [];
  let customBottomAnchorText = "";

  for (let i = 0; i < activePrompts.length; i++) {
    const p = activePrompts[i];

    // 📚 用户勾选的预设模块：只注入勾选中的块（用户取消 = 不发送）
    if (Array.isArray(blockFilter) && blockFilter.length > 0 && !blockFilter.includes(p.id)) continue;

    if (p.name === 'bottom_anchor') {
      customBottomAnchorText = p.content;
      continue;
    }

    if (p.type === 'placeholder') {
      if (p.name === 'history' && historyString && historyString.trim() !== '') {
        messages.push({ role: p.role || "user", content: historyString });
      } else if (p.name === 'user_trigger' && userTriggerContent) {
        messages.push({ role: p.role || "user", content: userTriggerContent });
      }
    } else {
      messages.push({ role: p.role, content: `<${p.name}>\n${p.content}\n</${p.name}>` });
      if (p.role === 'system') coreTagsToRecall.push(`<${p.name}>`);
    }
  }

  const recallText = coreTagsToRecall.length > 0 ? `，并严格遵守顶部的 ${coreTagsToRecall.join('、')} 等核心设定。` : '';
  let finalSystemInstruction = finalInstructionBase.replace('{RECALL_TEXT}', recallText);

  if (extraBottomWarning) customBottomAnchorText += `\n${extraBottomWarning}`;
  if (customBottomAnchorText) finalSystemInstruction += `\n\n【附加极度重要规范】：\n${customBottomAnchorText}`;

  messages.push({ role: "system", content: finalSystemInstruction });
  return messages;
}

// =======================
// 【A】生成全新帖子
// =======================
// autoCard 为自动发帖抽中的分区卡片（{ name, desc }），
// 存在时帖子方向由卡片锁定：user_trigger 注入分区说明，section 强制为该分区。
// actorList 为骰子掷出的 NPC 演员表（[{ name, description }]），存在时注入【本贴演员表】。
export async function generateForumThread(topic, preset, historyString, playerIdentity, autoCard = null, actorList = null, blockFilter = null) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  const identityAnchor = buildIdentityAnchor(playerIdentity);
  if (identityAnchor) messages.push(identityAnchor);

  let userTopic;
  if (autoCard && autoCard.name) {
    userTopic = `请生成一篇属于【${autoCard.name}】分区的帖子。\n分区说明：${autoCard.desc || '自由发挥'}\n新帖的 "section" 字段必须严格填写为【${autoCard.name}】。\n请在该分区内随机发挥，保持话题新鲜感。`;
  } else if (topic && topic.trim() !== "") {
    userTopic = `请生成一篇关于“${topic}”的帖子。`;
  } else {
    userTopic = `请随机发挥生成一篇有趣的帖子。`;
  }

  const payload = {
    historyString: historyString,
    userTriggerContent: `<current_task>\n【当前任务：发布新帖】\n${userTopic}\n</current_task>`,
    finalInstructionBase: `【系统最终指令】请立刻开始执行 <current_task>{RECALL_TEXT}\n注意：你必须且只能输出合法的 JSON 格式。千万不要夹杂 Markdown 语法。\n务必妥善填写 miniSum 字段，确保在200字以内提纯楼主的核心设定和正文剧情。`,
    extraBottomWarning: ""
  };

  const pipelineMessages = assemblePromptPipeline(preset, payload, blockFilter);

  // 🎭 演员表：独立 <actor> user 消息（从 task 划分出去），插入【系统最终指令】之前
  // 帖主规则：掷骰 1/3 概率由第一位演员担任帖主；其余情况演员只能回复、不得当楼主
  const actorMsg = buildActorMessage(actorList);
  if (actorMsg) {
    pipelineMessages.splice(pipelineMessages.length - 1, 0, actorMsg);
  }

  messages.push(...pipelineMessages);
  return await executeLlmCall(openai, settings, messages, "A_NewThread");
}

// 🎭 构建独立演员表 user 消息（<actor> 包裹，与 current_task 分离）
// - 1/3 概率：第一位演员担任帖主（本贴楼主），其余只能回复
// - 2/3 概率：全员只能回复，楼主由系统/模型另行决定（禁止演员担任）
function buildActorMessage(actorList) {
  if (!Array.isArray(actorList) || actorList.length === 0) return null;

  const hostFromCast = Math.random() < 1 / 3;
  const lines = [];
  if (hostFromCast) {
    lines.push(`- 【帖主·楼主】${actorList[0].name}：${actorList[0].description || '身份不详'}（本贴楼主，负责发布主帖）`);
    actorList.slice(1).forEach(a => {
      lines.push(`- ${a.name}：${a.description || '身份不详'}（只能回复，禁止担任楼主）`);
    });
  } else {
    actorList.forEach(a => {
      lines.push(`- ${a.name}：${a.description || '身份不详'}（只能回复，禁止担任楼主）`);
    });
  }

  return {
    role: "user",
    content: `<actor>\n【本贴演员表】（骰子钦点 ${actorList.length} 人，以下角色必须自然登场）\n` +
      lines.join('\n') +
      `\n说话必须贴合各自人设与口头禅，禁止演员表之外的角色抢戏。\n</actor>`
  };
}

// ========== 【B】帖子跨时空续写 ==========
export async function generateContinuationThread(preset, historyString, miniCtxString, systemMessage, playerIdentity, targetAuthor, targetAuthorTag) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  const identityAnchor = buildIdentityAnchor(playerIdentity);
  if (identityAnchor) messages.push(identityAnchor);

  const authorLock = `【楼主身份铁律】续写帖仍然是楼主【${targetAuthor}】的故事：新帖的 "author" 必须严格等于【${targetAuthor}】；"authorTag" 必须严格等于【${targetAuthorTag || '无'}】（若原帖没有简介则填 null）；"section" 保持原板块不变。绝对禁止更换楼主昵称、网名、简介或人设标签！`;

  const payload = {
    historyString: historyString,
    userTriggerContent: `${miniCtxString}\n<current_task>\n【当前任务：连续剧续写】\n剧情走向指令：${systemMessage}\n请紧密承接楼主【${targetAuthor}】的历史发帖轨迹进行剧情推演。\n${authorLock}\n</current_task>`,
    finalInstructionBase: `【系统最终指令】执行 <current_task>，输出合法 JSON。禁写 Markdown 代码块标记。\n务必妥善填写 miniSum 字段，确保在200字以内提纯本贴推进的最终剧情和角色状态。`,
    extraBottomWarning: `[特别警告]：这是一次续写任务！请检查 <author_timeline> 确保楼主的人设、历史伏笔没有崩塌！\n${authorLock}`
  };

  messages.push(...assemblePromptPipeline(preset, payload));
  return await executeLlmCall(openai, settings, messages, "B_ContinueThread");
}

// ========== 【C】自动AI跟帖互动 ==========
// actorList 为骰子掷出的 NPC 演员表，存在时优先安排登场回帖。
export async function generateAIReplies(preset, historyString, miniCtxString, targetThread, savedMyReply, targetReply, playerIdentity, actorList = null, blockFilter = null) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  const identityAnchor = buildIdentityAnchor(playerIdentity);
  if (identityAnchor) messages.push(identityAnchor);

  const pName = playerIdentity ? playerIdentity.name : "某网友";
  const pDesc = playerIdentity ? playerIdentity.desc : "";

  let triggerText = `${miniCtxString}\n<current_task>\n【当前任务：突发跟帖事件】\n`;
  if (targetReply) {
    triggerText += `就在刚刚！网友【${pName}】(标签：${pDesc}) 艾特了 #${targetReply.floor}楼 [${targetReply.author}]，并说了：“${savedMyReply.content}”。`;
  } else {
    triggerText += `就在刚刚！网友【${pName}】(标签：${pDesc}) 对楼主留言：“${savedMyReply.content}”。`;
  }
  triggerText += `\n请让论坛里的网络暴民、乐子人、吃瓜群众（甚至是楼主本人）跳出来回击、附和或凑热闹！\n</current_task>`;

  const payload = {
    historyString: historyString,
    userTriggerContent: triggerText,
    finalInstructionBase: `【系统最终指令】输出合法 JSON 数组。通过 _thought 梳理网暴风向。禁止 Markdown 代码块。`,
    extraBottomWarning: `[最高格式警告]：本轮绝不生成新帖子！覆盖默认 <json_structure>！你只能输出一串数组，包含 5-8 条最新楼层：\n[ { "author": "某人", "content": "内容", "quote": {"floor":目标楼层, "author":"玩家名字", "content":"引言"} } ]`
  };

  const pipelineMessages = assemblePromptPipeline(preset, payload, blockFilter);

  // 🎭 跟帖演员表同样独立 <actor> user 消息（插入最终指令之前，全员只能回复）
  if (Array.isArray(actorList) && actorList.length > 0) {
    const actorMsg = {
      role: "user",
      content: `<actor>\n【本贴演员表】（骰子钦点，以下角色请优先安排登场回帖）\n` +
        actorList.map(a => `- ${a.name}：${a.description || '身份不详'}（只能回复，禁止担任楼主）`).join('\n') +
        `\n说话必须贴合各自人设与口头禅。\n</actor>`
    };
    pipelineMessages.splice(pipelineMessages.length - 1, 0, actorMsg);
  }

  messages.push(...pipelineMessages);
  return await executeLlmCall(openai, settings, messages, "C_Reply");
}

// =======================
// 【H】自动发帖分区卡片工厂（用户手动触发，写入当前存档卡池）
// =======================
// 思路：整个 preset 直接喂给 LLM 读取世界知识，提炼/构建 3~4 张分区卡片。
// selectedBlockIds：自动发帖弹窗「📚 预设模块」勾选（仅本功能读取；发帖本身不适用）
// 输出：{ cards: [{ name, desc }] }，desc ≤ 100 字，互不重叠。
export async function generateAutoPostCards(preset, selectedBlockIds = null) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  messages.push({
    role: "system",
    content: `你现在是一位论坛分区架构师，负责为一个 AI 模拟论坛设计“自动发帖分区卡片”。
【输入】：一份预设的完整提示词堆栈（世界观/风格/板块描述可能藏在任何位置）。
【任务】：阅读其中的世界知识，提炼并构建 3~4 个互不重叠、覆盖全面的自动发帖分区。
【规则】：
1. 若预设中已有人工定义的板块/分区描述，必须优先采纳、忠实提炼为卡片，不得凭空替换。
2. 每张卡片包含：name（分区名，4~10字）与 desc（分区说明，50~100字，描述该区聊什么、什么氛围）。
3. 卡片之间话题方向必须明显区分，覆盖预设世界观的各个侧面。
4. 只输出合法 JSON，禁止 Markdown 代码块，禁止多余文字。
【输出格式】：
{
  "cards": [
    { "name": "日常闲聊综合区", "desc": "家长里短、天气物价、生活琐事的唠嗑专区，轻松随意。" },
    { "name": "上班摸鱼吐槽区", "desc": "社畜集结地：老板、KPI、加班、职场奇葩事，怨气与段子齐飞。" }
  ]
}`
  });

  messages.push({
    role: "user",
    content: `<preset_dump>\n${serializePresetForLlm(preset, selectedBlockIds)}\n</preset_dump>\n请阅读该预设的世界知识，为它设计自动发帖分区卡片。`
  });

  return await executeLlmCall(openai, settings, messages, "H_AutoPostCards");
}

// 序列化整个预设：每项 <name>content</name>，单项 800 字截断 + 总量 6000 字预算
// onlyIds：非空时只序列化指定 id 的模块（用户勾选式，避免 json_structure 等发帖格式块干扰）
function serializePresetForLlm(preset, onlyIds = null) {
  const parts = [];
  (preset?.promptList || []).forEach(p => {
    if (Array.isArray(onlyIds) && onlyIds.length > 0 && !onlyIds.includes(p.id)) return;
    const content = String(p.content || '');
    const clipped = content.length > 800 ? content.slice(0, 800) + '…(截断)' : content;
    parts.push(`<${p.name}>\n${clipped}\n</${p.name}>`);
  });
  let dump = parts.join('\n\n');
  if (dump.length > 6000) dump = dump.slice(0, 6000) + '\n…(总预算截断)';
  return dump;
}

// =======================
// 【I】NPC 生成矩阵工厂（用户手动触发，写入当前存档 NPC 池）
// =======================
// 输入：当前选中预设 + 玩家编辑的 NPC 生成预设（全局）+ 数量（默认 25）
//      + 可编辑系统指令（空则内置默认）+ 用户勾选的预设模块（避免 json_structure 等干扰）
// 输出：{ characters: [{ name, description }] }，description 50~100 字（背景 + speech_style）
export async function generateNpcMatrix(preset, npcGenPreset, count = 25, systemPrompt = '', selectedBlockIds = null) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  // 自动抓取预设中的命名规则块（name 字段含 'name' 的 core 块，如 name_rules）
  // ⚠️ 一次性消费：规则只在此刻生效，入库后名字为定值
  const nameRuleBlocks = (preset?.promptList || [])
    .filter(p => p.enabled && p.content && String(p.content).trim() && String(p.name).toLowerCase().includes('name'))
    .map(p => `<${p.name}>\n${p.content}\n</${p.name}>`);

  const worldDump = serializePresetForLlm(preset, selectedBlockIds);
  const userPreset = String(npcGenPreset || '').trim();
  const countSafe = Math.max(10, Math.min(50, Number(count) || 25));
  const sys = String(systemPrompt || '').trim() || DEFAULT_NPC_MATRIX_SYSTEM;

  messages.push({
    role: "system",
    content: sys
  });

  let userContent = '';
  if (userPreset) userContent += `<npc_gen_preset>\n${userPreset}\n</npc_gen_preset>\n\n`;
  userContent += `<forum_preset_dump>\n${worldDump}\n</forum_preset_dump>`;
  if (nameRuleBlocks.length > 0) {
    userContent += `\n<name_rules>\n${nameRuleBlocks.join('\n')}\n</name_rules>`;
  }
  userContent += `\n请基于以上输入，生成 ${countSafe} 个 NPC 角色。`;

  messages.push({ role: "user", content: userContent });

  return await executeLlmCall(openai, settings, messages, "I_NpcMatrix");
}
// =======================
// 【J】NPC 生成指导工厂（用户手动触发，辅助编写 NPC 生成预设）
// =======================
// 输入：当前选中预设 + 可编辑指导指令（空则内置默认）+ 用户勾选的预设模块
// 输出：{ guide: "..." }，一份 300 字以内的 NPC 生成指导（命名/职业分布/人设/口头禅建议）
export async function generateNpcGuide(preset, systemPrompt = '', selectedBlockIds = null) {
  const settings = getSettings();
  const openai = createConfiguredEngine();
  const messages = [];

  const worldDump = serializePresetForLlm(preset, selectedBlockIds);
  const sys = String(systemPrompt || '').trim() || DEFAULT_NPC_GUIDE_SYSTEM;

  messages.push({
    role: "system",
    content: sys
  });

  messages.push({
    role: "user",
    content: `<forum_preset_dump>\n${worldDump}\n</forum_preset_dump>\n请为这个世界撰写 NPC 生成指导。`
  });

  return await executeLlmCall(openai, settings, messages, "J_NpcGuide");
}

// =======================
// 【核心执行器与格式解析】
// =======================
async function executeLlmCall(openai, settings, messages, debugLabel = "Task") {
  const currentSendLen = messages.reduce((acc, cur) => acc + cur.content.length, 0);
  try {
    const requestParams = {
      messages,
      model: settings.model,
      stream: false,
      reasoning_effort: "max" // 全系模型强行指定最深思考深度
    };

    // 控制台输出原汁原味地保留在这里为您站岗！
    console.groupCollapsed(`🚀 [${debugLabel} 发射] 发送往 AI 的结构日记`);
    messages.forEach((m, idx) => console.log(`[${m.role}]`, m.content));
    console.groupEnd();

    if (settings.enableDebugDownload) {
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

// 容错：把 JSON 字符串值内未转义的真实换行/制表符转义为 \n \t
// （引号外的结构空白不受影响）——LLM 常犯的"字符串里裸换行"错误
function repairJsonText(text) {
  let out = '';
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') { out += ch + (text[i + 1] || ''); i++; continue; }
      if (ch === '"') { inStr = false; }
      else if (ch === '\n') { out += '\\n'; continue; }
      else if (ch === '\r') { out += '\\r'; continue; }
      else if (ch === '\t') { out += '\\t'; continue; }
    } else if (ch === '"') {
      inStr = true;
    }
    out += ch;
  }
  return out;
}

function extractJSON(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    // 容错 1：修复字符串值内的裸换行后再试
    try {
      return JSON.parse(repairJsonText(text));
    } catch (e2) {
      const match = text.match(/[\{\[][\s\S]*[\}\]]/);
      if (match) {
        try {
          return JSON.parse(repairJsonText(match[0]));
        } catch (err) {
          // 🔍 排查用：把无法解析的匹配片段打出来
          console.error('💥 [JSON 解析失败] 匹配到的 JSON 片段无法解析（见下）：');
          console.error(match[0]);
          throw new Error("AI 生成的 JSON 格式有误，解析失败！");
        }
      }
      // 🔍 排查用：把原始返回全文打出来
      console.error('💥 [JSON 解析失败] 未能提取到有效 JSON，原始返回内容（见下）：');
      console.error(text);
      throw new Error("未能从 AI 的回复中提取到有效的 JSON。");
    }
  }
}
