<!-- src/components/UsagePanel.vue -->
<template>
  <div class="modal-overlay" v-if="isVisible" @click.self="$emit('close')">
    <div class="modal-content">
      <h3>📊 API 用量监控</h3>

      <div class="stats-grid">
        <div class="stat-box">
          <p>今日调用</p>
          <strong>{{ stats.todayCalls || 0 }} 次</strong>
        </div>
        <div class="stat-box">
          <p>今日成功率</p>
          <strong>{{ todaySuccessRate }}%</strong>
        </div>
        <div class="stat-box">
          <p>历史总调用</p>
          <strong>{{ stats.historyCalls || 0 }} 次</strong>
        </div>
        <div class="stat-box">
          <p>历史成功率</p>
          <strong>{{ historySuccessRate }}%</strong>
        </div>
      </div>

      <div class="token-box">
        <p>⚡ 预计总 Token 用量: <span>{{ stats.estimatedTokens || 0 }}</span></p>
      </div>

      <button class="close-btn" @click="$emit('close')">关闭面板</button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { stats } from '../utils/useStats.js'; // 确保路径正确

defineProps({
  isVisible: Boolean
});

defineEmits(['close']);

// 修复：加入安全性判断，防止分母为0
const todaySuccessRate = computed(() => {
  const calls = stats.todayCalls || 0;
  const success = stats.todaySuccess || 0;
  if (calls === 0) return "0";
  return ((success / calls) * 100).toFixed(0);
});

const historySuccessRate = computed(() => {
  const calls = stats.historyCalls || 0;
  const success = stats.historySuccess || 0;
  if (calls === 0) return "0";
  return ((success / calls) * 100).toFixed(0);
});
</script>


<style scoped>
.modal-overlay {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(0, 0, 0, 0.7); /* 加深遮罩，突出面板 */
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
}

.modal-content {
  background: #ffffff; /* 纯白背景 */
  padding: 30px;
  border-radius: 16px;
  width: 90%;
  max-width: 450px;
  text-align: center;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  border: 1px solid #e0e0e0;
}

h3 {
  margin-top: 0;
  color: #2c3e50; /* 深色标题 */
  font-size: 1.5rem;
  margin-bottom: 20px;
}

.stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
  margin: 20px 0;
}

.stat-box {
  background: #f8faff;
  padding: 15px;
  border-radius: 10px;
  border: 1px solid #dee2e6;
  transition: transform 0.2s;
}

.stat-box:hover {
  transform: translateY(-2px);
  border-color: #3b82f6;
}

.stat-box p {
  margin: 0;
  font-size: 13px;
  color: #64748b; /* 灰蓝色小字 */
}

.stat-box strong {
  display: block;
  margin-top: 5px;
  font-size: 18px;
  color: #1e293b; /* 极深色数字，确许可见 */
  font-weight: 800;
}

.token-box {
  margin: 20px 0;
  padding: 15px;
  background: #eff6ff;
  border-radius: 10px;
  color: #2563eb;
  border: 1px dashed #3b82f6;
}

.token-box p {
  margin: 0;
  font-weight: bold;
}

.token-box span {
  font-family: 'Courier New', Courier, monospace;
  font-size: 20px;
}

.close-btn {
  margin-top: 10px;
  padding: 10px 30px;
  border: none;
  background: #475569;
  color: #ffffff;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
  transition: background 0.3s;
}

.close-btn:hover {
  background: #1e293b;
}
</style>
