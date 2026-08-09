/**
 * src/utils/content.js
 * (Light 模式专属：极致轻量，严格奉行 A/B/C 三相物理隔离法则)
 *
 * 注：自动发帖不再做频率统计/冷却管控/板块铁律注入（已随重构移除），
 * 帖子方向完全由存档卡片池的加权随机决定。
 */

// ==========================================
// Part A: 自动发帖环境广播（纯发散指令，零状态）
// ==========================================
export function buildNewThreadHistoryCtx() {
    return `<forum_env>\n【世界环境广播】：\n请务必保持话题的极致发散性与绝对新鲜感！摒弃网络烂梗烂大街的元素，像 Reddit 首页一样给我带来意想不到的多元化帖子内容！\n</forum_env>\n`;
}

// ==========================================
// Part B: 续写专属 - 剧情因果记忆走廊
// 规格: 最终 content = maxContext*2 篇帖子
//   1 篇【强调的引用贴】当期续写帖原文+全部回复(全息展开)
//   + (maxContext-1) 篇该作者往期帖原文+回复
//   + maxContext 篇全论坛 miniSum 一般历史脉络
// ==========================================
export function buildContinueMiniCtx(forumThreads, targetAuthor, targetThreadId, maxContext) {
    // 合法区间钳制：最小 3 篇，最大 20 篇（与前端设置/App.vue 双重保险）
    const n = Math.min(20, Math.max(3, parseInt(maxContext, 10) || 10));

    let miniCtx = "<author_timeline>\n【该用户最近的人物弧光与发帖史精华】：\n";

    // 0. 楼主身份锁定锚点：先声明楼主昵称与简介，防止续写时 AI 擅自更换网名/人设标签
    const targetThread = forumThreads.find(t => t.id === targetThreadId);
    if (targetThread) {
        miniCtx += `【楼主身份（铁律锁定，续写帖必须原样继承，严禁改名）】昵称:${targetThread.author} | 简介:${targetThread.authorTag || '无'}\n`;
    }

    // 1. 【强调的引用贴】: 当期续写帖无死角全息展开（原文+全部回复）
    if (targetThread) {
        miniCtx += `\n>>> [当前续写节点核心帖 (强调的引用贴·全息展开)] <<<\n`;
        miniCtx += `- 帖名:${targetThread.title} \n【完整正文】:${targetThread.content}\n`;

        if (targetThread.replies && targetThread.replies.length > 0) {
            miniCtx += `【围观网友的跟帖互动】：\n`;
            targetThread.replies.forEach(r => {
                const quoteStr = r.quote ? ` (引用了 ${r.quote.floor ? r.quote.floor + '楼' : '楼主'})` : '';
                miniCtx += `  #${r.floor}楼 [${r.author}]${quoteStr}: ${r.content}\n`;
            });
        }
        miniCtx += `>>> [节点回顾结束，准备续写推演] <<<\n`;
    }

    // 2. (maxContext-1) 篇该作者往期帖: 物理隔离当期贴后取最新，翻转为时间顺位，原文+回复
    const fullCount = Math.max(0, n - 1);
    const otherThreads = forumThreads
        .filter(t => t.author === targetAuthor && t.id !== targetThreadId)
        .slice(0, fullCount)
        .reverse();

    if (otherThreads.length > 0) {
        miniCtx += `\n【该作者近期往期帖（原文+回复）】：\n`;
        otherThreads.forEach(t => {
            const tagStr = `[${t.section}]`;
            miniCtx += `- 帖名:${t.title} ${tagStr}\n【正文】:${t.content}\n`;
            if (t.replies && t.replies.length > 0) {
                miniCtx += `【回复】：\n`;
                t.replies.forEach(r => {
                    const quoteStr = r.quote ? ` (引用了 ${r.quote.floor ? r.quote.floor + '楼' : '楼主'})` : '';
                    miniCtx += `  #${r.floor}楼 [${r.author}]${quoteStr}: ${r.content}\n`;
                });
            }
            miniCtx += `\n`;
        });
    } else {
        miniCtx += "\n该用户暂无其他往期记录。\n";
    }

    // 3. maxContext 篇全论坛一般历史脉络: miniSum 摘要（排除上面已全量发送的帖，避免重复烧 token）
    const sentFullIds = new Set([targetThreadId, ...otherThreads.map(t => t.id)]);
    const historyMini = forumThreads.filter(t => !sentFullIds.has(t.id)).slice(0, n);

    if (historyMini.length > 0) {
        miniCtx += `\n【全论坛一般历史脉络（miniSum 摘要）】：\n`;
        historyMini.forEach(t => {
            const tagStr = `[${t.section}]`;
            // 如果存在提取提纯过的 miniSum 则直接用它，否则用有限正文托底
            const abstract = t.miniSum || (t.content.length > 80 ? t.content.substring(0, 80) + '...' : t.content);
            miniCtx += `- 帖名:${t.title} ${tagStr} | 摘要:${abstract}\n`;
        });
    }

    miniCtx += "\n=========================\n</author_timeline>\n";
    return miniCtx;
}

// ==========================================
// Part C: 回帖专属 - 聚焦当前楼层的吃瓜风暴圈
// ==========================================
export function buildReplyMiniCtx(targetThread) {
    // 【切除说明】: 去除用 substring(150) 粗暴截断正文的行为。如果楼主自己给了提纯的 miniSum，用之；若无，大方送上全量正文让模型怼得有理有据。

    const abstract = targetThread.miniSum ? `【精炼摘要】:${targetThread.miniSum}` : `【正文原话】:${targetThread.content}`;
    const tagStr = `[${targetThread.section}]`;

    let miniCtx = `<current_thread_focus>\n【当前本帖的争议与论点风口】\n`;
    miniCtx += `标题:${targetThread.title} ${tagStr}\n楼主:${targetThread.author}\n${abstract}\n\n [网友交锋楼层实录]：\n`;

    if (targetThread.replies && targetThread.replies.length > 0) {
        targetThread.replies.forEach(r => {
             const quoteStr = r.quote ? ` (引用 ${r.quote.floor ? r.quote.floor + '楼' : '楼主'})` : '';
            miniCtx += `#${r.floor}楼 [${r.author}]${quoteStr}: ${r.content}\n`;
        });
    } else {
        miniCtx += "当前帖子里静悄悄的，暂无吃瓜群众冒泡。\n";
    }

    miniCtx += `[实录展示完毕]\n`;
    miniCtx += "</current_thread_focus>\n";

    return miniCtx;
}
