# Phase 2: Rust Scanner Engine

## Context Links
- [Plan Overview](plan.md)
- [Research: Tauri/Rust](research/researcher-01-tauri-rust-backend.md)
- [Phase 1: Scaffolding](phase-1-scaffolding.md)

## Overview
Build the Rust backend scanner that reads `~/.claude/` (global) and project `.claude/` (local) directories. Parse all config file types (skills, commands, agents, hooks, workflows, output-styles, plugins, MCP servers). Build in-memory registry. Expose via IPC commands. Set up file watcher for live updates.

## Key Insights
- `~/.claude/` structure: `skills/`, `commands/`, `agents/`, `hooks/`, `workflows/`, `output-styles/`, `plugins/`, `mcp.json`
- Skills/commands/agents: Markdown files with YAML frontmatter
- Hooks: `.cjs` files exporting JS objects (parse with regex, not execution)
- Workflows: `.yaml` files
- MCP config: `mcp.json` (JSON)
- Settings: `settings.json` (JSON)
- Use `gray_matter` for frontmatter, `serde_json`/`serde_yaml` for structured files
- `notify-debouncer-full` for file watching with 500ms debounce

## Requirements
- Scan global `~/.claude/` directory recursively
- Scan optional local project `.claude/` directory
- Parse 8 component types into typed Rust structs
- Build unified registry accessible via IPC
- File watcher emits events to frontend on changes
- Handle missing/malformed files gracefully (log warning, skip)
- Provide IPC commands: `scan_directory`, `get_registry`, `get_config_item`, `read_file`, `write_file`

## Architecture

### Data Model (Rust Structs)

```rust
// src-tauri/src/scanner/types.rs

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ComponentType {
    Skill,
    Command,
    Agent,
    Hook,
    Workflow,
    OutputStyle,
    Plugin,
    McpServer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    Global,
    Local,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigItem {
    pub id: String,                          // unique: "{scope}:{type}:{name}"
    pub name: String,                        // display name from frontmatter or filename
    pub component_type: ComponentType,
    pub scope: Scope,
    pub file_path: PathBuf,
    pub relative_path: String,               // relative to .claude/
    pub content: String,                     // raw file content
    pub metadata: ConfigMetadata,
    pub is_valid: bool,
    pub validation_errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigMetadata {
    pub frontmatter: Option<HashMap<String, serde_json::Value>>,
    pub description: Option<String>,
    pub version: Option<String>,
    pub dependencies: Vec<String>,
    pub file_size: u64,
    pub modified_at: u64,                    // unix timestamp
    pub created_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Registry {
    pub items: Vec<ConfigItem>,
    pub global_path: PathBuf,
    pub local_path: Option<PathBuf>,
    pub last_scan: u64,
}
```

### Module Structure

```
src-tauri/src/
├── scanner/
│   ├── mod.rs              # Scanner orchestrator
│   ├── types.rs            # ConfigItem, Registry, enums
│   ├── frontmatter.rs      # YAML frontmatter parser (skills, commands, agents, styles)
│   ├── json_parser.rs      # JSON parser (mcp.json, settings.json, plugins)
│   ├── hook_parser.rs      # CJS hook file parser (regex-based)
│   ├── yaml_parser.rs      # YAML parser (workflows)
│   └── registry.rs         # Registry builder + query methods
├── watcher/
│   ├── mod.rs              # File watcher setup + event emission
│   └── events.rs           # Typed watcher events
├── config/
│   ├── mod.rs
│   ├── reader.rs           # Read file with type detection
│   ├── writer.rs           # Write with validation + backup
│   └── backup.rs           # .bak file creation
├── state.rs                # AppState (Mutex<Registry>, Debouncer)
├── commands.rs             # All #[tauri::command] functions
├── lib.rs                  # Plugin registration
└── main.rs                 # Entry point
```

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `src-tauri/src/scanner/mod.rs` | create | Scanner orchestrator |
| `src-tauri/src/scanner/types.rs` | create | Data model structs |
| `src-tauri/src/scanner/frontmatter.rs` | create | YAML frontmatter parser |
| `src-tauri/src/scanner/json_parser.rs` | create | JSON file parser |
| `src-tauri/src/scanner/hook_parser.rs` | create | CJS hook regex parser |
| `src-tauri/src/scanner/yaml_parser.rs` | create | YAML workflow parser |
| `src-tauri/src/scanner/registry.rs` | create | Registry builder |
| `src-tauri/src/watcher/mod.rs` | create | File watcher |
| `src-tauri/src/watcher/events.rs` | create | Watcher event types |
| `src-tauri/src/config/mod.rs` | create | Config module |
| `src-tauri/src/config/reader.rs` | create | File reader |
| `src-tauri/src/config/writer.rs` | create | File writer with validation |
| `src-tauri/src/config/backup.rs` | create | Backup before write |
| `src-tauri/src/state.rs` | create | AppState struct |
| `src-tauri/src/commands.rs` | create | IPC command handlers |
| `src-tauri/src/lib.rs` | modify | Register commands + state |

## Implementation Steps

### 1. Create types.rs with data model
Define all structs from Architecture section above. Include `impl` blocks for `ConfigItem::new()` and `Registry::new()`.

### 2. Implement frontmatter parser
```rust
// src-tauri/src/scanner/frontmatter.rs
use gray_matter::{Matter, engine::YAML};
use std::collections::HashMap;

pub fn parse_frontmatter(content: &str) -> Result<(HashMap<String, serde_json::Value>, String), String> {
    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(content);

    let data = match parsed.data {
        Some(pod) => {
            // Convert gray_matter Pod to serde_json::Value
            let json_str = serde_json::to_string(&pod).map_err(|e| e.to_string())?;
            serde_json::from_str(&json_str).unwrap_or_default()
        }
        None => HashMap::new(),
    };

    Ok((data, parsed.content))
}
```

### 3. Implement hook parser (regex-based)
```rust
// src-tauri/src/scanner/hook_parser.rs
use regex::Regex;
use std::collections::HashMap;

/// Extract metadata from CJS hook files without executing them.
/// Looks for: module.exports = { event: "...", matcher: "...", ... }
pub fn parse_hook_file(content: &str) -> HashMap<String, serde_json::Value> {
    let mut meta = HashMap::new();

    // Match key-value pairs in module.exports object
    let re = Regex::new(r#"(\w+)\s*:\s*["']([^"']+)["']"#).unwrap();
    for cap in re.captures_iter(content) {
        meta.insert(
            cap[1].to_string(),
            serde_json::Value::String(cap[2].to_string()),
        );
    }

    meta
}
```

Add `regex = "1"` to Cargo.toml dependencies.

### 4. Implement JSON and YAML parsers
```rust
// json_parser.rs - straightforward serde_json::from_str
// yaml_parser.rs - straightforward serde_yaml::from_str
// Both return HashMap<String, serde_json::Value>
```

### 5. Build scanner orchestrator

```rust
// src-tauri/src/scanner/mod.rs
pub mod types;
pub mod frontmatter;
pub mod json_parser;
pub mod hook_parser;
pub mod yaml_parser;
pub mod registry;

use std::path::{Path, PathBuf};
use types::*;

pub fn scan_directory(base_path: &Path, scope: Scope) -> Vec<ConfigItem> {
    let mut items = Vec::new();

    let scan_dirs = vec![
        ("skills", ComponentType::Skill),
        ("commands", ComponentType::Command),
        ("agents", ComponentType::Agent),
        ("hooks", ComponentType::Hook),
        ("workflows", ComponentType::Workflow),
        ("output-styles", ComponentType::OutputStyle),
        ("plugins", ComponentType::Plugin),
    ];

    for (dir_name, comp_type) in scan_dirs {
        let dir_path = base_path.join(dir_name);
        if dir_path.exists() {
            items.extend(scan_component_dir(&dir_path, &comp_type, &scope));
        }
    }

    // Special case: mcp.json at root
    let mcp_path = base_path.join("mcp.json");
    if mcp_path.exists() {
        if let Ok(item) = parse_mcp_config(&mcp_path, &scope) {
            items.extend(item);
        }
    }

    items
}

fn scan_component_dir(dir: &Path, comp_type: &ComponentType, scope: &Scope) -> Vec<ConfigItem> {
    // Walk directory, match by extension:
    // .md -> frontmatter parser
    // .json -> json parser
    // .yaml/.yml -> yaml parser
    // .cjs/.js -> hook parser
    // For each file: create ConfigItem with parsed metadata
    todo!()
}
```

### 6. Build registry with query methods

```rust
// src-tauri/src/scanner/registry.rs
impl Registry {
    pub fn new() -> Self { ... }

    pub fn scan_global(&mut self) {
        let home = dirs::home_dir().unwrap();
        let claude_dir = home.join(".claude");
        self.items.extend(scan_directory(&claude_dir, Scope::Global));
        self.global_path = claude_dir;
    }

    pub fn scan_local(&mut self, project_path: &Path) {
        let claude_dir = project_path.join(".claude");
        if claude_dir.exists() {
            // Remove previous local items
            self.items.retain(|i| !matches!(i.scope, Scope::Local));
            self.items.extend(scan_directory(&claude_dir, Scope::Local));
            self.local_path = Some(claude_dir);
        }
    }

    pub fn rescan(&mut self) {
        let global = self.global_path.clone();
        let local = self.local_path.clone();
        self.items.clear();
        self.items.extend(scan_directory(&global, Scope::Global));
        if let Some(local) = local {
            self.items.extend(scan_directory(&local, Scope::Local));
        }
    }

    pub fn get_by_type(&self, t: ComponentType) -> Vec<&ConfigItem> { ... }
    pub fn get_by_id(&self, id: &str) -> Option<&ConfigItem> { ... }
    pub fn get_by_scope(&self, s: Scope) -> Vec<&ConfigItem> { ... }
    pub fn search(&self, query: &str) -> Vec<&ConfigItem> { ... }
}
```

### 7. Create AppState

```rust
// src-tauri/src/state.rs
use std::sync::Mutex;
use crate::scanner::types::Registry;

pub struct AppState {
    pub registry: Mutex<Registry>,
}

impl AppState {
    pub fn new() -> Self {
        let mut registry = Registry::new();
        registry.scan_global();
        Self {
            registry: Mutex::new(registry),
        }
    }
}
```

### 8. Implement IPC commands

```rust
// src-tauri/src/commands.rs
use tauri::State;
use crate::state::AppState;
use crate::scanner::types::*;

#[tauri::command]
pub fn get_registry(state: State<AppState>) -> Result<Registry, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.clone())
}

#[tauri::command]
pub fn scan_directory(state: State<AppState>, path: String) -> Result<(), String> {
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.scan_local(std::path::Path::new(&path));
    Ok(())
}

#[tauri::command]
pub fn get_config_item(state: State<AppState>, id: String) -> Result<Option<ConfigItem>, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.get_by_id(&id).cloned())
}

#[tauri::command]
pub fn read_config_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_config_file(
    state: State<AppState>,
    path: String,
    content: String,
) -> Result<(), String> {
    // 1. Create backup
    crate::config::backup::create_backup(&path)?;
    // 2. Write file
    std::fs::write(&path, &content).map_err(|e| e.to_string())?;
    // 3. Re-parse the changed item in registry
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.rescan();
    Ok(())
}

#[tauri::command]
pub fn search_registry(state: State<AppState>, query: String) -> Result<Vec<ConfigItem>, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.search(&query).into_iter().cloned().collect())
}
```

### 9. Set up file watcher

```rust
// src-tauri/src/watcher/mod.rs
use notify_debouncer_full::{new_debouncer, notify::*, DebounceEventResult};
use std::time::Duration;
use tauri::AppHandle;

pub fn start_watcher(app: AppHandle, path: std::path::PathBuf) -> Result<(), String> {
    let app_clone = app.clone();

    let mut debouncer = new_debouncer(
        Duration::from_millis(500),
        None,
        move |result: DebounceEventResult| {
            match result {
                Ok(events) => {
                    let paths: Vec<String> = events
                        .iter()
                        .flat_map(|e| e.paths.iter())
                        .map(|p| p.to_string_lossy().to_string())
                        .collect();

                    if !paths.is_empty() {
                        let _ = app_clone.emit("config-files-changed", &paths);
                    }
                }
                Err(errs) => {
                    eprintln!("Watcher errors: {:?}", errs);
                }
            }
        },
    ).map_err(|e| e.to_string())?;

    debouncer
        .watcher()
        .watch(&path, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;

    // Leak the debouncer to keep it alive (store in state for proper cleanup)
    std::mem::forget(debouncer);

    Ok(())
}
```

### 10. Wire everything in lib.rs

```rust
// src-tauri/src/lib.rs
mod scanner;
mod watcher;
mod config;
mod state;
mod commands;

use state::AppState;

pub fn run() {
    let app_state = AppState::new();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::get_registry,
            commands::scan_directory,
            commands::get_config_item,
            commands::read_config_file,
            commands::write_config_file,
            commands::search_registry,
        ])
        .setup(|app| {
            // Start watching global config dir
            let home = dirs::home_dir().unwrap();
            let claude_dir = home.join(".claude");
            if claude_dir.exists() {
                watcher::start_watcher(app.handle().clone(), claude_dir)?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 11. Implement backup module

```rust
// src-tauri/src/config/backup.rs
use std::path::Path;

pub fn create_backup(path: &str) -> Result<(), String> {
    let source = Path::new(path);
    if source.exists() {
        let backup = source.with_extension(
            format!("{}.bak",
                source.extension().unwrap_or_default().to_string_lossy()
            )
        );
        std::fs::copy(source, backup).map_err(|e| e.to_string())?;
    }
    Ok(())
}
```

## Todo List
- [ ] Create `scanner/types.rs` with all data model structs
- [ ] Implement `scanner/frontmatter.rs` using gray_matter
- [ ] Implement `scanner/hook_parser.rs` with regex extraction
- [ ] Implement `scanner/json_parser.rs` for JSON configs
- [ ] Implement `scanner/yaml_parser.rs` for workflow files
- [ ] Build `scanner/mod.rs` orchestrator with directory walking
- [ ] Build `scanner/registry.rs` with query methods
- [ ] Create `state.rs` with Mutex-wrapped AppState
- [ ] Implement all IPC commands in `commands.rs`
- [ ] Set up file watcher in `watcher/mod.rs`
- [ ] Implement `config/backup.rs`
- [ ] Implement `config/writer.rs` with validation
- [ ] Wire everything in `lib.rs`
- [ ] Add `regex` crate to Cargo.toml
- [ ] Test: scan a real `~/.claude/` directory
- [ ] Test: file watcher detects external edits

## Success Criteria
- `get_registry` IPC command returns all items from `~/.claude/`
- Skills, commands, agents parsed with YAML frontmatter metadata
- Hooks parsed with regex-extracted key-value pairs
- JSON and YAML files parsed correctly
- File watcher emits `config-files-changed` events
- Malformed files logged as warnings, not crashes
- Write operation creates `.bak` backup before saving
- Search returns fuzzy matches on name + description

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| `~/.claude/` structure varies between versions | High | High | Scan dynamically, don't hardcode paths. Skip unknown dirs. |
| gray_matter crate API changes | Low | Medium | Pin version. Fallback to manual splitter. |
| CJS regex parser misses edge cases | High | Low | Parse what we can, show raw content for rest. Iterate. |
| Large directories slow scan | Medium | Medium | Async scan with progress events. Cache results. |
| File watcher memory leak (forget) | Medium | Low | Store debouncer in AppState Arc<Mutex<>> for proper cleanup |

## Security Considerations
- Never execute CJS files; regex-only parsing
- Validate file paths are within `~/.claude/` or project `.claude/` before read/write
- Backup files before any write operation
- Don't expose file content containing `.env` patterns without warning
- Sanitize file paths in IPC to prevent directory traversal

## Next Steps
After this phase: Phase 4 (Navigation Sidebar) needs the registry. Phase 5 (Config Editor) needs read/write commands. Both depend on Phase 3 being done too.

## Unresolved Questions
1. **CJS complexity**: Some hooks use dynamic expressions (`process.env.HOME + "/path"`). Regex won't catch these. Accept limitation for v1.0?
2. **MCP server entries**: `mcp.json` may contain nested server configs. Need real example to confirm structure.
3. **Plugin format**: Are plugins directories or single files? Need to inspect actual `~/.claude/plugins/` structure.
