<!-- components/Message.vue -->
<!-- 💬 NPC 私信：WhatsApp 风格聊天弹窗
     支持：本地时间、历史日历查看、自定义聊天背景（头像同款裁剪逻辑） -->
<template>
  <!-- 背景裁剪弹窗（z-index 高于私信主窗） -->
  <div v-if="cropModal" class="dm-overlay crop-overlay" @click.self="closeCrop">
    <div class="profile-modal-box">
      <div class="modal-head">
        <h3>🖼 裁剪聊天背景 <span class="modal-hint">(拖动框选区域，比例 3:4)</span></h3>
        <button class="modal-close" @click="closeCrop">✕</button>
      </div>
      <div class="crop-body">
        <div class="crop-stage" :style="{ width: displayW + 'px', height: displayH + 'px' }"
          @mousemove="onCropMove" @mouseup="endCropDrag" @mouseleave="endCropDrag">
          <img :src="cropSrc" draggable="false" alt="" />
          <div class="crop-box" :style="cropBoxStyle" @mousedown.prevent="startCropDrag($event)"></div>
        </div>
        <p class="crop-hint">拖动黄色方框选取作为背景的部分；原图过大时会自动压缩存储。</p>
      </div>
      <div class="modal-foot">
        <button class="mini-btn outline-btn" @click="skipCrop">跳过截图（整图铺底）</button>
        <button class="modal-confirm" @click="confirmCrop">✂ 截图保存</button>
      </div>
    </div>
  </div>

  <!-- 私信主窗 -->
  <div class="dm-overlay" @click.self="onOverlayClick">
    <div class="dm-window">

      <!-- 头部：WhatsApp 渐变青条 -->
      <div class="dm-header">
        <div class="dm-avatar">
          <img v-if="hasAvatar" :src="avatarSrc" alt="" />
          <span v-else>{{ initial }}</span>
        </div>
        <div class="dm-head-info">
          <div class="dm-name">{{ npc }}</div>
          <div class="dm-online">
            <span class="online-dot" :class="{ typing: isReplying }"></span>
            {{ isReplying ? '正在输入…' : '在线' }}
          </div>
        </div>
        <div class="dm-tools">
          <button class="dm-tool-btn" :class="{ on: calendarOpen }" @click="toggleCalendar" title="历史记录">📅</button>
          <div class="bg-menu-wrap">
            <button class="dm-tool-btn" :class="{ on: bgMenuOpen }" @click.stop="bgMenuOpen = !bgMenuOpen" title="聊天背景">🎨</button>
            <div v-if="bgMenuOpen" class="bg-menu" @click.stop>
              <button @click="bgInput.click()">🖼 上传新背景</button>
              <button v-if="hasBg" class="danger" @click="clearBg">♻ 恢复默认背景</button>
            </div>
          </div>
        </div>
        <button class="dm-close" @click="close" title="关闭">✕</button>
        <input ref="bgInput" type="file" accept="image/*" style="display: none;" @change="onBgPicked" />
      </div>

      <!-- 日历面板 -->
      <div v-if="calendarOpen" class="dm-calendar" @click.stop>
        <div class="cal-nav">
          <button class="cal-nav-btn" @click="calMove(-1)">◀</button>
          <span class="cal-title">{{ calYear }} 年 {{ calMonth + 1 }} 月</span>
          <button class="cal-nav-btn" @click="calMove(1)">▶</button>
        </div>
        <div class="cal-week">
          <span v-for="w in ['一', '二', '三', '四', '五', '六', '日']" :key="w">{{ w }}</span>
        </div>
        <div class="cal-grid">
          <span
            v-for="(d, i) in calCells"
            :key="i"
            class="cal-cell"
            :class="{
              'has-msg': d && hasMessageOn(dayStr(calYear, calMonth, d)),
              'selected': d && viewDate === dayStr(calYear, calMonth, d),
              'today': d && dayStr(calYear, calMonth, d) === todayStr()
            }"
            @click="d && selectDay(dayStr(calYear, calMonth, d))"
          >
            {{ d || '' }}
            <i v-if="d && hasMessageOn(dayStr(calYear, calMonth, d))" class="cal-dot"></i>
          </span>
        </div>
        <div class="cal-actions">
          <button class="cal-today-btn" @click="backToToday">回到今天</button>
        </div>
      </div>

      <!-- 历史模式横幅 -->
      <div v-if="viewDate" class="dm-history-bar">
        📅 正在查看 <b>{{ viewDate }}</b> 的历史记录
        <button class="dm-back-today" @click="backToToday">返回今天</button>
      </div>

      <!-- 消息区（默认只呈现当天，进入自动在底部） -->
      <div class="dm-body" ref="bodyRef" :style="bodyStyle">
        <div v-if="filteredMessages.length === 0" class="dm-hint">
          <template v-if="viewDate">{{ viewDate }} 这一天没有消息</template>
          <template v-else>✨ 与 {{ npc }} 的私信开始了，今天还没有消息~<br/>(点右上角 📅 可翻看历史)</template>
        </div>
        <template v-for="(m, i) in filteredMessages" :key="i">
          <div v-if="needDateSep(i)" class="dm-date-sep">{{ dateLabel(m.time) }}</div>
          <div class="dm-row" :class="m.role === 'npc' ? 'in' : 'out'">
            <div class="dm-bubble">
              <span class="dm-text">{{ m.content }}</span>
              <span class="dm-time">{{ timeLabel(m.time) }}</span>
            </div>
          </div>
        </template>
        <div v-if="isReplying && !viewDate" class="dm-row in">
          <div class="dm-bubble typing-bubble">
            <span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>
          </div>
        </div>
      </div>

      <!-- 输入区（历史模式下隐藏） -->
      <div v-if="!viewDate" class="dm-input-area">
        <p v-if="errorMsg" class="dm-error">⚠ {{ errorMsg }}</p>
        <div class="dm-input-row">
          <input
            v-model="draftText"
            class="dm-input"
            placeholder="输入消息…"
            :disabled="isReplying"
            @keyup.enter="send"
          />
          <button class="dm-send" :disabled="!draftText.trim() || isReplying" @click="send" title="发送">➤</button>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { useForumStore } from '../composables/useForumStore';
import { generateNpcDmReply } from '../services/llm-profile';

const props = defineProps({
  npc: String
});
const emit = defineEmits(['close']);

// 公共仓库（唯一数据源）：读写都走管理员（store 方法）
const store = useForumStore();

// =========================================================
// 基础状态（forum / profile 从公共仓库派生，实时联动）
// =========================================================
const forum = computed(() => {
  if (!props.npc) return null;
  const forums = store.forums.value || [];
  let f = forums.find(x => (x.followedNPCs || []).includes(props.npc));
  if (!f) f = forums.find(x => (x.threads || []).some(t => t.author === props.npc));
  return f || null;
});
const profile = computed(() => forum.value?.npcProfiles?.[props.npc] || null);
const messages = ref([]);
const isReplying = ref(false);
const draftText = ref('');
const errorMsg = ref('');
const bodyRef = ref(null);

const hasAvatar = computed(() => !!(profile.value?.avatar || profile.value?.avatarFull));
const avatarSrc = computed(() => profile.value?.avatar || profile.value?.avatarFull || '');
const initial = computed(() => props.npc ? props.npc.charAt(0).toUpperCase() : '?');

// =========================================================
// 视图状态：日历 / 历史模式 / 背景菜单
// =========================================================
const viewDate = ref(null);        // null = 今天（实时模式），否则 'YYYY-MM-DD'（历史模式）
const calendarOpen = ref(false);
const calYear = ref(new Date().getFullYear());
const calMonth = ref(new Date().getMonth());
const bgMenuOpen = ref(false);

// =========================================================
// 背景状态（头像同款上传/裁剪逻辑）
// =========================================================
const bgInput = ref(null);
const cropModal = ref(false);
const cropImage = ref(null);
const cropSrc = ref('');
const cropNatural = ref({ w: 0, h: 0 });
const displayW = ref(0);
const displayH = ref(0);
const cropBox = ref({ x: 0, y: 0, w: 300, h: 400 });
const cropDragging = ref(null);

const hasBg = computed(() => !!profile.value?.dmBg);
const bodyStyle = computed(() => hasBg.value
  ? { backgroundImage: `url(${profile.value.dmBg})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }
  : {});
const cropBoxStyle = computed(() => ({
  left: cropBox.value.x + 'px',
  top: cropBox.value.y + 'px',
  width: cropBox.value.w + 'px',
  height: cropBox.value.h + 'px'
}));

// =========================================================
// 本地时间工具（对话时间一律用本地时间）
// =========================================================
function pad(n) { return String(n).padStart(2, '0'); }
function nowStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function timeLabel(t) { return String(t || '').slice(11, 16); }
function dateOf(t) { return String(t || '').slice(0, 10); }
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function dayStr(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
function needDateSep(i) {
  if (i === 0) return true;
  return dateOf(filteredMessages.value[i]?.time) !== dateOf(filteredMessages.value[i - 1]?.time);
}
function dateLabel(t) {
  const d = dateOf(t);
  if (d === todayStr()) return '今天';
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yStr = `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`;
  if (d === yStr) return '昨天';
  return d;
}

// =========================================================
// 日历计算
// =========================================================
const msgDays = computed(() => {
  const s = new Set();
  messages.value.forEach(m => { if (m.time) s.add(dateOf(m.time)); });
  return s;
});
function hasMessageOn(dateStr) { return msgDays.value.has(dateStr); }

const calCells = computed(() => {
  const year = calYear.value, month = calMonth.value;
  const startDay = (new Date(year, month, 1).getDay() + 6) % 7; // 周一起始
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
});
function calMove(delta) {
  const d = new Date(calYear.value, calMonth.value + delta, 1);
  calYear.value = d.getFullYear();
  calMonth.value = d.getMonth();
}
function toggleCalendar() {
  calendarOpen.value = !calendarOpen.value;
  bgMenuOpen.value = false;
  if (calendarOpen.value) {
    // 打开日历定位到有消息的最近月份
    if (viewDate.value) {
      const [y, m] = viewDate.value.split('-').map(Number);
      calYear.value = y; calMonth.value = m - 1;
    }
  }
}
function selectDay(dateStr) {
  viewDate.value = dateStr;
  calendarOpen.value = false;
}
function backToToday() {
  viewDate.value = null;
  calendarOpen.value = false;
  const now = new Date();
  calYear.value = now.getFullYear();
  calMonth.value = now.getMonth();
}
function onOverlayClick() {
  // 优先只关小面板，再关整个私信
  if (bgMenuOpen.value) { bgMenuOpen.value = false; return; }
  if (calendarOpen.value) { calendarOpen.value = false; return; }
  close();
}

// =========================================================
// 过滤：默认只看当天；历史模式看所选日
// =========================================================
const filteredMessages = computed(() => {
  const target = viewDate.value || todayStr();
  return messages.value.filter(m => dateOf(m.time) === target);
});

// =========================================================
// 加载 / 持久化
// =========================================================
// 消息列表跟随仓库档案自动同步（computed profile 一变，这里自动重读 dm.messages）
watch(profile, (p) => {
  messages.value = (p?.dm?.messages) || [];
}, { immediate: true });
// 切换 NPC 时默认回到今天视图
watch(() => props.npc, () => { viewDate.value = null; });

function persistDm() {
  try {
    store.mutateNpcProfile(forum.value?.id, props.npc, (p) => {
      p.dm = { messages: messages.value, updatedAt: nowStr() };
      return p;
    });
  } catch (e) {
    errorMsg.value = '对话保存失败：' + (e.message || '');
  }
}

function cleanProfileForLlm(p) {
  if (!p) return '';
  const { avatar, avatarFull, dm, dmBg, ...rest } = p;
  return JSON.stringify(rest);
}

function buildHistoryText(playerName) {
  return messages.value.slice(-20).map(m =>
    (m.role === 'user' ? `【${playerName}】` : `【${props.npc}】`) + m.content
  ).join('\n');
}

// 当前选中的玩家皮套（与 App.vue 同源：仓库 identities + 选中游标）
function currentPlayerIdentity() {
  const list = store.identities.value;
  const lastId = store.selectedIdentityId.value;
  return list.find(i => i.id === lastId) || list[0] || null;
}

// =========================================================
// 发送 / 回复（1~3 条短消息）
// =========================================================
async function send() {
  const text = draftText.value.trim();
  if (!text || isReplying.value) return;
  draftText.value = '';
  errorMsg.value = '';

  const player = currentPlayerIdentity();
  const playerName = player?.name || '玩家';

  messages.value.push({ role: 'user', content: text, time: nowStr() });
  persistDm();
  isReplying.value = true;

  try {
    const result = await generateNpcDmReply({
      npcName: props.npc,
      profileText: cleanProfileForLlm(profile.value),
      historyText: buildHistoryText(playerName),
      playerIdentity: player
    });
    const msgs = (result && typeof result === 'object' && Array.isArray(result.messages))
      ? result.messages
      : (result?.content ? [result.content] : (typeof result === 'string' ? [result] : []));
    const cleanMsgs = msgs.map(m => String(m).trim()).filter(Boolean);
    if (cleanMsgs.length === 0) cleanMsgs.push('……');
    cleanMsgs.forEach(m => messages.value.push({ role: 'npc', content: m, time: nowStr() }));
    persistDm();
  } catch (e) {
    errorMsg.value = '回复生成失败：' + (e.message || '未知错误') + '（可再发一条重试）';
  } finally {
    isReplying.value = false;
  }
}

// =========================================================
// 自定义背景：上传 / 裁剪 / 保存 / 恢复默认
// =========================================================
function onBgPicked(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) { errorMsg.value = '请选择图片文件'; return; }
  if (file.size > 8 * 1024 * 1024) { errorMsg.value = '图片过大（>8MB），请压缩后再传'; return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      cropImage.value = img;
      cropSrc.value = ev.target.result;
      cropNatural.value = { w: img.naturalWidth, h: img.naturalHeight };
      const maxD = 340;
      const scale = Math.min(maxD / img.naturalWidth, maxD / img.naturalHeight);
      displayW.value = Math.round(img.naturalWidth * scale);
      displayH.value = Math.round(img.naturalHeight * scale);
      // 3:4 矩形选区，默认居中占 80%
      let w = Math.round(Math.min(displayW.value, displayH.value) * 0.8);
      let h = Math.round(w * 4 / 3);
      if (h > displayH.value) { h = displayH.value; w = Math.round(h * 3 / 4); }
      cropBox.value = {
        x: Math.round((displayW.value - w) / 2),
        y: Math.round((displayH.value - h) / 2),
        w, h
      };
      cropModal.value = true;
      bgMenuOpen.value = false;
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
  cropBox.value.x = Math.max(0, Math.min(cropDragging.value.boxX + dx, displayW.value - cropBox.value.w));
  cropBox.value.y = Math.max(0, Math.min(cropDragging.value.boxY + dy, displayH.value - cropBox.value.h));
}
function endCropDrag() { cropDragging.value = null; }
function closeCrop() { cropModal.value = false; cropImage.value = null; }

function confirmCrop() {
  if (!cropImage.value) return;
  const natScale = cropNatural.value.w / displayW.value;
  const sx = cropBox.value.x * natScale;
  const sy = cropBox.value.y * natScale;
  const sW = cropBox.value.w * natScale;
  const sH = cropBox.value.h * natScale;
  const outW = 600, outH = 800; // 与选区比例 3:4 一致
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  canvas.getContext('2d').drawImage(cropImage.value, sx, sy, sW, sH, 0, 0, outW, outH);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  cropModal.value = false;
  cropImage.value = null;
  saveBg(dataUrl);
}

function skipCrop() {
  if (!cropImage.value) return;
  const dataUrl = downscaleBg(cropImage.value, 900);
  cropModal.value = false;
  cropImage.value = null;
  saveBg(dataUrl);
}

function downscaleBg(img, maxDim) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

function saveBg(dataUrl) {
  try {
    const ok = store.mutateNpcProfile(forum.value?.id, props.npc, (p) => {
      p.dmBg = dataUrl;
      return p;
    });
    if (!ok) return;
  } catch (err) {
    errorMsg.value = '背景太大存不下啦！请换更小的图片';
    return;
  }
  // 背景立即生效：profile 是 computed，仓库一变自动更新
}

function clearBg() {
  try {
    store.mutateNpcProfile(forum.value?.id, props.npc, (p) => {
      delete p.dmBg;
      return p;
    });
  } catch (e) { errorMsg.value = '保存失败'; }
  bgMenuOpen.value = false;
}

function close() { emit('close'); }

// 新消息 / 正在输入 / 切换历史日期时自动滚到底部
watch([filteredMessages, () => isReplying.value, viewDate], () => {
  nextTick(() => {
    if (bodyRef.value) bodyRef.value.scrollTop = bodyRef.value.scrollHeight;
  });
});
</script>

<style scoped>
/* =========================================
   覆盖层
========================================= */
.dm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3000;
  padding: 20px;
}
.crop-overlay { z-index: 3100; }

.dm-window {
  width: 420px;
  max-width: 96vw;
  height: min(86vh, 660px);
  background: #ece5dd;
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.42), 0 4px 16px rgba(0, 0, 0, 0.2);
}

/* =========================================
   头部：WhatsApp 渐变青条
========================================= */
.dm-header {
  background: linear-gradient(135deg, #075e54 0%, #128c7e 100%);
  color: #fff;
  padding: 11px 12px;
  display: flex;
  align-items: center;
  gap: 11px;
  flex-shrink: 0;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
  position: relative;
  z-index: 5;
}
.dm-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 18px;
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.25);
}
.dm-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dm-head-info { flex: 1; min-width: 0; }
.dm-name {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dm-online {
  font-size: 11px;
  color: #a8d5c9;
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 1px;
}
.online-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #25d366;
  display: inline-block;
}
.online-dot.typing { background: #ffd60a; animation: blink 1s infinite; }
@keyframes blink { 50% { opacity: 0.3; } }

.dm-tools { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.dm-tool-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  border: none;
  color: #fff;
  font-size: 14px;
  transition: background 0.2s, transform 0.15s;
}
.dm-tool-btn:hover { background: rgba(255, 255, 255, 0.3); transform: scale(1.05); }
.dm-tool-btn.on { background: rgba(255, 255, 255, 0.42); }
.dm-close {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  border: none;
  color: #fff;
  font-size: 13px;
  flex-shrink: 0;
  transition: background 0.2s;
}
.dm-close:hover { background: rgba(255, 255, 255, 0.3); }

/* 背景菜单 */
.bg-menu-wrap { position: relative; }
.bg-menu {
  position: absolute;
  top: 36px;
  right: 0;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  padding: 6px;
  display: flex;
  flex-direction: column;
  min-width: 150px;
  z-index: 30;
}
.bg-menu button {
  background: transparent;
  border: none;
  text-align: left;
  padding: 8px 10px;
  border-radius: 7px;
  font-size: 12px;
  color: var(--text-main);
  white-space: nowrap;
}
.bg-menu button:hover { background: var(--bg-hover); }
.bg-menu button.danger { color: var(--danger); }
.bg-menu button.danger:hover { background: #fef2f2; }

/* =========================================
   日历面板
========================================= */
.dm-calendar {
  background: #fff;
  padding: 12px 14px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.08);
  flex-shrink: 0;
  animation: fadeIn 0.18s ease;
}
@keyframes fadeIn { from { opacity: 0; transform: translateY(-4px); } }
.cal-nav { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.cal-nav-btn {
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  width: 28px;
  height: 28px;
  color: var(--text-main);
  font-size: 11px;
}
.cal-nav-btn:hover { border-color: var(--border-focus); color: var(--border-focus); }
.cal-title { font-size: 13px; font-weight: 700; color: var(--text-title); }
.cal-week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  font-size: 10px;
  color: var(--text-muted);
  text-align: center;
  margin-bottom: 4px;
}
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 3px;
}
.cal-cell {
  position: relative;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--text-main);
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s;
}
.cal-cell:hover { background: var(--bg-hover); }
.cal-cell.has-msg { font-weight: 700; color: var(--border-focus); }
.cal-cell.selected { background: var(--border-focus); color: #fff; }
.cal-cell.today { box-shadow: inset 0 0 0 1.5px var(--border-focus); }
.cal-dot {
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #25d366;
}
.cal-cell.selected .cal-dot { background: #fff; }
.cal-actions { text-align: center; margin-top: 8px; }
.cal-today-btn {
  background: transparent;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  padding: 4px 14px;
  font-size: 11px;
  color: var(--text-muted);
}
.cal-today-btn:hover { border-color: var(--border-focus); color: var(--border-focus); }

/* 历史模式横幅 */
.dm-history-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #fff3cd;
  color: #8a6d3b;
  font-size: 12px;
  padding: 7px 12px;
  flex-shrink: 0;
  border-bottom: 1px solid #f0e2b6;
}
.dm-back-today {
  background: #ffc107;
  border: none;
  color: #7a5b00;
  border-radius: 999px;
  padding: 3px 12px;
  font-size: 11px;
  font-weight: 700;
}
.dm-back-today:hover { background: #ffca2c; }

/* =========================================
   消息区
========================================= */
.dm-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 14px 10px;
  background-color: #ece5dd;
  background-image:
    radial-gradient(circle at 1px 1px, rgba(0, 0, 0, 0.028) 1px, transparent 0);
  background-size: 22px 22px;
}
.dm-body::-webkit-scrollbar { width: 6px; }
.dm-body::-webkit-scrollbar-thumb { background: rgba(0, 0, 0, 0.18); border-radius: 3px; }

.dm-hint {
  text-align: center;
  font-size: 11px;
  color: #8a7f76;
  background: rgba(255, 255, 255, 0.75);
  border-radius: 8px;
  padding: 8px 12px;
  margin: 6px auto 12px;
  max-width: 90%;
  line-height: 1.7;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.dm-date-sep {
  text-align: center;
  font-size: 11px;
  color: #6b645c;
  background: rgba(0, 0, 0, 0.06);
  border-radius: 999px;
  padding: 3px 12px;
  margin: 10px auto;
  width: fit-content;
  box-shadow: 0 1px 1px rgba(0, 0, 0, 0.05);
}

.dm-row { display: flex; margin-bottom: 6px; }
.dm-row.in { justify-content: flex-start; }
.dm-row.out { justify-content: flex-end; }

.dm-bubble {
  max-width: 76%;
  padding: 7px 10px 4px;
  border-radius: 11px;
  box-shadow: 0 1px 1.5px rgba(0, 0, 0, 0.14), 0 1px 3px rgba(0, 0, 0, 0.05);
  position: relative;
  animation: bubbleIn 0.18s ease;
}
@keyframes bubbleIn { from { opacity: 0; transform: translateY(4px) scale(0.97); } }
.dm-row.in .dm-bubble {
  background: #ffffff;
  border-top-left-radius: 3px;
}
.dm-row.out .dm-bubble {
  background: #dcf8c6;
  border-top-right-radius: 3px;
}
.dm-text {
  display: block;
  font-size: 13px;
  color: #111b21;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.dm-time {
  display: inline-block;
  float: right;
  margin: 2px 0 0 8px;
  font-size: 10px;
  color: #8696a0;
  line-height: 1;
}

/* 正在输入三点动画 */
.typing-bubble { display: flex; gap: 4px; padding: 11px 13px; }
.typing-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #a5a5a5;
  animation: typing 1.2s infinite ease-in-out;
}
.typing-dot:nth-child(2) { animation-delay: 0.15s; }
.typing-dot:nth-child(3) { animation-delay: 0.3s; }
@keyframes typing {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
  30% { transform: translateY(-4px); opacity: 1; }
}

/* =========================================
   输入区
========================================= */
.dm-input-area {
  background: #f0f2f5;
  padding: 10px 12px;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
  flex-shrink: 0;
}
.dm-error { margin: 0 0 6px 0; font-size: 11px; color: #dc2626; }
.dm-input-row { display: flex; gap: 8px; align-items: center; }
.dm-input {
  flex: 1;
  border: none;
  outline: none;
  border-radius: 999px;
  background: #fff;
  padding: 10px 16px;
  font-size: 13px;
  color: #111b21;
  box-shadow: 0 1px 1px rgba(0, 0, 0, 0.08);
  transition: box-shadow 0.2s;
}
.dm-input:focus { box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12), 0 0 0 3px rgba(37, 211, 102, 0.18); }
.dm-input:disabled { opacity: 0.7; }
.dm-send {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #25d366;
  color: #fff;
  border: none;
  font-size: 17px;
  box-shadow: 0 2px 6px rgba(37, 211, 102, 0.35);
  transition: transform 0.15s, background 0.2s;
}
.dm-send:hover:not(:disabled) { background: #1fb959; transform: scale(1.06); }
.dm-send:disabled { opacity: 0.4; cursor: not-allowed; }

/* =========================================
   背景裁剪（复用头像同款逻辑）
========================================= */
.profile-modal-box {
  width: 560px;
  max-width: 95vw;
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
.modal-hint { font-size: 11px; font-weight: 400; color: var(--text-muted); }
.modal-close { background: transparent; border: none; color: var(--text-muted); font-size: 16px; padding: 4px 8px; }
.modal-close:hover { color: var(--danger); }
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
.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 20px;
  border-top: 1px solid var(--border-color);
}
.mini-btn { padding: 6px 12px; font-size: 12px; border-radius: 8px; font-weight: 600; transition: all 0.2s ease; }
.outline-btn { background: transparent; border: 1px solid var(--border-color); color: var(--text-main); }
.outline-btn:hover { border-color: var(--border-focus); color: var(--border-focus); background: var(--bg-hover); }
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
.modal-confirm:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(99, 102, 241, 0.4); }
</style>
