// src/utils/autoPostCards.js
// =========================================================
// 🎴 自动发帖分区卡片池（存档绑定版）
// ---------------------------------------------------------
// 自动发帖不再依赖预设提示词工程（sections / topic_guide / 冷却雷达），
// 改为：每张卡片 = 一个分区方向，weight 控制随机分布，
// 每轮用原生 Math.random() 加权抽卡，天然随机。
// 卡片数据挂在 forum.autoPostCards 上，随存档持久化。
// =========================================================

// 默认三卡（空池/无字段时兜底注入；id 固定保证跨存档恢复一致）
export const DEFAULT_AUTO_POST_CARDS = [
  {
    id: 'card_default_daily',
    name: '日常闲聊综合区',
    desc: '家长里短、天气物价、生活琐事的唠嗑专区，轻松随意，谁都能插一嘴。',
    weight: 3,
  },
  {
    id: 'card_default_work',
    name: '上班摸鱼吐槽区',
    desc: '社畜集结地：老板、KPI、加班、职场奇葩事，怨气与段子齐飞。',
    weight: 2,
  },
  {
    id: 'card_default_art',
    name: '一般电影音乐讨论区',
    desc: '新片老片、神曲烂歌、演唱会与歌单的普通文艺交流区。',
    weight: 2,
  },
];

// 字段校验兜底：补齐 id / weight / enabled，过滤非法项
// ⚠️ 缺 id 时生成新 id 并【写回原对象】：保证多次 normalize 幂等，
//    否则 v-for 的 :key 每次重算都变 → 卡片 DOM 被重建 → 输入框内容丢失
export function normalizeCards(cards) {
  if (!Array.isArray(cards)) return [];
  const seen = new Set();
  const result = [];
  cards.forEach(c => {
    if (!c || typeof c !== 'object') return;
    const name = String(c.name || '').trim();
    if (!name) return;
    let id = c.id;
    if (!id || seen.has(id)) {
      id = 'card_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      c.id = id; // 写回原对象，保证幂等
    }
    seen.add(id);
    const weight = Number(c.weight);
    result.push({
      id,
      name,
      desc: String(c.desc || '').trim(),
      weight: Number.isFinite(weight) && weight >= 0 ? Math.floor(weight) : 1,
      enabled: c.enabled !== false,
    });
  });
  return result;
}

// 加权随机抽卡：只从 enabled 且 weight > 0 的卡里抽，抽不到返回 null
export function pickWeightedCard(cards) {
  const pool = cards.filter(c => c.enabled && c.weight > 0);
  if (pool.length === 0) return null;
  const total = pool.reduce((s, c) => s + c.weight, 0);
  let r = Math.random() * total;
  for (const c of pool) {
    r -= c.weight;
    if (r <= 0) return c;
  }
  return pool[pool.length - 1];
}

// 确保存档有合法卡池字段（缺失时注入默认三卡），返回卡组数组
export function ensureAutoPostCards(forum) {
  if (!forum) return [];
  if (!Array.isArray(forum.autoPostCards)) {
    forum.autoPostCards = normalizeCards(DEFAULT_AUTO_POST_CARDS);
  } else {
    forum.autoPostCards = normalizeCards(forum.autoPostCards);
  }
  return forum.autoPostCards;
}

// 一键取卡：先看存档卡池，空池/全禁用时兜底用默认三卡抽
export function pickAutoPostCard(forum) {
  const cards = ensureAutoPostCards(forum);
  return pickWeightedCard(cards) || pickWeightedCard(normalizeCards(DEFAULT_AUTO_POST_CARDS));
}
