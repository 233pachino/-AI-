// src/utils/npcPool.js
// =========================================================
// 🧬 NPC 生成矩阵（角色池）工具层
// ---------------------------------------------------------
// 骰子机制：加权随机抽 3~12 人，重点 NPC（follow）高倍率加成，
// 冷却窗口防"复读机"（同一角色不连续两帖露脸）。
// 池子挂在 forum.npcPool 上，随存档持久化。
// NPC 档案保持最简：name（定值）+ description（50~100字，背景+speech_style）。
// =========================================================

export const NPC_POOL_MAX = 100;
export const DEFAULT_NPC_POOL = { generatedAt: 0, characters: [] };

// 字段校验兜底：id / name / description / lastSeenIndex / appearsCount
// ⚠️ 缺 id 时生成新 id 并【写回原对象】：保证多次 normalize 幂等，
//    否则 v-for 的 :key 每次重算都变 → DOM 重建 → 输入内容丢失
export function normalizePool(pool) {
  if (!pool || typeof pool !== 'object') return { ...DEFAULT_NPC_POOL };
  const characters = [];
  const seen = new Set();
  (Array.isArray(pool.characters) ? pool.characters : []).forEach(c => {
    if (!c || typeof c !== 'object') return;
    const name = String(c.name || '').trim();
    if (!name) return;
    let id = c.id;
    if (!id || seen.has(id)) {
      id = 'npc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      c.id = id; // 写回原对象，保证幂等
    }
    seen.add(id);
    characters.push({
      id,
      name,
      description: String(c.description || '').trim(),
      lastSeenIndex: Number.isFinite(Number(c.lastSeenIndex)) ? Number(c.lastSeenIndex) : -1,
      appearsCount: Number.isFinite(Number(c.appearsCount)) ? Number(c.appearsCount) : 0,
      followed: !!c.followed, // ⭐ 重点标签：follow 操作时直接打标，池内读标签零匹配
    });
  });
  return { generatedAt: Number(pool.generatedAt) || 0, characters };
}

// 确保存档有合法池子（缺失 → 空池），返回池子对象
export function ensurePool(forum) {
  if (!forum) return { ...DEFAULT_NPC_POOL };
  if (!forum.npcPool || typeof forum.npcPool !== 'object') {
    forum.npcPool = { ...DEFAULT_NPC_POOL };
  }
  forum.npcPool = normalizePool(forum.npcPool);
  return forum.npcPool;
}

// =========================================================
// 🎲 掷骰子：按权重随机抽 min~max 人（纯前端，零 token）
//   权重 = 关注加成(重点 ×followBoost) × 冷却惩罚(窗口内 ×0.2)
// =========================================================
export function rollActors(forum, followedNPCs = [], options = {}) {
  const { min = 3, max = 12, followBoost = 3, coolDownPosts = 3, coolDownFactor = 0.2 } = options;
  const pool = ensurePool(forum);
  const chars = pool.characters;
  if (chars.length === 0) return [];

  const nowIndex = Array.isArray(forum.threads) ? forum.threads.length : 0;
  const followed = new Set(followedNPCs || []);
  const factor = Number(coolDownFactor);
  const coolMul = Number.isFinite(factor) && factor >= 0 ? factor : 0.2;

  const weighted = chars.map(c => ({
    c,
    w: (followed.has(c.name) ? followBoost : 1) *
      (c.lastSeenIndex >= 0 && nowIndex - c.lastSeenIndex < coolDownPosts ? coolMul : 1),
  })).filter(x => x.w > 0);

  if (weighted.length === 0) return [];

  const targetCount = Math.min(min + Math.floor(Math.random() * (max - min + 1)), weighted.length);
  const picked = [];
  while (picked.length < targetCount && weighted.length > 0) {
    const total = weighted.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < weighted.length; i++) {
      r -= weighted[i].w;
      if (r <= 0) { idx = i; break; }
    }
    picked.push(weighted.splice(idx, 1)[0].c);
  }
  return picked;
}

// =========================================================
// 📒 落地记账：登场角色 appearsCount+1 / lastSeenIndex=now
// =========================================================
export function recordAppearance(forum, names, options = {}) {
  const pool = ensurePool(forum);
  if (!Array.isArray(names) || names.length === 0) return pool;
  const nowIndex = Array.isArray(forum.threads) ? forum.threads.length : 0;
  pool.characters.forEach(c => {
    if (names.includes(c.name)) {
      c.appearsCount += 1;
      c.lastSeenIndex = nowIndex;
    }
  });
  return pool;
}

// =========================================================
// ⭐ 重点标签同步：以 followedNPCs 为唯一事实源，把 follow 状态投影到池中角色
// 用于：老数据补标 / 弹窗打开时纠正（池内直接读 c.followed，无需实时匹配）
// =========================================================
export function syncFollowedFlags(forum) {
  const pool = ensurePool(forum);
  const followed = forum.followedNPCs || [];
  pool.characters.forEach(c => {
    c.followed = followed.includes(c.name) || followed.some(n =>
      n && n.length >= 2 && c.name.length >= 2 && (n.includes(c.name) || c.name.includes(n))
    );
  });
  return pool;
}

// =========================================================
// 🌱 增量入库（开关默认关）：帖中新作者自动进池
// =========================================================
export function growPool(forum, names, maxSize = NPC_POOL_MAX) {
  const pool = ensurePool(forum);
  if (!Array.isArray(names)) return pool;
  names.forEach(raw => {
    const name = String(raw || '').trim();
    if (!name) return;
    if (pool.characters.some(c => c.name === name)) return;
    if (pool.characters.length >= maxSize) return; // 饱和后不再增长
    pool.characters.push({
      id: 'npc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
      name,
      description: '',
      lastSeenIndex: -1,
      appearsCount: 0,
      followed: false,
    });
  });
  return pool;
}
