// src/utils/useStats.js
import { reactive, watch } from 'vue';

const STATS_KEY = 'llm_usage_stats';

// 初始化默认数据
const defaultStats = {
  todayDate: new Date().toLocaleDateString(),
  todayCalls: 0,
  historyCalls: 0,
  todaySuccess: 0,
  historySuccess: 0,
  estimatedTokens: 0,
  lastSendLen: 0, // 【新增】最后一次发送的字符数
  lastRecvLen: 0  // 【新增】最后一次接收的字符数

};

// 从本地存储读取
const getInitialStats = () => {
  const saved = localStorage.getItem(STATS_KEY);
  if (!saved) return { ...defaultStats };
  try {
    const parsed = JSON.parse(saved);
    // 如果日期变了，重置今日数据
    if (parsed.todayDate !== new Date().toLocaleDateString()) {
      parsed.todayDate = new Date().toLocaleDateString();
      parsed.todayCalls = 0;
      parsed.todaySuccess = 0;
    }
    return parsed;
  } catch (e) {
    return { ...defaultStats };
  }
};

// 创建唯一的响应式状态导出
export const stats = reactive(getInitialStats());

// 自动保存
watch(stats, (newStats) => {
  localStorage.setItem(STATS_KEY, JSON.stringify(newStats));
}, { deep: true });

// 统一记录函数
export function recordLlmCall(isSuccess, estimatedTokensUsed = 0, sendLen = 0, recvLen = 0) {
  const now = new Date().toLocaleDateString();
  if (stats.todayDate !== now) {
    stats.todayDate = now;
    stats.todayCalls = 0;
    stats.todaySuccess = 0;
  }

  // 更新数值
  stats.todayCalls++;
  stats.historyCalls++;
  stats.estimatedTokens += estimatedTokensUsed;

  // 【修复点】：使用传递进来的参数，不再报错未定义！
  stats.lastSendLen = sendLen;
  stats.lastRecvLen = recvLen;

  if (isSuccess) {
    stats.todaySuccess++;
    stats.historySuccess++;
  }
}

