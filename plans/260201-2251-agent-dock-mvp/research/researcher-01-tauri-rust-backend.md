# Tauri 2.0 Research: Agent Dock Backend

Research conducted: 2026-02-01

## 1. Tauri 2.0 IPC: Commands & Serialization

### Basic Command Pattern

**Rust (src-tauri/src/lib.rs):**
```rust
#[tauri::command]
fn get_config_registry(state: State<AppState>) -> Result<Vec<ConfigItem>, String> {
    // All params must impl serde::Deserialize
    // Return must impl serde::Serialize
    Ok(state.registry.lock().unwrap().clone())
}
```

**React Frontend:**
```typescript
import { invoke } from "@tauri-apps/api/core";

const registry = await invoke<ConfigItem[]>("get_config_registry");
```

### Serialization for 100+ Config Items

**Default JSON serialization** - Works for most cases. Tauri 2.0 auto-serializes via serde_json.

**Performance issues?** - JSON serialization overhead noticeable when transferring >few KB.

### Streaming vs Batched Responses

**Option 1: Batched (recommended for registry)**
```rust
#[tauri::command]
fn get_config_batch(offset: usize, limit: usize) -> Vec<ConfigItem> {
    // Return paginated results
}
```

**Option 2: Event streaming (for live updates)**
```rust
#[tauri::command]
async fn stream_config_updates(app: AppHandle) {
    loop {
        let items = get_items();
        app.emit("config-update", items)?;
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
}
```

**Option 3: Raw payloads (for very large datasets)**
```rust
use tauri::ipc::Response;

#[tauri::command]
fn get_large_registry() -> Response {
    let data: Vec<u8> = bincode::serialize(&registry)?;
    Response::new(data)
}
```
Frontend receives `ArrayBuffer` or `Uint8Array`. Use custom serialization (bincode, protobuf, bson).

**Recommendation:** Start with JSON batching. Switch to raw payloads if >100KB transfers lag.

## 2. Rust File System Watching with `notify`

### Dependencies (Cargo.toml)
```toml
[dependencies]
notify = "7.0"
notify-debouncer-full = "0.3"
```

### Debounced Watcher Implementation
```rust
use notify_debouncer_full::{new_debouncer, notify::*, DebounceEventResult};
use std::time::Duration;

#[tauri::command]
fn watch_config_dir(app: AppHandle, path: String) -> Result<(), String> {
    let mut debouncer = new_debouncer(
        Duration::from_millis(500),
        None,
        move |result: DebounceEventResult| {
            match result {
                Ok(events) => {
                    for event in events {
                        // Filter by directory
                        if event.paths.iter().any(|p| p.extension() == Some("md")) {
                            app.emit("file-changed", event.paths).ok();
                        }
                    }
                }
                Err(e) => eprintln!("Watch error: {:?}", e),
            }
        },
    ).map_err(|e| e.to_string())?;

    debouncer.watcher().watch(
        Path::new(&path),
        RecursiveMode::Recursive
    ).map_err(|e| e.to_string())?;

    // Keep debouncer alive (store in AppState)
    Ok(())
}
```

### Frontend Listener
```typescript
import { listen } from "@tauri-apps/api/event";

await listen("file-changed", (event) => {
    console.log("Files changed:", event.payload);
});
```

**Key points:**
- Use `notify-debouncer-full` for production (used by Tauri CLI itself)
- Debounce prevents rapid-fire events on save
- Filter events in callback before emitting to frontend
- Store debouncer in AppState to keep it alive

## 3. Rust YAML Frontmatter Parsing

### Crate Comparison

| Crate | Features | Best For |
|-------|----------|----------|
| `gray_matter` | YAML/JSON/TOML, custom delimiters, excerpts | Multi-format support |
| `yaml-front-matter` | YAML-only, simple API | YAML-only projects |
| `fronma` | YAML/JSON/TOML, format-specific parsing | Type-safe parsing |

### Recommended: `gray_matter`

**Cargo.toml:**
```toml
gray_matter = "0.2"
serde = { version = "1.0", features = ["derive"] }
```

**Parse with preservation:**
```rust
use gray_matter::{Matter, engine::YAML};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize)]
struct SkillMeta {
    name: String,
    version: String,
    dependencies: Option<Vec<String>>,
}

fn parse_skill_file(content: &str) -> Result<(SkillMeta, String), String> {
    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(content);

    let meta: SkillMeta = parsed.data
        .ok_or("No frontmatter")?
        .deserialize()
        .map_err(|e| e.to_string())?;

    Ok((meta, parsed.content))
}
```

**Write back with preservation:**
```rust
fn update_frontmatter(original: &str, new_meta: &SkillMeta) -> String {
    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(original);

    // Serialize new meta
    let yaml = serde_yaml::to_string(new_meta).unwrap();

    // Reconstruct with original content
    format!("---\n{}\n---\n{}", yaml.trim(), parsed.content)
}
```

**Limitation:** No built-in "preserve formatting" - must reconstruct. For lossless editing, consider storing original YAML string and doing selective replacements.

**Alternative for pure preservation:**
```rust
// Manual splitter + serde_yaml for surgical edits
fn split_frontmatter(content: &str) -> Option<(&str, &str)> {
    let parts: Vec<&str> = content.splitn(3, "---").collect();
    if parts.len() == 3 {
        Some((parts[1].trim(), parts[2]))
    } else {
        None
    }
}
```

## 4. Tauri 2.0 Project Structure

### Standard Layout
```
agent-dock/
├── src/                    # React frontend
│   ├── components/
│   ├── hooks/
│   └── main.tsx
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── main.rs         # Desktop entry point
│   │   └── lib.rs          # Commands + mobile entry
│   ├── capabilities/
│   │   └── default.json    # Frontend API permissions
│   ├── icons/
│   ├── Cargo.toml
│   ├── tauri.conf.json     # Main config
│   └── build.rs            # Build script
├── dist/                   # Vite build output
└── package.json
```

### Key File: tauri.conf.json
```json
{
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:5173"
  },
  "bundle": {
    "identifier": "com.agent-dock.app"
  },
  "app": {
    "windows": [{
      "title": "Agent Dock",
      "width": 1200,
      "height": 800,
      "decorations": false
    }],
    "security": {
      "csp": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'"
    }
  }
}
```

### Cargo.toml Dependencies
```toml
[dependencies]
tauri = { version = "2.0", features = ["macos-private-api"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tokio = { version = "1", features = ["full"] }
notify = "7.0"
notify-debouncer-full = "0.3"
gray_matter = "0.2"

[build-dependencies]
tauri-build = { version = "2.0", features = [] }
```

### Capabilities File (src-tauri/capabilities/default.json)
```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "path:default",
    "fs:allow-read-text-file",
    "fs:allow-write-text-file"
  ]
}
```

**Critical:** Commands must be allowed in capabilities to be callable from frontend.

## 5. Tauri Window Customization

### Custom Titlebar (Frameless Window)

**tauri.conf.json:**
```json
{
  "app": {
    "windows": [{
      "decorations": false,
      "transparent": true,
      "titleBarStyle": "overlay"
    }]
  }
}
```

**React Titlebar Component:**
```tsx
export function CustomTitleBar() {
  return (
    <div data-tauri-drag-region className="titlebar">
      <div className="title">Agent Dock</div>
      <div className="controls">
        <button onClick={() => appWindow.minimize()}>−</button>
        <button onClick={() => appWindow.toggleMaximize()}>□</button>
        <button onClick={() => appWindow.close()}>×</button>
      </div>
    </div>
  );
}
```

**CSS (drag region):**
```css
.titlebar {
  height: 30px;
  background: #1e1e1e;
  user-select: none;
  display: flex;
  justify-content: space-between;
}

[data-tauri-drag-region] {
  -webkit-app-region: drag;
}
```

### System Tray Integration

**Cargo.toml:**
```toml
tauri = { version = "2.0", features = ["tray-icon"] }
```

**Rust (src-tauri/src/lib.rs):**
```rust
use tauri::{
    tray::{TrayIconBuilder, TrayIconEvent},
    menu::{Menu, MenuItem},
    Manager,
};

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;

            TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        app.get_webview_window("main").unwrap().show().unwrap();
                    }
                    "quit" => std::process::exit(0),
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### Helper Plugin: `tauri-plugin-decorum`

For advanced window controls (Windows traffic lights, macOS inset):
```toml
tauri-plugin-decorum = "0.1"
```

```rust
use tauri_plugin_decorum::WebviewWindowExt;

app.get_webview_window("main")
    .unwrap()
    .create_overlay_titlebar()?;
```

---

## Sources

- [Inter-Process Communication | Tauri](https://v2.tauri.app/concept/inter-process-communication/)
- [Calling Rust from the Frontend | Tauri](https://v2.tauri.app/develop/calling-rust/)
- [notify-debouncer-full - Rust](https://docs.rs/notify-debouncer-full/latest/notify_debouncer_full/)
- [notify - Rust](https://docs.rs/notify/latest/notify/)
- [gray_matter - Rust](https://docs.rs/gray_matter/0.2.2/gray_matter/)
- [yaml-front-matter - crates.io](https://crates.io/crates/yaml-front-matter)
- [Project Structure | Tauri](https://v2.tauri.app/start/project-structure/)
- [Vite | Tauri](https://v2.tauri.app/start/frontend/vite/)
- [Window Customization | Tauri](https://v2.tauri.app/learn/window-customization/)
- [System Tray | Tauri](https://v2.tauri.app/learn/system-tray/)
- [tauri-plugin-decorum - crates.io](https://crates.io/crates/tauri-plugin-decorum/0.1.0)

## Unresolved Questions

1. **Performance testing needed:** Exact threshold where JSON serialization becomes bottleneck for config registry (likely >100 items × 2KB each = 200KB).
2. **Frontmatter preservation:** `gray_matter` doesn't preserve YAML formatting/comments. May need custom solution if original formatting critical.
3. **File watcher lifecycle:** Best practice for stopping/restarting watchers when user switches projects (store in Arc<Mutex<Option<Debouncer>>>?).
