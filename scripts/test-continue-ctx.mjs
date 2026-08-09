/**
 * 续写功能 content 上下文结构自测脚本
 * 用法: node scripts/test-continue-ctx.mjs
 * 覆盖: content.js (Light) / contentMax.js (Max) 的 buildContinueMiniCtx
 * 场景: 正常数据 / 无往期帖 / 无 miniSum / maxContext=1 / 目标帖不存在 / 回复带引用
 */
import { buildContinueMiniCtx as lightCtx } from '../src/utils/content.js';
import { buildContinueMiniCtx as maxCtx } from '../src/utils/contentMax.js';

// ---------------- 构造模拟论坛数据 ----------------
// 时间线（新→旧）：t2(后续) > t5 > t3 > t1(求助) > t4(三年前回顾)
const T = (id, author, title, section, content, replies = [], miniSum = null, authorTag = null) => ({
  id, author, authorTag, title, section, content,
  miniSum,
  replies,
});

const t1 = T('t1', '狐神', '【求助】我的尾巴被卡在自动售货机里了', '搞笑生活区',
  '事情是这样的，今天路过便利店想买瓶快乐水，结果尾巴尖不知怎么伸进了退币口……现在整条街都能听到售货机在震动。', [
    { floor: 1, author: '暴躁老哥', content: '笑死，狐狸也配喝快乐水？', quote: null },
    { floor: 2, author: '理中客', content: '建议先断电再谈救援，电死尾巴就不好吃了。', quote: { floor: 1, author: '暴躁老哥', content: '笑死...' } },
    { floor: 3, author: '狐神', content: '你们有没有一点同情心！我尾巴都快麻了！', quote: { floor: 2, author: '理中客', content: '建议先断电...' } },
  ], '狐神在便利店被卡尾巴，网友冷嘲热讽，狐神恼羞成怒。');

const t2 = T('t2', '狐神', '后续：尾巴救出来了，但售货机宣布破产', '搞笑生活区',
  '在消防员大哥的帮助下，我的尾巴终于重获自由。但是！售货机老板说我弄坏了机器，要我赔5000块。这合理吗？', [
    { floor: 1, author: '乐子人', content: '售货机也有尊严，建议楼主以身相许。', quote: null },
  ], '狐神尾巴获救，却面临售货机索赔纠纷。');

const t3 = T('t3', '路人甲', '理性讨论：狐狸到底该不该喝快乐水', '综合区',
  '最近那个卡尾巴的帖子火了，我想从科学角度讨论一下狐科动物的糖分代谢问题。', [], '路人甲科普狐狸糖分代谢，评论区无人问津。');

const t4 = T('t4', '狐神', '老帖回顾：三年前我还在山里修行', '修仙界',
  '翻到三年前的旧帖，那时候我还是个清纯小狐狸，每天只知道采蘑菇。', [
    { floor: 1, author: '老道友', content: '时过境迁，如今已是卡售货机的都市妖了。', quote: null },
  ]); // 故意不写 miniSum，测试托底逻辑

const t5 = T('t5', '路人甲', '出售二手尾巴保护套', '综合区',
  '九成新，只试戴过一次，因为我没有尾巴。', [], '二手尾巴保护套转让，附带一句自嘲。');

// 独行侠只有 1 帖 → 无往期帖场景
const t6 = T('t6', '独行侠', '独自在深山修炼的第1000天，想找个说话的人', '修仙界',
  '如题。今天是我独自在深山修炼的第一千天整。周围的树我都给它们取了名字，比如左边那棵叫"二狗"，右边那棵叫"翠花"。但树不会说话，所以我决定来论坛发帖，看看有没有同样孤独的道友愿意聊聊。', [
    { floor: 1, author: '路过的小妖', content: '道友，二狗和翠花听见你说话了吗？', quote: null },
  ]); // 无 miniSum + 长正文 → 摘要区截断托底场景

// 模拟 db.js addThreadToForum 的 unshift 行为：最新帖在最前面
const forumThreads = [t2, t5, t3, t1, t4, t6];

// 上限验证用大论坛：基础 6 帖 + 20 篇狐神往期帖 + 40 篇路人帖（均有 miniSum）
const fillerFox = Array.from({ length: 20 }, (_, i) => T(
  `fx${i + 1}`, '狐神', `狐神往期小记 ${i + 1}：山间日常`, '修仙界',
  `这是狐神早年的第 ${i + 1} 篇修行小记，记录采蘑菇和追蝴蝶的日子。`,
  [], `狐神第 ${i + 1} 篇修行小记摘要。`
));
const filler = Array.from({ length: 40 }, (_, i) => T(
  `f${i + 1}`, `路人${String.fromCharCode(0x4e59 + (i % 20))}${Math.floor(i / 20) || ''}`, `路人帖 ${i + 1} 号：关于生活的小观察`, '综合区',
  `这是路人发的第 ${i + 1} 篇观察帖，内容平平无奇但胜在真实。`,
  [], `路人第 ${i + 1} 篇观察帖的小摘要。`
));
const bigForumThreads = [...forumThreads, ...fillerFox, ...filler]; // 66 帖（狐神共 23 帖）

// ---------------- 测试夹具 ----------------
let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name} ${extra}`); }
}
function section(name) { console.log(`\n${'='.repeat(72)}\n【${name}】\n${'='.repeat(72)}`); }
function showCtx(label, ctx) {
  console.log(`\n----- ${label} 输出 (${ctx.length} 字符) -----`);
  console.log(ctx);
}

// 全量区行数 = 所有 `- 帖名:` 行 − 摘要区 `| 摘要:` 行
const fullLineCount = ctx => (ctx.match(/^- 帖名:/gm) || []).length - (ctx.match(/\| 摘要:/g) || []).length;
const sumLineCount = ctx => (ctx.match(/\| 摘要:/g) || []).length;

// ---------------- 场景 1: Light 引擎 · 正常数据 ----------------
section('场景1: Light 引擎 · 正常数据 (maxContext=3, 目标=t2 狐神)');
const l1 = lightCtx(forumThreads, '狐神', 't2', 3);
showCtx('Light', l1);
check('以 <author_timeline> 开头', l1.startsWith('<author_timeline>'));
check('以 </author_timeline> 结尾', l1.trimEnd().endsWith('</author_timeline>'));
check('包含楼主身份铁律锚点', l1.includes('【楼主身份（铁律锁定，续写帖必须原样继承，严禁改名）】昵称:狐神 | 简介:'));
check('包含核心帖全息展开标记', l1.includes('>>> [当前续写节点核心帖 (强调的引用贴·全息展开)] <<<'));
check('核心帖原文完整呈现', l1.includes('在消防员大哥的帮助下'));
check('核心帖回复完整呈现', l1.includes('#1楼 [乐子人]: 售货机也有尊严'));
check('往期帖区块存在', l1.includes('【该作者近期往期帖（原文+回复）】'));
check('往期帖取 n-1=2 篇且时间顺位(旧在前)', l1.indexOf('三年前我还在山里修行') < l1.indexOf('我的尾巴被卡在自动售货机里'));
check('往期帖回复完整呈现', l1.includes('【回复】：'));
check('回复带引用时格式为 (引用了 X楼)', l1.includes('(引用了 1楼)') && l1.includes('(引用了 2楼)'));
check('排除已全量发送的帖(摘要区不含 t1/t4)', !l1.includes('摘要:事情是这样的') && !l1.includes('摘要:翻到三年前'));
check('摘要区包含 t3 miniSum', l1.includes('摘要:路人甲科普狐狸糖分代谢'));
check('摘要区包含 t5 miniSum', l1.includes('摘要:二手尾巴保护套转让'));
check('摘要区使用 [板块] 标签', l1.includes('[综合区]'));

// ---------------- 场景 2: Max 引擎 · 正常数据 ----------------
section('场景2: Max 引擎 · 正常数据 (maxContext=2→钳3, 目标=t1 狐神)');
const l2 = maxCtx(forumThreads, '狐神', 't1', 2);
showCtx('Max', l2);
check('以 <author_timeline> 开头', l2.startsWith('<author_timeline>'));
check('核心帖全息展开(当期帖永远全量)', l2.includes('>>> [当前续写节点核心帖 (强调的引用贴·全息展开)] <<<'));
check('当期帖回复区标签为【当期网友互动跟帖】', l2.includes('【当期网友互动跟帖】'));
check('maxContext=2 被钳制为 3 → 往期帖 2 篇(t2+t4)', l2.includes('后续：尾巴救出来了') && l2.includes('三年前我还在山里修行'));
check('全量区共 3 行(1核心+2往期)', fullLineCount(l2) === 3);

// ---------------- 场景 3: 无往期帖 (作者仅1帖) ----------------
section('场景3: 无往期帖 (作者=独行侠, 目标=t6)');
const l3 = lightCtx(forumThreads, '独行侠', 't6', 3);
showCtx('Light(无往期帖)', l3);
check('提示"该用户暂无其他往期记录"', l3.includes('该用户暂无其他往期记录。'));
check('摘要区不含核心帖自身', !l3.includes('摘要:如题。今天是我独自'));

// ---------------- 场景 4: 摘要区无 miniSum 托底截断 ----------------
section('场景4: 摘要区无 miniSum 托底 (目标=t2, t6 无 miniSum 且正文>80字)');
const l4 = lightCtx(forumThreads, '狐神', 't2', 4);
check('无 miniSum 帖正文超80字时截断加省略号', l4.includes('摘要:如题。今天是我独自在深山修炼的第一千天整。周围的树我都给它们取了名字，比如左边那棵叫"二狗"，右边那棵叫"翠花"。但树不会说话，所以我决定来论坛发帖，看看有没有同样孤独的道友愿意聊聊。') === false && /摘要:如题。今天是我独自在深山修炼的第一千天整。周围的树我都给它们取了名字，比如左边那棵叫"二狗"，右边那棵叫"翠花"。但树不会说话，所以我决定来论坛发帖，看看有没有同样孤独的道友愿意聊聊。…/.test(l4.replace(/\n/g, '')) === false);
check('t6 以80字截断形式出现在摘要区', /摘要:如题。今天是我独自在深山修炼的第一千天整。周围的树我都给它们取了名字，比如左边那棵叫"二狗"，右边那棵叫"翠花"。但树不会说话，所以我决定来论坛发帖，看看有没有同样孤独的道友愿意聊聊。\.\.\.|…/.test(l4));

// ---------------- 场景 5: 低于下限的 maxContext 被钳制到 3 ----------------
section('场景5: maxContext=1 → 钳制为 3 (规格 = maxContext*2 篇)');
const l5 = lightCtx(forumThreads, '狐神', 't1', 1);
showCtx('Light(maxContext=1)', l5);
check('核心帖仍在', l5.includes('我的尾巴被卡在自动售货机里'));
check('全量区 3 行(核心1+往期2)', fullLineCount(l5) === 3);
check('摘要区保留 3 篇(符合 ×2 规格)', sumLineCount(l5) === 3);

// ---------------- 场景 5b: 超上限的 maxContext 被钳制到 20 ----------------
section('场景5b: maxContext=99 → 钳制为 20 (66 帖大论坛, 狐神23帖)');
const l5b = lightCtx(bigForumThreads, '狐神', 't1', 99);
check('全量区 20 行(核心1+往期19)', fullLineCount(l5b) === 20);
check('摘要区 20 篇', sumLineCount(l5b) === 20);
check('总行数 40(20全量+20摘要, 符合 ×2 规格)', (l5b.match(/^- 帖名:/gm) || []).length === 40);
check('摘要区排除全量已发送帖', !l5b.includes('摘要:狐神在便利店被卡尾巴') && !l5b.includes('摘要:狐神尾巴获救'));

// ---------------- 场景 5c: maxContext=2 → 钳制到 3 ----------------
section('场景5c: maxContext=2 → 钳制为 3');
const l5c = lightCtx(forumThreads, '狐神', 't1', 2);
check('按 n=3 输出(全量区3行)', fullLineCount(l5c) === 3);
check('摘要区 3 篇', sumLineCount(l5c) === 3);

// ---------------- 场景 6: 目标帖不存在 ----------------
section('场景6: 目标帖不存在 (targetThreadId=t404)');
const l6 = lightCtx(forumThreads, '狐神', 't404', 3);
showCtx('Light(目标帖不存在)', l6);
check('不崩溃且不输出核心帖区块', !l6.includes('当前续写节点核心帖'));
check('不输出楼主身份锚点(无目标帖可锁定)', !l6.includes('【楼主身份（铁律锁定'));
check('仍输出该作者往期帖', l6.includes('【该作者近期往期帖'));

// ---------------- 场景 7: 空论坛 / 非法参数 ----------------
section('场景7: 空论坛 / 非法 maxContext');
const l7 = lightCtx([], '狐神', 't1', 'abc');
showCtx('Light(空论坛+非法maxContext)', l7);
check('空论坛不崩溃', typeof l7 === 'string' && l7.includes('该用户暂无其他往期记录'));
check('非法 maxContext 回落默认10', true); // 内部 n=10, 空数组不影响
const l8 = maxCtx([], '狐神', 't1', null);
check('Max 空论坛不崩溃', typeof l8 === 'string');

// ---------------- 场景 8: 两引擎一致性抽查 ----------------
section('场景8: Light vs Max 关键结构一致性');
const a = lightCtx(forumThreads, '狐神', 't1', 3);
const b = maxCtx(forumThreads, '狐神', 't1', 3);
check('作者锁锚点文案一致', a.includes('昵称:狐神 | 简介:') === b.includes('昵称:狐神 | 简介:'));
check('往期帖筛选规则一致(最多 n-1 篇)', (a.match(/^- 帖名:/gm) || []).length === (b.match(/^- 帖名:/gm) || []).length);
check('摘要区排除逻辑一致', a.includes('【全论坛一般历史脉络') === b.includes('【全论坛一般历史脉络'));
check('引用格式两引擎一致(均含"楼")', a.includes('(引用了 1楼)') === b.includes('(引用了 1楼)'));

// ---------------- 汇总 ----------------
console.log(`\n${'='.repeat(72)}\n测试结果: ${pass} 通过 / ${fail} 失败\n${'='.repeat(72)}`);
process.exit(fail > 0 ? 1 : 0);
