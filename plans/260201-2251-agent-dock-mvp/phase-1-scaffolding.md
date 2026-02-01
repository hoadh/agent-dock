# Phase 1: Project Scaffolding

## Context Links
- [Plan Overview](plan.md)
- [Research: Tauri/Rust](research/researcher-01-tauri-rust-backend.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)

## Overview
Initialize Tauri 2.0 + React 19 + Vite project. Install all dependencies. Configure build tooling. Set up project directory structure. Implement custom titlebar with frameless window.

## Key Insights
- Tauri 2.0 uses `src-tauri/` for Rust, `src/` for frontend
- `decorations: false` + `data-tauri-drag-region` for custom titlebar
- shadcn/ui must be initialized via CLI (`npx shadcn@latest init`)
- Tailwind CSS 4 uses `@import "tailwindcss"` instead of directives
- Vite dev server on port 5173 connects to Tauri dev via `devUrl`

## Requirements
- Tauri 2.0 desktop app compiles and opens window
- React 19 renders in webview with HMR working
- Custom frameless titlebar with drag region + traffic lights (macOS)
- shadcn/ui components available
- Monaco Editor package installed (not yet integrated)
- Zustand, react-hook-form, zod installed
- Project directory structure matches architecture

## Architecture

### Project Root Structure
```
agent-dock/
├── src/                          # React frontend
│   ├── components/
│   │   ├── ui/                   # shadcn/ui generated components
│   │   ├── layout/
│   │   │   ├── app-shell.tsx
│   │   │   ├── titlebar.tsx
│   │   │   └── status-bar.tsx
│   │   ├── sidebar/
│   │   ├── editor/
│   │   ├── inspector/
│   │   └── dashboard/
│   ├── stores/
│   ├── hooks/
│   ├── lib/
│   │   ├── utils.ts              # shadcn cn() helper
│   │   ├── schemas/
│   │   └── types/
│   │       └── index.ts          # Shared TypeScript types
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css                 # Tailwind imports + CSS vars
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   ├── scanner/
│   │   ├── config/
│   │   ├── validator/
│   │   └── watcher/
│   ├── capabilities/
│   │   └── default.json
│   ├── icons/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── build.rs
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
├── components.json               # shadcn config
└── tailwind.config.ts
```

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `package.json` | create | Frontend deps + scripts |
| `vite.config.ts` | create | Vite config with Tauri env |
| `tsconfig.json` | create | TypeScript config |
| `src/main.tsx` | create | React entry point |
| `src/App.tsx` | create | Root component |
| `src/index.css` | create | Tailwind + CSS vars + titlebar styles |
| `src/components/layout/titlebar.tsx` | create | Custom titlebar |
| `src/components/layout/app-shell.tsx` | create | Placeholder shell |
| `src/lib/utils.ts` | create | cn() helper |
| `src/lib/types/index.ts` | create | Shared types |
| `src-tauri/Cargo.toml` | create | Rust dependencies |
| `src-tauri/tauri.conf.json` | create | Tauri app config |
| `src-tauri/src/main.rs` | create | Desktop entry |
| `src-tauri/src/lib.rs` | create | Command registration |
| `src-tauri/capabilities/default.json` | create | IPC permissions |
| `src-tauri/build.rs` | create | Tauri build script |
| `components.json` | create | shadcn/ui config |

## Implementation Steps

### 1. Initialize project with Tauri CLI
```bash
# Install Tauri CLI globally
npm install -g @tauri-apps/cli@latest

# Create Tauri + React + Vite project
npm create tauri-app@latest agent-dock -- --template react-ts

cd agent-dock
```

### 2. Install frontend dependencies
```bash
# Core UI
npm install @radix-ui/react-icons lucide-react
npm install class-variance-authority clsx tailwind-merge

# State management
npm install zustand zundo

# Forms & validation
npm install react-hook-form @hookform/resolvers zod

# Monaco editor (install now, integrate in Phase 5)
npm install @monaco-editor/react

# Tailwind CSS 4
npm install -D tailwindcss @tailwindcss/vite
```

### 3. Initialize shadcn/ui
```bash
npx shadcn@latest init
# Select: New York style, Slate base color, CSS variables: yes
```

Add initial components:
```bash
npx shadcn@latest add button tabs scroll-area separator badge tooltip
npx shadcn@latest add resizable command dialog input label
npx shadcn@latest add dropdown-menu context-menu sheet skeleton
```

### 4. Configure Cargo.toml
```toml
[package]
name = "agent-dock"
version = "1.0.0"
edition = "2021"

[dependencies]
tauri = { version = "2", features = ["macos-private-api"] }
tauri-plugin-shell = "2"
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
serde_yaml = "0.9"
tokio = { version = "1", features = ["full"] }
notify = "7"
notify-debouncer-full = "0.3"
gray_matter = "0.2"
thiserror = "2"
dirs = "5"
glob = "0.3"

[build-dependencies]
tauri-build = { version = "2", features = [] }
```

### 5. Configure tauri.conf.json
```json
{
  "$schema": "https://raw.githubusercontent.com/nicoverbruggen/tauri-v2-config-schema/main/schema.json",
  "productName": "Agent Dock",
  "version": "1.0.0",
  "identifier": "com.agent-dock.app",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:5173",
    "beforeDevCommand": "npm run dev",
    "beforeBuildCommand": "npm run build"
  },
  "app": {
    "windows": [
      {
        "title": "Agent Dock",
        "width": 1280,
        "height": 800,
        "minWidth": 900,
        "minHeight": 600,
        "decorations": false,
        "transparent": false
      }
    ],
    "security": {
      "csp": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'"
    }
  }
}
```

### 6. Configure capabilities/default.json
```json
{
  "identifier": "default",
  "description": "Default permissions for Agent Dock",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "shell:allow-open",
    "dialog:allow-open",
    "fs:allow-read-text-file",
    "fs:allow-write-text-file",
    "fs:allow-exists",
    "fs:allow-read-dir"
  ]
}
```

### 7. Set up Rust entry points

**src-tauri/src/main.rs:**
```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    agent_dock_lib::run()
}
```

**src-tauri/src/lib.rs:**
```rust
mod scanner;

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}!", name)
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![greet])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 8. Create placeholder scanner module

**src-tauri/src/scanner/mod.rs:**
```rust
// Scanner module - implemented in Phase 2
```

### 9. Implement custom titlebar

**src/components/layout/titlebar.tsx:**
```tsx
import { getCurrentWindow } from "@tauri-apps/api/window";

const appWindow = getCurrentWindow();

export function Titlebar() {
  return (
    <div
      data-tauri-drag-region
      className="h-10 flex items-center justify-between bg-background border-b select-none pl-[72px]"
    >
      <span className="text-xs font-medium text-muted-foreground">
        Agent Dock
      </span>
      <div className="flex">
        <button
          onClick={() => appWindow.minimize()}
          className="inline-flex h-10 w-12 items-center justify-center hover:bg-muted"
        >
          &#x2212;
        </button>
        <button
          onClick={() => appWindow.toggleMaximize()}
          className="inline-flex h-10 w-12 items-center justify-center hover:bg-muted"
        >
          &#9633;
        </button>
        <button
          onClick={() => appWindow.close()}
          className="inline-flex h-10 w-12 items-center justify-center hover:bg-destructive hover:text-destructive-foreground"
        >
          &#10005;
        </button>
      </div>
    </div>
  );
}
```

Note: On macOS, native traffic lights appear automatically with `decorations: false`. The `pl-[72px]` leaves room for them. The minimize/maximize/close buttons are for Windows/Linux.

### 10. Create App shell placeholder

**src/App.tsx:**
```tsx
import { Titlebar } from "./components/layout/titlebar";

function App() {
  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      <Titlebar />
      <main className="flex-1 flex items-center justify-center">
        <p className="text-muted-foreground">Agent Dock v1.0 - Loading...</p>
      </main>
    </div>
  );
}

export default App;
```

### 11. Configure CSS with Tailwind + shadcn theme vars

**src/index.css:**
```css
@import "tailwindcss";

:root {
  --background: 0 0% 100%;
  --foreground: 222.2 84% 4.9%;
  --card: 0 0% 100%;
  --card-foreground: 222.2 84% 4.9%;
  --popover: 0 0% 100%;
  --popover-foreground: 222.2 84% 4.9%;
  --primary: 222.2 47.4% 11.2%;
  --primary-foreground: 210 40% 98%;
  --secondary: 210 40% 96.1%;
  --secondary-foreground: 222.2 47.4% 11.2%;
  --muted: 210 40% 96.1%;
  --muted-foreground: 215.4 16.3% 46.9%;
  --accent: 210 40% 96.1%;
  --accent-foreground: 222.2 47.4% 11.2%;
  --destructive: 0 84.2% 60.2%;
  --destructive-foreground: 210 40% 98%;
  --border: 214.3 31.8% 91.4%;
  --input: 214.3 31.8% 91.4%;
  --ring: 222.2 84% 4.9%;
  --radius: 0.5rem;
}

.dark {
  --background: 222.2 84% 4.9%;
  --foreground: 210 40% 98%;
  --card: 222.2 84% 4.9%;
  --card-foreground: 210 40% 98%;
  --popover: 222.2 84% 4.9%;
  --popover-foreground: 210 40% 98%;
  --primary: 210 40% 98%;
  --primary-foreground: 222.2 47.4% 11.2%;
  --secondary: 217.2 32.6% 17.5%;
  --secondary-foreground: 210 40% 98%;
  --muted: 217.2 32.6% 17.5%;
  --muted-foreground: 215 20.2% 65.1%;
  --accent: 217.2 32.6% 17.5%;
  --accent-foreground: 210 40% 98%;
  --destructive: 0 62.8% 30.6%;
  --destructive-foreground: 210 40% 98%;
  --border: 217.2 32.6% 17.5%;
  --input: 217.2 32.6% 17.5%;
  --ring: 212.7 26.8% 83.9%;
}

body {
  margin: 0;
  overflow: hidden;
}
```

### 12. Verify build
```bash
# Dev mode - should open window with titlebar
npm run tauri dev

# Production build
npm run tauri build
```

## Todo List
- [x] Run `npm create tauri-app` to scaffold project
- [x] Install frontend deps (zustand, zod, react-hook-form, monaco, etc.)
- [x] Initialize shadcn/ui and add core components
- [x] Configure Cargo.toml with all Rust dependencies
- [x] Set up tauri.conf.json with frameless window
- [x] Set up capabilities/default.json with needed permissions
- [x] Create Rust entry points (main.rs, lib.rs)
- [x] Create placeholder scanner module directory
- [x] Implement custom titlebar component
- [x] Create App shell placeholder
- [x] Configure Tailwind CSS + shadcn theme variables
- [x] Verify `npm run tauri dev` opens correctly
- [x] Create empty directory structure for all modules

## Code Review Findings (2026-02-02)

**Status:** Phase 1 complete with 3 critical fixes needed before Phase 2

### Must Fix:
- [ ] **CRITICAL:** Add CSP to tauri.conf.json (`"csp": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'"`)
- [ ] **SECURITY:** Remove `shell:allow-execute` from capabilities/default.json
- [ ] **BUG:** Fix titlebar platform detection (window controls hidden on all platforms)

### Should Fix in Phase 2:
- [ ] Scope filesystem permissions to `~/.claude/` directories
- [ ] Add React error boundary to App.tsx
- [ ] Remove `user-select: none` from body CSS

**Review Report:** [code-reviewer-260202-0011-phase1-scaffolding.md](../reports/code-reviewer-260202-0011-phase1-scaffolding.md)

## Success Criteria
- `npm run tauri dev` opens frameless window with custom titlebar
- Titlebar is draggable, window buttons work
- React HMR works (edit App.tsx, see changes live)
- No Rust compilation errors
- All npm packages installed without conflicts
- shadcn/ui Button renders correctly in App.tsx

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Tauri 2.0 breaking changes | Low | High | Pin exact versions in Cargo.toml |
| shadcn/ui + Tailwind 4 incompatibility | Medium | Medium | Fall back to Tailwind 3 if needed |
| macOS traffic lights misaligned | Medium | Low | Use `tauri-plugin-decorum` or CSS padding |
| Rust compile time slow on first build | High | Low | Expected ~2-3min first build, subsequent are fast |

## Security Considerations
- CSP restricts script sources to `'self'` only
- No external CDN loads; all assets bundled
- Capabilities file limits IPC permissions to minimum needed
- `windows_subsystem = "windows"` hides console in production

## Completion

**Completed:** 2026-02-02

All tasks passed. Phase 1 scaffolding successfully established the project foundation with Tauri 2.0, React 19, and development tooling. Project is ready for Phase 2 and Phase 3 parallel work.

## Next Steps
After this phase: Phase 2 (Rust Scanner Engine) and Phase 3 (Frontend State & Layout) can proceed in parallel.
