<!-- components/ContactsList.vue -->
<template>
  <section class="thread-list-area">
    <!-- 顶部操作栏，匹配大框架的全局组件 -->
    <div class="action-bar vertical-layout">
      <button class="back-to-forum-btn" @click="$emit('switch-view', 'forum')">
        <span class="back-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </span>
        <span class="back-label">返回所处版面</span>
        <span class="back-badge">FORUM</span>
      </button>
    </div>

    <!-- 监视网标题条 -->
    <div class="watch-header">
      <span class="watch-icon">📌</span>
      <span class="watch-title">重点 NPC 监视网</span>
      <span class="watch-count">{{ npcList.length }} 人</span>
    </div>

    <!-- 列表实体（NPC 多时自动出滚动条） -->
    <div class="threads">
      <!-- 列表为空的温馨空态提示 -->
      <div v-if="npcList.length === 0" class="empty-state">
        <span class="icon">👀</span><br/>
        当前档案的监视网空空如也，<br/>
        快去帖子里点击 [☆ Follow] 捕捉吧！
      </div>

      <!-- 渲染跟踪对象卡片 -->
      <div
        v-for="npc in npcList"
        :key="npc"
        class="npc-card"
        :class="{ active: selectedNpc === npc }"
        @click="$emit('select-npc', npc)"
      >
        <div class="npc-header">
          <div class="avatar-circle">
            <img v-if="avatarOf(npc)" :src="avatarOf(npc)" class="avatar-img" alt="" />
            <span v-else>{{ npc.charAt(0).toUpperCase() }}</span>
          </div>
          <div class="npc-info">
            <h4 class="npc-name">{{ npc }}</h4>
            <div class="npc-status">
              <span class="status-dot" :class="{ ok: !!profileOf(npc) }"></span>
              <span>{{ profileOf(npc) ? '档案已挂载' : '游荡中' }}</span>
              <span v-if="profileOf(npc)?.updatedAt" class="status-time">{{ profileOf(npc).updatedAt }}</span>
            </div>
          </div>
          <!-- 悬停时右上角悄悄浮现的移除叉叉 -->
          <div class="npc-actions">
            <span class="action-text-btn danger-text" title="移除监视" @click.stop="$emit('unfollow', npc)">
              ✖
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { useForumStore } from '../composables/useForumStore';

const props = defineProps({
  npcList: Array,
  selectedNpc: String
});

const emit = defineEmits(['switch-view', 'select-npc', 'unfollow']);

// =========================================================
// NPC 档案/头像映射：直接盯着公共仓库（store）派生，
// 仓库里档案一变（NpcDetail 生成档案 / Message 私信 / 头像上传），
// 这里的 computed 自动重算，货架自动刷新——无需任何事件广播
// =========================================================
const store = useForumStore();

const profileMap = computed(() => {
  const map = {};
  (store.forums.value || []).forEach(f => {
    const profs = f.npcProfiles || {};
    const followed = f.followedNPCs || [];
    Object.keys(profs).forEach(name => {
      // 优先收录"当前被监视"名单里的档案；同名跨论坛时后者覆盖前者
      if (followed.includes(name) || !(name in map)) {
        map[name] = profs[name];
      }
    });
  });
  return map;
});

function avatarOf(npc) {
  const p = profileMap.value[npc];
  return (p && (p.avatar || p.avatarFull)) || '';
}

function profileOf(npc) {
  return profileMap.value[npc] || null;
}
</script>

<style scoped>
/* ⚠️ App.vue 的 .action-bar 是 scoped 样式，无法穿透到本组件内部元素，
   所以这里需要自己补上与全局一致的内边距/背景，否则按钮会紧贴上边缘 */
.action-bar {
  padding: 16px;
  background-color: var(--bg-panel);
  border-bottom: 1px solid var(--border-color);
}

/* 返回按钮：把普通返回动作升级为一块精致的导航药丸 */
.back-to-forum-btn {
  width: 100%;
  padding: 9px 12px;
  gap: 10px;
  background: linear-gradient(180deg, #ffffff 0%, var(--bg-list) 100%);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  color: var(--text-main);
  font-weight: 600;
  font-size: 13px;
  letter-spacing: 0.02em;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.8);
  transition: all 0.25s ease;
}

/* 左侧渐变图标芯片 */
.back-icon {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border-radius: 8px;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(59, 130, 246, 0.3);
  transition: transform 0.25s ease, box-shadow 0.25s ease;
}

/* 中间文字吃满剩余空间，左对齐更易读 */
.back-label {
  flex: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 右侧 FORUM 小徽章 */
.back-badge {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--border-focus);
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.25);
  padding: 3px 9px;
  border-radius: 999px;
  transition: background 0.25s ease, color 0.25s ease;
}

.back-to-forum-btn:hover {
  border-color: var(--border-focus);
  background: linear-gradient(180deg, #ffffff 0%, #f0f6ff 100%);
  box-shadow: 0 4px 14px rgba(59, 130, 246, 0.16);
  transform: translateY(-1px);
}

.back-to-forum-btn:hover .back-icon {
  transform: translateX(-2px);
  box-shadow: 0 3px 8px rgba(59, 130, 246, 0.4);
}

.back-to-forum-btn:hover .back-badge {
  background: var(--border-focus);
  color: #ffffff;
}

.back-to-forum-btn:active {
  transform: translateY(0) scale(0.98);
  box-shadow: 0 1px 4px rgba(59, 130, 246, 0.1);
}

/* =========================================
   监视网标题条（深色监控面板风）
========================================= */
.watch-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
  border-bottom: 1px solid rgba(30, 41, 59, 0.6);
  flex-shrink: 0;
}
.watch-icon { font-size: 15px; }
.watch-title {
  flex: 1;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #e2e8f0;
}
.watch-count {
  font-size: 11px;
  font-weight: 700;
  color: #fbbf24;
  background: rgba(251, 191, 36, 0.12);
  border: 1px solid rgba(251, 191, 36, 0.3);
  padding: 2px 10px;
  border-radius: 999px;
}

/* =========================================
   列表容器（NPC 多时自动滚动）
========================================= */
.thread-list-area {
  grid-column: 1 / 2;
  grid-row: 1 / -1;
  width: 400px;
  min-width: 400px;
  background-color: var(--bg-list);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  height: 100%;
}

.threads {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  padding-bottom: 140px; /* 留出灵动岛的空间 */
  min-height: 0;
}

/* 细滚动条 */
.threads::-webkit-scrollbar { width: 6px; }
.threads::-webkit-scrollbar-thumb { background: rgba(100, 116, 139, 0.35); border-radius: 3px; }
.threads::-webkit-scrollbar-thumb:hover { background: rgba(100, 116, 139, 0.55); }
.threads::-webkit-scrollbar-track { background: transparent; }

.empty-state {
  padding: 80px 20px;
  text-align: center;
  color: var(--text-muted);
  line-height: 1.8;
  font-size: 13px;
}

.empty-state .icon {
  font-size: 32px;
  display: inline-block;
  margin-bottom: 12px;
}

/* =========================================
   NPC 卡片（对齐中部 thread-card 质感）
========================================= */
.npc-card {
  display: flex;
  flex-direction: column;
  padding: 14px 16px;
  margin-bottom: 12px;
  background: var(--bg-panel);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  cursor: pointer;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.02);
  transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
}

.npc-card:hover {
  transform: translateY(-3px);
  border-color: var(--border-focus);
  box-shadow: 0 8px 16px rgba(59, 130, 246, 0.08);
}

/* 触发态：梦幻光影 */
.npc-card.active {
  border-color: var(--border-focus);
  background-color: #eff6ff;
  box-shadow: 0 4px 16px rgba(59, 130, 246, 0.12);
  transform: translateY(-1px);
}

.npc-header {
  display: flex;
  align-items: center;
  gap: 14px;
  position: relative;
}

/* 方中带圆的头像框（有图时显示图） */
.avatar-circle {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 12px;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 20px;
  box-shadow: 0 4px 10px rgba(59, 130, 246, 0.25);
  overflow: hidden;
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.npc-info {
  flex: 1;
  min-width: 0;
}

.npc-name {
  margin: 0 0 6px 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-title);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.npc-status {
  font-size: 12px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
}

.status-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background-color: #f59e0b;
  box-shadow: 0 0 6px rgba(245, 158, 11, 0.4);
  transition: background-color 0.2s, box-shadow 0.2s;
}

.status-dot.ok {
  background-color: #10b981; /* 档案已挂载：活力翡翠绿 */
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.4);
}

.status-time {
  font-size: 11px;
  color: var(--text-muted);
  opacity: 0.7;
}

/* 幽灵操作区：平时隐藏，鼠标飘过才揭开面纱 */
.npc-actions {
  opacity: 0;
  transition: opacity 0.2s ease;
  padding: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.npc-card:hover .npc-actions {
  opacity: 1;
}

.npc-actions:hover {
  transform: scale(1.2);
}
</style>
