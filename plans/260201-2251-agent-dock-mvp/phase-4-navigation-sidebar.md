# Phase 4: Navigation Sidebar

## Context Links
- [Plan Overview](plan.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)
- [Phase 3: State & Layout](phase-3-state-layout.md)

## Overview
Build the navigation sidebar with tree view grouped by component type. Includes scope toggle (Global/Local), project folder selector, search/filter, badge counts, and keyboard navigation.

## Key Insights
- Group items by `ComponentType`: Skills | Commands | Agents | Hooks | Workflows | Styles | Plugins | MCP
- Scope toggle filters displayed items (or shows both with visual distinction)
- Use shadcn `Collapsible` for tree sections, not a heavy tree library
- Search filters across all visible items (name + description)
- Badge counts update reactively from registry store
- Keyboard nav: arrow keys to move, Enter to open, Escape to close search

## Requirements
- Collapsible tree sections per component type
- Badge count next to each section header
- Scope toggle: Global | Local | All
- Project folder selector via Tauri dialog
- Search input filters items in real time
- Click item opens it in editor (triggers `useConfig.openConfig`)
- Keyboard navigation (up/down arrows, enter to select)
- Visual indicator for local overrides (dot or icon)
- Empty state when no items in category

## Architecture

### Component Tree
```
<Sidebar>
  <SidebarHeader>
    <ScopeToggle />           # Global | Local | All tabs
    <ProjectSelector />       # Folder picker button
  </SidebarHeader>
  <SearchInput />
  <ScrollArea>
    <NavSection type="skill">
      <NavSectionHeader label="Skills" count={32} />
      <NavItem item={skill1} />
      <NavItem item={skill2} />
    </NavSection>
    <NavSection type="command">
      ...
    </NavSection>
    ... (repeat for each type)
  </ScrollArea>
</Sidebar>
```

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `src/components/sidebar/sidebar.tsx` | create | Sidebar container |
| `src/components/sidebar/scope-toggle.tsx` | create | Global/Local/All toggle |
| `src/components/sidebar/project-selector.tsx` | create | Folder picker |
| `src/components/sidebar/search-input.tsx` | create | Filter input |
| `src/components/sidebar/nav-section.tsx` | create | Collapsible section with badge |
| `src/components/sidebar/nav-item.tsx` | create | Single config item row |
| `src/stores/sidebar-store.ts` | create | Sidebar UI state |
| `src/components/layout/app-shell.tsx` | modify | Insert Sidebar component |

## Implementation Steps

### 1. Create sidebar store

```typescript
// src/stores/sidebar-store.ts
import { create } from "zustand";
import type { Scope, ComponentType } from "@/lib/types";

type ScopeFilter = Scope | "all";

interface SidebarState {
  scopeFilter: ScopeFilter;
  searchQuery: string;
  expandedSections: Set<ComponentType>;
  selectedItemId: string | null;
}

interface SidebarActions {
  setScopeFilter: (scope: ScopeFilter) => void;
  setSearchQuery: (query: string) => void;
  toggleSection: (type: ComponentType) => void;
  setSelectedItem: (id: string | null) => void;
}

export const useSidebarStore = create<SidebarState & SidebarActions>((set, get) => ({
  scopeFilter: "all",
  searchQuery: "",
  expandedSections: new Set(["skill", "command", "agent", "hook"] as ComponentType[]),
  selectedItemId: null,

  setScopeFilter: (scopeFilter) => set({ scopeFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  toggleSection: (type) => {
    const expanded = new Set(get().expandedSections);
    expanded.has(type) ? expanded.delete(type) : expanded.add(type);
    set({ expandedSections: expanded });
  },
  setSelectedItem: (id) => set({ selectedItemId: id }),
}));
```

### 2. Create scope toggle

```tsx
// src/components/sidebar/scope-toggle.tsx
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSidebarStore } from "@/stores/sidebar-store";

export function ScopeToggle() {
  const { scopeFilter, setScopeFilter } = useSidebarStore();

  return (
    <Tabs value={scopeFilter} onValueChange={(v) => setScopeFilter(v as any)}>
      <TabsList className="w-full grid grid-cols-3 h-7">
        <TabsTrigger value="all" className="text-xs">All</TabsTrigger>
        <TabsTrigger value="global" className="text-xs">Global</TabsTrigger>
        <TabsTrigger value="local" className="text-xs">Local</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
```

### 3. Create project selector

```tsx
// src/components/sidebar/project-selector.tsx
import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { FolderOpen } from "lucide-react";
import { useRegistryStore } from "@/stores/registry-store";
import { usePreferencesStore } from "@/stores/preferences-store";

export function ProjectSelector() {
  const scanLocal = useRegistryStore((s) => s.scanLocal);
  const localPath = useRegistryStore((s) => s.localPath);
  const setLastProject = usePreferencesStore((s) => s.setLastProject);

  const selectProject = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (selected) {
      await scanLocal(selected);
      setLastProject(selected);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className="w-full justify-start text-xs gap-2 h-7"
      onClick={selectProject}
    >
      <FolderOpen className="h-3.5 w-3.5" />
      {localPath ? localPath.split("/").pop() : "Select Project"}
    </Button>
  );
}
```

### 4. Create search input

```tsx
// src/components/sidebar/search-input.tsx
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { useSidebarStore } from "@/stores/sidebar-store";

export function SearchInput() {
  const { searchQuery, setSearchQuery } = useSidebarStore();

  return (
    <div className="relative px-2 pb-2">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
      <Input
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search configs..."
        className="h-7 pl-8 text-xs"
      />
      {searchQuery && (
        <button
          onClick={() => setSearchQuery("")}
          className="absolute right-4 top-1/2 -translate-y-1/2"
        >
          <X className="h-3 w-3 text-muted-foreground" />
        </button>
      )}
    </div>
  );
}
```

### 5. Create nav section (collapsible group)

```tsx
// src/components/sidebar/nav-section.tsx
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { ChevronRight } from "lucide-react";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { ComponentType, ConfigItem } from "@/lib/types";
import { NavItem } from "./nav-item";

const TYPE_LABELS: Record<ComponentType, string> = {
  skill: "Skills",
  command: "Commands",
  agent: "Agents",
  hook: "Hooks",
  workflow: "Workflows",
  output_style: "Output Styles",
  plugin: "Plugins",
  mcp_server: "MCP Servers",
};

interface NavSectionProps {
  type: ComponentType;
  items: ConfigItem[];
}

export function NavSection({ type, items }: NavSectionProps) {
  const { expandedSections, toggleSection } = useSidebarStore();
  const isExpanded = expandedSections.has(type);

  if (items.length === 0) return null;

  return (
    <Collapsible open={isExpanded} onOpenChange={() => toggleSection(type)}>
      <CollapsibleTrigger className="flex items-center w-full px-2 py-1 text-xs font-medium hover:bg-accent rounded-sm">
        <ChevronRight
          className={`h-3.5 w-3.5 mr-1 transition-transform ${isExpanded ? "rotate-90" : ""}`}
        />
        <span className="flex-1 text-left">{TYPE_LABELS[type]}</span>
        <Badge variant="secondary" className="h-4 text-[10px] px-1.5">
          {items.length}
        </Badge>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="ml-4 border-l pl-2">
          {items.map((item) => (
            <NavItem key={item.id} item={item} />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
```

### 6. Create nav item

```tsx
// src/components/sidebar/nav-item.tsx
import { cn } from "@/lib/utils";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useConfig } from "@/hooks/use-config";
import type { ConfigItem } from "@/lib/types";

interface NavItemProps {
  item: ConfigItem;
}

export function NavItem({ item }: NavItemProps) {
  const { selectedItemId, setSelectedItem } = useSidebarStore();
  const { openConfig } = useConfig();
  const isSelected = selectedItemId === item.id;

  const handleClick = () => {
    setSelectedItem(item.id);
    openConfig(item.id);
  };

  return (
    <button
      onClick={handleClick}
      className={cn(
        "flex items-center w-full px-2 py-1 text-xs rounded-sm hover:bg-accent text-left gap-2",
        isSelected && "bg-accent text-accent-foreground"
      )}
    >
      <span className="truncate flex-1">{item.name}</span>
      {item.scope === "local" && (
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
      )}
      {!item.is_valid && (
        <span className="h-1.5 w-1.5 rounded-full bg-destructive shrink-0" />
      )}
    </button>
  );
}
```

### 7. Compose sidebar container

```tsx
// src/components/sidebar/sidebar.tsx
import { useMemo } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ScopeToggle } from "./scope-toggle";
import { ProjectSelector } from "./project-selector";
import { SearchInput } from "./search-input";
import { NavSection } from "./nav-section";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { ComponentType, ConfigItem } from "@/lib/types";

const SECTION_ORDER: ComponentType[] = [
  "skill", "command", "agent", "hook",
  "workflow", "output_style", "plugin", "mcp_server",
];

export function Sidebar() {
  const items = useRegistryStore((s) => s.items);
  const { scopeFilter, searchQuery } = useSidebarStore();

  const filteredItems = useMemo(() => {
    let result = items;

    // Filter by scope
    if (scopeFilter !== "all") {
      result = result.filter((i) => i.scope === scopeFilter);
    }

    // Filter by search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.metadata.description?.toLowerCase().includes(q)
      );
    }

    return result;
  }, [items, scopeFilter, searchQuery]);

  const groupedItems = useMemo(() => {
    const groups = new Map<ComponentType, ConfigItem[]>();
    for (const type of SECTION_ORDER) {
      groups.set(type, filteredItems.filter((i) => i.component_type === type));
    }
    return groups;
  }, [filteredItems]);

  return (
    <div className="h-full flex flex-col">
      <div className="p-2 space-y-2">
        <ScopeToggle />
        <ProjectSelector />
      </div>
      <Separator />
      <SearchInput />
      <ScrollArea className="flex-1">
        <div className="p-1 space-y-0.5">
          {SECTION_ORDER.map((type) => (
            <NavSection
              key={type}
              type={type}
              items={groupedItems.get(type) || []}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
```

### 8. Update app-shell to insert sidebar

Replace the sidebar placeholder in `app-shell.tsx`:
```tsx
import { Sidebar } from "@/components/sidebar/sidebar";

// In the first ResizablePanel:
<ResizablePanel defaultSize={sidebarWidth} minSize={15} maxSize={35} onResize={setSidebarWidth}>
  <Sidebar />
</ResizablePanel>
```

### 9. Add keyboard navigation

Add to `sidebar.tsx` a `useEffect` with keyboard handler:
```tsx
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement?.tagName === "INPUT") return;

    const currentId = useSidebarStore.getState().selectedItemId;
    const allItems = filteredItems;
    const currentIndex = allItems.findIndex((i) => i.id === currentId);

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        const nextIndex = Math.min(currentIndex + 1, allItems.length - 1);
        setSelectedItem(allItems[nextIndex]?.id || null);
        break;
      case "ArrowUp":
        e.preventDefault();
        const prevIndex = Math.max(currentIndex - 1, 0);
        setSelectedItem(allItems[prevIndex]?.id || null);
        break;
      case "Enter":
        if (currentId) openConfig(currentId);
        break;
    }
  };

  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, [filteredItems]);
```

## Todo List
- [ ] Create `sidebar-store.ts` with scope filter, search, expanded sections
- [ ] Implement `ScopeToggle` with All/Global/Local tabs
- [ ] Implement `ProjectSelector` with Tauri dialog
- [ ] Implement `SearchInput` with clear button
- [ ] Implement `NavSection` collapsible with badge counts
- [ ] Implement `NavItem` with scope indicator dot
- [ ] Compose `Sidebar` container with filtering + grouping
- [ ] Add shadcn `collapsible` component
- [ ] Insert Sidebar into app-shell
- [ ] Add keyboard navigation (arrow keys + enter)
- [ ] Test: scope toggle filters items correctly
- [ ] Test: search filters by name and description
- [ ] Test: clicking item opens in editor

## Success Criteria
- Tree shows all component types with correct counts
- Scope toggle filters between Global/Local/All
- Project selector opens folder dialog, scans `.claude/`
- Search filters items in real-time
- Click opens item in editor (center panel)
- Local items have blue indicator dot
- Invalid items have red indicator dot
- Sections collapse/expand with chevron animation
- Keyboard navigation works (up/down/enter)

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Large item count (500+) slow render | Low | Medium | Virtualize with `react-window` if needed |
| Tauri dialog plugin not configured | Medium | Low | Ensure `tauri-plugin-dialog` in capabilities |
| Search performance on large registry | Low | Low | useMemo + debounce search input |

## Security Considerations
- Project selector only reads directory paths, not contents
- Search operates on in-memory data, no IPC for each keystroke
- No user-generated HTML rendered in sidebar items

## Next Steps
After this phase: Phase 5 (Config Editor) fills the center panel. Items clicked in sidebar open there.

## Unresolved Questions
1. **Drag-to-reorder**: Listed as nice-to-have in brainstorm. Skip for v1.0?
2. **Multi-select**: Should users be able to select multiple items for bulk operations? Probably v1.5.
