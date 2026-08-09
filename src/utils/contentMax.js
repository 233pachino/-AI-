/**
 * src/utils/contentMax.js
 * 负责大型上下文
 *
 * 注：自动发帖不再做频率统计/冷却管控/板块铁律注入（已随重构移除），
 * 本引擎保留核心价值：完整历史时间线（折叠/摘要），帮助大模型延续世界观。
 */

// A/B/C 共用的主线大前缀（命中全局缓存的基石）
export function buildNewThreadHistoryCtx(forumThreads, maxContext) {
    if (!forumThreads || forumThreads.length === 0) {
        return "";
    }

    const timeOrdered = [...forumThreads].reverse();
    const total = timeOrdered.length;
    let historyContext = "<past_history>\n【本论坛已发生的历史时间线参考】：\n";

    if (total < maxContext) {
        timeOrdered.forEach(t => {
            historyContext += `[板块:${t.section}] ${t.title} (作者:${t.author})\n完整正文: ${t.content}\n\n`;
        });
    } else {
        timeOrdered.forEach(t => {
            const abstract = t.miniSum || (t.content.length > 60 ? t.content.substring(0, 60) + '...' : t.content);
            historyContext += `[板块:${t.section}] ${t.title}(作者:${t.author}) - 摘要: ${abstract}\n`;
        });
    }

    historyContext += "</past_history>";
    return historyContext;
}

// B: 续写专属 - 规格: 最终 content = maxContext*2 篇帖子
//   1 篇【强调的引用贴】当期续写帖原文+全部回复(全息展开)
//   + (maxContext-1) 篇该作者往期帖原文+回复
//   + maxContext 篇全论坛 miniSum 一般历史脉络
//   (不再依赖 A 引擎的折叠阈值判断，当期帖永远全息展开)
export function buildContinueMiniCtx(forumThreads, targetAuthor, targetThreadId, maxContext) {
    // 合法区间钳制：最小 3 篇，最大 20 篇（与前端设置/App.vue 双重保险）
    const n = Math.min(20, Math.max(3, parseInt(maxContext, 10) || 10));

    let miniCtx = "<author_timeline>\n【该用户最近的人物弧光与发帖史精华】：\n";

    // 0. 楼主身份锁定锚点：先声明楼主昵称与简介，防止续写时 AI 擅自更换网名/人设标签
    const targetThread = forumThreads.find(t => t.id === targetThreadId);
    if (targetThread) {
        miniCtx += `【楼主身份（铁律锁定，续写帖必须原样继承，严禁改名）】昵称:${targetThread.author} | 简介:${targetThread.authorTag || '无'}\n`;
    }

    // 1. 【强调的引用贴】: 当期续写帖全息展开（原文+全部回复）
    if (targetThread) {
        miniCtx += `\n>>> [当前续写节点核心帖 (强调的引用贴·全息展开)] <<<\n`;
        miniCtx += `- 帖名:${targetThread.title} \n【完整正文】:${targetThread.content}\n`;

        if (targetThread.replies && targetThread.replies.length > 0) {
            miniCtx += `【当期网友互动跟帖】：\n`;
            targetThread.replies.forEach(r => {
                const quoteStr = r.quote ? ` (引用了 ${r.quote.floor ? r.quote.floor + '楼' : '楼主'})` : '';
                miniCtx += `  #${r.floor}楼 [${r.author}]${quoteStr}: ${r.content}\n`;
            });
        }
        miniCtx += `>>> [节点回顾结束] <<<\n`;
    }

    // 2. (maxContext-1) 篇该作者往期帖: 原文+回复, 翻转为时间顺位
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
// C: 回复专属 - 提取当前目标帖的精华与历史楼层
export function buildReplyMiniCtx(targetThread) {
    const abstract = targetThread.content.length > 150 ? targetThread.content.substring(0, 150) + '...' : targetThread.content;
    let miniCtx = `<current_thread_focus>\n【当前正在围观的帖子现场】\n标题:${targetThread.title}\n楼主:${targetThread.author}\n正文摘要:${abstract}\n\n [回复楼层开始] ：\n`;

    if (targetThread.replies && targetThread.replies.length > 0) {
        targetThread.replies.forEach(r => {
            miniCtx += `#${r.floor} 楼 [${r.author}]: ${r.content}\n`;
        });
    } else {
        miniCtx += "当前暂无其他回复。\n";
    }
    miniCtx += `[回复楼层结束]\n\n`;
    miniCtx += "</current_thread_focus>\n";
    return miniCtx;
}
