// Dynamic Character Management Extension
import { extension_settings, renderExtensionTemplateAsync, getContext, writeExtensionField } from '../../../extensions.js';
import { saveSettingsDebounced, name1, name2, generateQuietPrompt, getCharacters, getRequestHeaders, chat, eventSource, event_types } from '../../../../script.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';
import { SlashCommand } from '../../../slash-commands/SlashCommand.js';
import { ARGUMENT_TYPE, SlashCommandArgument, SlashCommandNamedArgument } from '../../../slash-commands/SlashCommandArgument.js';
import { SlashCommandEnumValue, enumTypes } from '../../../slash-commands/SlashCommandEnumValue.js';
import { executeSlashCommandsWithOptions } from '../../../slash-commands.js';

// 导入角色宇宙管理器
import { CharacterUniverseManager } from './character-universe-manager.js';

// Extension name
const extensionName = 'dynamic-char-management';

// 创建全局管理器实例
let universeManager = null;

// Default settings
const defaultSettings = {
    enabled: true,
    npc_creation_prompt: `$:update create a new NPC {{name}}, a {{role_type}}, who belongs to {{belongs}}{{#description}}, with additional context: {{description}}{{/description}}, output the generated NPC as following strict json format:
\`\`\`json
{
   "name": "NPC name(English name for identification)",
   "profile": "Detail Profile of the NPC in Zh-cn language (include same contents and format as other NPC, IF there is no other npc to refer, THEN create the NPC's detail persona, personal profile, story and resume, dress code, facelooks(hair style, hair color, eye shape and color), figure features(body shape, breasts shape, waist shape, ass shape, legs shape) , oral speaking style, sex skills and preferences for the npc. merge into one whole text context)",
   "avatar_prompt": "the image prompt for describing the portrait(from side, look at viewer, upper body, etc) of the NPC",
   "tag": "{{belongs}}"
}
\`\`\`
Do not output any other words.`,
    npc_regex_pattern: '\\[newnpc:name=([^;]+);\\s*belongs=([^;]+);\\s*role_type=([^;]+)(?:;\\s*description=([^\\]]+))?\\]',
    default_first_message: '*{{name}} 出现了*',
    // 现有角色头像重新生成提示语
    existing_character_avatar_prompt: `$:photo analyze the character {{name}} based on their description and generate an image prompt for their portrait:

Character Description:
{{description}}

Output only a detailed image prompt without any html tags for generating a portrait of this character, including their appearance, clothing style, pose, and artistic style. The prompt should be in English and suitable for AI image generation.

Example format: "portrait of [character description], [appearance details], [clothing style], [pose and composition], [artistic style]"

Do not output any other words, just the image prompt.`,
    // 头像生成配置
    avatar_generation_width: 864,
    avatar_generation_height: 1280,
    // 头像显示配置
    avatar_width: 120,
    avatar_size: 'cover',
    avatar_position: 'center',
};

/**
 * 缩放图像到指定尺寸
 * @param {Blob} imageBlob - 原始图像Blob
 * @param {number} targetWidth - 目标宽度
 * @param {number} targetHeight - 目标高度
 * @returns {Promise<Blob>} 缩放后的图像Blob
 */
async function resizeImage(imageBlob, targetWidth, targetHeight) {
    return new Promise((resolve, reject) => {
        try {
            const img = new Image();
            img.onload = () => {
                // 创建canvas
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');

                // 设置canvas尺寸
                canvas.width = targetWidth;
                canvas.height = targetHeight;

                // 绘制缩放后的图像
                ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

                // 转换为Blob
                canvas.toBlob((blob) => {
                    if (blob) {
                        console.log(`${extensionName}: 图像缩放完成: ${img.width}x${img.height} -> ${targetWidth}x${targetHeight}`);
                        resolve(blob);
                    } else {
                        reject(new Error('图像缩放失败：无法创建Blob'));
                    }
                }, 'image/png');
            };

            img.onerror = () => {
                reject(new Error('图像加载失败'));
            };

            // 加载图像
            img.src = URL.createObjectURL(imageBlob);
        } catch (error) {
            reject(error);
        }
    });
}

/**
 * 下载头像图片
 * @param {string} avatarUrl - 头像URL
 * @param {string} [extName] - 扩展名称，用于访问设置，默认使用当前模块的extensionName
 * @returns {Promise<Blob|null>} 头像Blob
 */
async function downloadAvatar(avatarUrl, extName = extensionName) {
    try {
        console.log(`${extName}: 正在下载头像: ${avatarUrl}`);
        const response = await fetch(avatarUrl);
        if (!response.ok) {
            throw new Error(`下载头像失败: ${response.status}`);
        }
        const originalBlob = await response.blob();
        console.log(`${extName}: 头像下载成功`);

        // 获取目标尺寸设置
        // const targetWidth = extension_settings[extName].avatar_generation_width || 864;
        // const targetHeight = extension_settings[extName].avatar_generation_height || 1280;
        const targetWidth = 864;
        const targetHeight = 1280;

        // 缩放图像到设定尺寸
        console.log(`${extName}: 正在缩放头像到 ${targetWidth}x${targetHeight}`);
        const resizedBlob = await resizeImage(originalBlob, targetWidth, targetHeight);
        console.log(`${extName}: 头像缩放完成`);

        return resizedBlob;
    } catch (error) {
        console.warn(`${extName}: 下载或缩放头像失败，将使用默认头像:`, error);
        return null;
    }
}

/**
 * 创建新的角色卡
 * @param {Object} npcData - NPC数据
 * @param {string} npcData.name - NPC名称
 * @param {string} npcData.profile - NPC描述
 * @param {string} npcData.tag - NPC标签
 * @param {string} avatarUrl - 头像URL
 */
async function createCharacterCard(npcData, avatarUrl) {
    try {
        console.log(`${extensionName}: 开始创建角色卡:`, npcData.name);

        // 1. 下载头像图片
        const avatarBlob = avatarUrl ? await downloadAvatar(avatarUrl) : null;

        // 2. 准备FormData - 正确使用v2规范
        const formData = new FormData();
        formData.append('ch_name', npcData.name);
        formData.append('description', npcData.profile || '');
        formData.append('creator_notes', '');
        formData.append('personality', '');
        formData.append('scenario', '');

        // 使用模板替换默认问候语
        const firstMessage = extension_settings[extensionName].default_first_message
            .replace(/\{\{name\}\}/g, npcData.name);
        formData.append('first_mes', firstMessage);
        formData.append('mes_example', '');

        // 添加头像文件
        if (avatarBlob) {
            formData.append('avatar', avatarBlob, `${npcData.name}.png`);
        }

        // 调试：显示FormData的内容
        console.log(`${extensionName}: 准备发送的FormData:`);
        for (let [key, value] of formData.entries()) {
            if (key === 'avatar') {
                console.log(`  ${key}: [Blob文件] ${typeof value === 'object' && value instanceof File ? value.name : 'blob'}`);
            } else {
                console.log(`  ${key}: ${value}`);
            }
        }

        // 3. 调用角色创建API
        const response = await fetch('/api/characters/create', {
            method: 'POST',
            headers: getRequestHeaders({ omitContentType: true }),
            body: formData,
            cache: 'no-cache',
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`角色创建失败: ${response.status} - ${errorText}`);
        }

        const result = await response.text();

        // 刷新角色列表
        await getCharacters();

        console.log(`${extensionName}: 角色 ${npcData.name} 创建成功:`, result);

        // 使用/tag-add命令添加标签
        if (npcData.tag) {
            try {
                const tagValue = Array.isArray(npcData.tag) ? npcData.tag.join(' ') : npcData.tag;
                const tagCommand = `/tag-add name=${npcData.name} ${tagValue}`;
                console.log(`${extensionName}: 执行标签添加命令:`, tagCommand);

                await executeSlashCommandsWithOptions(tagCommand);
                console.log(`${extensionName}: 标签添加成功`);
            } catch (error) {
                console.warn(`${extensionName}: 添加标签失败:`, error);
            }
        }

        // 创建NPCBOOK条目
        try {
            let booktypeCommand = '';
            if (npcData.tag === name1) {
                console.log(`${extensionName}: 开始创建聊天书条目...`);
                booktypeCommand = '/getchatbook';

            } else if (npcData.tag === name2) {
                console.log(`${extensionName}: 开始创建角色书条目...`);
                booktypeCommand = '/getcharbook';
            } else {
                console.warn(`${extensionName}: 未知NPC标签: ${npcData.tag}，无法创建聊天书条目`);
                return result; // 直接返回结果，不创建聊天书条目
            }
            const createBookCommand = `${booktypeCommand} | /setvar key=book | /createentry file={{getvar::book}} key=${npcData.name} ${npcData.profile || ''} | /setvar key=uid | /setentryfield file={{getvar::book}} uid={{getvar::uid}} field=position 1 | /setentryfield file={{getvar::book}} uid={{getvar::uid}} field=constant true || /createentry file={{getvar::book}} key=${npcData.name}-chathistory | /setvar key=uid | /setentryfield file={{getvar::book}} uid={{getvar::uid}} field=position 4 | /setentryfield file={{getvar::book}} uid={{getvar::uid}} field=role 1`;
            console.log(`${extensionName}: 执行聊天书创建命令:`, createBookCommand);
            await executeSlashCommandsWithOptions(createBookCommand);
            console.log(`${extensionName}: 聊天书条目创建成功`);
            await executeSlashCommandsWithOptions(`/echo ✅ 聊天书条目已创建: ${npcData.name}`);
        } catch (error) {
            console.warn(`${extensionName}: 创建NPCBOOK条目失败:`, error);
        }

        return result;
    } catch (error) {
        console.error(`${extensionName}: 创建角色卡失败:`, error);
        throw error;
    }
}

/**
 * 解析NPC响应数据
 * @param {string} response - LLM响应
 * @returns {Object|null} 解析的NPC数据
 */
function parseNPCResponse(response) {
    try {
        console.log(`${extensionName}: 正在解析NPC响应:`, response);

        // 尝试提取JSON部分
        const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/) ||
            response.match(/\{[\s\S]*\}/);

        if (!jsonMatch) {
            throw new Error('未找到JSON格式的响应');
        }

        const jsonStr = jsonMatch[1] || jsonMatch[0];
        console.log(`${extensionName}: 提取的JSON字符串:`, jsonStr);

        const npcData = JSON.parse(jsonStr);

        // 验证必要字段
        if (!npcData.name) {
            throw new Error('NPC数据缺少name字段');
        }

        console.log(`${extensionName}: 解析成功的NPC数据:`, npcData);
        return npcData;
    } catch (error) {
        console.error(`${extensionName}: 解析NPC响应失败:`, error);
        return null;
    }
}

/**
 * 从imagine命令结果中提取图片URL
 * @param {*} result - imagine命令结果
 * @returns {string|null} 图片URL
 */
function extractImageUrlFromResult(result) {
    try {
        console.log(`${extensionName}: 正在提取图片URL:`, result);

        // 根据实际的imagine命令返回格式来调整这个函数
        if (result && typeof result === 'string') {
            // 如果返回的是直接的URL字符串
            if (result.startsWith('http')) {
                return result.trim();
            }
            // 尝试从字符串中提取URL
            const urlMatch = result.match(/https?:\/\/[^\s]+/);
            if (urlMatch) {
                return urlMatch[0];
            }
        }

        if (result && result.pipe) {
            return result.pipe;
        }

        console.warn(`${extensionName}: 无法从结果中提取图片URL`);
        return null;
    } catch (error) {
        console.error(`${extensionName}: 提取图片URL失败:`, error);
        return null;
    }
}

/**
 * 生成头像
 * @param {string} avatarPrompt - 头像生成提示词
 * @param {string} [extName] - 扩展名称，用于访问设置，默认使用当前模块的extensionName
 * @returns {Promise<string|null>} 头像URL
 */
async function generateAvatar(avatarPrompt, extName = extensionName) {
    try {
        console.log(`${extName}: 正在生成头像...`);
        const comfyui_workflow_name = "pony_transparent.json";
        const change_icw_command = `/icw ${comfyui_workflow_name}`;
        const command_result = await executeSlashCommandsWithOptions(change_icw_command);
        console.log(`${extName}: Change ICW command result:`, command_result);

        // 从设置中获取宽高，构建imagine命令
        const targetWidth = extension_settings[extName].avatar_generation_width || 864;
        const targetHeight = extension_settings[extName].avatar_generation_height || 1280;
        const imagineCommand = `/imagine quiet=true width=${targetWidth} height=${targetHeight} ${avatarPrompt}`;

        console.log(`${extName}: 执行imagine命令:`, imagineCommand);

        const result = await executeSlashCommandsWithOptions(imagineCommand);
        console.log(`${extName}: imagine命令结果:`, result);

        // 提取图片URL
        const imageUrl = extractImageUrlFromResult(result);

        if (!imageUrl) {
            console.warn(`${extName}: 未能获取生成的头像URL，将使用默认头像`);
            return null;
        }

        console.log(`${extName}: 头像生成成功:`, imageUrl);
        return imageUrl;
    } catch (error) {
        console.error(`${extName}: 生成头像失败:`, error);
        return null; // 返回null而不是抛出异常，这样可以继续创建角色（使用默认头像）
    }
}

/**
 * 处理新NPC创建的主函数
 * @param {string} name - NPC名称
 * @param {string} belongs - 归属者
 * @param {string} roleType - 角色类型/职业
 * @param {string} [description] - 可选的描述信息，用于LLM生成
 */
async function createNewNPC(name, belongs, roleType, description = '') {
    try {
        const descInfo = description ? `, 描述: ${description}` : '';
        console.log(`${extensionName}: 开始创建NPC ${name}, 归属: ${belongs}, 角色类型: ${roleType}${descInfo}`);

        // 显示开始消息
        await executeSlashCommandsWithOptions(`/echo 🚀 正在创建NPC ${name}...`);

        // 1. 生成NPC创建提示词
        let npcPrompt = extension_settings[extensionName].npc_creation_prompt
            .replace(/\{\{name\}\}/g, name)
            .replace(/\{\{belongs\}\}/g, belongs)
            .replace(/\{\{role_type\}\}/g, roleType);

        // 处理条件性描述信息
        if (description && description.trim()) {
            npcPrompt = npcPrompt.replace(/\{\{#description\}\}/g, '')
                .replace(/\{\{\/description\}\}/g, '')
                .replace(/\{\{description\}\}/g, description.trim());
        } else {
            // 移除条件性描述块
            npcPrompt = npcPrompt.replace(/\{\{#description\}\}.*?\{\{\/description\}\}/g, '');
        }

        console.log(`${extensionName}: 生成的NPC提示词:`, npcPrompt);

        // 2. 获取NPC信息
        await executeSlashCommandsWithOptions(`/echo 📝 正在生成NPC信息...`);
        const npcResponse = await generateQuietPrompt({ quietPrompt: npcPrompt });
        console.log(`${extensionName}: 收到NPC响应:`, npcResponse);

        // 3. 解析JSON响应
        const npcData = parseNPCResponse(npcResponse);
        if (!npcData) {
            throw new Error('无法解析NPC数据');
        }

        console.log(`${extensionName}: 解析的NPC数据:`, npcData);

        // 4. 生成头像（如果有avatar_prompt）
        let avatarUrl = null;
        if (npcData.avatar_prompt) {
            await executeSlashCommandsWithOptions(`/echo 🎨 正在生成头像...`);
            avatarUrl = await generateAvatar(npcData.avatar_prompt);
        }

        // 5. 创建角色卡
        await executeSlashCommandsWithOptions(`/echo 👤 正在创建角色卡...`);
        const result = await createCharacterCard(npcData, avatarUrl);

        // 6. 添加扩展数据到角色卡（仅扩展特有数据）
        await executeSlashCommandsWithOptions(`/echo 💾 正在添加扩展数据...`);
        await addExtensionDataToCharacter(npcData.name, roleType, belongs);

        // 7. 显示成功消息
        await executeSlashCommandsWithOptions(`/echo ✅ NPC ${npcData.name} 创建成功！`);

        return result;
    } catch (error) {
        console.error(`${extensionName}: 创建NPC失败:`, error);
        await executeSlashCommandsWithOptions(`/echo ❌ 创建NPC ${name} 失败: ${error.message}`);
        throw error;
    }
}

/**
 * 为角色添加扩展数据
 * @param {string} characterName - 角色名称
 * @param {string} roleType - 角色类型
 * @param {string} belongs - 归属
 */
async function addExtensionDataToCharacter(characterName, roleType, belongs) {
    try {
        console.log(`${extensionName}: 为角色 ${characterName} 添加扩展数据...`);

        // 获取当前上下文和角色列表
        const context = getContext();
        await getCharacters(); // 确保角色列表是最新的

        // 查找刚创建的角色
        const character = context.characters.find(char => char.name === characterName);

        if (!character) {
            throw new Error(`找不到角色: ${characterName}`);
        }

        console.log(`${extensionName}: 调试 - 找到角色:`, {
            name: character.name,
            avatar: character.avatar,
            hasData: !!character.data,
            hasExtensions: !!character.data?.extensions
        });

        // 准备扩展数据 - 仅存储扩展特有的数据
        const extensionData = {
            creation: {
                role_type: roleType,
                belongs: belongs,
                created_at: new Date().toISOString(),
                version: '1.0'
            },
            status: {
                active: true,
                last_interaction: null
            },
            metadata: {
                source: 'dynamic-char-management',
                auto_generated: true
            }
        };

        // 写入扩展数据 - 使用正确的characterId（角色在数组中的索引）
        const characterId = context.characters.findIndex(char => char.name === characterName);

        if (characterId === -1) {
            throw new Error(`在角色数组中找不到角色: ${characterName}`);
        }

        console.log(`${extensionName}: 调试 - characterId: ${characterId}, characterName: ${characterName}`);
        console.log(`${extensionName}: 调试 - 角色数组长度: ${context.characters.length}`);

        await writeExtensionField(characterId, extensionName, extensionData);

        // 验证写入是否成功
        await getCharacters(); // 重新加载角色数据
        const updatedContext = getContext();
        const updatedCharacter = updatedContext.characters[characterId];
        const writtenData = updatedCharacter?.data?.extensions?.[extensionName];

        if (writtenData) {
            console.log(`${extensionName}: ✅ 扩展数据写入验证成功:`, writtenData);
        } else {
            console.log(`${extensionName}: ⚠️ 扩展数据写入验证失败，可能需要等待数据同步`);
        }

        console.log(`${extensionName}: 扩展数据添加成功:`, extensionData);

        return extensionData;
    } catch (error) {
        console.error(`${extensionName}: 添加扩展数据失败:`, error);
        throw error;
    }
}

/**
 * 处理/charuniverse slash命令
 */
async function handleCharUniverseSlashCommand() {
    if (!extension_settings[extensionName].enabled) {
        return 'Dynamic Character Management extension is disabled.';
    }

    try {
        if (!universeManager) {
            universeManager = new CharacterUniverseManager(extensionName);
        }

        await universeManager.openInterface();
        return '🎭 角色宇宙管理界面已打开';
    } catch (error) {
        console.error(`${extensionName}: 打开角色宇宙管理界面失败:`, error);
        return `打开角色宇宙管理界面失败: ${error.message}`;
    }
}

/**
 * 处理/newnpc slash命令
 */
async function handleNewNPCSlashCommand(args) {
    if (!extension_settings[extensionName].enabled) {
        return 'Dynamic Character Management extension is disabled.';
    }

    const name = args.name;
    const belongs = args.belongs;
    const roleType = args.role_type;
    const description = args.description || '';

    if (!name || !belongs || !roleType) {
        return 'Error: name, belongs and role_type parameters are required. Usage: /newnpc name=Amanda belongs=Kris role_type=bodyguard description="additional context"';
    }

    try {
        // 异步执行，不阻塞命令返回
        createNewNPC(name, belongs, roleType, description).catch(error => {
            console.error(`${extensionName}: 异步创建NPC失败:`, error);
        });

        const descInfo = description ? `, 描述: ${description}` : '';
        return `正在创建NPC ${name}，归属: ${belongs}，角色类型: ${roleType}${descInfo}...`;
    } catch (error) {
        return `创建NPC失败: ${error.message}`;
    }
}

/**
 * 处理消息发送事件（正则触发）
 */
function onMessageSent(messageId) {
    if (!extension_settings[extensionName].enabled) {
        return;
    }

    const message = chat[messageId];
    if (!message || !message.is_user) return;

    try {
        // 使用配置的正则模式
        const npcRegex = new RegExp(extension_settings[extensionName].npc_regex_pattern, 'i');
        const match = message.mes.match(npcRegex);

        if (match && match[1] && match[2] && match[3]) {
            const name = match[1].trim();
            const belongs = match[2].trim();
            const roleType = match[3].trim();
            const description = match[4] ? match[4].trim() : '';

            const descInfo = description ? `, 描述: ${description}` : '';
            console.log(`${extensionName}: 正则触发创建NPC: ${name}, 归属: ${belongs}, 角色类型: ${roleType}${descInfo}`);

            // 异步执行，不阻塞消息发送
            createNewNPC(name, belongs, roleType, description).catch(error => {
                console.error(`${extensionName}: 正则触发创建NPC失败:`, error);
            });
        }
    } catch (error) {
        console.log(`${extensionName}: 处理新NPC正则失败或不匹配`);
    }
}

// Extension initialization
jQuery(async () => {
    console.log(`${extensionName}: Starting extension initialization`);

    // Load settings
    extension_settings[extensionName] = Object.assign({}, defaultSettings, extension_settings[extensionName] || {});

    // Register settings
    const settingsHtml = await renderExtensionTemplateAsync(`third-party/${extensionName}`, 'settings');
    $('#extensions_settings').append(settingsHtml);

    // Initialize settings values in UI
    $('#dynamic-char-enabled').prop('checked', extension_settings[extensionName].enabled).on('change', function () {
        extension_settings[extensionName].enabled = $(this).prop('checked');
        saveSettingsDebounced();
    });

    $('#dynamic-char-npc-prompt').val(extension_settings[extensionName].npc_creation_prompt).on('input', function () {
        extension_settings[extensionName].npc_creation_prompt = $(this).val();
        saveSettingsDebounced();
    });

    $('#dynamic-char-regex').val(extension_settings[extensionName].npc_regex_pattern).on('input', function () {
        extension_settings[extensionName].npc_regex_pattern = $(this).val();
        saveSettingsDebounced();
    });

    // 头像生成尺寸设置
    $('#dynamic-char-avatar-generation-width').val(extension_settings[extensionName].avatar_generation_width).on('input', function () {
        extension_settings[extensionName].avatar_generation_width = parseInt(String($(this).val())) || 864;
        saveSettingsDebounced();
    });

    $('#dynamic-char-avatar-generation-height').val(extension_settings[extensionName].avatar_generation_height).on('input', function () {
        extension_settings[extensionName].avatar_generation_height = parseInt(String($(this).val())) || 1280;
        saveSettingsDebounced();
    });

    $('#dynamic-char-first-message').val(extension_settings[extensionName].default_first_message).on('input', function () {
        extension_settings[extensionName].default_first_message = $(this).val();
        saveSettingsDebounced();
    });

    // 现有角色头像生成提示语设置
    $('#dynamic-char-existing-avatar-prompt').val(extension_settings[extensionName].existing_character_avatar_prompt).on('input', function () {
        extension_settings[extensionName].existing_character_avatar_prompt = $(this).val();
        saveSettingsDebounced();
    });

    // 头像显示配置
    $('#dynamic-char-avatar-width').val(extension_settings[extensionName].avatar_width).on('input', function () {
        const value = $(this).val();
        extension_settings[extensionName].avatar_width = parseInt(String(value)) || 120;
        saveSettingsDebounced();
    });

    $('#dynamic-char-avatar-size').val(extension_settings[extensionName].avatar_size).on('change', function () {
        extension_settings[extensionName].avatar_size = $(this).val();
        saveSettingsDebounced();
    });

    $('#dynamic-char-avatar-position').val(extension_settings[extensionName].avatar_position).on('change', function () {
        extension_settings[extensionName].avatar_position = $(this).val();
        saveSettingsDebounced();
    });

    // 复制默认模板按钮事件
    $('#copy-template-btn').on('click', function () {
        copyDefaultTemplate();
    });

    // 复制现有角色头像模板按钮事件
    $('#copy-existing-template-btn').on('click', function () {
        copyExistingAvatarTemplate();
    });

    /**
     * 显示复制操作的视觉反馈
     * @param {boolean} success - 是否成功
     * @param {string} message - 反馈消息
     */
    function showCopyFeedback(success, message) {
        const $button = $('#copy-template-btn');
        if ($button.length === 0) return;

        const originalHTML = $button.html();
        const originalBg = $button.css('background');

        if (success) {
            $button.html('<i class="fa-solid fa-check"></i> ' + message)
                .css('background', 'var(--SmartThemeQuoteColor, #4CAF50)')
                .prop('disabled', true);
        } else {
            $button.html('<i class="fa-solid fa-times"></i> ' + message)
                .css('background', 'var(--SmartThemeQuoteColor, #f44336)');
        }

        setTimeout(() => {
            $button.html(originalHTML)
                .css('background', originalBg)
                .prop('disabled', false);
        }, 1500);
    }

    /**
     * 复制默认模板到输入框
     */
    function copyDefaultTemplate() {
        try {
            // 从settings.html中的<code>标签动态读取默认模板内容
            const $codeElement = $('#default-template-source');
            if ($codeElement.length === 0) {
                console.error(`${extensionName}: 找不到默认模板源码元素 #default-template-source`);

                // 备用方案：使用defaultSettings中的模板
                if (extension_settings[extensionName] && extension_settings[extensionName].npc_creation_prompt) {
                    console.log(`${extensionName}: 使用备用方案 - defaultSettings中的模板`);
                    const fallbackTemplate = extension_settings[extensionName].npc_creation_prompt;
                    $('#dynamic-char-npc-prompt').val(fallbackTemplate).trigger('input');
                    showCopyFeedback(true, '使用备用模板');
                    return;
                }

                showCopyFeedback(false, '未找到模板源');
                return;
            }

            // 获取HTML内容并转换HTML实体为普通字符
            let defaultTemplate = $codeElement.html();

            if (!defaultTemplate || defaultTemplate.trim() === '') {
                console.error(`${extensionName}: 模板内容为空`);
                showCopyFeedback(false, '模板内容为空');
                return;
            }

            // 将HTML实体转换回普通字符
            defaultTemplate = defaultTemplate
                .replace(/&#123;&#123;/g, '{{')
                .replace(/&#125;&#125;/g, '}}')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&amp;/g, '&')
                .replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'");

            console.log(`${extensionName}: 从settings.html读取的模板内容:`, defaultTemplate.substring(0, 100) + '...');

            // 获取textarea元素并设置值
            const $textarea = $('#dynamic-char-npc-prompt');
            if ($textarea.length === 0) {
                console.error(`${extensionName}: 找不到textarea元素 #dynamic-char-npc-prompt`);
                showCopyFeedback(false, '未找到输入框');
                return;
            }

            // 设置值并触发input事件以保存设置
            $textarea.val(defaultTemplate).trigger('input');

            // 显示成功反馈
            showCopyFeedback(true, '已复制');

            console.log(`${extensionName}: 默认模板已复制到输入框并保存`);

            // 显示toast通知
            try {
                if (typeof toastr !== 'undefined') {
                    toastr['success']('默认模板已复制到输入框', 'Dynamic Character Management');
                }
            } catch (e) {
                // toastr可能不可用，忽略错误
            }

        } catch (error) {
            console.error(`${extensionName}: 复制默认模板时出错:`, error);

            // 显示错误反馈
            showCopyFeedback(false, '复制失败');

            try {
                if (typeof toastr !== 'undefined') {
                    toastr['error']('复制默认模板失败', 'Dynamic Character Management');
                }
            } catch (e) {
                // toastr可能不可用，忽略错误
            }
        }
    }

    /**
     * 复制现有角色头像生成模板到输入框
     */
    function copyExistingAvatarTemplate() {
        try {
            // 从settings.html中的<code>标签动态读取默认模板内容
            const $codeElement = $('#default-existing-template-source');
            if ($codeElement.length === 0) {
                console.error(`${extensionName}: 找不到现有角色头像模板源码元素 #default-existing-template-source`);

                // 备用方案：使用defaultSettings中的模板
                if (extension_settings[extensionName] && extension_settings[extensionName].existing_character_avatar_prompt) {
                    console.log(`${extensionName}: 使用备用方案 - defaultSettings中的现有角色头像模板`);
                    const fallbackTemplate = extension_settings[extensionName].existing_character_avatar_prompt;
                    $('#dynamic-char-existing-avatar-prompt').val(fallbackTemplate).trigger('input');
                    showCopyFeedback(true, '使用备用模板');
                    return;
                }

                showCopyFeedback(false, '未找到模板源');
                return;
            }

            // 获取HTML内容并转换HTML实体为普通字符
            let defaultTemplate = $codeElement.html();

            if (!defaultTemplate || defaultTemplate.trim() === '') {
                console.error(`${extensionName}: 现有角色头像模板内容为空`);
                showCopyFeedback(false, '模板为空');
                return;
            }

            // 转换HTML实体
            defaultTemplate = defaultTemplate
                .replace(/&#123;/g, '{')
                .replace(/&#125;/g, '}')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&amp;/g, '&')
                .replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'");

            console.log(`${extensionName}: 从settings.html读取的现有角色头像模板内容:`, defaultTemplate.substring(0, 100) + '...');

            // 获取textarea元素并设置值
            const $textarea = $('#dynamic-char-existing-avatar-prompt');
            if ($textarea.length === 0) {
                console.error(`${extensionName}: 找不到现有角色头像模板输入框 #dynamic-char-existing-avatar-prompt`);
                showCopyFeedback(false, '找不到输入框');
                return;
            }

            $textarea.val(defaultTemplate).trigger('input');

            console.log(`${extensionName}: 现有角色头像模板已复制到输入框`);

            // 显示成功反馈
            showCopyFeedback(true, '已复制');

            try {
                if (typeof toastr !== 'undefined') {
                    toastr['success']('现有角色头像生成模板已复制到输入框', 'Dynamic Character Management');
                }
            } catch (e) {
                // toastr可能不可用，忽略错误
            }

        } catch (error) {
            console.error(`${extensionName}: 复制现有角色头像模板时出错:`, error);

            // 显示错误反馈
            showCopyFeedback(false, '复制失败');

            try {
                if (typeof toastr !== 'undefined') {
                    toastr['error']('复制现有角色头像模板失败', 'Dynamic Character Management');
                }
            } catch (e) {
                // toastr可能不可用，忽略错误
            }
        }
    }

    // Register slash commands
    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'charuniverse',
        callback: handleCharUniverseSlashCommand,
        helpString: '打开角色宇宙管理界面',
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'newnpc',
        callback: handleNewNPCSlashCommand,
        helpString: 'name=<name> belongs=<owner> role_type=<role> description=<description> – creates a new NPC character with optional description for better generation',
        namedArgumentList: [
            SlashCommandNamedArgument.fromProps({
                name: 'name',
                description: 'NPC name',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: true,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'belongs',
                description: 'Who the NPC belongs to',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: true,
                enumProvider: () => [
                    new SlashCommandEnumValue(name1, `User: ${name1}`, enumTypes.name),
                    new SlashCommandEnumValue(name2, `Character: ${name2}`, enumTypes.name)
                ],
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'role_type',
                description: 'Role or profession of the NPC',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: true,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'description',
                description: 'Optional additional context for character generation (e.g., appearance, personality hints, background)',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: false,
            }),
        ],
    }));

    // Register event listener for regex trigger
    eventSource.on(event_types.MESSAGE_SENT, onMessageSent);

    console.log(`${extensionName}: extension loaded.`);
});

// 导出函数供其他模块使用
export { generateAvatar, downloadAvatar, createNewNPC };
