<!-- components/NpcDetail.vue -->
<!-- 🎭 NPC 个人档案页：纯自包含组件（数据自取自存，不改动 App.vue / db.js） -->
<template>
  <main class="thread-detail-area">

    <!-- ═══════════ 空态 1：未选中 NPC ═══════════ -->
    <div v-if="!npc" class="empty-state">
      <div class="empty-icon">👈</div>
      <h3>请在左侧选择一个 NPC 查阅档案</h3>
      <p>选中后即可查看其发帖轨迹、互动统计，并一键生成角色档案</p>
    </div>

    <!-- ═══════════ 空态 2：NPC 已移除/查无此人 ═══════════ -->
    <div v-else-if="deleted || !forum" class="empty-state">
      <div class="empty-icon">🕳️</div>
      <h3>该 NPC 已从监视网移除</h3>
      <p>档案数据已按你的操作处理，左侧列表已同步刷新</p>
    </div>

    <!-- ═══════════ 主界面 ═══════════ -->
    <div v-else class="post-main">

      <!-- ──────── 1. 头部卡片 ──────── -->
      <div class="profile-header">
        <div class="avatar-wrap">
          <div class="avatar-large avatar-uploader" @click="avatarInput.click()"
            :title="hasAvatar ? '点击更换头像' : '点击上传头像'">
            <img v-if="hasAvatar" :src="profile.avatar" class="avatar-img" alt="" />
            <span v-else>{{ initial }}</span>
            <span class="avatar-hover">📷 上传</span>
          </div>
          <button v-if="hasAvatar" class="avatar-zoom-btn" @click.stop="fullModal = true" title="查看头像全图">🔍</button>
        </div>
        <input ref="avatarInput" type="file" accept="image/*" style="display: none;" @change="onFilePicked" />
        <div class="title-area">
          <div class="name-row">
            <h2 class="npc-name">{{ npc }}</h2>
            <span class="tag-gold">[重点关注]</span>
          </div>
          <div class="npc-status">
            <span class="status-dot" :class="{ ok: !!profile }"></span>
            {{ profile ? '档案已挂载' : '游荡中 · 数据已挂载' }}
            <span v-if="profile?.updatedAt" class="updated-at">更新于 {{ profile.updatedAt }}</span>
          </div>
          <div class="header-actions">
            <button class="mini-btn outline-btn" @click="handleUnfollow" title="只从监视网移除显示，档案保留">
              ✕ Unfollow
            </button>
            <button class="mini-btn danger-btn" @click="handleDelete" title="彻底删除该 NPC 的所有档案数据">
              🗑 Delete
            </button>
          </div>
        </div>
        <!-- 私信入口：与头像框平行、靠右，显眼又顺手 -->
        <button class="dm-entry-btn" @click="showDm = true" title="发起私信">✉ 私信</button>
      </div>

      <!-- ──────── 2. 数据看板（纯 JS 统计，零模型成本） ──────── -->
      <div class="stats-board">
        <div class="stat-cell">
          <div class="stat-num">{{ mine.threadCount }}</div>
          <div class="stat-label">发帖</div>
        </div>
        <div class="stat-cell">
          <div class="stat-num">{{ mine.replyCount }}</div>
          <div class="stat-label">回复</div>
        </div>
        <div class="stat-cell">
          <div class="stat-num">{{ mine.quotedCount }}</div>
          <div class="stat-label">被引用</div>
        </div>
        <div class="stat-cell stat-top">
          <div class="stat-label" style="margin-bottom: 6px;">常互动 TOP3</div>
          <div class="top-chips">
            <span v-for="(name, i) in mine.topInteractions" :key="name" class="chip">
              {{ i + 1 }}. {{ name }}
            </span>
            <span v-if="mine.topInteractions.length === 0" class="chip muted">暂无记录</span>
          </div>
        </div>
      </div>

      <!-- ──────── 3. 最近发帖（紧凑卡片：标题 + 前200字 + 点赞 + 回复数） ──────── -->
      <div class="box-panel">
        <h4 class="panel-title">📝 最近发帖 <span class="panel-hint">(想看全文点右上角 ↗ 原帖)</span></h4>
        <div v-if="mine.hisThreads.length === 0" class="mini-empty">该 NPC 尚未发布过帖子</div>
        <div v-for="t in mine.hisThreads" :key="t.id" class="post-card">
          <div class="post-card-head">
            <span class="tag">[{{ t.section || '综合' }}]</span>
            <span class="post-title">{{ t.title }}</span>
            <span class="post-time">{{ t.timestamp }}</span>
            <button class="jump-btn" title="跳回原帖" @click.stop="$emit('jump-to-thread', t.id)">↗ 原帖</button>
          </div>
          <p class="post-summary">{{ t.summary }}</p>
          <div class="post-meta">
            <span class="meta-item">👍 {{ t.likes }}</span>
            <span class="meta-item">💬 {{ t.repliesCount }} 回复</span>
          </div>
        </div>
      </div>

      <!-- ──────── 4. 最近回复 + 引用关系 ──────── -->
      <div class="box-panel">
        <h4 class="panel-title">💬 最近回复 <span class="panel-hint">(含引用关系)</span></h4>
        <div v-if="mine.hisReplies.length === 0" class="mini-empty">该 NPC 尚未回复过任何人</div>
        <div v-for="r in mine.hisReplies" :key="r.threadId + '-' + r.floor" class="reply-card">
          <div class="reply-head">
            <span class="tag tag-thread">《{{ r.threadTitle }}》</span>
            <span class="post-time">#{{ r.floor }}楼 · {{ r.timestamp }}</span>
            <button class="jump-btn" title="跳回原帖" @click.stop="$emit('jump-to-thread', r.threadId)">↗ 原帖</button>
          </div>
          <div v-if="r.quote" class="quote-box">
            <span class="quote-author">↳ 引用 #{{ r.quote.floor }}楼 [{{ r.quote.author }}]</span>
            <span class="quote-text">“{{ r.quote.content }}”</span>
          </div>
          <p class="reply-content">{{ r.content }}</p>
        </div>
      </div>

      <!-- ──────── 5. 一键生成 Profile ──────── -->
      <div class="generate-area">
        <button class="generate-btn" :disabled="isGenerating" @click="openProfileModal">
          <template v-if="isGenerating">🔄 正在拼装人设档案…</template>
          <template v-else-if="profile">🔄 重新生成 Profile（覆盖旧档）</template>
          <template v-else>✨ 一键生成 NPC 的 Profile</template>
        </button>
        <p v-if="errorMsg" class="error-msg">⚠ {{ errorMsg }}</p>
        <p v-else class="generate-hint">档案由「帖子正文 + 回复实录 + 引用关系」挖掘而来，世界观只做辅助补全</p>
      </div>

      <!-- ──────── 6. 档案展示区 ──────── -->
      <div v-if="profile" class="box-panel profile-panel">
        <div class="panel-head-row">
          <h4 class="panel-title" style="margin-bottom: 0;">📚 角色档案 / Profile</h4>
          <div class="head-btns">
            <template v-if="!editing">
              <button class="mini-btn outline-btn" @click="startEdit" title="修改档案内容">✏ 修改</button>
              <button class="mini-btn outline-btn" @click="toggleMildMode">
                {{ mildMode ? '🌿 温和模式 ON' : '🔞 温和模式 OFF' }}
              </button>
            </template>
            <template v-else>
              <button class="mini-btn outline-btn" @click="cancelEdit">取消</button>
              <button class="mini-btn primary-mini" @click="saveEdit">💾 保存</button>
            </template>
          </div>
        </div>

        <!-- 6.0 编辑表单（点 ✏ 修改 时显示，玩家可自定义档案） -->
        <div v-if="editing" class="edit-form">
          <div class="edit-grid">
            <label>种族<input v-model.trim="draft.basic.species" /></label>
            <label>年龄<input v-model.trim="draft.basic.age" /></label>
            <label>性别<input v-model.trim="draft.basic.gender" /></label>
            <label>性向<input v-model.trim="draft.basic.sexuality" /></label>
          </div>
          <label>称号（每行一个）<textarea rows="1" v-model.trim="draft.aliases" /></label>
          <label>外貌<textarea rows="2" v-model.trim="draft.appearance" /></label>
          <label>性格<textarea rows="2" v-model.trim="draft.personality" /></label>
          <label>喜好（每行一个）<textarea rows="2" v-model.trim="draft.likes" /></label>
          <label>厌恶（每行一个）<textarea rows="2" v-model.trim="draft.dislikes" /></label>
          <label>说话方式<textarea rows="1" v-model.trim="draft.speech.style" /></label>
          <label>口头禅/例句（每行一个）<textarea rows="2" v-model.trim="draft.speech.examples" /></label>
          <label>关系<textarea rows="1" v-model.trim="draft.relationship" /></label>
          <label>历史<textarea rows="2" v-model.trim="draft.history" /></label>
          <label>亲密基调（每行一个）<textarea rows="2" v-model.trim="draft.kinks" /></label>
        </div>

        <!-- 6.1 基础信息 -->
        <div class="basic-grid">
          <div class="basic-cell"><span class="basic-key">种族</span><span class="basic-val">{{ f(basic.species) }}</span></div>
          <div class="basic-cell"><span class="basic-key">年龄</span><span class="basic-val">{{ f(basic.age) }}</span></div>
          <div class="basic-cell"><span class="basic-key">性别</span><span class="basic-val">{{ f(basic.gender) }}</span></div>
          <div class="basic-cell"><span class="basic-key">性向</span><span class="basic-val">{{ f(basic.sexuality) }}</span></div>
        </div>
        <div v-if="aliases.length" class="aliases-row">
          <span class="basic-key">称号</span>
          <span v-for="a in aliases" :key="a" class="chip gold">{{ a }}</span>
        </div>

        <!-- 6.2 外貌 / 性格 -->
        <div class="kv-block" v-if="f(profile.appearance)">
          <h5 class="kv-title">👤 外貌</h5>
          <p>{{ profile.appearance }}</p>
        </div>
        <div class="kv-block" v-if="f(profile.personality)">
          <h5 class="kv-title">🧠 性格</h5>
          <p>{{ profile.personality }}</p>
        </div>

        <!-- 6.3 喜好 / 厌恶 -->
        <div class="kv-block">
          <h5 class="kv-title">👍 喜好</h5>
          <div class="chips-row">
            <span v-for="l in likes" :key="l" class="chip">{{ l }}</span>
            <span v-if="likes.length === 0" class="chip muted">暂无</span>
          </div>
        </div>
        <div class="kv-block">
          <h5 class="kv-title">👎 厌恶</h5>
          <div class="chips-row">
            <span v-for="d in dislikes" :key="d" class="chip red">{{ d }}</span>
            <span v-if="dislikes.length === 0" class="chip muted">暂无</span>
          </div>
        </div>

        <!-- 6.4 说话方式 -->
        <div class="kv-block" v-if="f(speech.style) || speechExamples.length">
          <h5 class="kv-title">🗣 说话方式</h5>
          <p v-if="f(speech.style)" class="speech-style">{{ speech.style }}</p>
          <div v-for="(ex, i) in speechExamples" :key="i" class="speech-example">
            “{{ ex }}”
          </div>
        </div>

        <!-- 6.5 关系与历史 -->
        <div class="kv-block" v-if="f(profile.relationship)">
          <h5 class="kv-title">🤝 关系</h5>
          <p>{{ profile.relationship }}</p>
        </div>
        <div class="kv-block" v-if="f(profile.history)">
          <h5 class="kv-title">📜 历史</h5>
          <p>{{ profile.history }}</p>
        </div>

        <!-- 6.6 亲密设定（折叠 + 温和模式双保险） -->
        <div v-if="!mildMode" class="kv-block nsfw-block">
          <h5 class="kv-title nsfw-title" @click="nsfwVisible = !nsfwVisible">
            🔞 亲密设定 / KINKS
            <span class="panel-hint">{{ nsfwVisible ? '(点击收起)' : '(点击展开)' }}</span>
          </h5>
          <div v-if="nsfwVisible">
            <div v-if="f(nsfw.tone)" class="nsfw-tone">基调：{{ nsfw.tone }}<span v-if="f(nsfw.notes)"> · {{ nsfw.notes }}</span></div>
            <div class="chips-row">
              <span v-for="k in kinks" :key="k" class="chip purple">{{ k }}</span>
              <span v-if="kinks.length === 0" class="chip muted">无特别设定</span>
            </div>
          </div>
        </div>

        <!-- 6.7 证据来源 -->
        <div v-if="evidence.length" class="kv-block evidence-block">
          <h5 class="kv-title">🔍 档案证据来源</h5>
          <ul>
            <li v-for="(ev, i) in evidence" :key="i">{{ ev }}</li>
          </ul>
        </div>
      </div>

      <!-- ──────── 8. 生成配置弹窗：选 preset + 勾选采纳的 prompts ──────── -->
      <div v-if="showProfileModal" class="profile-modal" @click.self="closeProfileModal">
        <div class="profile-modal-box">
          <div class="modal-head">
            <h3>🎭 生成 NPC 档案 · 选择世界观来源</h3>
            <button class="modal-close" @click="closeProfileModal">✕</button>
          </div>
          <div class="modal-body">
            <div class="preset-row">
              <label class="preset-label">世界观预设</label>
              <select class="preset-select" v-model="selectedPresetId" @change="onPresetChange">
                <option v-for="p in modalPresets" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
              <span v-if="recommendPresetName" class="preset-tip">推荐：该 NPC 帖子多由「{{ recommendPresetName }}」生成</span>
            </div>
            <p class="modal-hint">勾选要采纳的提示项（仅这些会作为世界观发给模型）：</p>
            <div class="prompt-list">
              <label v-for="p in currentPresetPrompts" :key="p.id" class="prompt-item" :class="{ disabled: !p.enabled }">
                <input type="checkbox" :value="p.id" v-model="checkedPromptIds" :disabled="!p.enabled" />
                <span class="prompt-name">{{ p.name }}</span>
                <span class="prompt-type">{{ p.type || 'core' }}</span>
                <span class="prompt-preview">{{ p.content ? p.content.slice(0, 48) + (p.content.length > 48 ? '…' : '') : '（占位符，内容由系统填充）' }}</span>
              </label>
            </div>
            <p class="modal-warn">💡 提示：json_structure / bottom_anchor / writing_rules 等"发帖专用"提示不建议勾选；role（世界观）与 history（历史证据）通常足够。</p>
          </div>
          <div class="modal-foot">
            <button class="mini-btn outline-btn" @click="closeProfileModal">取消</button>
            <button class="modal-confirm" :disabled="isGenerating" @click="confirmGenerate">
              {{ isGenerating ? '🔄 生成中…' : '✨ 生成档案' }}
            </button>
          </div>
        </div>
      </div>

      <!-- ──────── 9. 头像裁剪弹窗 ──────── -->
      <div v-if="cropModal" class="profile-modal" @click.self="closeCrop">
        <div class="profile-modal-box">
          <div class="modal-head">
            <h3>✂ 裁剪头像 <span class="panel-hint">(拖动黄色方框选取范围)</span></h3>
            <button class="modal-close" @click="closeCrop">✕</button>
          </div>
          <div class="crop-body">
            <div class="crop-stage" :style="{ width: displayW + 'px', height: displayH + 'px' }"
              @mousemove="onCropMove" @mouseup="endCropDrag" @mouseleave="endCropDrag">
              <img :src="cropSrc" draggable="false" alt="" />
              <div class="crop-box" :style="cropBoxStyle" @mousedown.prevent="startCropDrag($event)"></div>
            </div>
            <p class="crop-hint">方框固定为正方形，拖到想要的位置后点「截图保存」；原图会存为可放大查看的全图。</p>
          </div>
          <div class="modal-foot">
            <button class="mini-btn outline-btn" @click="skipCrop">跳过截图（全图居中）</button>
            <button class="modal-confirm" @click="confirmCrop">✂ 截图保存</button>
          </div>
        </div>
      </div>

      <!-- ──────── 10. 头像全图弹窗 ──────── -->
      <div v-if="fullModal" class="profile-modal" @click.self="fullModal = false">
        <div class="profile-modal-box">
          <div class="modal-head">
            <h3>🔍 {{ npc }} 的头像全图</h3>
            <button class="modal-close" @click="fullModal = false">✕</button>
          </div>
          <div class="avatar-full-body">
            <img :src="profile.avatarFull || profile.avatar" alt="" />
          </div>
          <div class="modal-foot">
            <button class="mini-btn outline-btn" @click="removeAvatar">🗑 移除头像</button>
            <button class="modal-confirm" @click="fullModal = false">关闭</button>
          </div>
        </div>
      </div>

      <!-- ──────── 11. 私信弹窗（WhatsApp 风） ──────── -->
      <Message v-if="showDm" :npc="npc" @close="showDm = false" />
    </div>
  </main>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useForumStore } from '../composables/useForumStore';
import { generateNpcProfile } from '../services/llm-profile';
import Message from './Message.vue';

// 公共仓库（唯一数据源）：本组件只读仓库、写仓库时找管理员（store 方法）
const store = useForumStore();

// =========================================================
// props / emits（保持与 App.vue 现有调用完全兼容）
// =========================================================
const props = defineProps({
  npc: String
});
const emit = defineEmits(['unfollow', 'delete-npc', 'jump-to-thread', 'profile-updated']);

// =========================================================
// 本地状态（forum / profile / mine 全部从公共仓库派生：
// 仓库一变，档案、看板、统计自动刷新，无需手动 reload）
// =========================================================
const forum = computed(() => {
  if (!props.npc) return null;
  const forums = store.forums.value || [];
  let f = forums.find(x => (x.followedNPCs || []).includes(props.npc));
  if (!f) f = forums.find(x => (x.threads || []).some(t => t.author === props.npc));
  return f || null;
});
const profile = computed(() => forum.value?.npcProfiles?.[props.npc] || null);
const mine = computed(() => forum.value ? mineNpcData(forum.value.threads || [], props.npc) : emptyMine());
const isGenerating = ref(false);
const errorMsg = ref('');
const deleted = ref(false);
const nsfwVisible = ref(false);
const mildMode = ref(localStorage.getItem('ai_forum_nsfw_mode') === 'off');

// 头像相关状态
const avatarInput = ref(null);
const cropModal = ref(false);
const fullModal = ref(false);
const cropImage = ref(null);
const cropSrc = ref('');
const cropImageNatural = ref({ w: 0, h: 0 });
const displayW = ref(0);
const displayH = ref(0);
const cropBox = ref({ x: 0, y: 0, size: 200 });
const cropDragging = ref(null);

// 档案编辑状态
const editing = ref(false);
const draft = ref(null);

// 私信弹窗状态
const showDm = ref(false);

const hasAvatar = computed(() => !!(profile.value?.avatarFull || profile.value?.avatar));
const cropBoxStyle = computed(() => ({
  left: cropBox.value.x + 'px',
  top: cropBox.value.y + 'px',
  width: cropBox.value.size + 'px',
  height: cropBox.value.size + 'px'
}));

// 生成配置弹窗状态
const showProfileModal = ref(false);
const modalPresets = ref([]);
const selectedPresetId = ref('');
const checkedPromptIds = ref([]);
const recommendPresetName = ref('');
const currentPresetPrompts = computed(() => {
  const p = modalPresets.value.find(x => x.id === selectedPresetId.value);
  return p?.promptList || [];
});

// 档案中可能缺失的字段兜底
const basic = computed(() => (profile.value?.basic && typeof profile.value.basic === 'object') ? profile.value.basic : {});
const aliases = computed(() => toArray(profile.value?.aliases));
const likes = computed(() => toArray(profile.value?.likes));
const dislikes = computed(() => toArray(profile.value?.dislikes));
const speech = computed(() => {
  const s = profile.value?.speech;
  if (!s) return {};
  return typeof s === 'string' ? { style: s, examples: [] } : s;
});
const speechExamples = computed(() => toArray(speech.value?.examples));
const kinks = computed(() => toArray(profile.value?.kinks));
const nsfw = computed(() => (profile.value?.nsfw && typeof profile.value.nsfw === 'object') ? profile.value.nsfw : {});
const evidence = computed(() => toArray(profile.value?._evidence));

const initial = computed(() => props.npc ? props.npc.charAt(0).toUpperCase() : '?');

// =========================================================
// 挖矿统计：纯 JS，零模型成本
// =========================================================
function emptyMine() {
  return { hisThreads: [], hisReplies: [], repliedTo: {}, quotedBy: {}, topInteractions: [], threadCount: 0, replyCount: 0, quotedCount: 0, evidenceText: '' };
}

function mineNpcData(threads, npcName) {
  const result = emptyMine();
  if (!Array.isArray(threads)) return result;

  // 1) 他发的帖子（最近 5 篇）
  const hisThreads = threads.filter(t => t && t.author === npcName);
  result.threadCount = hisThreads.length;
  result.hisThreads = hisThreads.slice(0, 5).map(t => ({
    id: t.id,
    presetId: t.presetId,
    title: t.title || '（无标题）',
    section: t.section || '综合',
    timestamp: t.timestamp || '',
    // 展示用摘要：正文前 200 字（想看全文点 ↗ 原帖）
    summary: t.content ? (t.content.length > 200 ? t.content.slice(0, 200) + '…' : t.content) : (t.miniSum || '（无正文）'),
    // 证据用：优先用模型提纯的 miniSum
    miniSum: t.miniSum || '',
    likes: t.stats?.likes || 0,
    repliesCount: (t.replies || []).length
  }));

  // 2) 他发的回复（最近 10 条，记录所属帖子）
  const allReplies = [];
  threads.forEach(t => {
    (t.replies || []).forEach(r => {
      if (!r || r.author !== npcName) return;
      allReplies.push({ r, t });
    });
  });
  result.replyCount = allReplies.length;
  result.hisReplies = allReplies.slice(0, 10).map(({ r, t }) => ({
    threadId: t.id,
    threadTitle: t.title || '（无标题）',
    presetId: r.presetId,
    floor: r.floor ?? '?',
    timestamp: r.timestamp || '',
    content: r.content || '',
    quote: r.quote ? { floor: r.quote.floor, author: r.quote.author, content: r.quote.content } : null
  }));

  // 3) 互动统计：他引用了谁 / 谁引用了他的发言
  threads.forEach(t => {
    (t.replies || []).forEach(r => {
      if (!r) return;
      if (r.author === npcName && r.quote && r.quote.author) {
        result.repliedTo[r.quote.author] = (result.repliedTo[r.quote.author] || 0) + 1;
      }
      if (r.quote && r.quote.author === npcName && r.author) {
        result.quotedBy[r.author] = (result.quotedBy[r.author] || 0) + 1;
        result.quotedCount++;
      }
    });
  });

  // TOP3 常互动：合并"他回别人"+"别人引用他"
  const merged = {};
  Object.entries(result.repliedTo).forEach(([k, v]) => merged[k] = (merged[k] || 0) + v);
  Object.entries(result.quotedBy).forEach(([k, v]) => merged[k] = (merged[k] || 0) + v);
  result.topInteractions = Object.entries(merged)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);

  // 4) 证据文本（喂给 LLM，控制 token 成本）
  let ev = `【该网友最近发帖 ${result.hisThreads.length} 篇】\n`;
  result.hisThreads.forEach(t => {
    ev += `- 帖《${t.title}》 [${t.section}] ${t.timestamp}\n  摘要:${t.miniSum || t.summary}\n`;
  });
  ev += `\n【该网友最近回复 ${result.hisReplies.length} 条】\n`;
  result.hisReplies.forEach(r => {
    const q = r.quote ? `（引用了 #${r.quote.floor}楼 [${r.quote.author}] 的"${r.quote.content}"）` : '';
    ev += `- 在《${r.threadTitle}》#${r.floor}楼 ${q}: ${r.content}\n`;
  });
  result.evidenceText = ev;

  return result;
}

// =========================================================
// 数据加载：数据已由 computed 自动从仓库派生，
// 这里只需在切换 NPC 时重置局部 UI 状态
// =========================================================
function reload() {
  deleted.value = false;
  errorMsg.value = '';
}

watch(() => props.npc, reload, { immediate: true });

// =========================================================
// 动作：Follow / Delete / 生成 / 温和模式
// =========================================================
function handleUnfollow() {
  // 软移除：只从监视网列表摘除（父组件统一处理），档案数据保留
  emit('unfollow', props.npc);
  deleted.value = true;
}

function handleDelete() {
  if (!props.npc) return;
  if (!confirm(`确认彻底删除 NPC「${props.npc}」？\n该操作会同时清空其角色档案，且不可恢复！`)) return;
  // 1) 从监视网摘除（父组件处理列表刷新）
  emit('unfollow', props.npc);
  // 2) 仓库管理员统一处理：清空档案 + 摘除名单 + 持久化
  store.deleteNpcProfile(forum.value?.id, props.npc);
  emit('delete-npc', props.npc);
  deleted.value = true;
}

// =========================================================
// 生成配置弹窗（用户选择 preset + 勾选采纳的 prompts）
// =========================================================
function openProfileModal() {
  if (!forum.value || !props.npc) return;
  modalPresets.value = store.presets.value;
  if (modalPresets.value.length === 0) {
    errorMsg.value = '没有可用预设，请先到系统设置里配置预设';
    return;
  }
  // 默认选中：该 NPC 帖子/回复中出现最多的 presetId（老帖无标签则退回第一个预设）
  const freqId = findFrequentPresetId();
  const isValid = freqId && modalPresets.value.some(p => p.id === freqId);
  selectedPresetId.value = isValid ? freqId : modalPresets.value[0].id;
  recommendPresetName.value = isValid ? (modalPresets.value.find(p => p.id === freqId)?.name || '') : '';
  const preset = modalPresets.value.find(p => p.id === selectedPresetId.value);
  applyPresetDefaults(preset);
  showProfileModal.value = true;
}

function closeProfileModal() {
  showProfileModal.value = false;
}

function onPresetChange() {
  const preset = modalPresets.value.find(p => p.id === selectedPresetId.value);
  applyPresetDefaults(preset);
}

// 默认勾选：role（世界观角色）+ history（历史证据语义），其余留给用户自行取舍
function applyPresetDefaults(preset) {
  if (!preset?.promptList) { checkedPromptIds.value = []; return; }
  const want = ['role', 'history'];
  checkedPromptIds.value = preset.promptList
    .filter(p => p.enabled && want.includes(p.name))
    .map(p => p.id);
}

// 该 NPC 帖子/回复中出现最多的 presetId → 弹窗默认预设
function findFrequentPresetId() {
  const counter = {};
  mine.value.hisThreads.forEach(t => { if (t.presetId) counter[t.presetId] = (counter[t.presetId] || 0) + 1; });
  mine.value.hisReplies.forEach(r => { if (r.presetId) counter[r.presetId] = (counter[r.presetId] || 0) + 1; });
  let best = null, bestCount = 0;
  for (const [id, c] of Object.entries(counter)) {
    if (c > bestCount) { best = id; bestCount = c; }
  }
  return best;
}

function confirmGenerate() {
  if (isGenerating.value) return;
  const preset = modalPresets.value.find(p => p.id === selectedPresetId.value);
  if (!preset) { errorMsg.value = '所选预设不存在，请重试'; return; }
  // 只取用户勾选且非空的提示（history 占位符内容为空，证据文本另行走 <evidence>，不会被重复塞入）
  const chosenPrompts = preset.promptList
    .filter(p => p.enabled && checkedPromptIds.value.includes(p.id))
    .map(p => ({ id: p.id, name: p.name, content: p.content }))
    .filter(p => p.content && p.content.trim());
  showProfileModal.value = false;
  doGenerate(preset.id, chosenPrompts);
}

async function doGenerate(presetId, chosenPrompts) {
  if (!forum.value || !props.npc || isGenerating.value) return;
  isGenerating.value = true;
  errorMsg.value = '';
  try {
    const result = await generateNpcProfile({
      npcName: props.npc,
      evidenceText: mine.value.evidenceText,
      selectedPrompts: chosenPrompts,
      playerIdentity: store.identities.value[0] || null
    });
    // 合并时保留已有的头像等字段，避免重新生成把头像抹掉
    const merged = { ...(profile.value || {}), ...result, name: props.npc, presetId, updatedAt: nowStr() };
    // 仓库管理员统一写入：重拉最新副本 → 存 → 刷新内存镜像
    const ok = store.mutateNpcProfile(forum.value.id, props.npc, () => merged);
    if (!ok) throw new Error('存档已变更，请重新进入该 NPC 页面');
    reload(); // 重置局部 UI 状态（档案展示由 computed 自动刷新）
    // 🧬 通知父组件把档案回填 NPC 池（speech_style 从此被演员表消费）
    emit('profile-updated', { name: props.npc, profile: merged });
  } catch (e) {
    errorMsg.value = e.message || '档案生成失败，请稍后重试';
  } finally {
    isGenerating.value = false;
  }
}

function toggleMildMode() {
  mildMode.value = !mildMode.value;
  localStorage.setItem('ai_forum_nsfw_mode', mildMode.value ? 'off' : 'on');
  if (mildMode.value) nsfwVisible.value = false;
}

// =========================================================
// ✏ 档案编辑（就地修改，无需 App.vue 权限）
// =========================================================
function startEdit() {
  if (!profile.value) return;
  const p = profile.value;
  draft.value = {
    basic: {
      species: f(p.basic?.species),
      age: f(p.basic?.age),
      gender: f(p.basic?.gender),
      sexuality: f(p.basic?.sexuality)
    },
    aliases: toArray(p.aliases).join('\n'),
    appearance: f(p.appearance),
    personality: f(p.personality),
    likes: toArray(p.likes).join('\n'),
    dislikes: toArray(p.dislikes).join('\n'),
    kinks: toArray(p.kinks).join('\n'),
    speech: {
      style: f(typeof p.speech === 'object' ? p.speech?.style : p.speech),
      examples: toArray(p.speech?.examples).join('\n')
    },
    relationship: f(p.relationship),
    history: f(p.history)
  };
  editing.value = true;
}

function cancelEdit() {
  editing.value = false;
  draft.value = null;
}

function splitLines(s) {
  return String(s || '').split(/\n/).map(x => x.trim()).filter(Boolean);
}

function saveEdit() {
  if (!draft.value) return;
  const d = draft.value;
  const saved = { ...(profile.value || {}), name: props.npc, updatedAt: nowStr() };
  saved.basic = { ...d.basic };
  saved.aliases = splitLines(d.aliases);
  saved.appearance = d.appearance;
  saved.personality = d.personality;
  saved.likes = splitLines(d.likes);
  saved.dislikes = splitLines(d.dislikes);
  saved.kinks = splitLines(d.kinks);
  saved.speech = { style: d.speech.style, examples: splitLines(d.speech.examples) };
  saved.relationship = d.relationship;
  saved.history = d.history;
  try {
    const ok = store.mutateNpcProfile(forum.value?.id, props.npc, () => saved);
    if (!ok) { errorMsg.value = '存档已变更，保存失败'; return; }
  } catch (err) {
    errorMsg.value = '保存失败，请重试';
    return;
  }
  reload();
  editing.value = false;
  draft.value = null;
}

// =========================================================
// 📷 头像上传 / 裁剪 / 全图查看
// =========================================================
function onFilePicked(e) {
  const file = e.target.files?.[0];
  e.target.value = ''; // 允许再次选择同一文件
  if (!file) return;
  if (!file.type.startsWith('image/')) { errorMsg.value = '请选择图片文件'; return; }
  if (file.size > 8 * 1024 * 1024) { errorMsg.value = '图片过大（>8MB），请压缩后再传'; return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      cropImage.value = img;
      cropSrc.value = ev.target.result;
      cropImageNatural.value = { w: img.naturalWidth, h: img.naturalHeight };
      // 等比缩放到 340px 舞台
      const maxD = 340;
      const scale = Math.min(maxD / img.naturalWidth, maxD / img.naturalHeight);
      displayW.value = Math.round(img.naturalWidth * scale);
      displayH.value = Math.round(img.naturalHeight * scale);
      const size = Math.round(Math.min(displayW.value, displayH.value) * 0.8);
      cropBox.value = {
        x: Math.round((displayW.value - size) / 2),
        y: Math.round((displayH.value - size) / 2),
        size
      };
      cropModal.value = true;
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function startCropDrag(e) {
  cropDragging.value = { startX: e.clientX, startY: e.clientY, boxX: cropBox.value.x, boxY: cropBox.value.y };
}

function onCropMove(e) {
  if (!cropDragging.value) return;
  const dx = e.clientX - cropDragging.value.startX;
  const dy = e.clientY - cropDragging.value.startY;
  const maxX = displayW.value - cropBox.value.size;
  const maxY = displayH.value - cropBox.value.size;
  cropBox.value.x = Math.max(0, Math.min(cropDragging.value.boxX + dx, maxX));
  cropBox.value.y = Math.max(0, Math.min(cropDragging.value.boxY + dy, maxY));
}

function endCropDrag() { cropDragging.value = null; }

function closeCrop() {
  cropModal.value = false;
  cropImage.value = null;
}

function cropToDataUrl(img, sx, sy, sSize, outSize) {
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  canvas.getContext('2d').drawImage(img, sx, sy, sSize, sSize, 0, 0, outSize, outSize);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function downscaleToMax(img, maxDim) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function confirmCrop() {
  if (!cropImage.value) return;
  const natScale = cropImageNatural.value.w / displayW.value;
  const sx = cropBox.value.x * natScale;
  const sy = cropBox.value.y * natScale;
  const sSize = cropBox.value.size * natScale;
  const avatar = cropToDataUrl(cropImage.value, sx, sy, sSize, 256);
  const full = downscaleToMax(cropImage.value, 1024);
  cropModal.value = false;
  cropImage.value = null;
  saveAvatar(avatar, full);
}

// 跳过截图：全图居中裁成正方形作为头像
function skipCrop() {
  if (!cropImage.value) return;
  const w = cropImageNatural.value.w, h = cropImageNatural.value.h;
  const s = Math.min(w, h);
  const avatar = cropToDataUrl(cropImage.value, (w - s) / 2, (h - s) / 2, s, 256);
  const full = downscaleToMax(cropImage.value, 1024);
  cropModal.value = false;
  cropImage.value = null;
  saveAvatar(avatar, full);
}

function saveAvatar(avatarDataUrl, fullDataUrl) {
  try {
    const ok = store.mutateNpcProfile(forum.value?.id, props.npc, (p) => {
      p.avatar = avatarDataUrl;
      p.avatarFull = fullDataUrl;
      p.updatedAt = nowStr();
      return p;
    });
    if (!ok) return;
  } catch (err) {
    errorMsg.value = '图片太大存不下啦！请换更小的图片';
    return;
  }
  reload();
}

function removeAvatar() {
  try {
    const ok = store.mutateNpcProfile(forum.value?.id, props.npc, (p) => {
      delete p.avatar;
      delete p.avatarFull;
      return p;
    });
    if (!ok) return;
  } catch (e) { /* 删除头像失败则保持现状 */ }
  fullModal.value = false;
  reload();
}

// =========================================================
// 小工具
// =========================================================
function toArray(v) {
  if (Array.isArray(v)) return v;
  if (!v) return [];
  return [String(v)];
}
function f(v) {
  return (v === undefined || v === null) ? '' : String(v);
}

function nowStr() {
  return new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-');
}
</script>

<style scoped>
/* =========================================
   容器（自包含样式，不依赖 App.vue 的 scoped）
========================================= */
.thread-detail-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  background-color: var(--bg-panel);
  padding-bottom: 140px;
}
.post-main {
  padding: 32px 28px;
  max-width: 840px;
  width: 100%;
  margin: 0 auto;
}

/* 空态 */
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  color: var(--text-muted);
  text-align: center;
  padding: 40px;
}
.empty-icon { font-size: 40px; margin-bottom: 12px; }
.empty-state h3 { margin: 0 0 8px 0; color: var(--text-title); font-size: 18px; }
.empty-state p { margin: 0; font-size: 13px; }

/* =========================================
   1. 头部卡片
========================================= */
.profile-header {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 22px;
}
.avatar-large {
  width: 84px;
  height: 84px;
  flex-shrink: 0;
  border-radius: 22px;
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  font-size: 38px;
  box-shadow: 0 8px 20px rgba(139, 92, 246, 0.28);
}
.title-area { flex: 1; min-width: 0; }
.name-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.npc-name { margin: 0; font-size: 26px; font-weight: 800; color: var(--text-title); }
.tag-gold {
  font-size: 13px;
  color: #b45309;
  background: #fef3c7;
  padding: 3px 9px;
  border-radius: 6px;
  font-weight: 600;
}
.npc-status {
  margin-top: 8px;
  font-size: 13px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.status-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background-color: #f59e0b;
  box-shadow: 0 0 6px rgba(245, 158, 11, 0.45);
}
.status-dot.ok {
  background-color: #10b981;
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.45);
}
.updated-at { font-size: 12px; color: var(--text-muted); }
.header-actions {
  margin-top: 12px;
  display: flex;
  gap: 8px;
}
.mini-btn {
  padding: 6px 12px;
  font-size: 12px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 0.2s ease;
}
.outline-btn {
  background: transparent;
  border: 1px solid var(--border-color);
  color: var(--text-main);
}
.outline-btn:hover { border-color: var(--border-focus); color: var(--border-focus); background: var(--bg-hover); }
.danger-btn {
  background: var(--danger);
  color: #fff;
}
.danger-btn:hover { background: var(--danger-hover); transform: translateY(-1px); }

/* =========================================
   2. 数据看板
========================================= */
.stats-board {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}
.stat-cell {
  flex: 1;
  min-width: 90px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 14px 16px;
  text-align: center;
}
.stat-num { font-size: 24px; font-weight: 800; color: var(--border-focus); }
.stat-label { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
.stat-top { flex: 2; text-align: left; min-width: 180px; }
.top-chips { display: flex; gap: 6px; flex-wrap: wrap; }

/* =========================================
   通用卡片
========================================= */
.box-panel {
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 18px 20px;
  margin-bottom: 18px;
}
.panel-title {
  margin: 0 0 14px 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.panel-hint { font-size: 11px; font-weight: 400; color: var(--text-muted); }
.mini-empty { color: var(--text-muted); font-size: 13px; padding: 10px 0; }

/* =========================================
   3. 最近帖子
========================================= */
.post-card {
  background: var(--bg-panel);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.post-card:hover { border-color: var(--border-focus); box-shadow: 0 3px 10px rgba(59, 130, 246, 0.1); }
.post-card.open { border-color: var(--border-focus); }
.post-card-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tag {
  font-size: 11px;
  color: var(--border-focus);
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.25);
  padding: 2px 7px;
  border-radius: 6px;
  font-weight: 600;
  white-space: nowrap;
}
.post-title { font-weight: 700; font-size: 14px; color: var(--text-title); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.post-time { font-size: 12px; color: var(--text-muted); white-space: nowrap; }
.post-summary {
  margin: 8px 0 0 0;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  white-space: pre-wrap;
}

/* =========================================
   4. 最近回复
========================================= */
.reply-card {
  background: var(--bg-panel);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
}
.reply-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.tag-thread {
  color: #7c3aed;
  background: rgba(124, 58, 237, 0.08);
  border-color: rgba(124, 58, 237, 0.25);
}
.quote-box {
  border-left: 3px solid var(--border-focus);
  background: var(--bg-hover);
  padding: 8px 10px;
  border-radius: 0 8px 8px 0;
  margin-bottom: 8px;
  font-size: 12px;
}
.quote-author { color: var(--border-focus); font-weight: 600; margin-right: 6px; }
.quote-text { color: var(--text-muted); }
.reply-content { margin: 0; font-size: 13px; color: var(--text-main); line-height: 1.6; white-space: pre-wrap; }

/* =========================================
   5. 生成区
========================================= */
.generate-area {
  text-align: center;
  margin: 26px 0 22px 0;
}
.generate-btn {
  width: 100%;
  padding: 13px;
  font-size: 15px;
  font-weight: 700;
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
  color: #fff;
  border-radius: 12px;
  box-shadow: 0 6px 16px rgba(99, 102, 241, 0.3);
  transition: all 0.25s ease;
}
.generate-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 10px 22px rgba(99, 102, 241, 0.4);
}
.generate-btn:disabled { opacity: 0.7; cursor: progress; }
.generate-hint { font-size: 12px; color: var(--text-muted); margin: 10px 0 0 0; }
.error-msg { font-size: 13px; color: var(--danger); margin: 10px 0 0 0; }

/* =========================================
   6. 档案展示区
========================================= */
.profile-panel { background: var(--bg-panel); }
.panel-head-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; gap: 10px; flex-wrap: wrap; }

.basic-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}
.basic-cell {
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.basic-key { font-size: 11px; color: var(--text-muted); font-weight: 600; }
.basic-val { font-size: 14px; font-weight: 700; color: var(--text-title); }

.aliases-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.chip {
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(59, 130, 246, 0.1);
  color: var(--border-focus);
  border: 1px solid rgba(59, 130, 246, 0.22);
  font-weight: 600;
}
.chip.gold { background: #fef9c3; color: #a16207; border-color: #fde68a; }
.chip.red { background: #fef2f2; color: var(--danger); border-color: #fecaca; }
.chip.purple { background: #f5f3ff; color: #7c3aed; border-color: #ddd6fe; }
.chip.muted { background: transparent; color: var(--text-muted); border-color: var(--border-color); font-weight: 400; }

.kv-block { margin-bottom: 16px; }
.kv-title { margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: var(--text-main); }
.kv-block p { margin: 0; font-size: 13px; line-height: 1.7; color: var(--text-main); white-space: pre-wrap; }
.chips-row { display: flex; gap: 6px; flex-wrap: wrap; }

.speech-style { color: var(--text-muted) !important; font-size: 12px !important; }
.speech-example {
  margin-top: 8px;
  padding: 8px 12px;
  background: var(--bg-hover);
  border-left: 3px solid #8b5cf6;
  border-radius: 0 8px 8px 0;
  font-size: 13px;
  color: var(--text-main);
  font-style: italic;
}

.nsfw-title { cursor: pointer; user-select: none; }
.nsfw-block { border-top: 1px dashed var(--border-color); padding-top: 14px; }
.nsfw-tone { font-size: 12px; color: var(--text-muted); margin-bottom: 10px; }

.evidence-block { border-top: 1px dashed var(--border-color); padding-top: 14px; }
.evidence-block ul { margin: 0; padding-left: 18px; }
.evidence-block li { font-size: 12px; color: var(--text-muted); line-height: 1.8; }

/* =========================================
   7. 底部动作
========================================= */
.action-footer {
  margin-top: 28px;
  border-top: 1px dashed var(--border-color);
  padding-top: 20px;
  display: flex;
  justify-content: flex-end;
}
/* 私信入口：WhatsApp 绿胶囊，与头像框平行靠右 */
.dm-entry-btn {
  flex-shrink: 0;
  align-self: flex-start;
  margin-top: 6px;
  background: linear-gradient(135deg, #25d366, #1fb959);
  color: #fff;
  padding: 9px 16px;
  border-radius: 999px;
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.02em;
  box-shadow: 0 4px 12px rgba(37, 211, 102, 0.35);
  transition: all 0.2s ease;
  white-space: nowrap;
}
.dm-entry-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(37, 211, 102, 0.45); }
.dm-entry-btn:active { transform: translateY(0) scale(0.97); }

/* 跳回原帖小按钮 */
.jump-btn {
  background: transparent;
  border: 1px solid var(--border-color);
  color: var(--text-muted);
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 6px;
  white-space: nowrap;
  transition: all 0.2s ease;
}
.jump-btn:hover { border-color: var(--border-focus); color: var(--border-focus); background: var(--bg-hover); }

/* =========================================
   8. 生成配置弹窗
========================================= */
.profile-modal {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 20px;
}
.profile-modal-box {
  width: 560px;
  max-width: 95vw;
  max-height: 85vh;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
}
.modal-head h3 { margin: 0; font-size: 16px; font-weight: 800; color: var(--text-title); }
.modal-close {
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-size: 16px;
  padding: 4px 8px;
}
.modal-close:hover { color: var(--danger); }
.modal-body { padding: 16px 20px; overflow-y: auto; }
.preset-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.preset-label { font-size: 13px; font-weight: 700; color: var(--text-main); white-space: nowrap; }
.preset-select {
  flex: 1;
  min-width: 160px;
  padding: 8px 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 13px;
  color: var(--text-main);
  background: #fff;
  outline: none;
}
.preset-select:focus { border-color: var(--border-focus); box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15); }
.preset-tip { font-size: 11px; color: #b45309; background: #fef3c7; padding: 2px 8px; border-radius: 6px; }
.modal-hint { font-size: 12px; color: var(--text-muted); margin: 0 0 10px 0; }
.prompt-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 300px;
  overflow-y: auto;
  padding-right: 4px;
}
.prompt-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-panel);
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}
.prompt-item:hover { border-color: var(--border-focus); background: var(--bg-hover); }
.prompt-item.disabled { opacity: 0.45; cursor: not-allowed; }
.prompt-item input { accent-color: var(--border-focus); flex-shrink: 0; }
.prompt-name { font-size: 13px; font-weight: 700; color: var(--text-title); min-width: 72px; }
.prompt-type {
  font-size: 10px;
  color: var(--text-muted);
  background: var(--bg-list);
  padding: 1px 6px;
  border-radius: 4px;
  flex-shrink: 0;
}
.prompt-preview {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.modal-warn {
  font-size: 12px;
  color: var(--text-muted);
  background: var(--bg-hover);
  border: 1px dashed var(--border-color);
  border-radius: 8px;
  padding: 8px 10px;
  margin: 12px 0 0 0;
  line-height: 1.6;
}
.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 20px;
  border-top: 1px solid var(--border-color);
}
.modal-confirm {
  padding: 9px 18px;
  border-radius: 10px;
  font-weight: 700;
  font-size: 13px;
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
  color: #fff;
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
  transition: all 0.2s ease;
}
.modal-confirm:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(99, 102, 241, 0.4); }
.modal-confirm:disabled { opacity: 0.6; cursor: progress; }

/* =========================================
   9. 最近发帖元信息 / 头像 / 编辑表单 / 裁剪 / 全图
========================================= */
.post-meta { display: flex; gap: 14px; margin-top: 8px; }
.meta-item { font-size: 12px; color: var(--text-muted); }

.avatar-wrap { position: relative; flex-shrink: 0; }
.avatar-uploader { cursor: pointer; overflow: hidden; position: relative; }
.avatar-img { width: 100%; height: 100%; object-fit: cover; display: block; }
.avatar-hover {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.55);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  opacity: 0;
  transition: opacity 0.2s ease;
}
.avatar-uploader:hover .avatar-hover { opacity: 1; }
.avatar-zoom-btn {
  position: absolute;
  right: -6px;
  bottom: -6px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid var(--border-color);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  font-size: 13px;
  z-index: 3;
  transition: all 0.2s ease;
}
.avatar-zoom-btn:hover { border-color: var(--border-focus); transform: scale(1.1); }

.head-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.primary-mini { background: var(--border-focus); color: #fff; border: none; }
.primary-mini:hover { background: var(--btn-primary-hover); }

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 14px;
  border-top: 1px dashed var(--border-color);
  padding-top: 14px;
}
.edit-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
}
.edit-form label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
}
.edit-form input,
.edit-form textarea {
  padding: 8px 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 13px;
  color: var(--text-main);
  font-family: inherit;
  outline: none;
  background: #fff;
  resize: vertical;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.edit-form input:focus,
.edit-form textarea:focus {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
}

/* 裁剪舞台 */
.crop-body { padding: 16px 20px; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.crop-stage {
  position: relative;
  overflow: hidden;
  background: #0f172a;
  border-radius: 10px;
  user-select: none;
  touch-action: none;
  cursor: grab;
}
.crop-stage img { width: 100%; height: 100%; object-fit: fill; display: block; pointer-events: none; }
.crop-box {
  position: absolute;
  border: 2px solid #facc15;
  box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.55);
  cursor: move;
  z-index: 2;
}
.crop-hint { font-size: 12px; color: var(--text-muted); margin: 0; text-align: center; }

/* 全图查看 */
.avatar-full-body { padding: 16px 20px; display: flex; justify-content: center; max-height: 60vh; overflow: auto; }
.avatar-full-body img { max-width: 100%; max-height: 100%; border-radius: 10px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15); }
</style>
