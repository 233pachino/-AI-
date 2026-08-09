<!-- components/NpcPoolModal.vue -->
<!-- 🧬 NPC 生成矩阵弹窗：哑组件（props 下传、emit 上报） -->
<!-- 布局遵循「系统设置 & 预设管理」的 UI 逻辑：左侧按钮切换右侧上下两个界面 -->
<template>
  <div class="modal" v-if="isVisible">
    <div class="modal-content settings-modal-content npc-pool-modal-content">
      <div class="modal-header">
        <h3>🧬 NPC 生成矩阵</h3>
        <button class="close-btn" @click="$emit('close')">关闭</button>
      </div>

      <!-- 📦 上下文信息条：明确告知 绑定哪个存档 + 读取哪个预设 -->
      <div class="npc-ctx-bar">
        <span class="npc-ctx-item">
          <span class="label-text">📦 绑定存档</span>
          <span class="npc-ctx-value">{{ forum ? forum.name : '（未选择）' }}</span>
        </span>
        <span class="npc-ctx-item">
          <span class="label-text">📖 读取预设</span>
          <select class="minimal-input npc-preset-select" :value="selectedPresetId"
            @change="$emit('update:selected-preset', $event.target.value)">
            <option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </span>
      </div>

      <div class="settings-body">
        <!-- ═══ 左侧导航 ═══ -->
        <div class="settings-sidebar">
          <div class="sidebar-group">
            <div class="sidebar-group-title"><span>NPC 工作台</span></div>
            <div class="sidebar-item" :class="{ active: tab === 'dice' }" @click="tab = 'dice'">
              🎲 骰子参数
            </div>
            <div class="sidebar-item" :class="{ active: tab === 'guide' }" @click="tab = 'guide'">
              📖 NPC 生成指导
            </div>
            <div class="sidebar-item" :class="{ active: tab === 'matrix' }" @click="tab = 'matrix'">
              🧬 NPC 生成
            </div>
            <div class="sidebar-item" :class="{ active: tab === 'pool' }" @click="tab = 'pool'">
              👥 NPC 池
            </div>
          </div>
        </div>

        <!-- ═══ 右侧内容区 ═══ -->
        <div class="settings-main npc-main">
          <!-- ── 界面 0：🎲 骰子参数（发帖登场行为，每参数一卡） ── -->
          <template v-if="tab === 'dice'">
            <h4 class="panel-title">🎲 骰子参数</h4>

            <div class="dice-card">
              <div class="dice-card-head">
                <span class="dice-card-name">🎯 抓取范围</span>
                <span class="dice-card-ctrl">
                  <input type="number" min="1" max="999" v-model.number="dice.min" class="minimal-input dice-input" @change="saveDice" />~
                  <input type="number" min="1" max="999" v-model.number="dice.max" class="minimal-input dice-input" @change="saveDice" />
                </span>
              </div>
              <p class="dice-card-desc">每贴随机抓取 3~12 位 NPC 登场（≈1000 字预算内）。调大更热闹，调小更省 token。</p>
            </div>

            <div class="dice-card">
              <div class="dice-card-head">
                <span class="dice-card-name">⭐ 关注倍率</span>
                <span class="dice-card-ctrl">
                  <input type="number" min="1" max="99" v-model.number="dice.boost" class="minimal-input dice-input" @change="saveDice" />×
                </span>
              </div>
              <p class="dice-card-desc">被 follow 的重点 NPC 权重 ×3，冒泡概率约为路人 3 倍。1 = 人人平等。</p>
            </div>

            <div class="dice-card">
              <div class="dice-card-head">
                <span class="dice-card-name">🧊 冷却窗口</span>
                <span class="dice-card-ctrl">
                  <input type="number" min="0" max="99" v-model.number="dice.cool" class="minimal-input dice-input" @change="saveDice" />帖 ×
                  <input type="number" min="0.05" max="1" step="0.05" v-model.number="dice.factor" class="minimal-input dice-input" @change="saveDice" />
                </span>
              </div>
              <p class="dice-card-desc">刚登场角色在 N 帖内权重 ×倍率。0.2 = 骤降 80% 防复读；1 = 无惩罚。</p>
            </div>

            <div class="dice-card">
              <div class="dice-card-head">
                <span class="dice-card-name">✍️ 人工发帖注入</span>
                <span class="dice-card-ctrl">
                  <input type="number" min="1" max="99" v-model.number="dice.manualMin" class="minimal-input dice-input" @change="saveDice" />~
                  <input type="number" min="1" max="99" v-model.number="dice.manualMax" class="minimal-input dice-input" @change="saveDice" />人
                  <label class="dice-check"><input type="checkbox" v-model="dice.injectManual" @change="saveDice" /> {{ dice.injectManual ? '已开启' : '已关闭' }}</label>
                </span>
              </div>
              <p class="dice-card-desc">手动发帖/回帖时也掷骰注入演员表（默认 3~5 人，可自定义范围）。开 = 世界感统一。</p>
            </div>

            <div class="dice-card">
              <div class="dice-card-head">
                <span class="dice-card-name">🌱 新作者注入</span>
                <span class="dice-card-ctrl">
                  <label class="dice-check"><input type="checkbox" v-model="dice.autoGrow" @change="saveDice" /> {{ dice.autoGrow ? '已开启' : '已关闭' }}</label>
                </span>
              </div>
              <p class="dice-card-desc">帖中新作者自动入池（上限 100）。开 = 池子自己长大。</p>
            </div>
          </template>

          <!-- ── 界面 1：📖 NPC 生成指导 ── -->
          <template v-else-if="tab === 'guide'">
            <h4 class="panel-title">📖 NPC 生成指导</h4>

            <div class="gen-control">
              <div class="gen-title">⚙️ System 指令（指导生成 · 跨存档复用）</div>
              <textarea v-model="guideSysDraft" rows="6" class="minimal-textarea"
                placeholder="定义 AI 扮演的角色与输出格式..." @change="saveGuideSys"></textarea>
            </div>

            <div class="gen-control">
              <div class="gen-title">📚 预设模块（读取哪些提示词作为世界知识）</div>
              <div class="block-list">
                <label v-for="b in currentPresetBlocks" :key="b.id" class="block-item">
                  <input type="checkbox" :value="b.id" v-model="guideBlockIds" />
                  <span class="block-name">{{ b.name }}</span>
                  <span class="block-preview">{{ blockPreview(b) }}</span>
                </label>
                <div v-if="currentPresetBlocks.length === 0" class="npc-empty-small">
                  当前预设无可用模块（先在顶部选择预设）
                </div>
              </div>
              <div class="gen-hint">💡 指导生成只读取勾选的模块；json_structure / bottom_anchor 等发帖格式块自动排除。</div>
            </div>

            <div class="gen-btns">
              <button class="primary-btn" @click="emitGuide" :disabled="isGenerating || !forum">
                {{ isGenerating ? '生成中...' : '📖 生成NPC指导' }}
              </button>
            </div>

            <div v-if="npcGuide" class="guide-panel">
              <div class="guide-title">
                <span>📖 生成结果（可编辑）</span>
                <button class="tool-btn" @click="copyGuideToPreset">⇩ 填入生成预设</button>
              </div>
              <textarea v-model="guideDraft" rows="8" class="minimal-textarea"></textarea>
            </div>
          </template>

          <!-- ── 界面 2：🧬 NPC 生成 ── -->
          <template v-else-if="tab === 'matrix'">
            <h4 class="panel-title">🧬 NPC 生成</h4>

            <div class="gen-control">
              <div class="gen-title">⚙️ System 指令（NPC 生成 · 跨存档复用）</div>
              <textarea v-model="matrixSysDraft" rows="6" class="minimal-textarea"
                placeholder="定义 AI 扮演的角色与输出格式..." @change="saveMatrixSys"></textarea>
            </div>

            <div class="gen-control">
              <div class="gen-title">📚 预设模块（读取哪些提示词作为世界知识）</div>
              <div class="block-list">
                <label v-for="b in currentPresetBlocks" :key="b.id" class="block-item">
                  <input type="checkbox" :value="b.id" v-model="matrixBlockIds" />
                  <span class="block-name">{{ b.name }}</span>
                  <span class="block-preview">{{ blockPreview(b) }}</span>
                </label>
                <div v-if="currentPresetBlocks.length === 0" class="npc-empty-small">
                  当前预设无可用模块（先在顶部选择预设）
                </div>
              </div>
              <div class="gen-hint">💡 生成 NPC 只读取勾选的模块；json_structure / bottom_anchor 等发帖格式块自动排除。</div>
            </div>

            <div class="gen-control">
              <div class="gen-title">NPC 生成预设（玩家补充规则 · 可编辑 · 跨存档复用）</div>
              <textarea v-model="presetDraft" rows="4" class="minimal-textarea"
                placeholder="粘贴你的世界观/命名规则..." @change="savePresetDraft"></textarea>
              <div class="gen-row">
                <span class="label-text">生成数量</span>
                <input type="number" min="10" max="50" v-model.number="genCount" class="minimal-input gen-count" />
              </div>
            </div>

            <div class="gen-btns">
              <button class="primary-btn" @click="emitGenerate" :disabled="isGenerating || !forum">
                {{ isGenerating ? '生成中...' : '🧬 生成NPC' }}
              </button>
            </div>
          </template>

          <!-- ── 界面 3：NPC 池 ── -->
          <template v-else>
            <h4 class="panel-title">👥 NPC 池（随存档保存 · 上限 {{ MAX_SIZE }}）</h4>

            <div class="npc-stats">
              <span>共 {{ chars.length }} 位</span>
              <span>｜ 重点 {{ followedCount }}</span>
              <span>｜ {{ generatedAtText }}</span>
            </div>

            <div class="npc-toolbar">
              <input v-model="search" type="text" placeholder="搜索 NPC..." class="minimal-input npc-search" />
              <label class="npc-check"><input type="checkbox" v-model="onlyFollowed" /> 只看重点</label>
              <select v-model="sortBy" class="minimal-input npc-sort">
                <option value="appears">登场次数</option>
                <option value="recent">最近登场</option>
                <option value="name">名字</option>
              </select>
            </div>

            <div class="npc-list">
              <div v-for="c in pagedList" :key="c.id" class="npc-item" :class="{ followed: isFollowed(c) }"
                :title="expanded[c.id] ? '点击折叠描述' : '点击展开描述'" @click="toggleDesc(c.id)">
                <div class="npc-item-row">
                  <span v-if="isFollowed(c)" class="npc-badge" title="重点 NPC（帖子内 follow 标记）">★</span>
                  <span class="npc-name">{{ c.name }}</span>
                  <span class="npc-meta">登场 {{ c.appearsCount }}</span>
                  <span class="npc-fold-ind">{{ expanded[c.id] ? '▾' : '▸' }}</span>
                  <button class="action-text-btn danger-text" @click.stop="removeNpc(c)">删</button>
                </div>
                <div v-if="expanded[c.id]" class="npc-desc" @click.stop>
                  <textarea v-model="c.description" rows="2" class="minimal-textarea"
                    placeholder="description（背景+speech_style，50~100字）" @change="$emit('changed')"></textarea>
                </div>
              </div>

              <div v-if="chars.length === 0" class="npc-empty">
                池子空空如也：切到「🧬 NPC 生成」点「生成NPC」，或手动添加。
              </div>
              <div v-if="chars.length > 0 && onlyFollowed && pagedList.length === 0" class="npc-empty">
                暂无重点 NPC：在帖子详情页点「关注」即可标记重点，这里自动凸显。
              </div>
            </div>

            <!-- 分页 -->
            <div class="npc-pager">
              <button class="tool-btn" @click="page--" :disabled="page <= 1">◀ 上一页</button>
              <span class="npc-pager-info">第 {{ page }} / {{ totalPages }} 页</span>
              <button class="tool-btn" @click="page++" :disabled="page >= totalPages">下一页 ▶</button>
              <select v-model="pageSize" class="minimal-input npc-pagesize">
                <option :value="5">5 / 页</option>
                <option :value="10">10 / 页</option>
              </select>
            </div>

            <div class="npc-tools">
              <button class="tool-btn" @click="addNpc">➕ 手动添加 NPC</button>
              <button class="tool-btn" @click="clearPool">🗑 清空 NPC 池</button>
            </div>
          </template>
        </div>
      </div>

      <div class="modal-footer">
        <button class="primary-btn full-width" @click="$emit('close')">完成</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { NPC_POOL_MAX, normalizePool } from '../utils/npcPool';

const props = defineProps({
  isVisible: { type: Boolean, default: false },
  forum: { type: Object, default: null },            // 当前存档（含 npcPool，响应式引用）
  followedNPCs: { type: Array, default: () => [] },
  npcGenPreset: { type: String, default: '' },
  isGenerating: { type: Boolean, default: false },
  diceSettings: { type: Object, default: () => ({}) },
  presets: { type: Array, default: () => [] },       // 预设列表（生成矩阵读取哪个预设）
  selectedPresetId: { type: String, default: '' },
  npcGuide: { type: String, default: '' },           // AI 生成的 NPC 指导文本
  npcSystemPrompt: { type: String, default: '' },    // 生成NPC 的 System 指令（全局可编辑）
  npcGuideSystemPrompt: { type: String, default: '' }, // 生成指导 的 System 指令（全局可编辑）
});

const emit = defineEmits([
  'close',
  'generate',                 // ({ count, system, blocks }) 触发 LLM 生成 NPC 池
  'generate-guide',           // ({ system, blocks }) 触发 LLM 生成 NPC 指导
  'save-preset',              // (text) 保存全局生成预设
  'save-npc-system',          // (text) 保存生成NPC的 System 指令
  'save-guide-system',        // (text) 保存生成指导的 System 指令
  'toggle-follow',            // (npcName) 切换关注
  'changed',                  // 池子被编辑 → 父组件落盘
  'save-dice',                // (settings) 保存骰子参数
  'update:selected-preset',   // (presetId) 切换生成用的预设
]);

const MAX_SIZE = NPC_POOL_MAX;

// ── 界面切换（系统设置式左导航） ──
const tab = ref('guide'); // 'guide' | 'matrix' | 'pool'

// ── 本地状态 ──
const presetDraft = ref(props.npcGenPreset || '');
const guideDraft = ref(props.npcGuide || '');
const genCount = ref(25);
const search = ref('');
const onlyFollowed = ref(false);
const sortBy = ref('appears');

// 📚 预设模块勾选（默认全选可选块，排除发帖格式块）
const currentPreset = computed(() => props.presets.find(p => p.id === props.selectedPresetId));
const currentPresetBlocks = computed(() => {
  const p = currentPreset.value;
  if (!p?.promptList) return [];
  // 只展示知识类模块：写作风格/输出格式（writing_style/json_structure/bottom_anchor）
  // 不属于知识，不会发给本功能（发帖链路才会携带）
  return p.promptList.filter(b =>
    b.enabled && b.type !== 'placeholder' &&
    !['json_structure', 'bottom_anchor'].includes(b.name)
  );
});
// 📚 预设模块勾选：两页各自独立（指导页 ↔ 生成页互不干扰），切换预设时都重置为全选
const guideBlockIds = ref([]);
const matrixBlockIds = ref([]);
watch(currentPresetBlocks, blocks => {
  guideBlockIds.value = blocks.map(b => b.id);
  matrixBlockIds.value = blocks.map(b => b.id);
}, { immediate: true });
const blockPreview = (b) => {
  const t = String(b.content || '').trim().replace(/\n/g, ' ');
  return t ? t.slice(0, 48) + (t.length > 48 ? '…' : '') : '（占位符，内容由系统填充）';
};

// ⚙️ System 指令编辑（两个指令分开维护，随 prop 同步）
const guideSysDraft = ref(props.npcGuideSystemPrompt || '');
const matrixSysDraft = ref(props.npcSystemPrompt || '');
watch(() => props.npcGuideSystemPrompt, v => { guideSysDraft.value = v; });
watch(() => props.npcSystemPrompt, v => { matrixSysDraft.value = v; });
const saveGuideSys = () => emit('save-guide-system', guideSysDraft.value);
const saveMatrixSys = () => emit('save-npc-system', matrixSysDraft.value);

const dice = ref({
  min: props.diceSettings.npcActorMin ?? 3,
  max: props.diceSettings.npcActorMax ?? 12,
  boost: props.diceSettings.npcFollowBoost ?? 3,
  cool: props.diceSettings.npcCoolDownPosts ?? 3,
  factor: props.diceSettings.npcCoolDownFactor ?? 0.2,
  manualMin: props.diceSettings.npcManualMin ?? 3,
  manualMax: props.diceSettings.npcManualMax ?? 5,
  injectManual: props.diceSettings.npcInjectManual ?? true,
  autoGrow: props.diceSettings.npcAutoGrow ?? false,
});

watch(() => props.npcGenPreset, v => { presetDraft.value = v; });
watch(() => props.npcGuide, v => { guideDraft.value = v; });
watch(() => props.diceSettings, v => {
  dice.value = {
    min: v.npcActorMin ?? 3,
    max: v.npcActorMax ?? 12,
    boost: v.npcFollowBoost ?? 3,
    cool: v.npcCoolDownPosts ?? 3,
    factor: v.npcCoolDownFactor ?? 0.2,
    manualMin: v.npcManualMin ?? 3,
    manualMax: v.npcManualMax ?? 5,
    injectManual: v.npcInjectManual ?? true,
    autoGrow: v.npcAutoGrow ?? false,
  };
}, { deep: true });

// ── 派生 ──
const pool = computed(() => props.forum ? normalizePool(props.forum.npcPool) : { generatedAt: 0, characters: [] });
const chars = computed(() => pool.value.characters);
const followedSet = computed(() => new Set(props.followedNPCs || []));

const filtered = computed(() => {
  let list = chars.value;
  const kw = search.value.trim();
  if (kw) list = list.filter(c => c.name.includes(kw) || c.description.includes(kw));
  if (onlyFollowed.value) list = list.filter(c => isFollowed(c));
  if (sortBy.value === 'appears') list = [...list].sort((a, b) => b.appearsCount - a.appearsCount);
  else if (sortBy.value === 'recent') list = [...list].sort((a, b) => b.lastSeenIndex - a.lastSeenIndex);
  else list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  return list;
});

// ⭐ 重点判定：直接读池中角色的 c.followed 标签（follow 时同步打标，零匹配）
// 兜底：老数据未打标时按 followedNPCs 包含匹配补判
const isFollowed = (c) => {
  if (c.followed) return true;
  const names = followedSet.value;
  if (names.size === 0) return false;
  const cn = c.name;
  if (cn.length < 2) return false;
  return [...names].some(n =>
    n && n.length >= 2 && (n.includes(cn) || cn.includes(n))
  );
};
const followedCount = computed(() => chars.value.filter(c => isFollowed(c)).length);

// 📄 描述折叠（默认折叠，凸显 NPC 本体；点 ▸ 展开编辑）
const expanded = ref({});
const toggleDesc = (id) => { expanded.value[id] = !expanded.value[id]; };

// 📑 分页（5 / 10 每页）
const pageSize = ref(5);
const page = ref(1);
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)));
const pagedList = computed(() => {
  const start = (page.value - 1) * pageSize.value;
  return filtered.value.slice(start, start + pageSize.value);
});
watch(filtered, () => { page.value = 1; });
watch(pageSize, () => { page.value = 1; });
const generatedAtText = computed(() => {
  const t = pool.value.generatedAt;
  return t ? `生成于 ${new Date(t).toLocaleDateString('zh-CN')}` : '尚未生成';
});

// ── 操作 ──
const savePresetDraft = () => emit('save-preset', presetDraft.value);

// 两个生成按钮：带出当前 System 指令 + 勾选的模块
const emitGenerate = () => emit('generate', {
  count: genCount.value,
  system: props.npcSystemPrompt,
  blocks: [...matrixBlockIds.value],
});
const emitGuide = () => emit('generate-guide', {
  system: props.npcGuideSystemPrompt,
  blocks: [...guideBlockIds.value],
});

// 指导一键填入生成预设（追加到末尾，随预设持久化）
const copyGuideToPreset = () => {
  const guide = guideDraft.value.trim();
  if (!guide) return;
  presetDraft.value = presetDraft.value.trim() + (presetDraft.value.trim() ? '\n\n' : '') + guide;
  emit('save-preset', presetDraft.value);
  alert('NPC 生成指导已填入生成预设，可继续编辑或直接生成 NPC。');
};

const removeNpc = (c) => {
  if (!props.forum) return;
  if (confirm(`移除 NPC【${c.name}】？`)) {
    const idx = props.forum.npcPool.characters.findIndex(x => x.id === c.id);
    if (idx > -1) props.forum.npcPool.characters.splice(idx, 1);
    emit('changed');
  }
};

const addNpc = () => {
  if (!props.forum) return;
  if (props.forum.npcPool.characters.length >= MAX_SIZE) return alert('池子已满（上限 100）');
  props.forum.npcPool.characters.push({
    id: 'npc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
    name: '新NPC_' + (props.forum.npcPool.characters.length + 1),
    description: '',
    lastSeenIndex: -1,
    appearsCount: 0,
  });
  emit('changed');
};

const clearPool = () => {
  if (!props.forum) return;
  if (confirm('清空整个 NPC 池？（不会影响已生成的帖子）')) {
    props.forum.npcPool.characters = [];
    props.forum.npcPool.generatedAt = 0;
    emit('changed');
  }
};

const saveDice = () => {
  emit('save-dice', {
    npcActorMin: Math.max(1, Number(dice.value.min) || 3),
    npcActorMax: Math.max(1, Number(dice.value.max) || 12),
    npcFollowBoost: Math.max(1, Number(dice.value.boost) || 3),
    npcCoolDownPosts: Math.max(0, Number(dice.value.cool) || 0),
    npcCoolDownFactor: Math.min(1, Math.max(0.05, Number(dice.value.factor) || 0.2)),
    npcManualMin: Math.max(1, Number(dice.value.manualMin) || 3),
    npcManualMax: Math.max(1, Number(dice.value.manualMax) || 5),
    npcInjectManual: !!dice.value.injectManual,
    npcAutoGrow: !!dice.value.autoGrow,
  });
};
</script>

<style scoped>
/* ═══ 弹窗：完全复刻「系统设置 & 预设管理」 ═══
   （尺寸/header/footer/侧栏/主区全部走全局 settings-modal-content 样式） */
.npc-pool-modal-content {
  /* 无覆盖：完全继承 .settings-modal-content（1000px · 85vh 固定） */
}

/* ═══ 上下文信息条：存档 + 预设 ═══ */
.npc-ctx-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 10px 30px;
  background: var(--bg-hover);
  border-bottom: 1px solid var(--border-color);
}

.npc-ctx-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.npc-ctx-value {
  font-weight: 700;
  color: var(--border-focus);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.npc-preset-select {
  min-width: 150px;
}

/* ═══ 双栏主体 ═══ */
.npc-main {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  /* padding/overflow 继承全局 .settings-main（30px · auto 滚动） */
}

.npc-main .panel-title {
  margin: 0;
  flex-shrink: 0;
}

/* ═══ 骰子参数卡片（每参数一卡 + 讲解） ═══ */
.dice-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-hover);
  flex-shrink: 0;
}

.dice-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.dice-card-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-title);
  white-space: nowrap;
}

.dice-card-ctrl {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-muted);
}

.dice-card-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--text-muted);
}

/* ═══ 生成控制区 ═══ */
.gen-control {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-hover);
  flex-shrink: 0;
}

.gen-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
}

.gen-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.sys-switch {
  width: 130px;
}

/* 📚 预设模块勾选列表 */
.block-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 140px;
  overflow-y: auto;
  padding-right: 4px;
}

.block-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
}

.block-item:hover {
  background: var(--bg-panel);
}

.block-name {
  font-weight: 700;
  color: var(--border-focus);
  white-space: nowrap;
  min-width: 90px;
}

.block-preview {
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.npc-empty-small {
  font-size: 12px;
  color: var(--text-muted);
  padding: 8px;
  text-align: center;
  border: 1px dashed var(--border-color);
  border-radius: 6px;
}

.gen-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.gen-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.gen-count {
  width: 64px;
  text-align: center;
}

.gen-btns {
  display: flex;
  gap: 10px;
}

/* ═══ 指导结果区 ═══ */
.guide-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px dashed var(--border-focus);
  border-radius: 10px;
  background: #eff6ff;
  flex-shrink: 0;
}

.guide-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--border-focus);
}

/* ═══ 骰子参数 ═══ */
.dice-params {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-hover);
  font-size: 13px;
  color: var(--text-muted);
  flex-shrink: 0;
}

.dice-item {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.dice-input {
  width: 72px;
  text-align: center;
  padding: 4px 6px;
}

/* 隐藏原生上下 spinner 键，容纳更宽数字 */
.dice-input::-webkit-inner-spin-button,
.dice-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.dice-input[type='number'] {
  -moz-appearance: textfield;
  appearance: textfield;
}

.dice-check {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  white-space: nowrap;
}

/* ═══ NPC 池页 ═══ */
.npc-stats {
  font-size: 13px;
  color: var(--text-muted);
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--border-color);
  flex-shrink: 0;
}

.npc-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.npc-search {
  flex: 1;
}

.npc-check {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--text-muted);
  white-space: nowrap;
  cursor: pointer;
}

.npc-sort {
  width: 110px;
}

/* 分组列表（限高滚动） */
.npc-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 38vh;
  overflow-y: auto;
  padding-right: 6px;
}

/* NPC 卡片：普通态低调，重点态金框凸显 */
.npc-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-hover);
  flex-shrink: 0;
  transition: all 0.2s;
}

.npc-item {
  cursor: pointer;
}

.npc-item:hover {
  border-color: var(--border-focus);
}

/* ⭐ 重点 NPC：金色渐变 + 金边框 + 星标，视觉第一优先级 */
.npc-item.followed {
  background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
  border-color: #f59e0b;
  box-shadow: 0 2px 10px rgba(245, 158, 11, 0.18);
}

.npc-item.followed:hover {
  border-color: #d97706;
  box-shadow: 0 4px 14px rgba(245, 158, 11, 0.28);
}

.npc-item.followed .npc-name {
  color: #92400e;
}

.npc-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: linear-gradient(135deg, #f59e0b, #d97706);
  color: #fff;
  font-size: 12px;
  flex-shrink: 0;
  box-shadow: 0 1px 4px rgba(245, 158, 11, 0.4);
}

.npc-item-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.npc-name {
  font-weight: 700;
  color: var(--text-title);
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.npc-meta {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
}

/* 折叠指示器（整卡点击切换，光标提示） */
.npc-fold-ind {
  font-size: 12px;
  color: var(--text-muted);
  flex-shrink: 0;
  width: 14px;
  text-align: center;
}

.npc-item textarea {
  font-size: 12px;
}

.npc-empty {
  font-size: 13px;
  color: var(--text-muted);
  border: 1px dashed var(--border-color);
  border-radius: 8px;
  padding: 14px;
  text-align: center;
  flex-shrink: 0;
}

/* 分页条 */
.npc-pager {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.npc-pager-info {
  font-size: 13px;
  color: var(--text-muted);
  white-space: nowrap;
}

.npc-pagesize {
  width: 80px;
  margin-left: auto;
}

.npc-tools {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

/* 细滚动条 */
.npc-list::-webkit-scrollbar,
.npc-main::-webkit-scrollbar {
  width: 8px;
}

.npc-list::-webkit-scrollbar-thumb,
.npc-main::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 4px;
}

.npc-list::-webkit-scrollbar-thumb:hover,
.npc-main::-webkit-scrollbar-thumb:hover {
  background: var(--border-focus);
}

.npc-list::-webkit-scrollbar-track,
.npc-main::-webkit-scrollbar-track {
  background: transparent;
}
</style>
