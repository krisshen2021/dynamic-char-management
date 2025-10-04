# Dynamic Character Management

A SillyTavern extension for intelligent character management and AI-powered avatar generation. Provides a comprehensive character universe manager with dynamic NPC creation and automated avatar generation capabilities.

English | [简体中文](README_CN.md)

> **⚠️ Development Status**: This extension is currently under active development. Some features may be incomplete or subject to change.

## 🌟 Features

### Character Universe Manager ✅
- **Visual Character Management**: Grid and detail view modes for managing all characters
- **CRUD Operations**: Create, read, update, and delete character data
- **Extension Field Support**: Custom fields for role types, relationships, and metadata
- **Batch Operations**: Multi-select and batch editing capabilities
- **Search and Filter**: Quick search and filtering by tags and attributes

### AI Avatar Generation 🚀
- **Automatic Avatar Creation**: Generate character avatars from descriptions
- **LLM-Powered Prompts**: AI analyzes character descriptions to create optimal image prompts
- **Smart Image Processing**: Automatic resizing and optimization
- **Full-Screen Overlay**: Elegant generation progress display
- **Existing Character Support**: Regenerate avatars for existing characters

### Dynamic NPC Creation
- **Regex Triggering**: Create NPCs via pattern matching in chat messages
- **Slash Commands**: `/newnpc` command for manual NPC creation
- **Template-Based Generation**: Customizable prompts for consistent NPC creation
- **Automatic Tagging**: Auto-assign tags and categories to new characters

## 📋 Requirements

- SillyTavern (latest version recommended)
- AI image generation backend (ComfyUI or compatible)
- LLM API for prompt generation
- Character card support enabled

## 🔧 Installation

1. Copy the entire `dynamic-char-management` folder to your SillyTavern extensions directory:
   ```
   SillyTavern/public/scripts/extensions/third-party/
   ```

2. Restart SillyTavern or reload the page

3. The extension will automatically load and appear in the Extensions settings panel

## 💡 Usage

### Character Universe Manager

**Open the Manager:**
- Use the slash command: `/charmanage` or `/cm`
- Or access via the extension menu

**Grid View:**
- Browse all characters in a visual grid
- Click on a character card to view details
- Use multi-select for batch operations

**Detail View:**
- View and edit character information
- Update native fields (name, description, personality)
- Manage extension fields (role type, belongs to, metadata)
- Regenerate character avatars

### Creating New NPCs

**Method 1: Regex Pattern in Chat**
```
[newnpc:name=Amanda; belongs=Kris; role_type=bodyguard; description=loyal and skilled]
```

**Method 2: Slash Command**
```
/newnpc name=Amanda belongs=Kris role_type=bodyguard description="loyal bodyguard"
```

The extension will:
1. Use LLM to generate complete character profile
2. Generate an image prompt from the character description
3. Create avatar using AI image generation
4. Save the character with all metadata

### Regenerating Avatars

**For Existing Characters:**
1. Open the Character Universe Manager
2. Select a character
3. Click "Regenerate Avatar" button
4. Wait for AI generation to complete
5. Avatar is automatically updated

## ⚙️ Configuration

Navigate to **Extensions** → **[Muffin] Dynamic Character Management** to configure:

### New Character Generation Settings

- **NPC Creation Prompt**: Template for generating NPC data
  - Placeholders: `{{name}}`, `{{belongs}}`, `{{role_type}}`, `{{description}}`
  - Defines the structure of generated NPCs
  
- **Detection Pattern**: Regex pattern for auto-detection
  - Matches NPC creation patterns in chat messages
  - Default: `\[newnpc:name=([^;]+);\s*belongs=([^;]+);\s*role_type=([^;]+)(?:;\s*description=([^\]]+))?\]`

- **Avatar Generation Settings**:
  - **Width**: Default 864px
  - **Height**: Default 1280px
  - Images automatically resized to compensate for upscaling

- **Default Greeting**: First message template
  - Uses `{{name}}` placeholder
  - Default: `*{{name}} appears before you*`

### Existing Character Avatar Regeneration

- **Avatar Prompt Template**: Template for generating image prompts
  - Analyzes character description using LLM
  - Creates detailed portrait prompts
  - Placeholders: `{{name}}`, `{{description}}`

## 🎯 Use Cases

1. **Dynamic Storytelling**: Create NPCs on-the-fly during conversations
2. **Character Management**: Organize and manage large character databases
3. **Visual Consistency**: Generate consistent character avatars
4. **World Building**: Track character relationships and attributes
5. **Batch Updates**: Update multiple characters simultaneously

## 🔍 Technical Details

- **Extension Name**: `dynamic-char-management`
- **Version**: 1.0.0 (Development)
- **Author**: Kris
- **Loading Order**: 55

### Architecture

- **index.js**: Main extension logic, NPC creation, avatar generation
- **character-universe-manager.js**: Visual interface and character CRUD operations
- **settings.html**: Configuration UI
- **style.css**: UI styling
- **V2_COMPLIANCE_GUIDE.md**: Character Card v2 specification compliance
- **开发进度总结.md**: Development progress (Chinese)

### Key Components

1. **Character Universe Manager Class**
   - Grid and detail view rendering
   - Character data management
   - Extension field support
   - Batch operations

2. **Avatar Generation System**
   - LLM-powered prompt generation
   - Image download and processing
   - Full-screen overlay UI
   - State management

3. **NPC Creation Pipeline**
   - Regex pattern matching
   - LLM-based profile generation
   - Avatar generation integration
   - Character card creation

### Character Card v2 Compliance

This extension follows the [Character Card v2 specification](https://github.com/malfoyslastname/character-card-spec-v2):

- **Core fields**: Stored in standard v2 format
- **Extension data**: Stored in `extensions.dynamic-char-management`
- **No conflicts**: Extension fields don't overlap with core fields

## 🐛 Known Issues & Limitations

### Current Development Status

- ✅ Character Universe Manager: **Stable**
- ✅ Avatar Generation: **Recently refactored, stable**
- 🚧 Batch operations: **Partially implemented**
- 🚧 Relationship management: **In development**
- 🚧 Advanced filtering: **Planned**

### Known Issues

1. **Avatar generation may fail** if image backend is not configured
2. **Large character databases** may experience slow loading
3. **Multi-select persistence** resets on interface close
4. **Some UI elements** may not be fully responsive on mobile

## 📝 Changelog

### Version 1.0.0 (Development)
- Initial release with core functionality
- Character Universe Manager implementation
- AI avatar generation system
- Dynamic NPC creation via regex and commands
- Character Card v2 compliance
- Full-screen overlay for generation progress
- Image resizing and optimization

### Recent Updates (2025-08-12)
- Major refactor of avatar generation system
- Improved full-screen overlay implementation
- CSS and JavaScript separation
- Fixed race conditions in avatar generation
- Enhanced state management

## 🤝 Contributing

This extension is under active development. Contributions are welcome!

- Report bugs and issues
- Suggest new features
- Submit pull requests
- Improve documentation

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👤 Author

**Kris**

## 🙏 Acknowledgments

- SillyTavern development team for the extensible architecture
- The SillyTavern community for feedback and testing
- Character Card v2 specification contributors

## 💡 Roadmap

- [ ] Complete batch operation features
- [ ] Advanced relationship mapping
- [ ] Character import/export functionality
- [ ] Enhanced filtering and sorting
- [ ] Mobile UI improvements
- [ ] Character history tracking
- [ ] Backup and restore capabilities

## 📚 Additional Documentation

- [V2_COMPLIANCE_GUIDE.md](V2_COMPLIANCE_GUIDE.md) - Character Card v2 specification compliance guide
- [开发进度总结.md](开发进度总结.md) - Development progress summary (Chinese)

---

**Note**: This is a third-party extension under active development and is not officially maintained by the SillyTavern team.
