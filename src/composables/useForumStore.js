// src/composables/useForumStore.js
// =========================================================
// 🧰 全局共享状态收纳箱（单例 Store）
// ---------------------------------------------------------
// 把原来堆在 App.vue 里的"跨组件共享状态 + 数据操作"抽到这里：
//  - 状态：uiState / dbStore / apiModelStore / cursor / engine / socialState
//  - 派生：currentForum / currentIdentity / filteredThreads 等 computed
//  - 操作：Follow / 删帖 / 改分区 / 建删论坛 / 光标持久化 / 启动恢复
//
// 模块级单例：不管多少个组件 import，读写的都是同一份 reactive 对象，
// 顺带根治了 Q&A 里记的"双副本覆盖"隐患（大家不再各自 copy localStorage）。
//
// 注意：生成引擎（发帖/回复/续写）不在这里，它们留在 App.vue 做编排。
// =========================================================
import { reactive, computed, toRefs, toRef, watch } from 'vue';
import {
  getSettings,
  saveSettings,
  getForums,
  saveForums,
  createForum,
  deleteForum,
  getPresets,
  savePresets,
  getIdentities,
  saveIdentities,
  loadForumsFromDisk,
} from '../utils/db';

// ---------------------------------------------------------
// [1] UI 弹窗与视图面板显隐锁
// ---------------------------------------------------------
const uiState = reactive({
  showStats: false,
  showSettings: false,
  showReplyBox: false,
  showContinueBox: false,
  showAutoPostModal: false,
  showNpcPoolModal: false,
  showApiKey: false, // 设置面板里的密码查看眼
});

// ---------------------------------------------------------
// [2] 本地核心数据缓存库 (Data Store)
// ---------------------------------------------------------
const dbStore = reactive({
  forums: [],
  presets: [],
  identities: [],
  settings: { apiKey: '', baseURL: '', model: '' }
});

// ---------------------------------------------------------
// [2.5] API 拉取
// ---------------------------------------------------------
const apiModelStore = reactive({
  list: [],
  loading: false,
  error: ''
});

// ---------------------------------------------------------
// [3] 用户操作游标与指针 (Pointers)
// ---------------------------------------------------------
const cursor = reactive({
  currentForumId: null,
  currentSection: '全部',
  currentThread: null,
  selectedPresetId: null,
  selectedIdentityId: null,
  editingPresetId: null,
  sectionIndex: 0,
  showIdentityDesc: false,
  isBaseAreaCollapsed: false,
});

// ---------------------------------------------------------
// [4] 引擎运行池与临时表单 (Engine & Inputs)
// ---------------------------------------------------------
const engine = reactive({
  topicInput: '',
  replyTarget: null,
  replyText: '',
  continueText: '',

  // 各节点运行状态灯
  isGenerating: false,
  isOptimizing: false,
  isReplying: false,

  // 自动化灌水机专区
  isAutoPosting: false,
  autoPostTarget: 5,
  currentAutoPostCount: 0
});

// ---------------------------------------------------------
// [5] 社交与关系网 (Social & Contacts)
// ---------------------------------------------------------
const socialState = reactive({
  currentMainView: 'forum',
  selectedNpc: null,
});

// =========================================================
// ✨ 复合派生属性 (Computed)
// =========================================================

// 计算当前选中的论坛实体
const currentForum = computed(() => dbStore.forums.find(f => f.id === cursor.currentForumId));

// 跟随当前的论坛时空自动变幻抓取的 NPC 名单
const followedNPCs = computed(() => {
  if (!currentForum.value) return [];
  // 兼容老数据结构，若是以前创建的存档无此数组则给它塞一个空数组托底
  if (!currentForum.value.followedNPCs) currentForum.value.followedNPCs = [];
  return currentForum.value.followedNPCs;
});

// 从身份池中锁定套皮脸
const currentIdentity = computed(() => {
  return dbStore.identities.find(i => i.id === cursor.selectedIdentityId) || dbStore.identities[0];
});

// 计算出当前正在编辑的具体预设对象
const currentEditingPreset = computed(() => {
  return dbStore.presets.find(p => p.id === cursor.editingPresetId);
});

// 生成火力全开时的红灯判断
const isApiBusy = computed(() => engine.isGenerating || engine.isReplying || engine.isOptimizing);

// 计算当前论坛包含的所有板块 (自动去重)
const availableSections = computed(() => {
  if (!currentForum.value) return [];
  const sections = currentForum.value.threads.map(t => t.section).filter(Boolean);
  return [...new Set(sections)];
});

// 论坛分区转动（轮盘只显示当前分区前后各一个）
const visibleSections = computed(() => {
  const list = availableSections.value;
  if (list.length === 0) {
    return [];
  }
  // 1-3个分区，全部显示
  if (list.length <= 3) {
    return list;
  }

  const index = list.indexOf(cursor.currentSection);

  // ⚠️ '全部' 是虚拟筛选态，不在真实分区列表里，indexOf 会得到 -1
  // 此时 list[-1] === undefined，会把轮盘中间一格渲染成空白按钮
  // 修正：'全部' 态不旋转，稳定展示第一页三个分区（均不高亮）
  if (index === -1) {
    return list.slice(0, 3);
  }

  return [
    list[(index - 1 + list.length) % list.length],
    list[index],
    list[(index + 1) % list.length]
  ];
});

// 是否显示分区轮盘左右箭头：
// 只要出现第一个分区就启用「全部 ◀ [分区] ▶」布局，无需攒满 3 个分区
const hasMoreSections = computed(() => availableSections.value.length > 0);

// 依据选中板块过滤出的帖子列表
const filteredThreads = computed(() => {
  if (!currentForum.value) return [];
  if (cursor.currentSection === '全部') return currentForum.value.threads;
  return currentForum.value.threads.filter(t => t.section === cursor.currentSection);
});

// =========================================================
// 🤝 社交与数据操作
// =========================================================

// 判断是否已追踪
const isFollowed = (authorName) => {
  return followedNPCs.value.includes(authorName);
};

// 切换追踪状态，并彻底锁进本存档数据库！
const toggleFollowNPC = (authorName) => {
  if (!authorName || !cursor.currentForumId) return;

  // ⚠️ 先重拉仓库最新副本再改：防止其他组件（如 NpcDetail 直写 localStorage 的 npcProfiles）
  // 被本组件内存里的旧副本整份覆盖而丢失
  dbStore.forums = getForums();
  const targetForum = dbStore.forums.find(f => f.id === cursor.currentForumId);
  if (!targetForum) return;

  if (!targetForum.followedNPCs) {
    targetForum.followedNPCs = [];
  }

  const index = targetForum.followedNPCs.indexOf(authorName);
  const isFollowing = index === -1; // 即将变为关注

  if (isFollowing) {
    targetForum.followedNPCs.push(authorName);
    // 🧬 关注即入池 + ⭐ 直接打重点标签（池内读 c.followed，零匹配）
    if (!targetForum.npcPool || typeof targetForum.npcPool !== 'object') {
      targetForum.npcPool = { generatedAt: 0, characters: [] };
    }
    if (!Array.isArray(targetForum.npcPool.characters)) {
      targetForum.npcPool.characters = [];
    }
    // 🔍 查重容错：帖子作者名可能被 LLM 微调（加空格/缩写），做包含匹配避免重复条目
    const dup = targetForum.npcPool.characters.find(c =>
      c.name === authorName ||
      (authorName.length >= 2 && c.name.length >= 2 && (c.name.includes(authorName) || authorName.includes(c.name)))
    );
    if (dup) {
      dup.followed = true; // ⭐ 已有角色：直接打标
    } else {
      targetForum.npcPool.characters.push({
        id: 'npc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
        name: authorName,
        description: '',
        lastSeenIndex: -1,
        appearsCount: 0,
        followed: true, // ⭐ 新条目直接带标签
      });
    }
  } else {
    targetForum.followedNPCs.splice(index, 1);
    // ⭐ 摘标：池中对应角色（含包含匹配）取消重点
    if (targetForum.npcPool && Array.isArray(targetForum.npcPool.characters)) {
      targetForum.npcPool.characters.forEach(c => {
        if (c.name === authorName ||
          (authorName.length >= 2 && c.name.length >= 2 && (c.name.includes(authorName) || authorName.includes(c.name)))) {
          c.followed = false;
        }
      });
    }
  }

  // 依赖 db 工具一键把整个平行宇宙存档保存
  saveForums(dbStore.forums);
};

// =========================================================
// 🏪 仓库管理员：NPC 档案统一读写口（唯一正门）
// ---------------------------------------------------------
// 所有组件（NpcDetail / Message / ContactsList）读写 npcProfiles
// 必须走这里，不允许再自己 getForums/saveForums 开门进仓库：
//   1) 先重拉磁盘最新副本再改（防止内存旧副本整份覆盖新档案）；
//   2) 持久化到磁盘；
//   3) 刷新内存镜像 dbStore.forums（整体替换）→ 所有盯着仓库的
//      computed（ContactsList 档案映射、NpcDetail 数据看板…）自动重算，
//      不再需要 window 事件广播。
// =========================================================

// 修改（或新建）某 NPC 的档案：mutator 接收当前档案对象，
// 可原地修改后返回它，也可返回全新档案对象。
const mutateNpcProfile = (forumId, npcName, mutator) => {
  if (!forumId || !npcName) return null;
  dbStore.forums = getForums(); // [1] 重拉最新副本
  const f = dbStore.forums.find(x => x.id === forumId);
  if (!f) return null;
  if (!f.npcProfiles) f.npcProfiles = {};
  const p = f.npcProfiles[npcName] || { name: npcName };
  const result = mutator(p) || p;
  f.npcProfiles[npcName] = result;
  try {
    saveForums(dbStore.forums); // [2] 持久化
  } catch (err) {
    dbStore.forums = getForums(); // 保存失败（如图片过大）时回滚内存镜像
    throw err;
  }
  return result;
};

// 彻底删除 NPC：清空档案 + 摘除监视名单，一步到位
const deleteNpcProfile = (forumId, npcName) => {
  if (!forumId || !npcName) return;
  dbStore.forums = getForums();
  const f = dbStore.forums.find(x => x.id === forumId);
  if (!f) return;
  if (f.npcProfiles) delete f.npcProfiles[npcName];
  f.followedNPCs = (f.followedNPCs || []).filter(n => n !== npcName);
  saveForums(dbStore.forums);
};

// 从 NPC 档案一键跳回论坛原帖（父组件权限：切视图 + 设置当前帖）
const handleJumpToThread = (threadId) => {
  if (!cursor.currentForumId) return;
  const targetForum = dbStore.forums.find(f => f.id === cursor.currentForumId);
  if (!targetForum) return;
  const targetThread = (targetForum.threads || []).find(t => t.id === threadId);
  if (!targetThread) return;
  cursor.currentSection = targetThread.section || '全部';
  cursor.currentThread = targetThread;
  socialState.currentMainView = 'forum'; // 切回论坛视图聚焦该帖
};

// NPC 档案被彻底删除后，清空右侧选中态
const handleNpcDeleted = () => {
  socialState.selectedNpc = null;
};

// 论坛分区转动（'全部' 虚拟态不旋转，从第一个分区开始移动）
const moveSection = (direction) => {
  const list = availableSections.value;
  if (list.length === 0) return;
  let index = list.indexOf(cursor.currentSection);
  if (index === -1) index = 0;
  index = (index + direction + list.length) % list.length;
  cursor.currentSection = list[index];
};

// 删除单个帖子
const deleteThreadById = (threadId) => {
  if (!cursor.currentForumId) return;
  if (confirm(`大铁锤准备落下确认删除！`)) {
    const forum = dbStore.forums.find(f => f.id === cursor.currentForumId);
    if (forum) {
      forum.threads = forum.threads.filter(t => t.id !== threadId);
      saveForums(dbStore.forums);
      if (cursor.currentThread && cursor.currentThread.id === threadId) {
        cursor.currentThread = null;
      }
    }
  }
};

// 手动改帖子分区
const editSection = (thread) => {
  if (!thread) return;
  const newSection = prompt('AI 蠢货又分错区了？给它敲在正确的板块里吧：', thread.section);
  if (newSection && newSection.trim() !== '' && newSection !== thread.section) {
    thread.section = newSection.trim();
    saveForums(dbStore.forums);
    cursor.currentSection = '全部'; // 重置视口让它显形
  }
};

// 新建论坛
const handleNewForum = () => {
  const name = prompt('给你的新论坛起个名字吧：', '我的虚拟小镇');
  if (name) {
    const newForum = createForum(name);
    dbStore.forums = getForums();
    cursor.currentForumId = newForum.id;
  }
};

// 删除论坛
const deleteForumById = (id) => {
  if (confirm('确定删除这个论坛及所有帖子吗？')) {
    deleteForum(id);
    dbStore.forums = getForums();
    if (cursor.currentForumId === id) {
      cursor.currentForumId = dbStore.forums.length > 0 ? dbStore.forums[0].id : null;
      cursor.currentThread = null;
    }
  }
};

// =========================================================
// 🗄️ 光标持久化与启动恢复
// =========================================================

// [1] 将各路游标状态安全存回本源档案
const syncPointersToDisk = () => {
  if (cursor.currentForumId) localStorage.setItem('ds_last_forum_id', cursor.currentForumId);
  if (cursor.selectedPresetId) localStorage.setItem('ds_last_preset_id', cursor.selectedPresetId);
  if (cursor.selectedIdentityId) localStorage.setItem('ds_last_identity_id', cursor.selectedIdentityId);

  if (cursor.currentThread && cursor.currentThread.id) {
    localStorage.setItem('ds_last_thread_id', cursor.currentThread.id);
  } else {
    localStorage.removeItem('ds_last_thread_id'); // 退出阅读时清空现场
  }

  // 视图状态持久化：刷新后停留在通讯录/论坛原视图，不再跳回默认帖面
  localStorage.setItem('ds_last_main_view', socialState.currentMainView);
  if (socialState.selectedNpc) {
    localStorage.setItem('ds_last_selected_npc', socialState.selectedNpc);
  } else {
    localStorage.removeItem('ds_last_selected_npc');
  }
};

// 开启全局静默监听器：游标一旦更迭，立即印刻记录
watch(cursor, () => syncPointersToDisk(), { deep: true });
// 视图切换（论坛 ⇄ 通讯录、选中 NPC）同样静默持久化
watch(socialState, () => syncPointersToDisk(), { deep: true });

// [2] 读取地基架构：启动时从深海打捞本源数据
// 论坛数据现在从真文件 data/forums.json 异步加载（首次自动迁移老 localStorage）
const bootLocalDatabase = async () => {
  await loadForumsFromDisk();
  dbStore.forums = getForums();
  dbStore.presets = getPresets();
  dbStore.identities = getIdentities();
  dbStore.settings = getSettings();
};

// [3] 精准的指针复位系统：把休眠前的视觉聚焦点拨正
const recoverCursorPosition = () => {
  const lastPresetId = localStorage.getItem('ds_last_preset_id');
  const lastIdentityId = localStorage.getItem('ds_last_identity_id');
  const lastForumId = localStorage.getItem('ds_last_forum_id');
  const lastThreadId = localStorage.getItem('ds_last_thread_id');

  // 恢复预设配置指引
  if (dbStore.presets.length > 0) {
    const isValid = lastPresetId && dbStore.presets.some(p => p.id === lastPresetId);
    cursor.selectedPresetId = isValid ? lastPresetId : dbStore.presets[0].id;
    cursor.editingPresetId = cursor.selectedPresetId;
  }

  // 恢复皮肤包装
  if (dbStore.identities.length > 0) {
    const isIdValid = lastIdentityId && dbStore.identities.some(i => i.id === lastIdentityId);
    cursor.selectedIdentityId = isIdValid ? lastIdentityId : dbStore.identities[0].id;
  }

  // 恢复论坛版面并精确唤醒帖子
  if (dbStore.forums.length > 0) {
    const isForumValid = lastForumId && dbStore.forums.some(f => f.id === lastForumId);
    cursor.currentForumId = isForumValid ? lastForumId : dbStore.forums[0].id;

    // 当大区正确恢复时，探寻被封存在冰层里的旧贴
    if (lastThreadId && currentForum.value) {
      const matchThread = currentForum.value.threads.find(t => t.id === lastThreadId);
      if (matchThread) {
        cursor.currentThread = matchThread;
        cursor.currentSection = matchThread.section; // 自动贴合对应的分区块
      }
    }
  }

  // 恢复视图状态：通讯录界面刷新后不再跳回默认帖子页
  const lastView = localStorage.getItem('ds_last_main_view');
  const lastSelectedNpc = localStorage.getItem('ds_last_selected_npc');
  socialState.currentMainView = lastView === 'contacts' ? 'contacts' : 'forum';
  if (lastView === 'contacts' && lastSelectedNpc) {
    // 校验该 NPC 仍在当前论坛的监视名单里，否则安全降级（保留通讯录列表、清空选中）
    const followed = (currentForum.value?.followedNPCs) || [];
    socialState.selectedNpc = followed.includes(lastSelectedNpc) ? lastSelectedNpc : null;
  } else {
    socialState.selectedNpc = null;
  }
};

// =========================================================
// 🚀 出口：解构出所有状态（refs 形式，模板自动解包）
// =========================================================
export function useForumStore() {
  return {
    // 原始 reactive 对象（供需要整体操作的场景）
    uiState, dbStore, apiModelStore, cursor, engine, socialState,

    // refs 展开（模板可直接用原名，script 里用 .value）
    ...toRefs(uiState),
    ...toRefs(dbStore),
    ...toRefs(apiModelStore),
    ...toRefs(cursor),
    ...toRefs(engine),
    ...toRefs(socialState),
    formSettings: toRef(dbStore, 'settings'),

    // computed
    currentForum, followedNPCs, currentIdentity, currentEditingPreset, isApiBusy,
    availableSections, visibleSections, hasMoreSections, filteredThreads,

    // 操作
    isFollowed, toggleFollowNPC, handleJumpToThread, handleNpcDeleted,
    moveSection, deleteThreadById, editSection, handleNewForum, deleteForumById,

    // 仓库管理员（NPC 档案统一读写口）
    mutateNpcProfile, deleteNpcProfile,

    // 启动生命周期
    bootLocalDatabase, recoverCursorPosition,
  };
}
