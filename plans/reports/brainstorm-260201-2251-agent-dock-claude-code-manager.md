# Brainstorm: Agent Dock - Claude Code Configuration IDE

## Problem Statement

Claude Code's configuration ecosystem is powerful but fragmented: 32+ skills, 37+ commands, 18 agents, 15+ hooks, 4 workflows, 6 output styles, plugins, and MCP servers - all managed via scattered markdown/JSON/CJS files across `~/.claude/` with local project overrides. No unified interface exists for discovery, editing, or validation. High barrier for community adoption.

## Requirements

- **Community tool**: open-source, works on any Claude Code installation
- **Desktop app**: native feel via Tauri 2.0
- **Scope management**: global (`~/.claude/`) + local (project `.claude/`) with side-by-side diff
- **MVP focus**: Scanner + CRUD Editor + Dashboard (v1.0)
- **Full IDE vision**: Visual workflow builder + hook simulator + marketplace (v2.0+)
- **Local only** for MVP, no remote/team config sync

## Evaluated Approaches

### Approach A: Tauri 2.0 + React (SELECTED)

| Aspect | Choice |
|---|---|
| Runtime | Tauri 2.0 (Rust backend, webview frontend) |
| Frontend | React 19 + TypeScript |
| UI Library | shadcn/ui (Radix + Tailwind) |
| Code Editor | Monaco Editor |
| Workflow Builder | React Flow (xyflow) - v2.0+ |
| State Management | Zustand |
| Styling | Tailwind CSS 4 |

**Why React over Svelte:**
- 10x larger contributor pool for community project
- Monaco Editor has first-class React integration
- React Flow is the most mature workflow builder
- shadcn/ui is production-ready with excellent a11y
- Bundle size difference (2-3MB vs 500KB) irrelevant in desktop app

### Approach B: Tauri 2.0 + SvelteKit (REJECTED)

Svelte has smaller bundles and faster startup, but smaller ecosystem hurts community contribution potential. Svelte Flow exists but is less mature than React Flow. Fewer pre-built components for IDE-like UIs.

### Approach C: Tauri 2.0 + Vue 3 (ELIMINATED)

Vue's workflow builder and code editor ecosystems are notably less mature than React's. Not worth the trade-off for this use case.

## Final Solution: Architecture

```
agent-dock/
├── src-tauri/                   # Rust backend
│   ├── src/
│   │   ├── scanner/             # File system scanner & parser
│   │   │   ├── mod.rs           # Scanner entry point
│   │   │   ├── skill_parser.rs  # Parse SKILL.md (YAML frontmatter)
│   │   │   ├── command_parser.rs
│   │   │   ├── agent_parser.rs
│   │   │   ├── hook_parser.rs
│   │   │   ├── config_parser.rs # settings.json, .ck.json
│   │   │   └── mcp_parser.rs
│   │   ├── config/              # Config CRUD operations
│   │   │   ├── reader.rs        # Read any config file
│   │   │   ├── writer.rs        # Write with validation
│   │   │   └── backup.rs        # Auto-backup before writes
│   │   ├── validator/           # Schema validation
│   │   │   ├── json_schema.rs
│   │   │   └── frontmatter.rs
│   │   ├── watcher/             # File system watcher (notify crate)
│   │   │   └── mod.rs           # Live reload on external changes
│   │   └── main.rs
│   └── Cargo.toml
├── src/                         # React frontend
│   ├── components/
│   │   ├── layout/
│   │   │   ├── app-shell.tsx    # Main layout with sidebar + content
│   │   │   ├── titlebar.tsx     # Custom Tauri titlebar
│   │   │   └── status-bar.tsx   # Bottom status bar
│   │   ├── sidebar/
│   │   │   ├── nav-tree.tsx     # Tree navigation (skills, commands...)
│   │   │   ├── scope-toggle.tsx # Global | Local toggle
│   │   │   ├── project-selector.tsx
│   │   │   └── search.tsx       # Global search
│   │   ├── editor/
│   │   │   ├── monaco-editor.tsx    # Raw code editor
│   │   │   ├── form-editor.tsx      # Visual form editor
│   │   │   ├── editor-toggle.tsx    # Switch between raw/form
│   │   │   └── diff-view.tsx        # Side-by-side global vs local
│   │   ├── inspector/
│   │   │   ├── metadata.tsx     # File info, last modified
│   │   │   ├── dependencies.tsx # Skill dependencies list
│   │   │   └── references.tsx   # Related files
│   │   └── dashboard/
│   │       ├── overview.tsx     # Stats cards
│   │       ├── health-check.tsx # Config validation results
│   │       └── recent.tsx       # Recent changes timeline
│   ├── stores/
│   │   ├── registry.ts         # All scanned components
│   │   ├── editor.ts           # Current editor state
│   │   └── preferences.ts      # App preferences
│   ├── hooks/
│   │   ├── use-tauri.ts        # Tauri IPC wrapper
│   │   ├── use-scanner.ts      # Scan results
│   │   └── use-file-watcher.ts # Live reload
│   └── lib/
│       ├── parsers/             # Client-side parsing helpers
│       └── schemas/             # JSON schemas per config type
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── vite.config.ts
```

## Core Features (v1.0 MVP)

### 1. Scanner Engine (Rust)
- Recursively scan `~/.claude/` and optional project `.claude/`
- Parse: JSON, YAML frontmatter in MD, CJS metadata
- Build in-memory registry of all components with metadata
- File system watcher (notify crate) for live updates
- Expose via Tauri IPC commands

### 2. Navigation Sidebar
- Tree view by type: Skills | Commands | Agents | Hooks | Workflows | Styles | Plugins | MCP
- Scope toggle: Global / Local (with project folder selector)
- Full-text search across all components (name, description, content)
- Badge counts per category
- Drag-to-reorder (nice-to-have)

### 3. Dual-Mode Config Editor
- **Raw mode**: Monaco Editor with:
  - Syntax highlighting per file type (JSON, YAML, Markdown, JS)
  - Schema-based validation & autocomplete
  - Error markers inline
- **Form mode**: structured visual editor with:
  - Auto-generated forms from JSON Schema
  - YAML frontmatter fields as form inputs
  - Rich text editing for markdown body
- Toggle between modes, changes sync bidirectionally

### 4. Scope Diff View
- Side-by-side: global config (left) vs local override (right)
- Highlight differences (inherited, overridden, local-only)
- One-click: "Override locally" or "Reset to global"
- Visual indicators for merge conflicts

### 5. Inspector Panel
- Metadata: file path, size, last modified, created date
- For skills: scripts list, references list, dependency files
- For hooks: lifecycle event, matcher regex, timeout, linked scripts
- For commands: description, argument hints, nested sub-commands
- Quick actions: open in VS Code, copy path, delete

### 6. Dashboard
- Overview stats (counts per category)
- Health check: missing deps, invalid JSON, broken references, orphaned files
- Quick search
- Recent changes timeline (via file modification dates)

## Release Roadmap

| Version | Scope | Key Features |
|---|---|---|
| **v1.0** | MVP | Scanner + Dual-mode CRUD Editor + Dashboard + Search + Scope diff |
| **v1.5** | Dependencies | Dependency manager: pip/npm install for skill deps, venv management |
| **v2.0** | Visual Builder | React Flow workflow builder + hook lifecycle visualizer |
| **v2.5** | Marketplace | Browse/install/share skills and plugins from community registry |
| **v3.0** | Full IDE | Template creator + live hook/workflow simulator + test runner |

## Implementation Considerations

### Technical Risks
1. **YAML frontmatter parsing**: Multiple formats (skills, commands, agents, plans) with different schemas. Need robust parser that preserves formatting on write-back.
2. **CJS module parsing**: Hook files export JS objects. Parsing without executing is complex. May need AST parsing (tree-sitter in Rust or swc).
3. **Monaco bundle size**: Monaco adds ~2-3MB. Use monaco-editor/esm for tree-shaking.
4. **File watcher performance**: `~/.claude/` can have 500+ files. Use debounced, filtered watching.

### Mitigations
- Use `gray-matter` (or Rust equivalent) for frontmatter parsing
- For CJS: start with regex-based extraction of simple patterns, evolve to AST later
- Lazy-load Monaco only when editor is opened
- Watch only top-level directories, scan subdirectories on-demand

### Security Considerations
- `.env` files contain secrets - show warning, don't display values by default
- Validate all writes against schemas before saving
- Auto-backup files before modification (`.bak`)
- Don't expose Tauri IPC commands to arbitrary webviews

## Success Metrics

- **Discovery**: User can find any skill/command/agent within 3 seconds
- **Editing**: Zero config corruption - all writes validated
- **Adoption**: 100+ GitHub stars within 3 months of release
- **Onboarding**: New user productive within 2 minutes (no docs needed)

## Tech Stack Summary

| Layer | Technology |
|---|---|
| Desktop Runtime | Tauri 2.0 |
| Backend | Rust |
| Frontend | React 19 + TypeScript |
| UI Components | shadcn/ui (Radix + Tailwind) |
| Code Editor | Monaco Editor |
| State | Zustand |
| Styling | Tailwind CSS 4 |
| Build | Vite |
| Workflow Builder (v2) | React Flow (xyflow) |
| File Watching | notify (Rust crate) |
| Parsing | serde_json, serde_yaml, gray-matter equivalent |

## Next Steps

1. Initialize Tauri 2.0 + React project
2. Build Rust scanner module for `~/.claude/`
3. Build sidebar navigation with tree view
4. Integrate Monaco Editor with dual-mode toggle
5. Build scope diff view for global vs local
6. Add dashboard with health checks
7. Package and distribute via GitHub Releases

## References

- [Tauri 2.0](https://v2.tauri.app/)
- [React Flow / xyflow](https://reactflow.dev)
- [shadcn/ui](https://ui.shadcn.com)
- [Monaco Editor](https://microsoft.github.io/monaco-editor/)
- [Tauri + React best practices](https://crabnebula.dev/blog/the-best-ui-libraries-for-cross-platform-apps-with-tauri/)
- [Tauri + SvelteKit guide](https://v2.tauri.app/start/frontend/sveltekit/)
