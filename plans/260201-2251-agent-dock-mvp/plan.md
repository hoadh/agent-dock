---
title: "Agent Dock v1.0 MVP"
description: "Tauri 2.0 desktop app for managing Claude Code configurations with dual-mode editor, scope diff, and dashboard"
status: pending
priority: P2
effort: 38h
branch: main
tags: [desktop, tauri, react, config-management]
created: 2026-02-01
---

# Agent Dock v1.0 MVP

## Context
- [Brainstorm](../reports/brainstorm-260201-2251-agent-dock-claude-code-manager.md)
- [Research: Tauri/Rust](research/researcher-01-tauri-rust-backend.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)

## Tech Stack
Tauri 2.0 (Rust) | React 19 | TypeScript | Vite | shadcn/ui | Monaco Editor | Zustand | Tailwind CSS 4

## Phases

| # | Phase | Status | Effort | File |
|---|-------|--------|--------|------|
| 1 | Project Scaffolding | done | 3h | [phase-1-scaffolding.md](phase-1-scaffolding.md) |
| 2 | Rust Scanner Engine | pending | 8h | [phase-2-scanner-engine.md](phase-2-scanner-engine.md) |
| 3 | Frontend State & Layout | pending | 5h | [phase-3-state-layout.md](phase-3-state-layout.md) |
| 4 | Navigation Sidebar | pending | 5h | [phase-4-navigation-sidebar.md](phase-4-navigation-sidebar.md) |
| 5 | Config Editor | pending | 7h | [phase-5-config-editor.md](phase-5-config-editor.md) |
| 6 | Scope Diff & Inspector | pending | 5h | [phase-6-scope-diff-inspector.md](phase-6-scope-diff-inspector.md) |
| 7 | Dashboard & Polish | pending | 5h | [phase-7-dashboard-polish.md](phase-7-dashboard-polish.md) |

## Key Dependencies
- Phase 2 depends on Phase 1 (project must exist)
- Phase 3 depends on Phase 1 (React app shell needed)
- Phases 4-6 depend on Phase 2 (need scanner data) + Phase 3 (need stores/layout)
- Phase 7 depends on all prior phases

## Critical Path
Phase 1 -> Phase 2 + Phase 3 (parallel) -> Phase 4 + Phase 5 (parallel, mock data) -> Phase 6 (integration) -> Phase 7

## Out of Scope (v1.0)
- Workflow visual builder (React Flow)
- Marketplace / community registry
- Dependency installer (pip/npm)
- Remote/team config sync
- ClaudeKit-specific assumptions

## Validation Summary

**Validated:** 2026-02-01
**Questions asked:** 6

### Confirmed Decisions
1. **Project location**: Build in current agent-dock directory (not separate repo)
2. **Registry payload**: Metadata only via IPC; lazy-load file content on demand (ConfigItem.content removed from registry response)
3. **CJS hook parsing**: Use tree-sitter in Rust for robust AST-based metadata extraction (not regex)
4. **Form editor schemas**: Dynamic introspection of actual YAML keys, not hardcoded per-type schemas
5. **Phase parallelization**: Phases 4 + 5 can run in parallel using mock data, integrate in Phase 6
6. **Titlebar strategy**: Platform-specific - native decorations on macOS (titleBarStyle: overlay), custom frameless on Windows/Linux

### Action Items (Plan Revisions Needed)
- [ ] Phase 2: Remove `content: String` from ConfigItem registry response; add `get_file_content(path)` IPC command for lazy loading
- [ ] Phase 2: Replace regex-based hook_parser with tree-sitter-javascript crate; add `tree-sitter` + `tree-sitter-javascript` to Cargo.toml
- [ ] Phase 5: Replace hardcoded Zod schemas with dynamic form generation from parsed frontmatter keys
- [ ] Phase 1: Use `titleBarStyle: "overlay"` on macOS, `decorations: false` on Windows/Linux (platform-conditional config)
- [ ] plan.md: Update critical path to reflect Phases 4+5 parallelization
