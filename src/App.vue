<template>
  <div class="forum-app">
    <!-- 1. 左侧栏：论坛/存档列表 -->
    <aside class="sidebar">
      <div class="header">
        <button class="primary-btn" @click="handleNewForum">[新建论坛存档]</button>
        <button class="settings-btn" @click="showSettings = true; editingPresetId = null">[系统设置]</button>
        <button class="primary-btn flex-input" style="background:#8b5cf6;"
          @click="openAutoPostModal">[自动发帖]</button>
        <button class="primary-btn flex-input" style="background:#10b981;"
          @click="openNpcPoolModal">[🧬 NPC矩阵]</button>
        <button class="secondary-btn" @click="showStats = true">[用量监控]</button>

        <!-- 弹窗面板组件 -->
        <UsagePanel :isVisible="showStats" @close="showStats = false" />
        <DsStatistic :isVisible="showStats" @close="showStats = false" />

        <!-- === API 监视器面板 === -->
        <div class="api-monitor">
          <span class="status-text">状态:
            <template v-if="isGenerating">发帖中...</template>
            <template v-else-if="isReplying">狂敲键盘中...</template>
            <template v-else-if="isOptimizing">🔥 熔炼大纲中...</template>
            <template v-else>空闲</template>
          </span>
          <span v-if="stats.lastSendLen > 0" class="monitor-detail">
            发: {{ stats.lastSendLen }} | 收: {{ stats.lastRecvLen }}
          </span>
        </div>

        <div v-if="isAutoPosting"
          style="margin-top:8px; display:flex; flex-direction:column; gap:6px; border-top: 1px dashed var(--border-color); padding-top:6px;">
          <span class="status-text danger-text">进度: {{ currentAutoPostCount }} / {{ autoPostTarget }}</span>
          <button class="danger-btn" style="padding: 4px; font-size: 11px;" @click="isAutoPosting = false">█
            紧急中止</button>
        </div>
      </div>
      <div class="list">
        <div v-for="f in forums" :key="f.id" class="list-item" :class="{ active: currentForumId === f.id }" @click="
          currentForumId = f.id;
        currentThread = null;
        ">
          <span>{{ f.name }}</span>
          <button class="action-text-btn" @click.stop="deleteForumById(f.id)">删除</button>
        </div>
      </div>
    </aside>

    <section class="work-space-area">
      <!-- 2. 中间栏：帖子列表（ThreadList 哑组件，内部自处理"请选择存档"空态） -->
      <ThreadList v-if="currentMainView === 'forum'"
        :forum="currentForum"
        :threads="filteredThreads"
        :sections="visibleSections"
        :has-more-sections="hasMoreSections"
        :current-section="currentSection"
        @switch-view="currentMainView = 'contacts'"
        @select-thread="currentThread = $event"
        @change-section="currentSection = $event"
        @move-section="moveSection"
        @delete-thread="deleteThreadById" />

      <!-- 【模式 B：通讯录列表】 -->
      <ContactsList v-else-if="currentMainView === 'contacts'" :npc-list="followedNPCs" :selected-npc="selectedNpc"
        @select-npc="selectedNpc = $event" @switch-view="currentMainView = 'forum'" @unfollow="toggleFollowNPC" />

      <!-- 3. 右侧栏：帖子详情（ThreadDetail 哑组件） -->
      <ThreadDetail v-if="currentMainView === 'forum' && currentThread"
        :thread="currentThread"
        :followed="followedNPCs"
        @toggle-follow="toggleFollowNPC"
        @edit-section="editSection"
        @open-reply="openReplyBox"
        @open-continue="openContinueBox" />

      <NpcDetail v-else-if="currentMainView === 'contacts'" :npc="selectedNpc" @unfollow="toggleFollowNPC"
        @delete-npc="handleNpcDeleted" @jump-to-thread="handleJumpToThread" @profile-updated="handleProfileUpdated" />

      <!-- 【空状态】 -->
      <main class="thread-detail-area empty" v-else>
        <h2 class="empty" v-if="currentMainView === 'forum' && currentForum">请选择帖子</h2>
      </main>

      <div class="base-area-container" :class="{ 'is-collapsed': isBaseAreaCollapsed }">
        <!-- 折叠控制器 (点击极窄条切换) -->
        <div class="collapse-handle" @click="isBaseAreaCollapsed = !isBaseAreaCollapsed" title="展开/收起控制台">
          <div class="handle-bar"></div>
        </div>

        <div class="base-area-content" v-show="!isBaseAreaCollapsed">

          <div class="base-area-left">
            <!-- === 行 1: 选择用户 === -->
            <div class="form-row">
              <span class="label-text">当前USER:</span>
              <select v-model="selectedIdentityId" @change="saveIdentityConfig" class="minimal-input auto-width">
                <option v-for="id in identities" :key="id.id" :value="id.id">{{ id.name }}</option>
              </select>
              <div class="action-bar-btns flex-row">
                <button class="control-btn toggle-btn" @click="showIdentityDesc = !showIdentityDesc">
                  {{ showIdentityDesc ? '收起' : '详情' }}
                </button>
                <button class="control-btn" @click="addNewIdentity" title="新增身份">新增</button>
                <button v-if="identities.length > 1" class="control-btn danger-text" @click="deleteCurrentIdentity"
                  title="删除当前身份">删除</button>
              </div>
            </div>

            <!-- === 行 2: 用户信息编辑 === -->
            <div class="identity-extra" v-if="currentIdentity && showIdentityDesc">
              <input type="text" v-model="currentIdentity.name" placeholder="昵称" @change="saveIdentityConfig"
                class="minimal-input mini-input" />
              <textarea v-model="currentIdentity.desc" placeholder="默认角色的description" @change="saveIdentityConfig"
                class="minimal-textarea flex-input" rows="2"></textarea>
            </div>
          </div>

          <div class="base-area-right">
            <!-- === 行 3: 当前预设 === -->
            <div class="form-row">
              <span class="label-text">当前预设:</span>
              <select v-model="selectedPresetId" class="minimal-input auto-width">
                <option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>

            <!-- === 行 4: 帖子主题 === -->
            <div class="topic-input-bar">
              <textarea v-model="topicInput" placeholder="输入帖子主题(留空则随机)" @keydown.enter.exact.prevent="generateThread"
                class="minimal-textarea" rows="1"></textarea>
              <!-- === 行 5: 生成按钮 === -->

              <button class="submit-btn" @click="generateThread" :disabled="isGenerating">
                {{ isGenerating ? '🚫' : '✔' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 4. 设置与预设弹窗 (使用 null / editingPresetId 原生状态切换防死锁) -->
    <div class="modal" v-if="showSettings">
      <div class="modal-content settings-modal-content">
        <div class="modal-header">
          <h3>系统设置 & 预设管理</h3>
          <button class="close-btn" @click="showSettings = false">关闭</button>
        </div>

        <div class="settings-body">
          <!-- 左侧：设置导航栏 -->
          <div class="settings-sidebar">
            <div class="sidebar-group">
              <!-- 点击时将 editingPresetId 置为 null 即可展示 API 设置 -->
              <div class="sidebar-item" :class="{ active: !editingPresetId }" @click="editingPresetId = null">
                ⚙️ API 设置
              </div>
            </div>

            <div class="sidebar-group">
              <div class="sidebar-group-title">
                <span>预设管理</span>
                <button class="action-text-btn" @click="addNewPreset">+ 新建</button>
              </div>
              <div v-for="p in presets" :key="p.id" class="sidebar-item" :class="{ active: editingPresetId === p.id }"
                @click="editingPresetId = p.id">
                📝 {{ p.name }}
              </div>
            </div>
          </div>

          <!-- 右侧：详情编辑区 -->
          <div class="settings-main">
            <!-- API 设置面板 (editingPresetId 为 null 时显示) -->
            <div v-if="!editingPresetId" class="settings-panel">
              <h4 class="panel-title">API 设置</h4>
              <div class="form-group">
                <label>API Key:</label>
                <div class="password-wrapper">
                  <input :type="showApiKey ? 'text' : 'password'" v-model="formSettings.apiKey" class="minimal-input" />
                  <button type="button" class="toggle-btn" @click="showApiKey = !showApiKey">
                    {{ showApiKey ? '[隐藏]' : '[显示]' }}
                  </button>
                </div>
              </div>
              <div class="form-group">
                <label>Base URL:</label>
                <input type="text" v-model="formSettings.baseURL" class="minimal-input" />
              </div>
              <div class="form-group">
                <label>模型:</label>
                <div class="model-select-wrapper">
                  <select v-model="formSettings.model" class="minimal-input">
                    <option disabled value="">请选择模型</option>
                    <option v-for="model in apiModelStore.list" :key="model.id" :value="model.id">
                      {{ model.name }}
                    </option>
                  </select>
                  <button type="button" class="toggle-btn" @click="fetchModels" :disabled="apiModelStore.loading">
                    {{ apiModelStore.loading ? '拉取中...' : '拉取模型(OpenAI格式，其他暂不支持)' }}
                  </button>
                </div>
              </div>
              <div class="form-group">
                <label>附带上下文数量:</label>
                <input type="number" min="3" max="20" v-model="formSettings.contextThreadCount" class="minimal-input" />
              </div>
              <div class="form-group row-group" style="align-items: center; margin-top: 20px;">
                <input type="checkbox" v-model="formSettings.enableDebugDownload" id="debugSwitch" />
                <label for="debugSwitch" style="margin: 0 0 0 5px; cursor: pointer; color: #ef4444;">
                  开启调试模式 (每次请求都会自动下载一份JSON文件)
                </label>
              </div>
              <div class="form-group row-group" style="align-items: center; margin-top: 10px;">
                <input type="checkbox" v-model="formSettings.useContentMax" id="contentSwitch" />
                <label for="contentSwitch"
                  style="margin: 0 0 0 5px; cursor: pointer; color: #8b5cf6; font-weight: 600;">
                  使用重型上下文引擎 (绝对不要打开啊QAQ)
                </label>
              </div>
            </div>

            <!-- 预设管理面板 (有预设ID时显示) -->
            <div v-else-if="currentEditingPreset" class="settings-panel">
              <div class="modal-header-small" style="margin-bottom: 24px;">
                <h4 class="panel-title" style="margin:0;">预设编辑</h4>
                <div class="preset-actions">
                  <button class="tool-btn" @click="importPreset">导入单个</button>
                  <button class="tool-btn" @click="exportPreset">导出该项</button>
                  <button v-if="presets.length > 1" class="danger-btn" @click="deleteCurrentPreset">删除预设</button>
                </div>
              </div>

              <div class="preset-editor">
                <div class="form-group">
                  <label>预设名称:</label>
                  <input type="text" v-model="currentEditingPreset.name" class="minimal-input" />
                </div>

                <!-- 模块化 Prompt 管理区 -->
                <div class="prompt-manager">
                  <div class="prompt-header">
                    <label style="margin:0;">提示词发送流 (顺序执行)</label>
                    <div class="prompt-tools">
                      <button class="tool-btn" @click="restoreJsonFormat">注入标准JSON</button>
                      <button class="tool-btn" @click="addPromptItem">添加文本块</button>
                      <button class="tool-btn" @click="addPlaceholder('history')">历史占位</button>
                      <button class="tool-btn" @click="addPlaceholder('user_trigger')">触发占位</button>
                      <button class="tool-btn" @click="addBottomAnchor">尾部锚点</button>
                    </div>
                  </div>

                  <div v-for="(item, index) in currentEditingPreset.promptList" :key="item.id" class="prompt-item">
                    <div class="prompt-controls">
                      <input type="checkbox" v-model="item.enabled" />
                      <button class="sort-btn" @click="movePrompt(index, -1)" :disabled="index === 0">上移</button>
                      <button class="sort-btn" @click="movePrompt(index, 1)"
                        :disabled="index === currentEditingPreset.promptList.length - 1">
                        下移
                      </button>
                      <button class="sort-btn danger-text" @click="removePrompt(index)">删除</button>
                    </div>

                    <div class="prompt-content-area">
                      <div class="prompt-row">
                        <select v-model="item.role" class="minimal-input small-input"
                          :disabled="item.type === 'placeholder'">
                          <option value="system">System</option>
                          <option value="user">User</option>
                        </select>
                        <input type="text" v-model="item.name" class="minimal-input flex-input"
                          :disabled="item.type === 'placeholder'" placeholder="标签名" />
                      </div>

                      <div v-if="item.type === 'placeholder'" class="placeholder-hint">
                        <span v-if="item.name === 'history'">[历史上下文将自动填入此处]</span>
                        <span v-if="item.name === 'user_trigger'">[用户触发指令将自动填入此处]</span>
                        <span v-if="item.name === 'bottom_anchor'">
                          [尾部锚点：此模块强行绑定在请求最后，用于强化模型注意力，通常用于规定输出格式]
                        </span>
                      </div>
                      <textarea v-else v-model="item.content" rows="4" class="minimal-textarea"></textarea>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="settings-panel">
              <span style="color:var(--text-muted)">请选择左侧设置项</span>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button class="primary-btn full-width" @click="saveAppConfig">保存配置并退出</button>
        </div>
      </div>
    </div>

    <!-- 5. 回复输入弹窗 -->
    <div class="modal" v-if="showReplyBox">
      <div class="modal-content">
        <div class="modal-header">
          <h3>{{ replyTarget ? `回复 #${replyTarget.floor}楼 [${replyTarget.author}]` : '回复楼主' }}</h3>
          <button class="close-btn" @click="showReplyBox = false">取消</button>
        </div>
        <div v-if="replyTarget" class="quote-box">
          <div class="quote-meta">引用:</div>
          <div class="quote-text">{{ replyTarget.content.substring(0, 50) + '...' }}</div>
        </div>
        <div class="form-group" style="padding: 20px;">
          <textarea v-model="replyText" rows="4" class="minimal-textarea" placeholder="输入回复内容..."></textarea>
        </div>
        <div class="modal-footer">
          <button class="primary-btn" @click="submitReply" :disabled="!replyText.trim()">提交回复</button>
        </div>
      </div>
    </div>

    <!-- 7.5 NPC 生成矩阵弹窗 -->
    <NpcPoolModal :is-visible="showNpcPoolModal" :forum="currentForum" :followed-npcs="followedNPCs"
      :npc-gen-preset="npcGenPreset" :is-generating="isOptimizing" :dice-settings="formSettings"
      :presets="presets" :selected-preset-id="selectedPresetId || ''" :npc-guide="npcGuide"
      :npc-system-prompt="npcSystemPrompt" :npc-guide-system-prompt="npcGuideSystemPrompt"
      @close="showNpcPoolModal = false" @generate="handleGenerateNpcMatrix" @generate-guide="handleGenerateNpcGuide"
      @save-preset="handleSaveNpcPreset" @save-npc-system="handleSaveNpcSystem" @save-guide-system="handleSaveGuideSystem"
      @update:selected-preset="selectedPresetId = $event"
      @toggle-follow="toggleFollowNPC" @changed="saveForums(forums)" @save-dice="handleSaveDice" />

    <!-- 8. 续写弹窗 -->
    <div class="modal" v-if="showContinueBox">
      <div class="modal-content">
        <div class="modal-header">
          <h3>剧情续写</h3>
          <button class="close-btn" @click="showContinueBox = false">取消</button>
        </div>
        <div class="form-group" style="padding: 20px;">
          <textarea v-model="continueText" rows="4" class="minimal-textarea" placeholder="输入期望的剧情走向..."></textarea>
        </div>
        <div class="modal-footer">
          <button class="primary-btn" @click="submitContinue" :disabled="!continueText.trim() || isGenerating">
            执行续写
          </button>
        </div>
      </div>
    </div>

    <!-- 7. 自动化挂机控制面板 -->
    <div class="modal" v-if="showAutoPostModal">
      <div class="modal-content auto-post-modal-content">
        <div class="modal-header auto-post-header">
          <h3>🤖 自动排期发帖塔</h3>
          <button class="close-btn" @click="showAutoPostModal = false">关闭</button>
        </div>

        <div class="auto-post-body">
          <!-- 绑定存档 + 读取预设 信息条 -->
          <div class="auto-post-info">
            <span class="label-text">📦 绑定存档</span>
            <span class="auto-post-forum-name">{{ currentForum ? currentForum.name : '（未选择）' }}</span>
            <span class="auto-post-info-sep">｜</span>
            <span class="label-text">📖 读取预设</span>
            <select v-model="selectedPresetId" class="minimal-input auto-post-preset-select">
              <option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>

          <!-- 📚 预设模块（仅用于下方「🧠 读取世界知识生成分区」） -->
          <details class="ap-blocks" v-if="autoPostPresetBlocks.length > 0">
            <summary>📚 预设模块（{{ autoPostCheckedCount }}/{{ autoPostPresetBlocks.length }} · 勾选用于下方「读取知识生成分区」）</summary>
            <div class="block-list">
              <label v-for="b in autoPostPresetBlocks" :key="b.id" class="block-item">
                <input type="checkbox" :value="b.id" v-model="autoPostBlockIds" />
                <span class="block-name">{{ b.name }}</span>
                <span class="block-preview">{{ blockPreviewText(b) }}</span>
              </label>
            </div>
            <div class="gen-hint">ℹ️ 本勾选只影响「🧠 读取世界知识生成分区」读取哪些模块；自动发帖本身始终发送全部预设模块（与人工发帖一致）。</div>
          </details>

          <!-- 卡片池标题 -->
          <div class="auto-card-title">
            <span class="label-text">🎴 分区卡片池</span>
            <span class="auto-card-sub">按权重随机抽卡 · 随存档保存</span>
          </div>

          <!-- 卡片池（独立滚动，限制高度防撑开弹窗） -->
          <div class="auto-card-list">
            <div v-for="(card, idx) in autoPostCards" :key="card.id" class="auto-card-item">
              <div class="auto-card-row">
                <input type="checkbox" v-model="card.enabled" @change="saveAutoPostCards" title="是否参与抽卡" />
                <input type="text" v-model="card.name" class="minimal-input auto-card-name" placeholder="分区名"
                  @change="saveAutoPostCards" />
                <span class="auto-card-weight-label">权重</span>
                <input type="number" min="0" max="99" v-model.number="card.weight"
                  class="minimal-input auto-card-weight" title="权重（0=不参与抽卡）" @change="saveAutoPostCards" />
                <button class="action-text-btn danger-text" @click="removeAutoPostCard(idx)">删</button>
              </div>
              <textarea v-model="card.desc" rows="2" class="minimal-textarea" placeholder="分区说明（50~100字）"
                @change="saveAutoPostCards"></textarea>
            </div>
            <div v-if="autoPostCards.length === 0" class="auto-card-empty">
              卡池为空：可手动添加卡片，或点击下方按钮生成；执行时也将自动兜底默认三卡。
            </div>
          </div>

          <!-- 卡池工具行 -->
          <div class="auto-card-tools">
            <button class="tool-btn" @click="addAutoPostCard">➕ 手动添加卡片</button>
            <button class="tool-btn" @click="generateCardsFromPreset" :disabled="isOptimizing">
              {{ isOptimizing ? '生成中...' : '🧠 读取世界知识生成分区' }}
            </button>
            <button class="tool-btn" @click="restoreDefaultCards">↺ 恢复默认三卡</button>
          </div>

          <!-- 发帖数量 -->
          <div class="auto-post-target-row">
            <span class="label-text">🎯 设定要刷出的帖子总数</span>
            <input type="number" min="1" max="50" v-model="autoPostTarget" class="minimal-input auto-post-target-input" />
          </div>
          <p class="auto-post-hint">
            无人工干预模式开启。每轮发帖将按卡片权重随机抽取一张分区卡，帖子自动归入该分区并锁定板块。
            建议挂机时不要中途刷新页面。
          </p>
        </div>

        <div class="modal-footer auto-post-footer">
          <button class="primary-btn full-width" @click="startAutoPostSequence"
            :disabled="isGenerating || isAutoPosting">
            🚀 确 认 执 行
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* =========================================
   全局变量与基础设定（本 App 布局专属；
   原子类/按钮/弹窗基础样式在全局 style.css）
========================================= */
.forum-app {
  --bg-app: #f8fafc;
  --bg-panel: #ffffff;
  --bg-list: #f1f5f9;
  --bg-hover: #f8faff;
  --border-color: #dee2e6;
  --border-focus: #3b82f6;
  --text-title: #2c3e50;
  --text-main: #1e293b;
  --text-muted: #64748b;
  --btn-primary: #3b82f6;
  --btn-primary-hover: #2563eb;
  --btn-secondary: #475569;
  --btn-secondary-hover: #1e293b;
  --danger: #ef4444;
  --danger-hover: #dc2626;
  --font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;

  display: flex;
  height: 100%;
  width: 100%;
  font-family: var(--font-family);
  color: var(--text-main);
  background-color: var(--bg-app);
  overflow-x: auto;
  font-size: 14px;
}


/* =========================================
   1. 左侧栏
========================================= */
.sidebar {
  width: 250px;
  min-width: 250px;
  background-color: var(--bg-panel);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  z-index: 10;
}

.sidebar .header {
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-bottom: 1px solid var(--border-color);
}

.api-monitor {
  margin-top: 10px;
  background: var(--bg-hover);
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--border-color);
  font-size: 12px;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: transform 0.2s;
}

.api-monitor:hover {
  transform: translateY(-2px);
  border-color: var(--border-focus);
}

.status-text {
  color: var(--text-main);
  font-weight: 600;
}

.sidebar .list {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
}

.list-item {
  padding: 12px 16px;
  margin-bottom: 8px;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid transparent;
}

.list-item:hover {
  background-color: var(--bg-hover);
  border-color: var(--border-color);
}

.list-item.active {
  background-color: var(--bg-hover);
  border-color: var(--border-focus);
  color: var(--border-focus);
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(59, 130, 246, 0.1);
}

/* =========================================
  1.5 中间栏与右边详情页的父容器
========================================= */
.work-space-area {
  flex: 1;
  display: grid;
  grid-template-columns: 400px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  flex-direction: row;
  height: 100%;
  overflow: hidden;
  min-width: 0;
  position: relative;
}

/* =========================================
   3. 右侧栏（基础容器样式：空态 + 子组件根元素渗透；
   帖子/档案内容样式已各自内聚到 ThreadDetail / NpcDetail）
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

.thread-detail-area.empty {
  justify-content: center;
  align-items: center;
}

h2.empty {
  color: var(--text-muted);
  font-weight: 600;
  font-size: 18px;
}

/* 引用块（回复弹窗用；帖子详情里的引用块样式在 ThreadDetail.vue） */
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

/* =========================================
   4. 底部灵动岛
========================================= */
.base-area-container {
  position: absolute;
  bottom: 24px;
  left: 7%;
  width: 70%;

  background: rgba(128, 128, 128, 0.18);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
  border-radius: 18px;

  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 20;

  /* 添加宽度、位置、高度的平滑过渡 */
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 2. 折叠状态下的灵动岛 (变成中间的一个小胶囊) */
.base-area-container.is-collapsed {
  width: 120px;
  /* 变窄 */
  left: 42%;
  /* 居中 */
  transform: translateX(-50%);
  bottom: 16px;
  /* 稍微靠下一贴 */
  border-radius: 30px;
  /* 变成小圆角胶囊 */
}

/* 3. 极简的拉伸把手 */
.collapse-handle {
  width: 100%;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: rgba(255, 255, 255, 0.05);
  transition: background 0.2s;
}

.collapse-handle:hover {
  background: rgba(255, 255, 255, 0.15);
}

/* 把手中间的小横线 (类似iOS底部的横条) */
.handle-bar {
  width: 40px;
  height: 4px;
  background-color: rgba(255, 255, 255, 0.4);
  border-radius: 4px;
}

.base-area-container.is-collapsed .handle-bar {
  background-color: var(--border-focus);
  /* 收起时给予一个亮色提示 */
}

/* 4. 原本的 Grid 布局转移到 content 层 */
.base-area-content {
  display: grid;
  grid-template-columns: 1fr 1.5fr;
  width: 100%;
}

.base-area-left,
.base-area-right {
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.base-area-right {
  border-left:
    1px solid rgba(255, 255, 255, .08);
}


.base-area-container::before {
  content: "";
  position: absolute;
  top: 0;
  left: 20px;
  right: 20px;
  height: 1px;
  background:
    linear-gradient(90deg,
      transparent,
      rgba(255, 255, 255, .35),
      transparent);
}

.identity-extra {
  display: flex;
  gap: 8px;
  animation: fade .15s ease;
}

.identity-extra textarea {
  flex: 1;
}

@keyframes fade {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

.topic-input-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.topic-capsule {
  flex: 1;
  height: 38px;
  resize: none;
  border-radius: 20px;
  padding:
    8px 16px;
  font-size: 14px;
  background:
    var(--bg-hover);
  border:
    1px solid var(--border-color);
}

.submit-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

/* 底部控制台的表单行 */
.form-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.form-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.align-start {
  align-items: flex-start;
}

.flex-row {
  display: flex;
  gap: 6px;
}

.label-text {
  font-size: 13px;
  color: var(--text-muted);
  font-weight: 600;
  white-space: nowrap;
  margin: 0;
}

.divider {
  height: 1px;
  background-color: var(--border-color);
  margin: 6px 0;
}

/* =========================================
   7.5 自动发帖弹窗：定格布局 + 卡片池滚动
   （上下边界固定，中部卡片池限高滚动，防撑开弹窗）
========================================= */
.auto-post-modal-content {
  width: 560px;
  max-width: 90vw;
  max-height: 85vh;
  min-height: 0;
}

.auto-post-header {
  flex-shrink: 0;
  padding: 18px 24px;
}

.auto-post-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 24px;
  overflow-y: auto;
}

.auto-post-footer {
  flex-shrink: 0;
  padding: 14px 24px;
}

/* 绑定存档信息条 */
.auto-post-info {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  flex-wrap: wrap;
}

.auto-post-info .label-text {
  flex-shrink: 0;
}

.auto-post-info-sep {
  color: var(--border-color);
  margin: 0 4px;
}

.auto-post-preset-select {
  min-width: 140px;
  flex: 1;
  max-width: 220px;
}

/* 📚 预设模块折叠区 */
.ap-blocks {
  flex-shrink: 0;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-hover);
  padding: 8px 12px;
  font-size: 13px;
}

.ap-blocks summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--text-main);
  user-select: none;
}

.ap-blocks .block-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 160px;
  overflow-y: auto;
  padding: 8px 4px 4px;
}

.ap-blocks .block-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
}

.ap-blocks .block-item:hover {
  background: var(--bg-panel);
}

.ap-blocks .block-name {
  font-weight: 700;
  color: var(--border-focus);
  white-space: nowrap;
  min-width: 90px;
}

.ap-blocks .block-preview {
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ap-blocks .gen-hint {
  font-size: 12px;
  color: var(--text-muted);
  padding-top: 4px;
  border-top: 1px dashed var(--border-color);
}

.auto-post-forum-name {
  font-weight: 700;
  color: var(--border-focus);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 卡片池标题行 */
.auto-card-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 2px;
}

.auto-card-sub {
  font-size: 12px;
  color: var(--text-muted);
}

/* 卡片池：限高 + 独立滚动条 */
.auto-card-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: min(300px, 38vh);
  overflow-y: auto;
  padding-right: 6px;
}

.auto-card-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-hover);
  flex-shrink: 0;
}

.auto-card-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.auto-card-name {
  flex: 1;
  font-weight: 600;
}

.auto-card-weight-label {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
}

.auto-card-weight {
  width: 64px;
  text-align: center;
}

.auto-card-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.auto-card-empty {
  font-size: 13px;
  color: var(--text-muted);
  border: 1px dashed var(--border-color);
  border-radius: 8px;
  padding: 14px;
  text-align: center;
  flex-shrink: 0;
}

/* 发帖数量行 */
.auto-post-target-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.auto-post-target-input {
  width: 90px;
  text-align: center;
}

.auto-post-hint {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  background: var(--bg-hover);
  border: 1px solid var(--border-color);
  padding: 10px 14px;
  border-radius: 10px;
  flex-shrink: 0;
}

/* 细滚动条（贴合整体风格） */
.auto-card-list::-webkit-scrollbar,
.auto-post-body::-webkit-scrollbar {
  width: 8px;
}

.auto-card-list::-webkit-scrollbar-thumb,
.auto-post-body::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 4px;
}

.auto-card-list::-webkit-scrollbar-thumb:hover,
.auto-post-body::-webkit-scrollbar-thumb:hover {
  background: var(--border-focus);
}

.auto-card-list::-webkit-scrollbar-track,
.auto-post-body::-webkit-scrollbar-track {
  background: transparent;
}
</style>

<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
import {
  saveSettings,
  savePresets,
  saveForums,
  addThreadToForum,
  addRepliesToThread,
  saveIdentities,
  getForums,
} from './utils/db';
import { generateForumThread, generateAIReplies, generateContinuationThread, generateAutoPostCards, generateNpcMatrix, generateNpcGuide } from './services/llm';
import { stats } from './utils/useStats';
import { DEFAULT_AUTO_POST_CARDS, normalizeCards, ensureAutoPostCards, pickAutoPostCard } from './utils/autoPostCards';
import { ensurePool, rollActors, recordAppearance, growPool, syncFollowedFlags } from './utils/npcPool';
import { getNpcGenPreset, saveNpcGenPreset, getNpcSystemPrompt, saveNpcSystemPrompt, getNpcGuideSystemPrompt, saveNpcGuideSystemPrompt } from './utils/db';

import UsagePanel from './components/UsagePanel.vue';
import DsStatistic from './components/DsStatistic.vue';
import ContactsList from './components/ContactsList.vue'
import NpcDetail from './components/NpcDetail.vue'
import ThreadList from './components/ThreadList.vue'
import ThreadDetail from './components/ThreadDetail.vue'
import NpcPoolModal from './components/NpcPoolModal.vue'

import * as contentLight from './utils/content.js';
import * as contentMax from './utils/contentMax.js';
import { fetchDeepSeekModels } from "./services/models.js";

import { useForumStore } from './composables/useForumStore';

// =========================================================
// 🧰 从全局 Store 解构共享状态（单例，所有组件读写同一份）
// ---------------------------------------------------------
// 状态与数据操作（Follow/删帖/改分区/建删论坛/启动恢复）都已
// 搬进 src/composables/useForumStore.js；本文件只负责"编排"：
// 生成引擎 + 弹窗 + 设置/预设/身份管理。
// =========================================================
const {
  // 弹窗显隐
  showStats, showSettings, showReplyBox, showContinueBox, showAutoPostModal, showNpcPoolModal, showApiKey,
  // 数据
  forums, presets, identities, formSettings, apiModelStore,
  // 游标
  currentForumId, currentSection, currentThread, selectedPresetId, selectedIdentityId, editingPresetId,
  showIdentityDesc, isBaseAreaCollapsed,
  // 引擎池
  topicInput, replyTarget, replyText, continueText,
  isGenerating, isOptimizing, isReplying, isAutoPosting, autoPostTarget, currentAutoPostCount,
  // 社交
  currentMainView, selectedNpc, followedNPCs,
  // 派生
  currentForum, currentIdentity, currentEditingPreset, isApiBusy,
  availableSections, visibleSections, hasMoreSections, filteredThreads,
  // store 数据操作
  toggleFollowNPC, handleJumpToThread, handleNpcDeleted,
  moveSection, deleteThreadById, editSection, handleNewForum, deleteForumById,
  // 启动生命周期
  bootLocalDatabase, recoverCursorPosition,
} = useForumStore();

// =========================================================
// 🌐 核心网络请求调配中心 (API Controllers)
// =========================================================

// [1] 标准化环境构造器 (脱水公共校验与材料打包)
const prepareGenerativeEnv = () => {
  if (!currentForumId.value) {
    alert('请先选择一个首发论坛存档！');
    return null;
  }
  const targetForum = forums.value.find(f => f.id === currentForumId.value);

  const preset = presets.value.find(p => p.id === selectedPresetId.value);
  if (!preset) {
    alert('请配置或挂载一套可用的AI思维预设档案！');
    return null;
  }

  const contentEngine = formSettings.value.useContentMax ? contentMax : contentLight;
  // 附带上下文数量合法区间钳制：最小 3 篇，最大 20 篇（防手滑/防旧存档脏数据）
  const rawContext = parseInt(formSettings.value.contextThreadCount, 10);
  const maxContext = Math.min(20, Math.max(3, Number.isFinite(rawContext) ? rawContext : 10));

  return { targetForum, preset, contentEngine, maxContext };
};

// [2] 统一异常捕获与重置中心
const handleGenerationError = (err, moduleName = '生成系统') => {
  console.error(`💥 [${moduleName} 挂彩了]:`, err);
  alert(`${moduleName} 发生异常断联喵：\n${err.message}`);
};

// [3] 生成落地后的后处理尾翼推手
const finishAndFocusThread = (newSection, targetThreadObj) => {
  // 保存至大本营
  saveForums(forums.value);

  if (newSection) currentSection.value = newSection;
  if (targetThreadObj) currentThread.value = targetThreadObj;

  // UI底盘滚轮下探延迟聚焦
  setTimeout(() => {
    const detailArea = document.querySelector('.thread-detail-area');
    if (detailArea) detailArea.scrollTop = detailArea.scrollHeight;
  }, 100);
};


// -------------------------------------------------------------
// 🟢 ZERO核心：抓取API及其模型
// -------------------------------------------------------------
const fetchModels = async () => {
  apiModelStore.loading = true;
  try {
    const models =
      await fetchDeepSeekModels(
        formSettings.value
      );
    apiModelStore.list =
      models;
  } catch (error) {
    apiModelStore.error =
      error.message;
  } finally {
    apiModelStore.loading =
      false;
  }
};

// -------------------------------------------------------------
// 🟢 A核心：召唤 AI 生成整个帖子
// -------------------------------------------------------------
const generateThread = async () => {
  const env = prepareGenerativeEnv();
  if (!env) return;

  isGenerating.value = true;
  const isAutoMode = topicInput.value.trim() === '';
  let pickedCard = null;
  let actorList = null;

  try {
    let historyString = "";

    // 自动模式：抽分区卡 + 掷骰子钦点演员表
    if (isAutoMode) {
      pickedCard = pickAutoPostCard(env.targetForum);
      historyString = env.contentEngine.buildNewThreadHistoryCtx(env.targetForum.threads, env.maxContext);
      actorList = rollActors(env.targetForum, followedNPCs.value, {
        min: formSettings.value.npcActorMin ?? 3,
        max: formSettings.value.npcActorMax ?? 12,
        followBoost: formSettings.value.npcFollowBoost ?? 3,
        coolDownPosts: formSettings.value.npcCoolDownPosts ?? 3,
      coolDownFactor: formSettings.value.npcCoolDownFactor ?? 0.2,
        coolDownFactor: formSettings.value.npcCoolDownFactor ?? 0.2,
      });
    } else if (formSettings.value.npcInjectManual !== false) {
      // 人工发帖也掷小骰子（范围可在骰子参数自定义，默认 3~5 人）；可在骰子参数关闭
      actorList = rollActors(env.targetForum, followedNPCs.value, {
        min: formSettings.value.npcManualMin ?? 3,
        max: formSettings.value.npcManualMax ?? 5,
        followBoost: formSettings.value.npcFollowBoost ?? 3,
        coolDownPosts: formSettings.value.npcCoolDownPosts ?? 3,
        coolDownFactor: formSettings.value.npcCoolDownFactor ?? 0.2,
      });
    }

    const newThreadData = await generateForumThread(
      topicInput.value,
      env.preset,
      historyString,
      currentIdentity.value,
      pickedCard,
      actorList
      // ⚠️ 不发 blockFilter：自动发帖/人工发帖一律全量发送全部 enabled 模块
      //    「📚 预设模块」勾选只服务于「🧠 读取世界知识生成分区」，与发帖无关
    );

    newThreadData.isAutoGenerated = isAutoMode;
    newThreadData.presetId = env.preset.id; // 悄悄贴上"本帖由哪个预设生成"的标签，供 NPC 档案溯源
    if (pickedCard) newThreadData.section = pickedCard.name; // 自动模式前端兜底锁定分区

    addThreadToForum(currentForumId.value, newThreadData);
    forums.value = getForums(); // 重新加载视图源数据

    // 🎲 落地记账：演员登场 + 增量入库（开关）
    const landedForum = forums.value.find(f => f.id === currentForumId.value);
    if (actorList && actorList.length > 0) {
      recordAppearance(landedForum, actorList.map(a => a.name));
    }
    if (formSettings.value.npcAutoGrow) {
      // 🌱 只计入帖主：回复层主不入池
      growPool(landedForum, [newThreadData.author]);
    }
    saveForums(forums.value);

    topicInput.value = ''; // 清干净枪膛
    finishAndFocusThread(newThreadData.section || '全部', currentForum.value.threads[0]);

  } catch (error) {
    handleGenerationError(error, '全新帖子构建');
  } finally {
    isGenerating.value = false;
  }
};

// -------------------------------------------------------------
// 🔵 B核心：剧情硬脱轨续写推演
// -------------------------------------------------------------
const submitContinue = async () => {
  if (!continueText.value.trim() || !currentThread.value) return;

  const env = prepareGenerativeEnv();
  if (!env) return;

  const systemCmd = continueText.value.trim();

  showContinueBox.value = false;
  isGenerating.value = true;

  try {
    const historyString = "";

    const miniCtxString = env.contentEngine.buildContinueMiniCtx(
      env.targetForum.threads,
      currentThread.value.author,
      currentThread.value.id,
      env.maxContext
    );

    const newThreadData = await generateContinuationThread(
      env.preset,
      historyString,
      miniCtxString,
      systemCmd,
      currentIdentity.value,
      currentThread.value.author,
      currentThread.value.authorTag
    );

    // 🔒 身份防盗保险丝：无论 AI 如何发挥，楼主昵称与简介必须原样继承，杜绝换皮失忆
    newThreadData.author = currentThread.value.author;
    newThreadData.authorTag = currentThread.value.authorTag;

    newThreadData.presetId = env.preset.id; // 续写帖同样贴上生成预设标签

    addThreadToForum(currentForumId.value, newThreadData);
    forums.value = getForums();

    continueText.value = '';
    finishAndFocusThread(newThreadData.section || '全部', currentForum.value.threads[0]);

    setTimeout(() => alert('喵！连续剧完美续播成功！'), 300);

  } catch (error) {
    handleGenerationError(error, '时空因果续写');
  } finally {
    isGenerating.value = false;
  }
};

// -------------------------------------------------------------
// 🟣 C核心：突发跟帖互动投喂
// -------------------------------------------------------------
const submitReply = async () => {
  if (!replyText.value.trim() || !currentThread.value) return;

  const env = prepareGenerativeEnv();
  if (!env) return;

  // 先组装好我们本体（用户）这层刚刚打出去的互动
  const myReply = {
    author: currentIdentity.value.name || '神秘网友',
    content: replyText.value.trim(),
    quote: replyTarget.value ? {
      floor: replyTarget.value.floor,
      author: replyTarget.value.author,
      content: replyTarget.value.content.substring(0, 30) + '...'
    } : null,
  };

  const forumIdToUpdate = currentForumId.value;
  const threadIdToUpdate = currentThread.value.id;

  // 立刻存入我们的靶向留言
  addRepliesToThread(forumIdToUpdate, threadIdToUpdate, [myReply]);
  forums.value = getForums();

  const targetForumObj = forums.value.find(f => f.id === forumIdToUpdate);
  const updatedThread = targetForumObj.threads.find(t => t.id === threadIdToUpdate);

  // 回弹并清理射击舱
  showReplyBox.value = false;
  replyText.value = '';
  isReplying.value = true;

  // 捕获方才留下的最新脚印准备转述给 AI
  const savedMyReply = updatedThread.replies[updatedThread.replies.length - 1];
  const currentTarget = replyTarget.value;

  try {
    const historyString = "";

    const miniCtxString = env.contentEngine.buildReplyMiniCtx(updatedThread);

    // 🎲 AI 跟帖也掷骰子钦点演员（池空时自动跳过）
    const replyActors = rollActors(targetForumObj, followedNPCs.value, {
      min: 3, max: 8,
      followBoost: formSettings.value.npcFollowBoost ?? 3,
      coolDownPosts: formSettings.value.npcCoolDownPosts ?? 3,
      coolDownFactor: formSettings.value.npcCoolDownFactor ?? 0.2,
        coolDownFactor: formSettings.value.npcCoolDownFactor ?? 0.2,
    });

    const aiNewReplies = await generateAIReplies(
      env.preset,
      historyString,
      miniCtxString,
      updatedThread,
      savedMyReply,
      currentTarget,
      currentIdentity.value,
      replyActors
      // 跟帖属于人工交互链路：全量发送全部预设模块，不受自动发帖勾选影响
    );

    if (Array.isArray(aiNewReplies) && aiNewReplies.length > 0) {
      // 悄悄给 AI 回复贴上生成预设的标签，供 NPC 档案溯源
      aiNewReplies.forEach(r => { r.presetId = env.preset.id; });
      addRepliesToThread(forumIdToUpdate, threadIdToUpdate, aiNewReplies);
      forums.value = getForums();
      const finalForumObj = forums.value.find(f => f.id === forumIdToUpdate);

      // 🎲 落地记账：跟帖演员登场 + 增量入库（开关）
      if (replyActors && replyActors.length > 0) {
        recordAppearance(finalForumObj, replyActors.map(a => a.name));
      }
      // 🌱 跟帖层主不入池（仅帖主计入，见发帖链路）
      saveForums(forums.value);

      finishAndFocusThread(null, finalForumObj.threads.find(t => t.id === threadIdToUpdate));
    }
  } catch (error) {
    handleGenerationError(error, '火线对喷模拟网');
  } finally {
    isReplying.value = false;
  }
};

// =========================================================
// 🧩 边缘控制台与挂机子系统 (Helpers & Auto-Pilot)
// =========================================================

// ======================== [交互小工具] ========================

const saveAppConfig = () => {
  if (formSettings.value.apiKey) formSettings.value.apiKey = formSettings.value.apiKey.trim();
  if (formSettings.value.baseURL) formSettings.value.baseURL = formSettings.value.baseURL.trim();

  saveSettings(formSettings.value);
  savePresets(presets.value);

  showSettings.value = false;
  alert('配置和预设档案都牢牢锁死了喵！');
};

const openReplyBox = (target) => {
  replyTarget.value = target;
  replyText.value = '';
  showReplyBox.value = true;
};

const openContinueBox = () => {
  continueText.value = '';
  showContinueBox.value = true;
};

// ======================== [自动化挂机舱] ========================

// 🧬 NPC 矩阵弹窗：打开前确保存档与池子就绪，并按 followedNPCs 同步重点标签（老数据补标）
const openNpcPoolModal = () => {
  if (!currentForum.value) return alert('大本营空着呢，先选个论坛存档！');
  ensurePool(currentForum.value);
  syncFollowedFlags(currentForum.value);
  saveForums(forums.value);
  showNpcPoolModal.value = true;
};

// 全局 NPC 生成预设（跨存档复用，弹窗内可编辑）
const npcGenPreset = ref(getNpcGenPreset());
const handleSaveNpcPreset = (text) => {
  npcGenPreset.value = text;
  saveNpcGenPreset(text);
};

// 🧬 读取预设世界知识，生成 NPC 生成矩阵，覆盖当前存档 NPC 池
const handleGenerateNpcMatrix = async ({ count, system, blocks }) => {
  if (!currentForum.value) return alert('大本营空着呢，先选个论坛存档！');
  if (!formSettings.value.apiKey) { alert('请先填写 API Key 再生成 NPC！'); return; }
  if (isOptimizing.value) { alert('已有任务在跑，稍等喵！'); return; }

  const preset = presets.value.find(p => p.id === selectedPresetId.value);
  if (!preset) return alert('缺少可驱动的AI预设档案！');

  isOptimizing.value = true;
  try {
    const result = await generateNpcMatrix(preset, npcGenPreset.value, count, system, blocks);
    const chars = result && result.characters;
    if (!Array.isArray(chars) || chars.length === 0) throw new Error('AI 返回的 NPC 矩阵为空，请重试');
    const preview = chars.slice(0, 5).map(c => '· ' + (c.name || '未命名')).join('\n')
      + (chars.length > 5 ? `\n… 等共 ${chars.length} 位` : '');
    // 追加合并：重名跳过，保留池内现有角色（含 follow 状态/登场记录）
    const pool = ensurePool(currentForum.value);
    const existingNames = new Set(pool.characters.map(c => c.name));
    let added = 0;
    chars.forEach(c => {
      const name = String(c.name || '').trim();
      if (!name || existingNames.has(name)) return;
      existingNames.add(name);
      pool.characters.push({ name, description: String(c.description || '').trim(), lastSeenIndex: -1, appearsCount: 0 });
      added++;
    });
    pool.generatedAt = Date.now();
    if (added === 0) {
      alert('池中已存在全部同名 NPC，无新增（共 ' + chars.length + ' 位均为重复）。');
    } else {
      saveForums(forums.value);
      alert(`喵！追加 ${added} 位新 NPC 入池（重复 ${chars.length - added} 位自动跳过），池内现有 ${pool.characters.length} 位不受影响！`);
    }
  } catch (err) {
    console.error('💥 [NPC 矩阵生成失败]:', err);
    alert('NPC 矩阵生成失败：' + err.message);
  } finally {
    isOptimizing.value = false;
  }
};

// 📖 生成 NPC 指导（辅助编写生成预设，展示在弹窗内，可一键填入生成预设）
const npcGuide = ref('');
const handleGenerateNpcGuide = async ({ system, blocks }) => {
  if (!currentForum.value) return alert('大本营空着呢，先选个论坛存档！');
  if (!formSettings.value.apiKey) { alert('请先填写 API Key 再生成指导！'); return; }
  if (isOptimizing.value) { alert('已有任务在跑，稍等喵！'); return; }

  const preset = presets.value.find(p => p.id === selectedPresetId.value);
  if (!preset) return alert('缺少可驱动的AI预设档案！');

  isOptimizing.value = true;
  try {
    const result = await generateNpcGuide(preset, system, blocks);
    // 🎁 宽容接收：LLM 发什么 JSON 都接——guide 字段优先，
    //    否则取任意字符串字段，再否则整个对象文本化展示
    let guide = '';
    if (result && typeof result === 'object') {
      if (typeof result.guide === 'string' && result.guide.trim()) {
        guide = result.guide.trim();
      } else {
        const firstStr = Object.values(result).find(v => typeof v === 'string' && v.trim());
        guide = firstStr ? firstStr.trim() : JSON.stringify(result, null, 2);
      }
    } else if (typeof result === 'string' && result.trim()) {
      guide = result.trim();
    }
    if (!guide) throw new Error('AI 返回的指导为空，请重试');
    npcGuide.value = guide;
  } catch (err) {
    console.error('💥 [NPC 指导生成失败]:', err);
    alert('NPC 指导生成失败：' + err.message);
  } finally {
    isOptimizing.value = false;
  }
};

// ⚙️ System 指令全局状态（前端可见可改）
const npcSystemPrompt = ref(getNpcSystemPrompt());
const npcGuideSystemPrompt = ref(getNpcGuideSystemPrompt());
const handleSaveNpcSystem = (text) => { npcSystemPrompt.value = text; saveNpcSystemPrompt(text); };
const handleSaveGuideSystem = (text) => { npcGuideSystemPrompt.value = text; saveNpcGuideSystemPrompt(text); };

// 🎲 骰子参数保存（settings 落盘）
const handleSaveDice = (dice) => {
  Object.assign(formSettings.value, dice);
  saveSettings(formSettings.value);
};

// 🧬 Profile 生成后回填 NPC 池：speech_style/personality → description（激活口头禅消费）
const handleProfileUpdated = ({ name, profile }) => {
  if (!currentForum.value || !name) return;
  const pool = ensurePool(currentForum.value);
  let char = pool.characters.find(c => c.name === name);
  if (!char) {
    if (pool.characters.length >= 100) return; // 池满不入
    char = {
      id: 'npc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
      name,
      description: '',
      lastSeenIndex: -1,
      appearsCount: 0,
    };
    pool.characters.push(char);
  }
  const speech = profile && typeof profile.speech === 'object' ? profile.speech?.style : profile?.speech;
  const parts = [];
  if (profile && profile.personality) parts.push(String(profile.personality).slice(0, 60));
  if (speech) parts.push('口头禅：' + String(speech).slice(0, 40));
  if (parts.length > 0) char.description = parts.join('。').slice(0, 100);
  saveForums(forums.value);
};

// 打开自动发帖弹窗：先确保当前存档有合法卡池（缺失注入默认三卡并落盘）
const openAutoPostModal = () => {
  if (!currentForum.value) return alert('大本营空着呢，先选个论坛存档！');
  ensureAutoPostCards(currentForum.value);
  saveForums(forums.value);
  showAutoPostModal.value = true;
};

// 卡片池 computed：直接引用存档卡池数组（无副作用，编辑即时生效）
// ⚠️ 不在 getter 里做 normalize：否则每次重算都替换数组/对象，
//    导致 v-model 输入过程中卡片被重建，权重等修改丢失
const autoPostCards = computed(() => {
  if (!currentForum.value) return [];
  return currentForum.value.autoPostCards || [];
});

// 📚 自动发帖：预设模块勾选（存档绑定，发帖只读取勾选的模块）
// ⚠️ 勾选什么就发送什么：取消的模块（含 json_structure / bottom_anchor）绝不注入
const autoPostPresetBlocks = computed(() => {
  const preset = presets.value.find(p => p.id === selectedPresetId.value);
  if (!preset?.promptList) return [];
  return preset.promptList.filter(b => b.enabled && b.type !== 'placeholder');
});
const autoPostBlockIds = ref([]);
const autoPostCheckedCount = computed(() => autoPostBlockIds.value.length);
watch(autoPostPresetBlocks, (blocks) => {
  // 存档已保存的勾选优先；否则全选
  const saved = currentForum.value?.autoPostBlockIds;
  const validSaved = Array.isArray(saved) && saved.length > 0
    ? saved.filter(id => blocks.some(b => b.id === id))
    : null;
  autoPostBlockIds.value = validSaved || blocks.map(b => b.id);
}, { immediate: true });
const saveAutoPostBlocks = () => {
  if (!currentForum.value) return;
  currentForum.value.autoPostBlockIds = [...autoPostBlockIds.value];
  saveForums(forums.value);
};
// 勾选变化即时保存到存档（强制块永远保留）
watch(autoPostBlockIds, saveAutoPostBlocks);

const blockPreviewText = (b) => {
  const t = String(b.content || '').trim().replace(/\n/g, ' ');
  return t ? t.slice(0, 40) + (t.length > 40 ? '…' : '') : '（占位符）';
};

// 卡片编辑即时落盘
const saveAutoPostCards = () => {
  if (!currentForum.value) return;
  currentForum.value.autoPostCards = normalizeCards(currentForum.value.autoPostCards);
  saveForums(forums.value);
};

const addAutoPostCard = () => {
  if (!currentForum.value) return;
  currentForum.value.autoPostCards.push({
    id: 'card_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
    name: '新分区',
    desc: '',
    weight: 1,
    enabled: true,
  });
  saveAutoPostCards();
};

const removeAutoPostCard = (idx) => {
  if (!currentForum.value) return;
  if (confirm('移除这张分区卡片？')) {
    currentForum.value.autoPostCards.splice(idx, 1);
    saveAutoPostCards();
  }
};

const restoreDefaultCards = () => {
  if (!currentForum.value) return;
  if (confirm('用默认三卡覆盖当前卡池？')) {
    currentForum.value.autoPostCards = normalizeCards(DEFAULT_AUTO_POST_CARDS);
    saveForums(forums.value);
  }
};

// 🧠 读取当前预设世界知识，由 LLM 生成 3~4 张分区卡片，覆盖当前存档卡池
const generateCardsFromPreset = async () => {
  if (!currentForum.value) return alert('大本营空着呢，先选个论坛存档！');
  if (!formSettings.value.apiKey) { alert('请先填写 API Key 再生成分区！'); return; }
  if (isOptimizing.value) { alert('已有任务在跑，稍等喵！'); return; }

  const preset = presets.value.find(p => p.id === selectedPresetId.value);
  if (!preset) return alert('缺少可驱动的AI预设档案！');

  isOptimizing.value = true;
  try {
    // 📚 只读取勾选的模块（勾选区归属本功能）
    const result = await generateAutoPostCards(preset, autoPostBlockIds.value);
    const cards = result && result.cards;
    if (!Array.isArray(cards) || cards.length === 0) throw new Error('AI 返回的分区卡片为空，请重试');
    const cardNames = cards.map(c => '· ' + (c.name || '未命名')).join('\n');
    if (!confirm(`AI 基于预设「${preset.name}」勾选的世界知识生成了 ${cards.length} 张分区卡：\n${cardNames}\n\n覆盖当前卡池？`)) return;
    currentForum.value.autoPostCards = normalizeCards(
      cards.map(c => ({ ...c, weight: 1, enabled: true }))
    );
    saveForums(forums.value);
    alert('喵！分区卡片已写入当前存档，自动发帖将按权重随机抽取！');
  } catch (err) {
    console.error('💥 [分区卡片生成失败]:', err);
    alert('分区卡片生成失败：' + err.message);
  } finally {
    isOptimizing.value = false;
  }
};

const startAutoPostSequence = async () => {
  if (!currentForumId.value) return alert('大本营空着呢，先选个论坛存档！');
  if (!selectedPresetId.value) return alert('缺少可驱动的AI预设档案！');

  isAutoPosting.value = true;
  currentAutoPostCount.value = 0;
  showAutoPostModal.value = false;

  for (let i = 0; i < autoPostTarget.value; i++) {
    if (!isAutoPosting.value) {
      console.log('玩家强行斩断了灌水齿轮的皮带。');
      break;
    }

    // 把话题框抽空，强制触发预设池接管
    topicInput.value = '';
    try {
      await generateThread();
      currentAutoPostCount.value++;
      await new Promise(resolve => setTimeout(resolve, 1500)); // 强行降温防封
    } catch (err) {
      console.error("AI 引擎过载崩溃，水管炸裂：", err);
      isAutoPosting.value = false;
      break;
    }
  }

  isAutoPosting.value = false;
  alert(`🤖 自动灌水任务终结！本次成功放养 ${currentAutoPostCount.value} 个带有生态标签的野生新帖！`);
};

// ======================== [隐藏的数据锅炉] ========================

// =========================================================
// 🧰 身份皮套与预设模板配置台 (Config Editors)
// =========================================================

// ======================== [身份扮演槽] ========================
const saveIdentityConfig = () => {
  saveIdentities(identities.value);
};

const addNewIdentity = () => {
  const newId = {
    id: 'id_' + Date.now(),
    name: '新晋网友',
    desc: '还没想好人设的透明人。'
  };
  identities.value.push(newId);
  selectedIdentityId.value = newId.id;
  saveIdentities(identities.value);
};

const deleteCurrentIdentity = () => {
  if (identities.value.length <= 1) return alert('最少要留一具身份皮套供夺舍！');
  if (confirm('要把这个设定抹除掉吗喵？')) {
    identities.value = identities.value.filter(i => i.id !== selectedIdentityId.value);
    selectedIdentityId.value = identities.value[0].id;
    saveIdentities(identities.value);
  }
};

// ======================== [预设模组操作] ========================
const addNewPreset = () => {
  const defaultStructure = {
    id: 'preset_' + Date.now(),
    name: '未命名新预设',
    promptList: [
      { id: 'p1', name: 'role', role: 'system', enabled: true, type: 'core', content: '我是一个超凶的AI...' }
    ]
  };
  presets.value.push(defaultStructure);
  selectedPresetId.value = defaultStructure.id;
  editingPresetId.value = defaultStructure.id;
  savePresets(presets.value);
};

const deleteCurrentPreset = () => {
  if (presets.value.length <= 1) return alert('最后一套大模型脑回路必须留着！');
  if (confirm('砸碎当前这套思维预设？')) {
    presets.value = presets.value.filter(p => p.id !== editingPresetId.value);
    selectedPresetId.value = presets.value[0].id;
    editingPresetId.value = presets.value[0].id;
    savePresets(presets.value);
  }
};

const exportPreset = () => {
  if (!currentEditingPreset.value) return;
  const jsonStr = JSON.stringify(currentEditingPreset.value, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `preset_${currentEditingPreset.value.name}_.json`;
  a.click();
  URL.revokeObjectURL(url);
};

const importPreset = () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        // 刷入新ID防止内存重叠
        parsed.id = 'preset_' + Date.now();
        parsed.name = parsed.name + ' (导入)';
        presets.value.push(parsed);
        selectedPresetId.value = parsed.id;
        editingPresetId.value = parsed.id;
        savePresets(presets.value);
        alert('预设脑回路移植成功喵！');
      } catch (err) {
        alert('档案破损，无法解析这堆精神碎片！');
      }
    };
    reader.readAsText(file);
  };
  input.click();
};

// ======================== [内部 Prompt 管线拼装] ========================
const restoreJsonFormat = () => {
  if (!currentEditingPreset.value) return;
  const rawTemplate = `你必须且只能输出合法的 JSON 对象，格式如下：
{
  "_thought": "1. 总结当前 user_trigger 要求的主题与风格。2. 对比上文历史，明确每个帖子的独立性，摈弃非相关设定内容与情节。3. 思考帖内的戏剧性冲突、楼主的人设，以及规划哪几种网友来回复。（此项必须最先输出！）",
  "title": "帖子标题",
  "author": "楼主昵称",
  "authorTag": "可选简介",
  "section": "板块名",
  "timestamp": "YYYY-MM-DD HH:mm:ss",
  "content": "楼主正文内容",
  "miniSum": "对本帖的核心剧情脉络与核心人物状态做精简摘要（200字以内），作为后期缓存折叠的关键回忆体。",
  "stats": {"likes":123,"comments":12,"shares":5},
  "replies": [
    {
      "floor": 1,
      "author": "网友昵称",
      "timestamp": "YYYY-MM-DD HH:mm:ss",
      "content": "评论内容",
      "quote": null
    },
    {
      "floor": 2,
      "author": "另一个网友",
      "timestamp": "YYYY-MM-DD HH:mm:ss",
      "content": "回复内容",
      "quote": {
        "floor": 目标楼层数字,
        "author": "目标作者名",
        "content": "目标发言的简短截取..."
      } 
    }
  ]
}`;

  currentEditingPreset.value.promptList.push({
    id: 'json_default_' + Date.now(),
    name: 'json_structure',
    role: 'system',
    enabled: true,
    type: 'core',
    content: rawTemplate
  });
};

const addPromptItem = () => {
  if (!currentEditingPreset.value) return;
  currentEditingPreset.value.promptList.push({
    id: 'custom_' + Date.now(),
    name: 'new_block',
    role: 'system',
    enabled: true,
    type: 'core',
    content: ''
  });
};

const addPlaceholder = (placeholderName) => {
  if (!currentEditingPreset.value) return;
  currentEditingPreset.value.promptList.push({
    id: 'ph_' + Date.now(),
    name: placeholderName,
    role: 'user',
    enabled: true,
    type: 'placeholder',
    content: ''
  });
};

const addBottomAnchor = () => {
  if (!currentEditingPreset.value) return;
  currentEditingPreset.value.promptList.push({
    id: 'anchor_' + Date.now(),
    name: 'bottom_anchor',
    role: 'system',
    enabled: true,
    type: 'core',
    content: '强行规定的底部纪律：...'
  });
};

const movePrompt = (index, direction) => {
  if (!currentEditingPreset.value) return;
  const list = currentEditingPreset.value.promptList;
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= list.length) return;
  const temp = list[index];
  list[index] = list[newIndex];
  list[newIndex] = temp;
};

const removePrompt = (index) => {
  if (!currentEditingPreset.value) return;
  if (confirm('撕掉这条提示块记忆？')) {
    currentEditingPreset.value.promptList.splice(index, 1);
  }
};

// =========================================================
// 🚀 发动机点火挂载
// =========================================================
const handleBeforeUnload = (e) => {
  if (isApiBusy.value) {
    e.preventDefault();
    e.returnValue = 'AI正在生成内容中，刷新页面将导致网络请求丢失！';
  }
};

onMounted(async () => {
  window.addEventListener('beforeunload', handleBeforeUnload);

  // 执行规范化启动流水线（论坛数据从真文件异步加载）
  await bootLocalDatabase();
  recoverCursorPosition();
});

onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload);
});
</script>
