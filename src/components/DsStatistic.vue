<template>
  <div class="usage-panel" v-if="isVisible">
    <div class="panel-header" @click="isExpanded = !isExpanded">
      <span class="title">📊 API 算力精准监控箱</span>
      <span class="toggle">{{ isExpanded ? '▼' : '▲' }}</span>
    </div>

    <div class="panel-body" v-show="isExpanded">
      <!-- 余额区 -->
      <div class="stat-row highlight">
        <span>当前余额:</span>
        <span class="val">
          {{ balance !== null ? `¥${balance.toFixed(4)}` : '查询中...' }}
          <button class="refresh-btn" @click="fetchBalance" :disabled="isFetchingBalance">↻</button>
        </span>
      </div>

      <!-- 命中率与Token总览 -->
      <div class="stat-row">
        <span>平均缓存命中率:</span>
        <span class="val hit-text">{{ hitRate }}%</span>
      </div>
      <div class="stat-row mini-text">
        <span>缓存命中:</span>
        <span>{{ stats.totalHitTokens.toLocaleString() }} T</span>
      </div>
      <div class="stat-row mini-text">
        <span>无缓存:</span>
        <span>{{ stats.totalMissTokens.toLocaleString() }} T</span>
      </div>
      <div class="stat-row mini-text">
        <span>输出生成:</span>
        <span>{{ stats.totalOutputTokens.toLocaleString() }} T</span>
      </div>

      <div class="stat-row highlight" style="margin-top: 5px;">
        <span title="包含历史累积消耗">总消耗计费:</span>
        <span class="val cost-text" style="font-size: 16px;">¥ {{ stats.sessionCost.toFixed(6) }}</span>
      </div>

      <!-- 日期筛选区 -->
      <div class="filter-area">
        <select v-model="selectedDate" class="date-select">
          <option value="all">全部历史记录</option>
          <option v-for="date in availableDates" :key="date" :value="date">{{ date }}</option>
        </select>
        <button class="clear-btn" @click="clearStats">🗑 清理本地存档</button>
      </div>

      <!-- 本轮请求滚动区 -->
      <div class="recent-list-container">
        <div v-if="filteredCalls.length === 0" class="mini-text empty-hint">该时间段暂无呼叫记录</div>

        <div v-for="(call, index) in filteredCalls" :key="index" class="recent-item">
          <div class="recent-header">
            <span>[{{ call.time }}] 🤖 {{ getShortModelName(call.model) }}</span>
            <span class="cost-text">¥ {{ call.cost.toFixed(4) }}</span>
          </div>
          <div class="recent-details">
            <span class="tag-hit">命中: {{ call.hitT }}</span>
            <span class="tag-miss">未中: {{ call.missT }}</span>
            <span class="tag-out">出: {{ call.outT }}</span>
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, reactive, watch } from 'vue';

const isVisible = ref(true);
const isExpanded = ref(true);

// 将定价表分为便宜型（比如 v3/flash）和昂贵型（比如 r1/pro）
// 根据你填的模型名自动推测掉落哪个计费区间
const PRICING = {
  cheap: { hit: 0.02, miss: 1, output: 2 },     // 对标 v3 / flash
  expensive: { hit: 0.025, miss: 3, output: 6 }, // 对标 r1 / pro
};

// 状态数据
const stats = reactive({
  sessionCost: 0,
  totalHitTokens: 0,
  totalMissTokens: 0,
  totalOutputTokens: 0
});

const recentCalls = ref([]);
const selectedDate = ref(new Date().toLocaleDateString());
const balance = ref(null);
const currentApiKey = ref('');
const isFetchingBalance = ref(false);

const loadStats = () => {
  const savedStats = localStorage.getItem('ds_vue_stats_v2');
  if (savedStats) Object.assign(stats, JSON.parse(savedStats));

  const savedRecents = localStorage.getItem('ds_vue_recent_calls_v2');
  if (savedRecents) recentCalls.value = JSON.parse(savedRecents);
};

// 自动存储
watch(stats, (newStats) => { localStorage.setItem('ds_vue_stats_v2', JSON.stringify(newStats)); }, { deep: true });
watch(recentCalls, (newRecents) => { localStorage.setItem('ds_vue_recent_calls_v2', JSON.stringify(newRecents)); }, { deep: true });

const clearStats = () => {
  if (confirm('⚠️ 这将清空全部消耗统计和明细，确定要清空吗？')) {
    stats.sessionCost = 0;
    stats.totalHitTokens = 0;
    stats.totalMissTokens = 0;
    stats.totalOutputTokens = 0;
    recentCalls.value = [];
  }
};

const hitRate = computed(() => {
  const total = stats.totalHitTokens + stats.totalMissTokens;
  return total === 0 ? 0 : ((stats.totalHitTokens / total) * 100).toFixed(1);
});

const availableDates = computed(() => {
  const dates = recentCalls.value.map(c => c.date);
  return [...new Set(dates)].sort((a, b) => new Date(b) - new Date(a));
});

const filteredCalls = computed(() => {
  if (selectedDate.value === 'all') return recentCalls.value;
  return recentCalls.value.filter(c => c.date === selectedDate.value);
});

// 让又长又臭的模型名字变短一点，免得撑爆UI
const getShortModelName = (modelStr) => {
  const m = modelStr.toLowerCase();
  if (m.includes('reasoner') || m.includes('r1') || m.includes('pro')) return 'V4pro';
  return 'Flash';
};

// 匹配模型计费挡位
const getPricingByModel = (modelStr) => {
  const m = modelStr.toLowerCase();
  if (m.includes('reasoner') || m.includes('r1') || m.includes('pro')) return PRICING.expensive;
  return PRICING.cheap; 
};

const calculateCost = (usage, modelName) => {
  const pricing = getPricingByModel(modelName || '');

  const hitT = usage.prompt_cache_hit_tokens || 0;
  const missT = usage.prompt_cache_miss_tokens || (usage.prompt_tokens - hitT);
  const outT = usage.completion_tokens || 0;

  stats.totalHitTokens += hitT;
  stats.totalMissTokens += missT;
  stats.totalOutputTokens += outT;

  const cost = (hitT / 1000000 * pricing.hit) +
    (missT / 1000000 * pricing.miss) +
    (outT / 1000000 * pricing.output);

  stats.sessionCost += cost;

  const now = new Date();
  const dateStr = now.toLocaleDateString();
  const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

  // 将记录存入大名单，这次不设限制啦！
  recentCalls.value.unshift({
    date: dateStr,
    time: timeStr,
    model: modelName, // 存入真实的传入名字
    hitT: hitT, missT: missT, outT: outT, cost: cost
  });

  // 顺便把选择的日期锁定到今天，方便你直接看到刚才跳出来的那条数据。
  selectedDate.value = dateStr;
};

const fetchBalance = async () => {
  if (!currentApiKey.value) return;
  isFetchingBalance.value = true;
  try {
    const res = await fetch('https://api.deepseek.com/user/balance', {
      headers: { 'Authorization': `Bearer ${currentApiKey.value}`, 'Accept': 'application/json' }
    });
    const data = await res.json();
    if (data && data.balance_infos && data.balance_infos.length > 0) {
      const cnyInfo = data.balance_infos.find(b => b.currency === 'CNY') || data.balance_infos[0];
      balance.value = parseFloat(cnyInfo.total_balance);
    }
  } catch (error) {
    console.error("获取余额失败", error);
  } finally {
    isFetchingBalance.value = false;
  }
};

const handleUsageUpdate = (event) => {
  const { usage, model, apiKey } = event.detail;
  if (usage) calculateCost(usage, model);
  if (apiKey && apiKey !== currentApiKey.value) { currentApiKey.value = apiKey; fetchBalance(); }
  else if (apiKey) { fetchBalance(); }
};

onMounted(() => {
  loadStats();
  window.addEventListener('ds-api-usage', handleUsageUpdate);
});

onUnmounted(() => { window.removeEventListener('ds-api-usage', handleUsageUpdate); });
</script>

<style scoped>
.usage-panel {
  position: fixed;
  bottom: 20px;
  right: 20px;
  width: 320px;
  background: rgba(18, 24, 43, 0.96);
  border: 1px solid #374151;
  border-radius: 12px;
  color: #e5e7eb;
  font-size: 13px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
  z-index: 9999;
  backdrop-filter: blur(10px);
  display: flex;
  flex-direction: column;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.05);
  border-bottom: 1px solid #374151;
  cursor: pointer;
  user-select: none;
}

.panel-header .title {
  font-weight: bold;
  color: #fff;
}

.panel-body {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stat-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.highlight {
  border-bottom: 1px dashed #374151;
  padding-bottom: 10px;
  margin-bottom: 5px;
}

.mini-text {
  font-size: 11px;
  color: #9ca3af;
}

.cost-text {
  color: #fbbf24;
  font-weight: bold;
  font-family: monospace;
  font-size: 14px;
}

.hit-text {
  color: #34d399;
  font-weight: bold;
  font-size: 14px;
}

.refresh-btn {
  background: transparent;
  border: none;
  color: #60a5fa;
  cursor: pointer;
  margin-left: 5px;
}

.refresh-btn:disabled {
  color: #6b7280;
  cursor: wait;
}

.filter-area {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
  padding: 8px 0;
  border-top: 1px solid #374151;
  border-bottom: 1px solid #374151;
}

.date-select {
  background: #1e293b;
  color: #cbd5e1;
  border: 1px solid #475569;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 12px;
  outline: none;
}

.clear-btn {
  background: transparent;
  border: none;
  color: #fca5a5;
  font-size: 12px;
  cursor: pointer;
}

.clear-btn:hover {
  color: #ef4444;
  text-decoration: underline;
}

.recent-list-container {
  max-height: 250px;
  overflow-y: auto;
  padding-right: 4px;
}

/* 定制漂亮的内部滚动条 */
.recent-list-container::-webkit-scrollbar {
  width: 4px;
}

.recent-list-container::-webkit-scrollbar-thumb {
  background: #475569;
  border-radius: 4px;
}

.recent-item {
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid #374151;
  border-radius: 8px;
  padding: 8px 10px;
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.recent-header {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #e5e7eb;
}

.recent-details {
  display: flex;
  gap: 8px;
  font-size: 11px;
  font-family: Consolas, monospace;
}

.tag-hit {
  color: #34d399;
}

.tag-miss {
  color: #ef4444;
}

.tag-out {
  color: #60a5fa;
}

.empty-hint {
  text-align: center;
  padding: 15px 0;
}
</style>
