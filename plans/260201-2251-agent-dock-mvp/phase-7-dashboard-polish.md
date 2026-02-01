# Phase 7: Dashboard & Polish

## Context Links
- [Plan Overview](plan.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)
- [All Prior Phases](plan.md)

## Overview
Build the dashboard view with overview stats, health check, and recent changes. Add command palette (Cmd+K). Final theming, error boundaries, loading states, and build/package for distribution.

## Key Insights
- Dashboard is the default view when no file is open (or accessible via sidebar icon)
- Health check runs validation on all configs, reports issues
- Command palette uses shadcn `Command` component (built on cmdk)
- Error boundaries prevent crashes from propagating
- Tauri builds `.dmg` (macOS), `.msi` (Windows), `.AppImage` (Linux)

## Requirements
- Dashboard with stats cards (count per type)
- Health check section: invalid configs, missing deps, validation errors
- Recent changes timeline (sorted by modified_at)
- Command palette (Cmd+K) for quick navigation + actions
- Error boundary wrapper for graceful failure
- Loading skeletons for all async content
- Final theme polish (consistent spacing, colors)
- Production build + packaging

## Architecture

### Dashboard Layout
```
<Dashboard>
  <DashboardHeader>     # "Overview" title + refresh button
  <StatsGrid>           # 8 cards (one per type) with counts
  <div className="grid grid-cols-2">
    <HealthCheck>       # Validation issues list
    <RecentChanges>     # Timeline of recent modifications
  </div>
</Dashboard>
```

### Command Palette Actions
- Navigate to any config (fuzzy search by name)
- Switch scope (Global / Local / All)
- Open project folder
- Toggle theme
- Toggle editor mode (Raw / Form / Diff)

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `src/components/dashboard/dashboard.tsx` | create | Dashboard container |
| `src/components/dashboard/stats-grid.tsx` | create | Stats cards |
| `src/components/dashboard/health-check.tsx` | create | Validation report |
| `src/components/dashboard/recent-changes.tsx` | create | Recent timeline |
| `src/components/command-palette.tsx` | create | Cmd+K command palette |
| `src/components/error-boundary.tsx` | create | React error boundary |
| `src/components/layout/app-shell.tsx` | modify | Show dashboard when no file open |
| `src/App.tsx` | modify | Add error boundary + command palette |
| `src-tauri/tauri.conf.json` | modify | Bundle config for production |

## Implementation Steps

### 1. Create stats grid

```tsx
// src/components/dashboard/stats-grid.tsx
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { useRegistryStore } from "@/stores/registry-store";
import type { ComponentType } from "@/lib/types";
import {
  Sparkles, Terminal, Bot, Webhook,
  GitBranch, Palette, Puzzle, Server,
} from "lucide-react";

const TYPE_CONFIG: Record<ComponentType, { label: string; icon: any }> = {
  skill: { label: "Skills", icon: Sparkles },
  command: { label: "Commands", icon: Terminal },
  agent: { label: "Agents", icon: Bot },
  hook: { label: "Hooks", icon: Webhook },
  workflow: { label: "Workflows", icon: GitBranch },
  output_style: { label: "Styles", icon: Palette },
  plugin: { label: "Plugins", icon: Puzzle },
  mcp_server: { label: "MCP Servers", icon: Server },
};

export function StatsGrid() {
  const counts = useRegistryStore((s) => s.getCounts());

  return (
    <div className="grid grid-cols-4 gap-3">
      {(Object.entries(TYPE_CONFIG) as [ComponentType, typeof TYPE_CONFIG[ComponentType]][]).map(
        ([type, config]) => {
          const Icon = config.icon;
          return (
            <Card key={type} className="p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">{config.label}</p>
                  <p className="text-2xl font-bold">{counts[type] || 0}</p>
                </div>
                <Icon className="h-5 w-5 text-muted-foreground" />
              </div>
            </Card>
          );
        }
      )}
    </div>
  );
}
```

### 2. Create health check

```tsx
// src/components/dashboard/health-check.tsx
import { AlertTriangle, CheckCircle } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRegistryStore } from "@/stores/registry-store";

export function HealthCheck() {
  const items = useRegistryStore((s) => s.items);

  const issues = items
    .filter((i) => !i.is_valid)
    .map((i) => ({
      name: i.name,
      scope: i.scope,
      errors: i.validation_errors,
      path: i.relative_path,
    }));

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium flex items-center gap-2">
        {issues.length === 0 ? (
          <>
            <CheckCircle className="h-4 w-4 text-green-500" />
            All configs valid
          </>
        ) : (
          <>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
            {issues.length} issue{issues.length !== 1 ? "s" : ""} found
          </>
        )}
      </h3>
      <ScrollArea className="max-h-[300px]">
        <div className="space-y-2">
          {issues.map((issue, i) => (
            <div key={i} className="rounded-md border p-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">{issue.name}</span>
                <span className="text-muted-foreground">{issue.scope}</span>
              </div>
              <p className="text-muted-foreground font-mono mt-1">{issue.path}</p>
              <ul className="mt-1 text-destructive">
                {issue.errors.map((err, j) => (
                  <li key={j}>- {err}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
```

### 3. Create recent changes

```tsx
// src/components/dashboard/recent-changes.tsx
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useConfig } from "@/hooks/use-config";

export function RecentChanges() {
  const items = useRegistryStore((s) => s.items);
  const setSelectedItem = useSidebarStore((s) => s.setSelectedItem);
  const { openConfig } = useConfig();

  const recent = [...items]
    .sort((a, b) => b.metadata.modified_at - a.metadata.modified_at)
    .slice(0, 15);

  const handleClick = (id: string) => {
    setSelectedItem(id);
    openConfig(id);
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">Recent Changes</h3>
      <ScrollArea className="max-h-[300px]">
        <div className="space-y-1">
          {recent.map((item) => (
            <button
              key={item.id}
              onClick={() => handleClick(item.id)}
              className="w-full text-left rounded-md hover:bg-accent p-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium truncate">{item.name}</span>
                <span className="text-muted-foreground shrink-0 ml-2">
                  {formatTimeAgo(item.metadata.modified_at)}
                </span>
              </div>
              <span className="text-muted-foreground">{item.component_type} - {item.scope}</span>
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor(Date.now() / 1000 - timestamp);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
```

### 4. Compose dashboard

```tsx
// src/components/dashboard/dashboard.tsx
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { useRegistryStore } from "@/stores/registry-store";
import { StatsGrid } from "./stats-grid";
import { HealthCheck } from "./health-check";
import { RecentChanges } from "./recent-changes";

export function Dashboard() {
  const refresh = useRegistryStore((s) => s.refresh);
  const isLoading = useRegistryStore((s) => s.isLoading);

  return (
    <div className="h-full overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Overview</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => refresh()}
          disabled={isLoading}
          className="h-7 text-xs gap-1"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <StatsGrid />

      <div className="grid grid-cols-2 gap-6">
        <HealthCheck />
        <RecentChanges />
      </div>
    </div>
  );
}
```

### 5. Show dashboard when no file open

Update `editor-area.tsx` empty state:
```tsx
import { Dashboard } from "@/components/dashboard/dashboard";

// Replace the "No file open" section:
if (tabs.length === 0 || !activeTabId) {
  return <Dashboard />;
}
```

### 6. Create command palette

```tsx
// src/components/command-palette.tsx
import { useEffect, useState, useMemo } from "react";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "@/components/ui/command";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useConfig } from "@/hooks/use-config";
import { usePreferencesStore } from "@/stores/preferences-store";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const items = useRegistryStore((s) => s.items);
  const setSelectedItem = useSidebarStore((s) => s.setSelectedItem);
  const { openConfig } = useConfig();
  const { theme, setTheme } = usePreferencesStore();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const handleSelectConfig = (id: string) => {
    setSelectedItem(id);
    openConfig(id);
    setOpen(false);
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Search configs and actions..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>

        <CommandGroup heading="Configs">
          {items.slice(0, 20).map((item) => (
            <CommandItem
              key={item.id}
              value={`${item.name} ${item.component_type}`}
              onSelect={() => handleSelectConfig(item.id)}
            >
              <span className="flex-1">{item.name}</span>
              <span className="text-xs text-muted-foreground">{item.component_type}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => { setTheme(theme === "dark" ? "light" : "dark"); setOpen(false); }}>
            Toggle Theme ({theme === "dark" ? "Light" : "Dark"})
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
```

### 7. Create error boundary

```tsx
// src/components/error-boundary.tsx
import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="h-full flex flex-col items-center justify-center gap-4 p-8">
            <p className="text-sm text-destructive">Something went wrong</p>
            <p className="text-xs text-muted-foreground font-mono max-w-md text-center">
              {this.state.error?.message}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              Try Again
            </Button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
```

### 8. Wire error boundary + command palette in App.tsx

```tsx
// src/App.tsx
import { ErrorBoundary } from "./components/error-boundary";
import { CommandPalette } from "./components/command-palette";

function App() {
  // ... existing code ...

  return (
    <ErrorBoundary>
      <div className="h-screen flex flex-col bg-background text-foreground">
        <Titlebar />
        {isLoading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState error={error} />
        ) : (
          <AppShell />
        )}
        <StatusBar />
        <CommandPalette />
      </div>
    </ErrorBoundary>
  );
}
```

### 9. Add shadcn card component

```bash
npx shadcn@latest add card
```

### 10. Configure production build

Update `src-tauri/tauri.conf.json`:
```json
{
  "bundle": {
    "active": true,
    "targets": "all",
    "identifier": "com.agent-dock.app",
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ],
    "macOS": {
      "minimumSystemVersion": "10.15"
    }
  }
}
```

### 11. Create app icons

Generate from source SVG:
```bash
npx @tauri-apps/cli icon src-tauri/icons/app-icon.png
```

### 12. Final theme audit

- Ensure all components use CSS variables (`bg-background`, `text-foreground`)
- Verify dark/light toggle works end-to-end
- Test all shadcn components render correctly in both themes
- Ensure Monaco theme matches app theme on toggle

### 13. Build and test

```bash
# Development
npm run tauri dev

# Production build
npm run tauri build

# Output:
# macOS: src-tauri/target/release/bundle/dmg/Agent Dock_1.0.0_aarch64.dmg
# Windows: src-tauri/target/release/bundle/msi/Agent Dock_1.0.0_x64_en-US.msi
# Linux: src-tauri/target/release/bundle/appimage/agent-dock_1.0.0_amd64.AppImage
```

## Todo List
- [ ] Create `StatsGrid` with 8 type cards
- [ ] Create `HealthCheck` validation report
- [ ] Create `RecentChanges` timeline
- [ ] Compose `Dashboard` container
- [ ] Show dashboard when no file open in editor area
- [ ] Create `CommandPalette` with Cmd+K shortcut
- [ ] Add shadcn `card` and `command` components
- [ ] Create `ErrorBoundary` component
- [ ] Wire error boundary + command palette in App.tsx
- [ ] Generate app icons via Tauri CLI
- [ ] Configure bundle settings in tauri.conf.json
- [ ] Theme audit: dark/light consistency across all components
- [ ] Add loading skeletons for dashboard sections
- [ ] Test: dashboard shows correct stats
- [ ] Test: health check reports invalid configs
- [ ] Test: Cmd+K opens palette, search works
- [ ] Test: error boundary catches render errors
- [ ] Build production bundle for macOS
- [ ] Smoke test production build

## Success Criteria
- Dashboard shows correct counts per component type
- Health check lists invalid configs with error details
- Recent changes shows last 15 modified configs
- Cmd+K opens command palette, fuzzy search works
- Selecting config from palette opens it in editor
- Error boundary catches errors without crashing app
- Production build generates `.dmg` for macOS
- App launches from `.dmg` without code signing issues (dev mode)
- Theme toggle works in production build

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| macOS code signing for distribution | High | Medium | Dev build works unsigned. Notarization needed for public release. |
| Command palette performance with 500+ items | Low | Low | Show top 20 results, cmdk handles fuzzy search efficiently |
| Dashboard re-renders on every registry change | Medium | Low | Use selectors, memoize counts |
| Icon generation fails | Low | Low | Use placeholder icons, replace later |

## Security Considerations
- Production build uses CSP to restrict script sources
- No eval or unsafe-inline in production
- Bundle excludes dev dependencies
- macOS hardened runtime enabled by default in Tauri 2.0

## Next Steps
After this phase: v1.0 MVP is complete. Post-release priorities:
1. User feedback collection
2. Bug fixes from real-world usage
3. v1.5 planning: dependency manager, improved CJS parsing

## Unresolved Questions
1. **Code signing**: Need Apple Developer account ($99/yr) for notarized distribution. Self-signed OK for initial community release?
2. **Auto-updates**: Tauri supports updater plugin. Add in v1.1?
3. **Telemetry**: Should v1.0 include opt-in usage analytics? Probably not for MVP.
4. **CI/CD**: GitHub Actions for cross-platform builds. Set up in parallel with v1.0 development?
