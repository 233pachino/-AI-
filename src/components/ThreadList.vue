<!-- components/ThreadList.vue -->
<!-- 🧾 帖子列表（中间栏）：纯展示哑组件 -->
<!-- props 下传、emit 上报，不碰任何数据存储 -->
<template>
  <section class="thread-list-area" :class="{ empty: !forum }">
    <template v-if="forum">
      <!-- 绑定点击事件，切换到通讯录模式 -->
      <div class="action-bar vertical-layout">
        <button class="primary-btn" @click="$emit('switch-view')">[CONTACTS / 私信]</button>
      </div>

      <!-- 分区过滤 Tabs -->
      <div class="section-tabs">
        <!-- 固定入口 -->
        <button class="tab-item fixed" :class="{ active: currentSection === '全部' }" @click="$emit('change-section', '全部')">
          全部
        </button>
        <!-- 左箭头 -->
        <button v-if="hasMoreSections" class="tab-arrow" @click="$emit('move-section', -1)">
          ◀
        </button>
        <!-- 轮盘主体 -->
        <div class="section-wheel">
          <button v-for="sec in sections" :key="sec" class="tab-item"
            :class="{ active: sec === currentSection }" @click="$emit('change-section', sec)">
            {{ sec }}
          </button>
        </div>
        <!-- 右箭头 -->
        <button v-if="hasMoreSections" class="tab-arrow" @click="$emit('move-section', 1)">
          ▶
        </button>
      </div>

      <!-- 帖子列表 -->
      <div class="threads">
        <div v-for="t in threads" :key="t.id" class="thread-card" @click="$emit('select-thread', t)">
          <div class="thread-header">
            <span class="tag">[{{ t.section }}]</span>
            <button class="action-text-btn danger-text" @click.stop="$emit('delete-thread', t.id)">删除</button>
          </div>
          <h4>{{ t.title }}</h4>
          <div class="meta">{{ t.author }} · {{ t.timestamp }} · 回复: {{ t.replies?.length || 0 }}</div>
        </div>
        <div v-if="threads.length === 0" class="empty">暂无数据</div>
      </div>
    </template>

    <!-- 未选择任何论坛存档的空态 -->
    <template v-else>
      请选择存档
    </template>
  </section>
</template>

<script setup>
defineProps({
  forum: { type: Object, default: null },       // 当前论坛实体（null = 空态）
  threads: { type: Array, default: () => [] },  // 已按分区过滤的帖子列表
  sections: { type: Array, default: () => [] }, // 轮盘显示的可见分区
  hasMoreSections: { type: Boolean, default: false }, // 分区数 >= 1 即显示左右箭头（出现第一个分区就启用轮盘布局）
  currentSection: { type: String, default: '全部' }, // 当前激活分区（受控 prop）
});
defineEmits([
  'switch-view',      // 切到通讯录模式
  'select-thread',    // 点击帖子卡片（参数：thread 对象）
  'change-section',   // 切换分区（参数：分区名）
  'move-section',     // 转动分区轮盘（参数：±1）
  'delete-thread',    // 删除帖子（参数：threadId）
]);
</script>

<style scoped>
/* =========================================
   中间栏（网格第 1 列）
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
}

.thread-list-area.empty {
  justify-content: center;
  align-items: center;
  color: var(--text-muted);
}

.action-bar {
  padding: 16px;
  background-color: var(--bg-panel);
  border-bottom: 1px solid var(--border-color);
}

.vertical-layout {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* =========================================
   分区过滤 Tabs
========================================= */
.section-tabs {
  display: flex;
  align-items: center;
  height: 48px;
  background: var(--bg-panel);
  border-bottom: 1px solid var(--border-color);
  width: 100%;
  min-width: 0;
}

.section-wheel {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  gap: 12px;
}

.tab-item {
  flex: none;
  min-width: 90px;
  max-width: 140px;
  padding: 10px 14px;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: normal;
}

.tab-item:hover {
  background: var(--bg-hover);
}

.tab-item.active {
  max-width: 220px;
  color: var(--border-focus);
  background: #eff6ff;
}

.tab-arrow {
  width: 36px;
  height: 36px;
  background: transparent;
  color: var(--text-muted);
}

/* =========================================
   帖子卡片列表
========================================= */
.threads {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  min-height: 0;
}

.thread-card {
  background: var(--bg-panel);
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--border-color);
  margin-bottom: 12px;
  cursor: pointer;
  transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.02);
}

.thread-card:hover {
  transform: translateY(-3px);
  border-color: var(--border-focus);
  box-shadow: 0 8px 16px rgba(59, 130, 246, 0.08);
}

.thread-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}

.thread-header .tag {
  font-size: 12px;
  color: var(--border-focus);
  font-weight: 600;
  background: #eff6ff;
  padding: 2px 8px;
  border-radius: 4px;
}

.thread-card h4 {
  margin: 0 0 10px 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-title);
  line-height: 1.4;
}

.thread-card .meta {
  font-size: 12px;
  color: var(--text-muted);
}

.threads .empty {
  padding: 32px;
  text-align: center;
  color: var(--text-muted);
}
</style>
