// src/services/models.js


/**
 * 拉取 DeepSeek 模型列表
 *
 * @param {Object} settings
 * {
 *   apiKey:"",
 *   baseURL:"",
 *   model:""
 * }
 */
export async function fetchDeepSeekModels(settings) {
    
    if (!settings.apiKey) {
        throw new Error(
            "请先填写 API Key"
        );
    }

    const response = await fetch(
        `${settings.baseURL}/models`,
        {
            method: "GET",
            headers: {
                "Authorization":
                    `Bearer ${settings.apiKey}`,
                "Content-Type":
                    "application/json"
            }
        }
    );

    if (!response.ok) {
        const error =
            await response.text();
        throw new Error(
            `模型获取失败: ${error}`
        );
    }

    const result =
        await response.json();
    return result.data.map(
        item => ({
            id: item.id,
            name: item.id
        })
    );
}
