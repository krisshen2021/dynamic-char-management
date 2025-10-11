// Character Universe Manager - 角色宇宙管理器
// 独立模块，处理角色的可视化管理和界面交互

import { extension_settings } from '../../../extensions.js';
import { getCharacters, converter, getRequestHeaders, characters, generateQuietPrompt } from '../../../../script.js';
import { generateAvatar, downloadAvatar, createNewNPC } from './index.js';

export class CharacterUniverseManager {
    constructor(extensionName) {
        this.extensionName = extensionName;
        this.isOpen = false;
        this.currentView = 'grid'; // 'grid' | 'details'
        this.selectedCharacters = new Set();
        this.characterData = new Map();
        this.modalElement = null;

        // 编辑状态管理
        this.editingData = {
            description: null,  // 存储当前编辑的描述原始内容
            isEditing: false
        };
    }

    async openInterface() {
        if (this.isOpen) return;

        console.log(`${this.extensionName}: 正在打开角色宇宙管理界面...`);

        // 重置界面状态 - Bug修复：确保每次打开都是干净的状态
        this.resetInterfaceState();

        // 创建模态界面
        await this.createMainInterface();
        this.isOpen = true;

        // 加载角色数据
        await this.loadCharacterData();

        // 渲染界面
        this.render();
    }

    // 重置界面状态 - Bug修复方法
    resetInterfaceState() {
        this.currentView = 'grid';  // 重置为网格视图
        this.currentCharacter = null;  // 清空当前角色
        this.selectedCharacters.clear();  // 清空多选状态

        // 清理编辑状态
        this.editingData.description = null;
        this.editingData.isEditing = false;
    }

    async createMainInterface() {
        // 创建模态容器
        this.modalElement = document.createElement('div');
        this.modalElement.className = 'char-universe-modal';
        this.modalElement.innerHTML = this.getMainInterfaceHTML();

        // 添加到页面
        document.body.appendChild(this.modalElement);

        // 绑定事件
        this.bindEvents();

        // 添加打开动画
        setTimeout(() => {
            this.modalElement.classList.add('active');
        }, 10);
    }

    getMainInterfaceHTML() {
        return `
            <div class="char-universe-container">
                <div class="char-universe-header">
                    <h2>🎭 角色宇宙管理器</h2>
                    <div class="header-controls">
                        <button class="btn-view" data-view="grid" title="网格视图">
                            <i class="fa-solid fa-grip"></i>
                        </button>
                        <button class="btn-create-npc" title="创建新角色">
                            <i class="fa-solid fa-plus"></i>
                        </button>
                        <button class="btn-close" title="关闭">
                            <i class="fa-solid fa-times"></i>
                        </button>
                    </div>
                </div>

                <div class="char-universe-toolbar">
                    <div class="search-container">
                        <input type="text" class="search-input" placeholder="🔍 搜索角色..." />
                    </div>
                    <div class="stats-container">
                        <span class="stat-item" id="selected-count" style="display: none;">
                            <i class="fa-solid fa-check-square"></i>
                            已选择: <span id="selected-chars">0</span>
                        </span>
                        <span class="stat-item">
                            <i class="fa-solid fa-users"></i>
                            总计: <span id="total-chars">0</span>
                        </span>
                        <span class="stat-item">
                            <i class="fa-solid fa-bolt"></i>
                            活跃: <span id="active-chars">0</span>
                        </span>
                    </div>
                </div>

                <div class="char-universe-content">
                    <div class="view-container grid-view active" id="grid-view">
                        <div class="character-grid" id="character-grid">
                            <!-- 角色卡片将在这里动态生成 -->
                        </div>
                    </div>

                    <div class="view-container details-view" id="details-view">
                        <div class="character-details-panel" id="character-details-panel">
                            <!-- 角色详情将在这里显示 -->
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    bindEvents() {
        const modal = this.modalElement;

        // 关闭按钮 - 只保留明确的关闭按钮
        modal.querySelector('.btn-close').addEventListener('click', () => {
            this.closeInterface();
        });

        // 视图切换
        modal.querySelectorAll('.btn-view').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.target;
                if (target instanceof HTMLElement) {
                    const viewBtn = target.closest('.btn-view');
                    if (viewBtn && viewBtn instanceof HTMLElement && viewBtn.dataset) {
                        const view = viewBtn.dataset.view;
                        this.switchView(view);
                    }
                }
            });
        });

        // 搜索功能
        modal.querySelector('.search-input').addEventListener('input', (e) => {
            const target = e.target;
            if (target instanceof HTMLInputElement) {
                this.filterCharacters(target.value);
            }
        });

        // 创建新角色按钮
        modal.querySelector('.btn-create-npc').addEventListener('click', () => {
            this.showCreateNPCDialog();
        });
    }

    async loadCharacterData() {
        try {
            console.log(`${this.extensionName}: 正在加载角色数据...`);

            // 获取所有角色 - 等待Promise完成
            await getCharacters();
            const characters = SillyTavern.getContext().characters || [];
            this.characterData.clear();

            let totalChars = 0;
            let activeChars = 0;

            for (const character of characters) {
                // 读取扩展数据
                const extensionData = character.data?.extensions?.[this.extensionName] || {};

                const charInfo = {
                    id: character.name, // 使用name作为ID
                    name: character.name,
                    avatar: character.avatar,
                    description: character.description,
                    extensionData: extensionData,
                    isActive: extensionData.status?.active !== false
                };

                this.characterData.set(character.name, charInfo);
                totalChars++;
                if (charInfo.isActive) activeChars++;
            }

            // 更新统计
            this.updateStats(totalChars, activeChars);

            console.log(`${this.extensionName}: 已加载 ${totalChars} 个角色`);
        } catch (error) {
            console.error(`${this.extensionName}: 加载角色数据失败:`, error);
        }
    }

    render() {
        if (this.currentView === 'grid') {
            this.renderGridView();
        } else if (this.currentView === 'details') {
            this.renderDetailsView();
        }
    }

    renderGridView() {
        const grid = this.modalElement.querySelector('#character-grid');
        grid.innerHTML = '';

        for (const [id, character] of this.characterData) {
            const cardElement = this.createCharacterCard(character);

            // Bug修复：恢复多选状态的视觉显示
            if (this.selectedCharacters.has(character.id)) {
                cardElement.classList.add('selected');
            }

            grid.appendChild(cardElement);
        }

        // 确保多选计数显示正确
        this.updateSelectionCount();
    }

    createCharacterCard(character) {
        const card = document.createElement('div');
        card.className = 'character-card';
        card.dataset.characterId = character.id;

        const avatarUrl = character.avatar ? `/characters/${character.avatar}` : '/img/ai4.png';

        // 安全地获取扩展数据，避免 undefined 错误
        const extensionData = character.extensionData || {};
        const creation = extensionData.creation || {};
        const belongsTo = creation.belongs || '未知';
        const roleType = creation.role_type || '未知';

        // 获取设置的头像宽度和对齐方式，使用默认值
        const settings = extension_settings[this.extensionName] || {};
        const avatarWidth = settings.avatar_width || 120;
        const avatarSize = settings.avatar_size || 'cover';
        const avatarPosition = settings.avatar_position || 'center';

        card.innerHTML = `
            <div class="card-inner">
                <div class="card-front">
                    <div class="card-avatar" style="--avatar-width: ${avatarWidth}px; --avatar-size: ${avatarSize}; --avatar-position: ${avatarPosition}; background-image: url('${avatarUrl}');">
                        <div class="status-indicator ${character.isActive ? 'active' : 'inactive'}"></div>
                    </div>
                    <div class="card-info">
                        <h3 class="character-name">${character.name}</h3>
                        <p class="character-role">${roleType}</p>
                        <p class="character-belongs">归属: ${belongsTo}</p>
                    </div>
                    <div class="card-actions">
                        <button class="btn-card-action" data-action="edit" title="编辑">
                            <i class="fa-solid fa-edit"></i>
                        </button>
                        <button class="btn-card-action" data-action="chat" title="对话">
                            <i class="fa-solid fa-comments"></i>
                        </button>
                        <button class="btn-card-action" data-action="info" title="详情">
                            <i class="fa-solid fa-info-circle"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;

        // 绑定卡片事件
        this.bindCardEvents(card, character);

        return card;
    }

    bindCardEvents(card, character) {
        // 卡片点击选择
        card.addEventListener('click', (e) => {
            if (!e.target.closest('.btn-card-action')) {
                this.toggleCharacterSelection(character.id);
                card.classList.toggle('selected');
            }
        });

        // 动作按钮事件
        card.querySelectorAll('.btn-card-action').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                this.handleCardAction(action, character);
            });
        });
    }

    switchView(view) {
        this.currentView = view;

        // 更新按钮状态
        this.modalElement.querySelectorAll('.btn-view').forEach(btn => {
            if (btn instanceof HTMLElement && btn.dataset) {
                btn.classList.toggle('active', btn.dataset.view === view);
            }
        });

        // 切换视图容器
        this.modalElement.querySelectorAll('.view-container').forEach(container => {
            container.classList.toggle('active', container.id === `${view}-view`);
        });

        // Bug修复：确保切换到网格视图时重新渲染内容
        if (view === 'grid') {
            this.renderGridView();
            this.updateSelectionCount();
        } else {
            this.render();
        }
    }

    updateStats(total, active) {
        if (this.modalElement) {
            this.modalElement.querySelector('#total-chars').textContent = total;
            this.modalElement.querySelector('#active-chars').textContent = active;
        }
    }

    filterCharacters(query) {
        const cards = this.modalElement.querySelectorAll('.character-card');
        cards.forEach(card => {
            if (card instanceof HTMLElement) {
                const characterName = card.querySelector('.character-name').textContent.toLowerCase();
                const shouldShow = characterName.includes(query.toLowerCase());
                card.style.display = shouldShow ? 'block' : 'none';
            }
        });
    }

    toggleCharacterSelection(characterId) {
        if (this.selectedCharacters.has(characterId)) {
            this.selectedCharacters.delete(characterId);
        } else {
            this.selectedCharacters.add(characterId);
        }

        this.updateSelectionCount();
    }

    updateSelectionCount() {
        const count = this.selectedCharacters.size;
        const selectedCountElement = this.modalElement?.querySelector('#selected-count');
        const selectedCharsElement = this.modalElement?.querySelector('#selected-chars');

        if (selectedCountElement && selectedCharsElement) {
            selectedCharsElement.textContent = String(count);
            if (selectedCountElement instanceof HTMLElement) {
                selectedCountElement.style.display = count > 0 ? 'flex' : 'none';
            }
        }
    }

    handleCardAction(action, character) {
        // Bug修复：非多选操作时清空多选状态，避免状态混乱
        if (action !== 'select' && this.selectedCharacters.size > 0) {
            this.clearSelection();
        }

        switch (action) {
            case 'edit':
                // 编辑角色功能
                break;
            case 'chat':
                // 与角色对话功能
                break;
            case 'info':
                this.showCharacterDetails(character);
                break;
        }
    }

    clearSelection() {
        this.selectedCharacters.clear();

        this.modalElement?.querySelectorAll('.character-card.selected').forEach(card => {
            card.classList.remove('selected');
        });

        this.updateSelectionCount();
    }

    showCharacterDetails(character) {
        this.currentCharacter = character;
        this.switchView('details');
    }

    renderDetailsView() {
        const detailsPanel = this.modalElement.querySelector('#character-details-panel');
        if (!this.currentCharacter) {
            detailsPanel.innerHTML = '<p class="no-character-selected">请选择一个角色查看详情</p>';
            return;
        }

        const character = this.currentCharacter;

        const avatarUrl = character.avatar ? `/characters/${character.avatar}` : '/img/ai4.png';

        // 安全地获取扩展数据，避免 undefined 错误
        const extensionData = character.extensionData || {};
        const creation = extensionData.creation || {};
        const belongsTo = creation.belongs || '未知';
        const roleType = creation.role_type || '未知';

        // 处理描述内容 - 使用showdown将Markdown转换为HTML
        const originalDescription = character.description || '';
        this.editingData.description = originalDescription; // 存储原始描述供编辑使用

        // 使用showdown转换Markdown为HTML
        const displayDescription = originalDescription || '暂无描述...';
        const markdownHTML = converter ? converter.makeHtml(displayDescription) : displayDescription.replace(/\n/g, '<br>');

        detailsPanel.innerHTML = `
            <div class="character-details-futuristic">
                <!-- 头部导航栏 -->
                <div class="details-header-futuristic">
                    <button class="btn-back-futuristic" title="返回">
                        <i class="fa-solid fa-arrow-left"></i>
                    </button>
                    <h2 class="character-name-glow">${character.name}</h2>
                    <div class="details-actions-futuristic">
                        <button class="btn-action-futuristic btn-reset-extension" title="重置扩展数据">
                            <i class="fa-solid fa-refresh"></i>
                        </button>
                        <button class="btn-action-futuristic btn-edit-char" title="编辑角色">
                            <i class="fa-solid fa-edit"></i>
                        </button>
                        <button class="btn-action-futuristic btn-chat-char" title="开始对话">
                            <i class="fa-solid fa-comments"></i>
                        </button>
                    </div>
                </div>

                <!-- 主要内容区域 -->
                <div class="details-main-content">
                    <!-- 左侧头像区域 -->
                    <div class="avatar-section-futuristic">
                        <div class="avatar-container-large" style="background-image: url('${avatarUrl}'); position: relative;">
                            <button class="btn-action-futuristic btn-change-avatar" title="AI生成新头像" style="position: absolute; bottom: 8px; left: 8px; z-index: 5; border-radius: 8px; width: 40px; height: 40px; padding: 0; display: flex; align-items: center; justify-content: center; background: rgba(40, 40, 40, 0.8); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.1);">
                                <i class="fa-solid fa-magic-wand-sparkles"></i>
                            </button>
                        </div>
                    </div>

                    <!-- 右侧信息区域 -->
                    <div class="info-section-futuristic">
                        <!-- 角色基本信息 -->
                        <div class="basic-info-container">
                            <!-- 角色类型 Badge -->
                            <div class="info-badge-container">
                                <div class="info-badge role-type-badge" data-editable="role_type">
                                    <div class="badge-label">角色类型</div>
                                    <div class="badge-value">${roleType}</div>
                                    <i class="fa-solid fa-edit badge-edit-icon"></i>
                                </div>

                                <!-- 归属 Badge -->
                                <div class="info-badge belongs-badge" data-editable="belongs">
                                    <div class="badge-label">归属</div>
                                    <div class="badge-value">${belongsTo}</div>
                                    <i class="fa-solid fa-edit badge-edit-icon"></i>
                                </div>
                            </div>

                            <!-- 角色状态指示器 -->
                            <div class="status-indicator-futuristic ${character.isActive ? 'active' : 'inactive'}">
                                <div class="status-pulse"></div>
                                <span class="status-text">${character.isActive ? '活跃' : '非活跃'}</span>
                            </div>
                        </div>

                        <!-- 角色描述区域 -->
                        <div class="description-section-futuristic">
                            <div class="section-title-glow">
                                <i class="fa-solid fa-user-pen"></i>
                                角色描述
                            </div>
                            <div class="description-container-futuristic" data-editable="description">
                                <div class="description-content-scrollable">
                                    ${markdownHTML}
                                </div>
                                <div class="description-edit-overlay">
                                    <i class="fa-solid fa-edit"></i>
                                    <span>点击编辑</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 扩展信息区域 (可折叠) -->
                <div class="extension-info-section">
                    <div class="extension-header" id="extension-toggle">
                        <div class="section-title-glow">
                            <i class="fa-solid fa-microchip"></i>
                            扩展信息
                        </div>
                        <div class="toggle-indicator">
                            <i class="fa-solid fa-chevron-down"></i>
                        </div>
                    </div>

                    <div class="extension-content" id="extension-content">
                        ${this.generateExtensionInfo(character)}
                    </div>
                </div>
            </div>
        `;

        // 绑定详情页面事件
        this.bindDetailsEvents(detailsPanel, character);
    }

    generateExtensionInfo(character) {
        // 安全地获取扩展数据，避免 undefined 错误
        const extensionData = character.extensionData || {};
        const creation = extensionData.creation;
        const metadata = extensionData.metadata;

        return `
            <div class="extension-info-grid">
                ${creation ? `
                <div class="extension-info-card">
                    <div class="card-title">
                        <i class="fa-solid fa-clock"></i>
                        创建信息
                    </div>
                    <div class="card-content">
                        ${creation.created_at ? `
                        <div class="info-row">
                            <span class="info-label">创建时间</span>
                            <span class="info-value">${new Date(creation.created_at).toLocaleString('zh-CN')}</span>
                        </div>
                        ` : ''}
                        ${creation.version ? `
                        <div class="info-row">
                            <span class="info-label">数据版本</span>
                            <span class="info-value">${creation.version}</span>
                        </div>
                        ` : ''}
                    </div>
                </div>
                ` : ''}

                ${metadata ? `
                <div class="extension-info-card">
                    <div class="card-title">
                        <i class="fa-solid fa-database"></i>
                        元数据
                    </div>
                    <div class="card-content">
                        ${metadata.source ? `
                        <div class="info-row">
                            <span class="info-label">数据来源</span>
                            <span class="info-value">${metadata.source}</span>
                        </div>
                        ` : ''}
                        <div class="info-row">
                            <span class="info-label">自动生成</span>
                            <span class="info-value">${metadata.auto_generated ? '是' : '否'}</span>
                        </div>
                    </div>
                </div>
                ` : ''}
            </div>
        `;
    }

    bindDetailsEvents(detailsPanel, character) {
        // 返回按钮
        detailsPanel.querySelector('.btn-back-futuristic').addEventListener('click', () => {
            this.switchView('grid');
        });

        // 编辑和聊天按钮
        detailsPanel.querySelector('.btn-edit-char').addEventListener('click', () => {
            this.handleCardAction('edit', character);
        });

        detailsPanel.querySelector('.btn-chat-char').addEventListener('click', () => {
            this.handleCardAction('chat', character);
        });

        // 更换头像按钮
        detailsPanel.querySelector('.btn-change-avatar').addEventListener('click', () => {
            this.changeCharacterAvatar(character);
        });

        // 重置扩展数据按钮
        detailsPanel.querySelector('.btn-reset-extension').addEventListener('click', () => {
            this.resetExtensionData(character);
        });

        // 扩展信息折叠/展开
        const extensionToggle = detailsPanel.querySelector('#extension-toggle');
        const extensionContent = detailsPanel.querySelector('#extension-content');
        const toggleIcon = extensionToggle.querySelector('.fa-chevron-down');

        extensionToggle.addEventListener('click', () => {
            const isExpanded = extensionContent.classList.contains('expanded');

            if (isExpanded) {
                extensionContent.classList.remove('expanded');
                toggleIcon.style.transform = 'rotate(0deg)';
            } else {
                extensionContent.classList.add('expanded');
                toggleIcon.style.transform = 'rotate(180deg)';

                setTimeout(() => {
                    const extensionSection = detailsPanel.querySelector('.extension-info-section');
                    if (extensionSection) {
                        extensionSection.scrollIntoView({
                            behavior: 'smooth',
                            block: 'nearest'
                        });
                    }
                }, 200);
            }
        });

        // 可编辑元素的悬停效果和编辑功能
        detailsPanel.querySelectorAll('[data-editable]').forEach(element => {
            element.addEventListener('mouseenter', () => {
                element.classList.add('editable-hover');
            });

            element.addEventListener('mouseleave', () => {
                element.classList.remove('editable-hover');
            });

            // 点击编辑功能
            element.addEventListener('click', () => {
                const fieldName = element.dataset.editable;

                if (fieldName === 'description') {
                    this.toggleDescriptionEdit(element);
                } else if (fieldName === 'role_type' || fieldName === 'belongs') {
                    this.startSimpleTextEdit(element, fieldName);
                } else {
                    // TODO: 实现其他字段的编辑功能
                }
            });
        });
    }

    showCreateNPCDialog() {
        // 防止重复创建
        if (document.querySelector('.create-npc-dialog-overlay')) {
            return;
        }

        // 创建对话框HTML
        const dialogHTML = `
            <div class="confirm-dialog-overlay create-npc-dialog-overlay">
                <div class="confirm-dialog-futuristic">
                    <div class="dialog-header">
                        <h3 class="dialog-title">
                            <i class="fa-solid fa-user-plus" style="margin-right: 10px;"></i>
                            创建新角色
                        </h3>
                    </div>
                    <div class="dialog-content" style="padding-top: 20px; padding-bottom: 20px;">
                        <form id="create-npc-form">
                            <div class="form-group">
                                <label for="npc-name">角色名称</label>
                                <input type="text" id="npc-name" class="simple-text-input" required>
                            </div>
                            <div class="form-group">
                                <label for="npc-role-type">角色类型</label>
                                <input type="text" id="npc-role-type" class="simple-text-input">
                            </div>
                            <div class="form-group">
                                <label for="npc-belongs">归属</label>
                                <select id="npc-belongs" class="simple-select-dropdown"></select>
                            </div>
                            <div class="form-group">
                                <label for="npc-description">角色描述 (可选)</label>
                                <textarea id="npc-description" class="description-edit-textarea" style="min-height: 80px;"></textarea>
                            </div>
                        </form>
                    </div>
                    <div class="dialog-actions">
                        <button class="btn-dialog btn-cancel">取消</button>
                        <button class="btn-dialog btn-confirm" id="btn-create-npc-submit">
                            <i class="fa-solid fa-check"></i> 创建
                        </button>
                    </div>
                </div>
            </div>
        `;

        // 添加到页面
        const dialogElement = document.createElement('div');
        dialogElement.innerHTML = dialogHTML;
        document.body.appendChild(dialogElement);

        // 填充归属下拉菜单
        const belongsSelect = dialogElement.querySelector('#npc-belongs');
        const options = this.getBelongsOptions();
        options.forEach(option => {
            const optionElement = document.createElement('option');
            optionElement.value = option.value;
            optionElement.textContent = option.label;
            belongsSelect.appendChild(optionElement);
        });

        // 添加一些内联样式以覆盖通用样式
        dialogElement.querySelectorAll('.form-group').forEach(group => {
            group.style.marginBottom = '15px';
            group.style.display = 'flex';
            group.style.flexDirection = 'column';
            group.style.gap = '5px';
        });
        dialogElement.querySelector('label').style.fontSize = '14px';
        dialogElement.querySelector('label').style.color = 'rgba(200, 230, 255, 0.9)';


        // 绑定事件
        const overlay = dialogElement.querySelector('.create-npc-dialog-overlay');
        const cancelBtn = dialogElement.querySelector('.btn-cancel');
        const createBtn = dialogElement.querySelector('#btn-create-npc-submit');
        const form = dialogElement.querySelector('#create-npc-form');

        const cleanup = () => {
            document.body.removeChild(dialogElement);
        };

        cancelBtn.addEventListener('click', cleanup);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                cleanup();
            }
        });

        createBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            const name = form.querySelector('#npc-name').value.trim();
            const roleType = form.querySelector('#npc-role-type').value.trim();
            const belongs = form.querySelector('#npc-belongs').value;
            const description = form.querySelector('#npc-description').value.trim();

            if (!name) {
                toastr.error('角色名称不能为空');
                return;
            }

            // 创建并显示加载浮层
            const dialogContent = overlay.querySelector('.confirm-dialog-futuristic');
            const loadingOverlay = document.createElement('div');
            loadingOverlay.className = 'dialog-loading-overlay';
            loadingOverlay.innerHTML = `
                <div class="dialog-spinner">
                    <i class="fa-solid fa-spinner fa-spin"></i>
                </div>
                <p>正在创建中...</p>
            `;
            dialogContent.appendChild(loadingOverlay);

            try {
                // 调用核心创建函数
                await createNewNPC(name, belongs, roleType, description);

                // 成功后
                toastr.success(`角色 ${name} 创建成功！`);
                cleanup();

                // 刷新角色列表
                await this.loadCharacterData();
                this.renderGridView();

            } catch (error) {
                console.error(`${this.extensionName}: 从UI创建NPC失败:`, error);
                toastr.error(`创建失败: ${error.message}`);
            } finally {
                // 移除加载浮层
                dialogContent.removeChild(loadingOverlay);
            }
        });
    }

    closeInterface() {
        if (!this.isOpen) return;

        console.log(`${this.extensionName}: 正在关闭角色宇宙管理界面...`);

        this.modalElement.classList.add('closing');

        setTimeout(() => {
            if (this.modalElement && this.modalElement.parentNode) {
                this.modalElement.parentNode.removeChild(this.modalElement);
            }
            this.modalElement = null;
            this.isOpen = false;

            // Bug修复：关闭时完全清理状态，为下次打开做准备
            this.currentCharacter = null;
            this.currentView = 'grid';
            this.selectedCharacters.clear();
            this.characterData.clear();

            console.log(`${this.extensionName}: 界面已关闭，状态已清理`);
        }, 300);
    }

    // 切换描述编辑模式 - 丝滑的编辑体验
    toggleDescriptionEdit(containerElement) {
        if (this.editingData.isEditing) {
            return;
        }

        this.startDescriptionEdit(containerElement);
    }

    // 开始编辑描述
    startDescriptionEdit(containerElement) {
        this.editingData.isEditing = true;

        // 获取当前显示容器的高度，精确计算textarea高度
        const contentHeight = containerElement.offsetHeight;
        // 只减去边框(1px * 2)的高度，保留内边距
        const adjustedHeight = Math.max(contentHeight - 2, 118); // 最小118px (120 - 2)

        // 创建textarea元素
        const textarea = document.createElement('textarea');
        textarea.className = 'description-edit-textarea';
        textarea.value = this.editingData.description;
        textarea.style.height = `${adjustedHeight}px`;

        // 失焦时保存并回到显示模式
        textarea.addEventListener('blur', () => {
            this.saveDescriptionEdit(containerElement).catch(error => {
                console.error(`${this.extensionName}: 保存描述时出错:`, error);
                console.error('❌ 保存描述失败，请稍后重试');
            });
        });

        // 隐藏整个容器，在其后插入textarea
        containerElement.style.display = 'none';
        containerElement.parentNode.insertBefore(textarea, containerElement.nextSibling);

        // 聚焦到第一个字符位置（不选择全部文本）
        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(0, 0); // 光标定位到开头
        }, 10);

        console.log(`${this.extensionName}: 开始编辑描述`);
    }

    // 保存描述编辑
    async saveDescriptionEdit(containerElement) {
        const textarea = containerElement.parentNode.querySelector('.description-edit-textarea');
        const contentElement = containerElement.querySelector('.description-content-scrollable');

        if (!textarea || !contentElement || !this.editingData.isEditing) return;

        // 更新存储的描述内容
        this.editingData.description = textarea.value;

        // 使用showdown转换Markdown为HTML
        const markdownHTML = converter ? converter.makeHtml(this.editingData.description) : this.editingData.description.replace(/\n/g, '<br>');

        // 更新显示内容
        contentElement.innerHTML = markdownHTML || '暂无描述...';

        // 移除textarea，恢复显示容器
        textarea.remove();
        containerElement.style.display = 'block';

        // 重置编辑状态
        this.editingData.isEditing = false;

        console.log(`${this.extensionName}: 保存描述编辑:`, this.editingData.description);

        // 更新本地数据并保存到服务器
        await this.updateCharacterDescription(this.currentCharacter, this.editingData.description);
    }

    // 通用的简单文本编辑函数
    startSimpleTextEdit(element, fieldName) {
        // 防止重复编辑
        if (element.querySelector('.simple-text-input') || element.querySelector('.simple-select-dropdown')) {
            return;
        }

        // 找到包含实际文本的元素
        const valueElement = element.querySelector('.badge-value') || element;
        const currentText = valueElement.textContent.trim();

        // 根据字段类型选择编辑方式
        if (fieldName === 'belongs') {
            this.createBelongsDropdown(element, valueElement, currentText, fieldName);
        } else {
            this.createTextInput(element, valueElement, currentText, fieldName);
        }
    }

    // 创建下拉菜单 (用于belongs字段)
    createBelongsDropdown(element, valueElement, currentText, fieldName) {
        // 创建下拉选择框
        const select = document.createElement('select');
        select.className = 'simple-select-dropdown';

        // 设置样式
        Object.assign(select.style, {
            background: 'rgba(0, 20, 40, 0.9)',
            border: '1px solid var(--SmartThemeEmColor, #00ffff)',
            borderRadius: '4px',
            color: 'var(--SmartThemeBodyColor, #ffffff)',
            font: 'inherit',
            padding: '4px 8px',
            width: '100%',
            outline: 'none',
            boxShadow: '0 0 8px rgba(0, 255, 255, 0.3)',
            cursor: 'pointer'
        });

        // 获取所有可选项
        const options = this.getBelongsOptions();

        // 添加选项
        options.forEach(option => {
            const optionElement = document.createElement('option');
            optionElement.value = option.value;
            optionElement.textContent = option.label;
            optionElement.selected = option.value === currentText;
            select.appendChild(optionElement);
        });

        // 保存和取消功能
        const saveEdit = async () => {
            const newValue = select.value;
            if (newValue !== currentText) {
                try {
                    valueElement.textContent = newValue;
                    await this.updateSimpleField(fieldName, newValue);
                    console.log(`${this.extensionName}: 更新字段 ${fieldName}: ${newValue}`);
                } catch (error) {
                    console.error(`${this.extensionName}: 保存字段失败:`, error);
                    valueElement.textContent = currentText; // 恢复原值
                }
            }
            select.remove();
            valueElement.style.display = '';
        };

        const cancelEdit = () => {
            select.remove();
            valueElement.style.display = '';
        };

        // 绑定事件
        select.addEventListener('blur', saveEdit);
        select.addEventListener('change', saveEdit);
        select.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveEdit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelEdit();
            }
        });

        // 替换显示元素
        valueElement.style.display = 'none';
        valueElement.parentNode.insertBefore(select, valueElement.nextSibling);

        // 聚焦
        setTimeout(() => {
            select.focus();
        }, 10);
    }

    // 创建文本输入框 (用于其他字段)
    createTextInput(element, valueElement, currentText, fieldName) {
        // 创建输入框
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'simple-text-input';
        input.value = currentText;

        // 设置样式使其融入当前设计
        Object.assign(input.style, {
            background: 'transparent',
            border: '1px solid var(--SmartThemeEmColor, #00ffff)',
            borderRadius: '4px',
            color: 'inherit',
            font: 'inherit',
            padding: '2px 6px',
            width: '100%',
            outline: 'none',
            boxShadow: '0 0 8px rgba(0, 255, 255, 0.3)'
        });

        // 保存和取消功能
        const saveEdit = async () => {
            const newValue = input.value.trim();
            if (newValue !== currentText) {
                try {
                    valueElement.textContent = newValue;
                    await this.updateSimpleField(fieldName, newValue);
                    console.log(`${this.extensionName}: 更新字段 ${fieldName}: ${newValue}`);
                } catch (error) {
                    console.error(`${this.extensionName}: 保存字段失败:`, error);
                    valueElement.textContent = currentText; // 恢复原值
                }
            }
            input.remove();
            valueElement.style.display = '';
        };

        const cancelEdit = () => {
            input.remove();
            valueElement.style.display = '';
        };

        // 绑定事件
        input.addEventListener('blur', saveEdit);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveEdit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelEdit();
            }
        });

        // 替换显示元素
        valueElement.style.display = 'none';
        valueElement.parentNode.insertBefore(input, valueElement.nextSibling);

        // 聚焦并选中文本
        setTimeout(() => {
            input.focus();
            input.select();
        }, 10);
    }

    // 获取归属选项列表
    getBelongsOptions() {
        const options = [];

        // 添加当前用户选项 - 使用SillyTavern的真实用户名
        const context = SillyTavern.getContext();
        const userName = context.name1 || 'User';

        options.push({
            value: userName,
            label: `👤 ${userName} (用户)`
        });

        // 添加所有角色名称
        for (const [id, character] of this.characterData) {
            // 跳过当前正在编辑的角色
            if (this.currentCharacter && character.id === this.currentCharacter.id) {
                continue;
            }

            options.push({
                value: character.name,
                label: `🎭 ${character.name}`
            });
        }

        // 添加一些常用的归属类型
        const commonBelongs = ['未知', '独立', '公共', '系统'];
        commonBelongs.forEach(belongs => {
            // 避免重复添加
            if (!options.some(opt => opt.value === belongs)) {
                options.push({
                    value: belongs,
                    label: `📋 ${belongs}`
                });
            }
        });

        // 按类型排序：当前用户 -> 角色 -> 其他
        return options.sort((a, b) => {
            if (a.value === userName) return -1;
            if (b.value === userName) return 1;
            if (a.label.startsWith('🎭') && !b.label.startsWith('🎭')) return -1;
            if (!a.label.startsWith('🎭') && b.label.startsWith('🎭')) return 1;
            return a.label.localeCompare(b.label);
        });
    }

    // 更新简单字段值（扩展专有字段）
    async updateSimpleField(fieldName, newValue) {
        if (!this.currentCharacter) return;

        // 更新本地扩展数据 - 这些是扩展专有的字段
        // 如 role_type（角色类型）、belongs（归属）等
        const extensionData = this.currentCharacter.extensionData;
        if (!extensionData.creation) {
            extensionData.creation = {};
        }

        switch (fieldName) {
            case 'role_type':
                extensionData.creation.role_type = newValue;
                break;
            case 'belongs':
                extensionData.creation.belongs = newValue;
                break;
            default:
                console.warn(`${this.extensionName}: 未知字段 ${fieldName}`);
                return;
        }

        // 同步到characterData Map中
        const charData = this.characterData.get(this.currentCharacter.id);
        if (charData) {
            charData.extensionData = extensionData;
        }

        console.log(`${this.extensionName}: 字段 ${fieldName} 已更新为: ${newValue}`);

        // 保存到角色文件的扩展数据
        await this.updateCharacterExtensionField(fieldName, newValue);
    }

    // 更新角色描述
    async updateCharacterDescription(character, newDescription) {
        if (!character) {
            console.error(`${this.extensionName}: 没有选择角色`);
            return;
        }

        // 更新本地数据 - 描述保存在角色卡的原生字段中，不在扩展数据中
        // 这样可以确保与ST原生编辑器的双向同步
        const charData = this.characterData.get(character.id);
        if (charData) {
            charData.description = newDescription;
        }

        console.log(`${this.extensionName}: 本地描述已更新`);

        // 保存到角色文件的原生description字段
        await this.updateCharacterNativeField('description', newDescription);
    }

    // 更新角色原生字段（如description、name等）
    async updateCharacterNativeField(fieldName, newValue) {
        if (!this.currentCharacter) {
            console.error(`${this.extensionName}: 没有当前角色`);
            return;
        }

        try {
            console.log(`${this.extensionName}: 准备保存原生字段 ${fieldName}:`, newValue);
            console.log(`${this.extensionName}: 当前角色: ${this.currentCharacter.name} (${this.currentCharacter.avatar})`);

            // 🔧 使用edit-attribute端点，这是ST专门用来编辑单个属性的API
            const saveDataRequest = {
                avatar_url: this.currentCharacter.avatar,
                ch_name: this.currentCharacter.name,  // edit-attribute需要ch_name参数
                field: fieldName,
                value: newValue
            };

            console.log(`${this.extensionName}: 保存原生字段请求数据:`, JSON.stringify(saveDataRequest, null, 2));

            // 使用edit-attribute端点
            const editResponse = await fetch('/api/characters/edit-attribute', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify(saveDataRequest),
            });

            if (!editResponse.ok) {
                throw new Error(`服务器响应错误: ${editResponse.status} ${editResponse.statusText}`);
            }

            console.log(`${this.extensionName}: 成功保存原生字段 ${fieldName} 到角色文件`);

            // 刷新SillyTavern的角色缓存以确保同步
            if (typeof getCharacters === 'function') {
                console.log(`${this.extensionName}: 刷新SillyTavern角色缓存`);
                await getCharacters();
            }

            // 显示成功提示
            console.log(`✅ ${fieldName === 'description' ? '描述' : fieldName}已保存`);

        } catch (error) {
            console.error(`${this.extensionName}: 保存角色原生字段失败:`, error);

            // 显示错误提示
            console.error(`❌ 保存${fieldName}失败: ${error.message}`);

            // 重新抛出错误以供调用者处理
            throw error;
        }
    }

    // 更新角色扩展字段（如role_type、belongs等）
    async updateCharacterExtensionField(fieldName, newValue) {
        if (!this.currentCharacter) {
            console.error(`${this.extensionName}: 没有当前角色`);
            return;
        }

        try {
            // 获取当前的扩展数据
            const currentExtensionData = this.currentCharacter.extensionData || {};
            const currentCreationData = currentExtensionData.creation || {};

            console.log(`${this.extensionName}: 准备保存字段 ${fieldName}:`, newValue);
            console.log(`${this.extensionName}: 当前角色:`, this.currentCharacter.avatar);
            console.log(`${this.extensionName}: 当前扩展数据:`, currentExtensionData);

            // 准备请求数据，保持现有数据不变，只更新指定字段
            const saveDataRequest = {
                avatar: this.currentCharacter.avatar,
                data: {
                    extensions: {
                        [this.extensionName]: {
                            creation: {
                                ...currentCreationData,
                                [fieldName]: newValue
                            }
                        }
                    }
                }
            };

            console.log(`${this.extensionName}: 保存请求数据:`, JSON.stringify(saveDataRequest, null, 2));

            // 发送到服务器
            const mergeResponse = await fetch('/api/characters/merge-attributes', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify(saveDataRequest),
            });

            if (!mergeResponse.ok) {
                throw new Error(`服务器响应错误: ${mergeResponse.status} ${mergeResponse.statusText}`);
            }

            console.log(`${this.extensionName}: 成功保存 ${fieldName} 到角色文件`);

            // 刷新SillyTavern的角色缓存以确保同步
            if (typeof getCharacters === 'function') {
                console.log(`${this.extensionName}: 刷新SillyTavern角色缓存`);
                await getCharacters();
            }

            // 显示成功提示 (暂时使用console，后续可以改为toastr)
            console.log(`✅ ${fieldName === 'description' ? '描述' : '字段'}已保存`);

        } catch (error) {
            console.error(`${this.extensionName}: 保存角色数据失败:`, error);

            // 显示错误提示 (暂时使用console，后续可以改为toastr)
            console.error(`❌ 保存失败: ${error.message}`);

            // 重新抛出错误以供调用者处理
            throw error;
        }
    }

    // 重置角色的扩展数据
    async resetExtensionData(character) {
        // 显示确认对话框
        const confirmed = await this.showConfirmDialog(
            '重置扩展数据',
            `确定要重置 "${character.name}" 的扩展数据吗？\n\n这将会：\n• 完全删除所有扩展字段数据\n• 重置为默认值\n• 此操作不可撤销`
        );

        if (!confirmed) {
            return;
        }

        try {
            console.log(`${this.extensionName}: 开始重置角色扩展数据`, character.avatar);

            // 步骤1: 查看重置前的完整角色数据
            console.log(`${this.extensionName}: === 重置前角色完整扩展数据 ===`);
            console.log('当前角色完整数据:', JSON.stringify(character, null, 2));
            console.log('当前扩展数据:', JSON.stringify(character.extensionData, null, 2));

            // 步骤2: 先完全删除扩展数据 - 设置为 null 来删除整个 key
            console.log(`${this.extensionName}: === 步骤2: 删除整个扩展数据结构 ===`);
            const deleteRequest = {
                avatar: character.avatar,
                data: {
                    extensions: {
                        [this.extensionName]: null  // 设置为 null 来删除整个 key
                    }
                }
            };

            console.log(`${this.extensionName}: 删除请求数据:`, JSON.stringify(deleteRequest, null, 2));

            const deleteResponse = await fetch('/api/characters/merge-attributes', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify(deleteRequest),
            });

            if (!deleteResponse.ok) {
                throw new Error(`删除扩展数据失败: ${deleteResponse.status} ${deleteResponse.statusText}`);
            }

            console.log(`${this.extensionName}: ✅ 成功删除扩展数据结构`);

            // 步骤3: 刷新角色数据并验证删除结果
            if (typeof getCharacters === 'function') {
                console.log(`${this.extensionName}: === 步骤3: 刷新角色数据验证删除 ===`);
                await getCharacters();

                // 重新获取角色数据验证删除效果
                const updatedCharacter = characters.find(c => c.avatar === character.avatar);
                if (updatedCharacter) {
                    console.log(`${this.extensionName}: 删除后角色扩展数据:`, JSON.stringify(updatedCharacter.data?.extensions?.[this.extensionName], null, 2));
                }
            }

            // 步骤4: 等待一下确保删除生效
            await new Promise(resolve => setTimeout(resolve, 500));

            // 步骤5: 重新创建干净的扩展数据结构
            console.log(`${this.extensionName}: === 步骤5: 重新创建扩展数据结构 ===`);
            const resetExtensionData = {
                creation: {
                    role_type: '未知',
                    belongs: '未知',
                    created_at: new Date().toISOString(),
                    version: '1.0.0'
                },
                metadata: {
                    source: 'extension-reset',
                    auto_generated: true,
                    reset_timestamp: new Date().toISOString()
                }
            };

            const createRequest = {
                avatar: character.avatar,
                data: {
                    extensions: {
                        [this.extensionName]: resetExtensionData
                    }
                }
            };

            console.log(`${this.extensionName}: 重新创建请求数据:`, JSON.stringify(createRequest, null, 2));

            const createResponse = await fetch('/api/characters/merge-attributes', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify(createRequest),
            });

            if (!createResponse.ok) {
                throw new Error(`重新创建扩展数据失败: ${createResponse.status} ${createResponse.statusText}`);
            }

            console.log(`${this.extensionName}: ✅ 成功重新创建扩展数据结构`);

            // 步骤6: 最终刷新并验证结果
            if (typeof getCharacters === 'function') {
                console.log(`${this.extensionName}: === 步骤6: 最终验证重置结果 ===`);
                await getCharacters();

                // 重新获取角色数据验证重建效果
                const finalCharacter = characters.find(c => c.avatar === character.avatar);
                if (finalCharacter) {
                    console.log(`${this.extensionName}: 重置后角色完整扩展数据:`, JSON.stringify(finalCharacter.data?.extensions?.[this.extensionName], null, 2));

                    // 正确更新本地数据 - 需要重新构建 extensionData
                    const newExtensionData = finalCharacter.data?.extensions?.[this.extensionName] || resetExtensionData;
                    character.extensionData = newExtensionData;
                    this.currentCharacter.extensionData = newExtensionData;

                    // 同时更新当前角色的完整数据
                    this.currentCharacter = finalCharacter;

                    console.log(`${this.extensionName}: 本地数据已更新，新的extensionData:`, JSON.stringify(newExtensionData, null, 2));
                }
            }

            // 刷新详情页面显示
            this.renderDetailsView();

            console.log(`${this.extensionName}: === 重置完成 ===`);
            console.log(`✅ 扩展数据已完全重置`);

        } catch (error) {
            console.error(`${this.extensionName}: 重置扩展数据失败:`, error);
            console.error(`❌ 重置失败: ${error.message}`);
        }
    }

    // 设置头像生成状态 - 全屏浮层版本
    setAvatarGenerationState(character, isGenerating) {
        console.log(`${this.extensionName}: 设置头像生成状态: ${isGenerating}`);

        if (isGenerating) {
            // 创建全屏浮层
            this.createFullScreenOverlay(character);
            console.log(`⚠️ 正在生成头像，请勿关闭界面`);
        } else {
            // 注意：这里不再自动移除浮层，浮层的移除由完成状态的按钮控制
            console.log(`✅ 头像生成状态已重置`);
        }
    }

    // 创建全屏浮层
    createFullScreenOverlay(character) {
        // 避免重复创建
        if (document.querySelector('.avatar-generation-overlay')) {
            return;
        }

        console.log(`${this.extensionName}: 创建全屏浮层`);

        const overlay = document.createElement('div');
        overlay.className = 'avatar-generation-overlay';
        overlay.innerHTML = `
            <div class="overlay-content">
                <div class="generating-spinner">
                    <i class="fa-solid fa-spinner fa-spin"></i>
                </div>
                <div class="generating-text">
                    <h3>正在生成AI头像...</h3>
                    <p>为角色 "${character.name}" 生成新头像中</p>
                    <p class="tip">请勿关闭页面，生成过程需要一些时间</p>
                </div>
            </div>
        `;

        // 样式现在通过CSS类处理，不需要内联样式

        // 添加到页面
        document.body.appendChild(overlay);

        console.log(`${this.extensionName}: 全屏浮层已创建`);
    }

    // 移除全屏浮层
    removeFullScreenOverlay() {
        const overlay = document.querySelector('.avatar-generation-overlay');
        if (!overlay) {
            return;
        }

        console.log(`${this.extensionName}: 移除全屏浮层`);

        // 添加淡出动画
        if (overlay instanceof HTMLElement) {
            overlay.style.animation = 'fadeOut 0.3s ease-out forwards';
        }

        // 延迟移除元素
        setTimeout(() => {
            if (overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }
        }, 300);

        console.log(`${this.extensionName}: 全屏浮层已移除`);
    }

    // 显示完成通知并提供刷新选项
    async sendCompletionNotification(characterName) {
        try {
            console.log(`${this.extensionName}: 显示头像生成完成通知`);

            // 查找现有的浮层
            const overlay = document.querySelector('.avatar-generation-overlay');
            if (!overlay) {
                // 如果浮层不存在，创建新的完成对话框
                const userChoice = await this.showCompletionDialog(characterName);
                if (userChoice === 'refresh') {
                    window.location.reload();
                }
                return;
            }

            // 更新浮层内容为完成状态
            this.updateOverlayToCompletionState(overlay, characterName);

        } catch (error) {
            console.error(`${this.extensionName}: 发送完成通知失败:`, error);
            console.log(`✅ 角色 "${characterName}" 的AI头像生成完成！`);
        }
    }

    // 更新浮层为完成状态
    updateOverlayToCompletionState(overlay, characterName) {
        const content = overlay.querySelector('.overlay-content');
        if (!content) return;

        // 更新HTML内容
        content.innerHTML = `
            <div class="completion-container">
                <div class="completion-icon-wrapper">
                    <div class="completion-icon">
                        <i class="fa-solid fa-check-circle"></i>
                    </div>
                    <div class="completion-glow"></div>
                </div>
                <div class="completion-text">
                    <h3 class="completion-title">头像生成完成！</h3>
                    <p class="completion-subtitle">角色 "${characterName}" 的AI头像已成功生成</p>
                    <div class="completion-decorative-line"></div>
                    <p class="completion-tip">建议刷新页面以查看新头像</p>
                </div>
                <div class="completion-actions">
                    <button class="btn-completion refresh-btn">
                        <div class="btn-inner">
                            <i class="fa-solid fa-refresh"></i>
                            <span>刷新页面</span>
                        </div>
                        <div class="btn-glow"></div>
                    </button>
                    <button class="btn-completion close-btn">
                        <div class="btn-inner">
                            <i class="fa-solid fa-times"></i>
                            <span>关闭</span>
                        </div>
                        <div class="btn-glow"></div>
                    </button>
                </div>
            </div>
        `;

        // 样式现在通过CSS类处理，只需要绑定事件
        const refreshBtn = content.querySelector('.refresh-btn');
        const closeBtn = content.querySelector('.close-btn');

        refreshBtn?.addEventListener('click', () => {
            window.location.reload();
        });

        closeBtn?.addEventListener('click', () => {
            this.removeFullScreenOverlay();
        });

        console.log(`${this.extensionName}: 浮层已更新为完成状态`);
    }

    // 显示完成对话框
    async showCompletionDialog(characterName) {
        return new Promise((resolve) => {
            // 创建对话框元素
            const dialogElement = document.createElement('div');
            dialogElement.className = 'completion-dialog-overlay';
            dialogElement.innerHTML = `
                <div class="completion-dialog">
                    <div class="completion-dialog-header">
                        <i class="fa-solid fa-check-circle" style="color: #00ff00; margin-right: 8px;"></i>
                        <h3>头像生成完成</h3>
                    </div>
                    <div class="completion-dialog-content">
                        <p>角色 "${characterName}" 的AI头像已成功生成！</p>
                        <p>建议刷新页面以查看新头像。</p>
                    </div>
                    <div class="completion-dialog-actions">
                        <button class="btn-completion refresh-btn">
                            <i class="fa-solid fa-refresh"></i>
                            刷新页面
                        </button>
                        <button class="btn-completion close-btn">
                            <i class="fa-solid fa-times"></i>
                            关闭
                        </button>
                    </div>
                </div>
            `;

            // 添加样式
            dialogElement.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.5);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 10000;
                backdrop-filter: blur(5px);
            `;

            const dialog = dialogElement.querySelector('.completion-dialog');
            if (dialog instanceof HTMLElement) {
                dialog.style.cssText = `
                    background: #2a2a2a;
                    border-radius: 12px;
                    padding: 24px;
                    min-width: 400px;
                    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                `;
            }

            const header = dialogElement.querySelector('.completion-dialog-header');
            if (header instanceof HTMLElement) {
                header.style.cssText = `
                    display: flex;
                    align-items: center;
                    margin-bottom: 16px;
                    color: #ffffff;
                    font-size: 18px;
                `;
            }

            const content = dialogElement.querySelector('.completion-dialog-content');
            if (content instanceof HTMLElement) {
                content.style.cssText = `
                    color: #cccccc;
                    margin-bottom: 24px;
                    line-height: 1.5;
                `;
            }

            const actions = dialogElement.querySelector('.completion-dialog-actions');
            if (actions instanceof HTMLElement) {
                actions.style.cssText = `
                    display: flex;
                    gap: 12px;
                    justify-content: flex-end;
                `;
            }

            const buttons = dialogElement.querySelectorAll('.btn-completion');
            buttons.forEach(btn => {
                if (btn instanceof HTMLElement) {
                    btn.style.cssText = `
                        padding: 8px 16px;
                        border: 1px solid rgba(255, 255, 255, 0.2);
                        border-radius: 6px;
                        background: rgba(60, 60, 60, 0.8);
                        color: #ffffff;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        transition: all 0.2s ease;
                    `;
                }
            });

            // 添加悬停效果
            buttons.forEach(btn => {
                if (btn instanceof HTMLElement) {
                    btn.addEventListener('mouseenter', () => {
                        btn.style.background = 'rgba(80, 80, 80, 0.9)';
                    });
                    btn.addEventListener('mouseleave', () => {
                        btn.style.background = 'rgba(60, 60, 60, 0.8)';
                    });
                }
            });

            // 添加事件监听器
            const refreshBtn = dialogElement.querySelector('.refresh-btn');
            const closeBtn = dialogElement.querySelector('.close-btn');

            refreshBtn.addEventListener('click', () => {
                document.body.removeChild(dialogElement);
                resolve('refresh');
            });

            closeBtn.addEventListener('click', () => {
                document.body.removeChild(dialogElement);
                resolve('close');
            });

            // 点击背景关闭
            dialogElement.addEventListener('click', (e) => {
                if (e.target === dialogElement) {
                    document.body.removeChild(dialogElement);
                    resolve('close');
                }
            });

            // 添加到页面
            document.body.appendChild(dialogElement);
        });
    }

    // 更换角色头像（AI生成）
    async changeCharacterAvatar(character) {
        try {
            console.log(`${this.extensionName}: 开始为角色 ${character.name} 生成新头像`);

            // 确认对话框
            const confirmed = await this.showConfirmDialog(
                '生成新头像',
                `确定要为 "${character.name}" 生成新的AI头像吗？\n\n• 将基于角色描述生成全新头像\n• 这将会替换现有的角色头像文件\n• 此操作不可撤销\n• 生成过程中请勿关闭此界面`
            );

            if (!confirmed) {
                return;
            }

            // 1. 禁用关闭功能并设置生成状态
            this.setAvatarGenerationState(character, true);

            console.log(`${this.extensionName}: 正在分析角色描述并生成头像提示语...`);

            // 1. 首先用LLM分析角色描述，生成图像提示语
            const imagePrompt = await this.generateImagePromptFromCharacter(character);
            if (!imagePrompt) {
                throw new Error('无法生成图像提示语');
            }

            console.log(`${this.extensionName}: 生成的图像提示语:`, imagePrompt);

            // 2. 使用生成的提示语调用/imagine生成头像
            console.log(`${this.extensionName}: 正在生成头像图像...`);
            const avatarUrl = await generateAvatar(imagePrompt, this.extensionName);

            if (!avatarUrl) {
                throw new Error('头像生成失败');
            }

            console.log(`${this.extensionName}: 头像生成成功:`, avatarUrl);

            // 3. 获取当前角色的完整数据
            const currentCharData = await this.getCompleteCharacterData(character);
            if (!currentCharData) {
                throw new Error('无法获取角色完整数据');
            }
            console.log(`${this.extensionName}: 生成新角色前的当前角色完整数据:`, JSON.stringify(currentCharData, null, 2));
            // 4. 下载生成的头像并转换为File对象
            const avatarFile = await this.downloadImageAsFile(avatarUrl, `${character.name}_avatar.png`);

            // 5. 准备FormData以重新创建角色
            const formData = new FormData();

            // 设置角色基本信息
            formData.append('chat', currentCharData.chat || '');
            formData.append('ch_name', currentCharData.data.name);
            formData.append('description', currentCharData.data.description || '');
            formData.append('personality', currentCharData.data.personality || '');
            formData.append('scenario', currentCharData.data.scenario || '');
            formData.append('first_mes', currentCharData.data.first_mes || '');
            formData.append('mes_example', currentCharData.data.mes_example || '');
            formData.append('creator_notes', currentCharData.data.creator_notes || '');
            formData.append('system_prompt', currentCharData.data.system_prompt || '');
            formData.append('post_history_instructions', currentCharData.data.post_history_instructions || '');
            formData.append('tags', currentCharData.data.tags || []);
            formData.append('creator', currentCharData.data.creator || '');
            formData.append('character_version', currentCharData.data.character_version || '');
            // formData.append('alternate_greetings', currentCharData.data.alternate_greetings || []);
            // formData.append('group_only_greetings', currentCharData.data.group_only_greetings || []);

            // 添加其他必需字段
            // formData.append('world', currentCharData.data.extensions.world || '');
            // formData.append('fav', String(currentCharData.data.extensions.fav || false));
            // formData.append('talkativeness', String(currentCharData.data.extensions.talkativeness || '0.5'));

            // 添加新的头像文件
            formData.append('avatar', avatarFile);

            // 保持现有的文件名
            formData.append('file_name', character.avatar.replace('.png', ''));

            // 添加扩展数据
            if (currentCharData.data && currentCharData.data.extensions) {
                formData.append('extensions', JSON.stringify(currentCharData.data.extensions));
            }

            // 添加其他问候语
            if (currentCharData.data && currentCharData.data.alternate_greetings) {
                currentCharData.data.alternate_greetings.forEach(greeting => {
                    formData.append('alternate_greetings', greeting);
                });
            }

            console.log(`${this.extensionName}: 准备重新创建角色文件...`);

            // 调试：显示FormData的内容
            console.log(`${this.extensionName}: 准备发送的FormData:`);
            for (let [key, value] of formData.entries()) {
                if (key === 'avatar') {
                    console.log(`  ${key}: [File对象] ${value instanceof File ? value.name : 'unknown'} (${value instanceof File ? value.size : 'unknown'} bytes)`);
                } else if (key === 'extensions') {
                    console.log(`  ${key}: ${value ? '[JSON数据]' : '[空]'}`);
                } else {
                    console.log(`  ${key}: ${value || '[空]'}`);
                }
            }

            // 6. 调用创建角色API（这会覆盖现有文件）
            const response = await fetch('/api/characters/create', {
                method: 'POST',
                headers: getRequestHeaders({ omitContentType: true }),
                body: formData,
            });

            console.log(`${this.extensionName}: 服务器响应状态: ${response.status} ${response.statusText}`);

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`${this.extensionName}: 服务器错误响应:`, errorText);
                throw new Error(`服务器响应错误: ${response.status} ${response.statusText} - ${errorText}`);
            }

            // 检查响应内容类型
            const contentType = response.headers.get('content-type');
            console.log(`${this.extensionName}: 响应内容类型:`, contentType);

            // /api/characters/create 返回的是文本，不是JSON
            const result = await response.text();
            console.log(`${this.extensionName}: 头像更换成功，新的avatarId:`, result);

            // 刷新SillyTavern的角色缓存
            if (typeof getCharacters === 'function') {
                console.log(`${this.extensionName}: 刷新SillyTavern角色缓存`);
                await getCharacters();
            }

            // 刷新当前界面
            await this.loadCharacterData();
            this.renderDetailsView();

            // 直接发送完成通知（不重置状态，保持浮层显示）
            await this.sendCompletionNotification(character.name);

            console.log(`✅ AI头像生成并更换成功`);

        } catch (error) {
            console.error(`${this.extensionName}: AI生成头像失败:`, error);
            console.error(`❌ 头像生成失败: ${error.message}`);

            // 确保在错误情况下移除浮层
            this.removeFullScreenOverlay();
        }
    }

    // 根据角色描述生成图像提示语
    async generateImagePromptFromCharacter(character) {
        try {
            console.log(`${this.extensionName}: 正在为角色 ${character.name} 生成图像提示语...`);

            // 获取设置中的提示语模板
            const promptTemplate = extension_settings[this.extensionName]?.existing_character_avatar_prompt ||
                `Analyze the character {{name}} based on their description and generate a detailed image prompt for their portrait:

Character Description:
{{description}}

Output only a detailed image prompt for generating a portrait of this character, including their appearance, clothing style, pose, and artistic style. The prompt should be in English and suitable for AI image generation.`;

            // 替换模板中的变量
            const prompt = promptTemplate
                .replace(/\{\{name\}\}/g, character.name)
                .replace(/\{\{description\}\}/g, character.description || '没有描述信息');

            console.log(`${this.extensionName}: 发送给LLM的提示语:`, prompt);

            // 调用LLM生成图像提示语
            const response = await generateQuietPrompt(prompt);

            if (!response) {
                throw new Error('LLM未返回有效响应');
            }

            // 清理响应，提取实际的图像提示语
            const imagePrompt = response.trim()
                .replace(/^["']|["']$/g, '') // 移除首尾引号
                .replace(/\n/g, ' ') // 将换行替换为空格
                .trim();

            if (!imagePrompt) {
                throw new Error('生成的图像提示语为空');
            }

            console.log(`${this.extensionName}: LLM生成的图像提示语:`, imagePrompt);
            return imagePrompt;

        } catch (error) {
            console.error(`${this.extensionName}: 生成图像提示语失败:`, error);
            return null;
        }
    }

    // 从URL下载图像并转换为File对象（包含缩放处理）
    async downloadImageAsFile(imageUrl, fileName) {
        try {
            console.log(`${this.extensionName}: 正在下载和处理图像:`, imageUrl);

            // 使用从index.js导入的downloadAvatar函数，它会处理下载和缩放
            // 传递this.extensionName以确保正确访问设置
            const resizedBlob = await downloadAvatar(imageUrl, this.extensionName);

            if (!resizedBlob) {
                throw new Error('无法下载或处理图像');
            }

            // 将Blob转换为File对象
            const file = new File([resizedBlob], fileName, { type: resizedBlob.type || 'image/png' });

            console.log(`${this.extensionName}: 图像下载和处理完成:`, fileName, file.size, 'bytes');
            return file;

        } catch (error) {
            console.error(`${this.extensionName}: 下载图像失败:`, error);
            throw error;
        }
    }

    // 获取角色的完整数据（包括PNG中的原始数据）
    async getCompleteCharacterData(character) {
        try {
            const response = await fetch('/api/characters/get', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify({
                    avatar_url: character.avatar
                }),
            });

            if (!response.ok) {
                throw new Error(`获取角色数据失败: ${response.status} ${response.statusText}`);
            }

            const characterData = await response.json();
            console.log(`${this.extensionName}: 获取到完整角色数据:`, characterData);

            return characterData;

        } catch (error) {
            console.error(`${this.extensionName}: 获取角色完整数据失败:`, error);
            return null;
        }
    }

    // 显示确认对话框
    async showConfirmDialog(title, message) {
        return new Promise((resolve) => {
            // 创建对话框HTML
            const dialogHTML = `
                <div class="confirm-dialog-overlay">
                    <div class="confirm-dialog-futuristic">
                        <div class="dialog-header">
                            <h3 class="dialog-title">${title}</h3>
                        </div>
                        <div class="dialog-content">
                            <p class="dialog-message">${message.replace(/\n/g, '<br>')}</p>
                        </div>
                        <div class="dialog-actions">
                            <button class="btn-dialog btn-cancel">取消</button>
                            <button class="btn-dialog btn-confirm">确认</button>
                        </div>
                    </div>
                </div>
            `;

            // 添加到页面
            const dialogElement = document.createElement('div');
            dialogElement.innerHTML = dialogHTML;
            document.body.appendChild(dialogElement);

            // 绑定事件
            const overlay = dialogElement.querySelector('.confirm-dialog-overlay');
            const cancelBtn = dialogElement.querySelector('.btn-cancel');
            const confirmBtn = dialogElement.querySelector('.btn-confirm');

            const cleanup = () => {
                document.body.removeChild(dialogElement);
            };

            cancelBtn.addEventListener('click', () => {
                cleanup();
                resolve(false);
            });

            confirmBtn.addEventListener('click', () => {
                cleanup();
                resolve(true);
            });

            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    cleanup();
                    resolve(false);
                }
            });
        });
    }
}
