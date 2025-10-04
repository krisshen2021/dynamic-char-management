# Character Card v2 规范遵循指南

## 🎯 核心原则

根据 [Character Card v2 规范](https://github.com/malfoyslastname/character-card-spec-v2/blob/main/spec_v2.md)，我们的扩展应该：

### ✅ 正确做法

1. **使用标准v2字段用于核心数据**
   ```javascript
   // 角色创建FormData - 符合v2规范
   formData.append('ch_name', npcData.name);         // → data.name
   formData.append('description', npcData.profile);  // → data.description
   formData.append('first_mes', firstMessage);       // → data.first_mes
   ```

2. **将扩展特有数据存储在 extensions 中**
   ```javascript
   // 扩展数据结构 - 避免与核心字段冲突
   const extensionData = {
       creation: {
           role_type: roleType,    // ✅ 不是核心字段
           belongs: belongs,       // ✅ 不是核心字段
           created_at: timestamp,  // ✅ 不是核心字段
           version: '1.0'         // ✅ 不是核心字段
       }
   };
   ```

### ❌ 避免的做法

1. **不要在扩展数据中使用v1/v2核心字段名**
   ```javascript
   // ❌ 错误：在扩展中使用核心字段名
   const badExtensionData = {
       name: '...',        // ❌ 核心字段，会导致冲突
       description: '...', // ❌ 核心字段，会导致冲突
       personality: '...', // ❌ 核心字段，会导致冲突
   };
   ```

## 📋 Character Card v2 核心字段列表

根据规范，以下字段为**核心字段**，不应在扩展数据中使用相同名称：

### 必需字段 (Required)
- `name`
- `description`
- `personality`
- `scenario`
- `first_mes`
- `mes_example`

### v2新增字段 (New in v2)
- `creator_notes`
- `system_prompt`
- `post_history_instructions`
- `alternate_greetings`
- `character_book`
- `tags`
- `creator`
- `character_version`

### 保留字段 (Reserved)
- `extensions` (用于扩展数据)

## 🔧 我们的扩展实现

### 当前角色创建流程
```javascript
// 1. 创建角色卡（使用标准字段）
formData.append('ch_name', npcData.name);
formData.append('description', npcData.profile);
// ... 其他标准字段

// 2. 添加扩展数据（存储在 data.extensions.dynamic-char-management）
const extensionData = {
    creation: {
        role_type: roleType,  // ✅ 扩展特有字段
        belongs: belongs,     // ✅ 扩展特有字段
        // ... 其他扩展字段
    }
};
```

### 数据存储位置
```
角色数据结构：
{
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data: {
        // v2 核心字段
        name: "角色名",
        description: "角色描述",
        first_mes: "第一条消息",
        // ...
        
        // 扩展数据
        extensions: {
            "dynamic-char-management": {
                creation: {
                    role_type: "bodyguard",
                    belongs: "Kris",
                    created_at: "2025-08-11T...",
                    version: "1.0"
                },
                status: { ... },
                metadata: { ... }
            }
        }
    }
}
```

## 🚫 字段命名规范

为避免与核心字段冲突，我们的扩展字段应该：

1. **使用描述性前缀**
   - `role_type` 而不是 `type`
   - `belongs_to` 而不是 `belongs`

2. **使用扩展特有的命名**
   - `created_at` 而不是 `create_date`
   - `last_interaction` 而不是 `last_chat`

3. **避免通用名称**
   - 不使用 `data`, `info`, `content` 等通用名称

## ✅ 验证清单

在开发新功能时，确保：

- [ ] FormData使用标准v2字段名
- [ ] 扩展数据不包含核心字段名
- [ ] 扩展字段使用描述性命名
- [ ] 测试时无"Spec v2 data mismatch"警告

## 标准v2字段参考

type TavernCardV2 = {
  spec: 'chara_card_v2'
  spec_version: '2.0' // May 8th addition
  data: {
    name: string
    description: string
    personality: string
    scenario: string
    first_mes: string
    mes_example: string

    // New fields start here
    creator_notes: string
    system_prompt: string
    post_history_instructions: string
    alternate_greetings: Array<string>
    character_book?: CharacterBook

    // May 8th additions
    tags: Array<string>
    creator: string
    character_version: string
    extensions: Record<string, any>
  }
}

/**
 * ? as in `name?: string` means the `name` property may be absent from the JSON
 * (aka this property is optional)
 * OPTIONAL PROPERTIES ARE ALLOWED TO BE UNSUPPORTED BY EDITORS AND DISREGARDED BY
 * FRONTENDS, however they must never be destroyed if already in the data.
 *
 * the `extensions` properties may contain arbitrary key-value pairs, but you are encouraged
 * to namespace the keys to prevent conflicts, and you must never destroy
 * unknown key-value pairs from the data. `extensions` is mandatory and must
 * default to `{}`. `extensions` exists for the character book itself, and for
 * each entry.
 **/
type CharacterBook = {
  name?: string
  description?: string
  scan_depth?: number // agnai: "Memory: Chat History Depth"
  token_budget?: number // agnai: "Memory: Context Limit"
  recursive_scanning?: boolean // no agnai equivalent. whether entry content can trigger other entries
  extensions: Record<string, any>
  entries: Array<{
    keys: Array<string>
    content: string
    extensions: Record<string, any>
    enabled: boolean
    insertion_order: number // if two entries inserted, lower "insertion order" = inserted higher
    case_sensitive?: boolean

    // FIELDS WITH NO CURRENT EQUIVALENT IN SILLY
    name?: string // not used in prompt engineering
    priority?: number // if token budget reached, lower priority value = discarded first

    // FIELDS WITH NO CURRENT EQUIVALENT IN AGNAI
    id?: number // not used in prompt engineering
    comment?: string // not used in prompt engineering
    selective?: boolean // if `true`, require a key from both `keys` and `secondary_keys` to trigger the entry
    secondary_keys?: Array<string> // see field `selective`. ignored if selective == false
    constant?: boolean // if true, always inserted in the prompt (within budget limit)
    position?: 'before_char' | 'after_char' // whether the entry is placed before or after the character defs
  }>
}

---

**总结：** 通过严格遵循v2规范，将核心数据存储在标准字段中，将扩展特有数据存储在extensions中，我们可以避免数据冲突并确保与SillyTavern的完全兼容。
