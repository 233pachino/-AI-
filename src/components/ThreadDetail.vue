<!-- components/ThreadDetail.vue -->
<!-- 📄 帖子详情（右侧栏）：纯展示哑组件 -->
<!-- props 下传、emit 上报，不碰任何数据存储 -->
<template>
  <main class="thread-detail-area">
    <div class="post-main">
      <h2>
        <span class="section-tag-edit" @click="$emit('edit-section', thread)" title="修改分区">
          [{{ thread.section }}] (改)
        </span>
        {{ thread.title }}
      </h2>

      <div class="author-info">
        <span class="author-name">楼主：{{ thread.author }}</span>
        <span class="author-tag" v-if="thread.authorTag">{{ thread.authorTag }}</span>
        <span class="time">{{ thread.timestamp }}</span>
        <button class="follow-btn" :class="{ 'followed': isFollowed(thread.author) }"
          @click="$emit('toggle-follow', thread.author)">
          {{ isFollowed(thread.author) ? '★ Unfollow' : '☆ Follow' }}
        </button>
      </div>
      <div class="content">{{ thread.content }}</div>
      <div class="stats">赞: {{ thread.stats?.likes }} | 转: {{ thread.stats?.shares }}</div>

      <div class="action-footer">
        <button class="action-btn" @click="$emit('open-reply', null)">回复楼主</button>
        <button class="action-btn" @click="$emit('open-continue')">剧情续写</button>
      </div>
    </div>

    <div class="replies">
      <h3>全部回复 ({{ thread.replies?.length || 0 }})</h3>
      <div v-for="reply in thread.replies" :key="reply.floor" class="reply-item">
        <div class="reply-header">
          <span class="floor">#{{ reply.floor }}</span>
          <span class="reply-author">{{ reply.author }}</span>
          <span class="time">{{ reply.timestamp }}</span>
          <!-- ⚠️ 修复：之前误绑成 thread.author，导致所有回复者按钮都显示楼主状态 -->
          <button class="follow-btn" :class="{ 'followed': isFollowed(reply.author) }"
            @click="$emit('toggle-follow', reply.author)">
            {{ isFollowed(reply.author) ? '★ Unfollow' : '☆ Follow' }}
          </button>
        </div>

        <div class="quote-box" v-if="reply.quote && (reply.quote.floor || reply.quote.author)">
          <div class="quote-meta">
            引用 {{ reply.quote.floor ? reply.quote.floor + '楼' : '楼主' }} ({{ reply.quote.author || '未知' }}):
          </div>
          <div class="quote-text">{{ reply.quote.content?.substring(0, 30) || '...' }}</div>
        </div>

        <div class="reply-content">{{ reply.content }}</div>

        <div class="reply-action">
          <button class="action-text-btn" @click="$emit('open-reply', reply)">回复层主</button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
const props = defineProps({
  thread: { type: Object, default: null },  // 当前查看的帖子（null = 由父组件渲染空态）
  followed: { type: Array, default: () => [] }, // 当前论坛的监视名单（用于 Follow 按钮状态）
});
defineEmits([
  'toggle-follow',   // 切换关注（参数：作者名）
  'edit-section',    // 修改分区（参数：thread 对象）
  'open-reply',      // 打开回复框（参数：目标 reply 或 null=回复楼主）
  'open-continue',   // 打开剧情续写框
]);

// 判断某作者是否在监视名单里（纯展示逻辑，不碰存储）
const isFollowed = (authorName) => props.followed.includes(authorName);
</script>

<style scoped>
/* =========================================
   右侧栏（网格第 2 列，自包含副本；
   NpcDetail 也渲染同名根类，双方互不依赖）
========================================= */
.thread-detail-area {
  grid-column: 2 / 3;
  grid-row: 1 / -1;
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  background-color: var(--bg-panel);
}

/* =========================================
   主帖区
========================================= */
.post-main,
.replies {
  max-width: 840px;
  width: 100%;
  margin: 0 auto;
}

.post-main {
  padding: 40px 32px 32px 32px;
  border-bottom: 1px solid var(--border-color);
}

.post-main h2 {
  margin: 0 0 20px 0;
  font-size: 22px;
  font-weight: 800;
  color: var(--text-title);
  line-height: 1.4;
}

.section-tag-edit {
  color: var(--border-focus);
  font-size: 14px;
  cursor: pointer;
  margin-right: 8px;
}

.section-tag-edit:hover {
  text-decoration: underline;
}

.author-info {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--text-muted);
  margin-bottom: 24px;
}

.author-name {
  font-weight: 600;
  color: var(--text-main);
  font-size: 14px;
}

.author-tag {
  background-color: var(--bg-list);
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
}

.content,
.reply-content {
  font-size: 15px;
  line-height: 1.8;
  white-space: pre-wrap;
  color: var(--text-main);
}

.content {
  margin-bottom: 30px;
}

.stats {
  font-size: 13px;
  color: var(--text-muted);
  margin-bottom: 24px;
  padding-bottom: 24px;
  border-bottom: 1px dashed var(--border-color);
}

.action-footer {
  display: flex;
  gap: 12px;
}

/* =========================================
   回复流
========================================= */
.replies {
  padding: 32px;
}

.replies h3 {
  margin: 0 0 24px 0;
  font-size: 18px;
  font-weight: 800;
  color: var(--text-title);
}

.reply-item {
  margin-bottom: 30px;
  padding-bottom: 30px;
  border-bottom: 1px solid var(--border-color);
}

.reply-header {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--text-muted);
  margin-bottom: 12px;
}

.floor {
  font-weight: 800;
  color: var(--text-title);
}

.reply-author {
  font-weight: 600;
  color: var(--text-main);
}

.reply-action {
  margin-top: 16px;
}

/* 引用块（ThreadDetail 内部副本；App.vue 的回复弹窗里也有一份同名样式） */
.quote-box {
  background: #eff6ff;
  border: 1px dashed var(--border-focus);
  border-radius: 10px;
  padding: 12px 16px;
  margin-bottom: 16px;
  font-size: 13px;
}

.quote-meta {
  color: var(--border-focus);
  margin-bottom: 6px;
  font-weight: 800;
}

.quote-text {
  color: var(--text-main);
  font-style: italic;
}
</style>
