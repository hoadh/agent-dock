import { create } from "zustand";
import type { Scope, ComponentType } from "@/lib/types";

export type ScopeFilter = Scope | "all";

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

export const useSidebarStore = create<SidebarState & SidebarActions>()(
  (set, get) => ({
    scopeFilter: "all",
    searchQuery: "",
    expandedSections: new Set<ComponentType>([
      "skill",
      "command",
      "agent",
      "hook",
    ]),
    selectedItemId: null,

    setScopeFilter: (scopeFilter) => set({ scopeFilter }),
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    toggleSection: (type) => {
      const expanded = new Set(get().expandedSections);
      if (expanded.has(type)) {
        expanded.delete(type);
      } else {
        expanded.add(type);
      }
      set({ expandedSections: expanded });
    },
    setSelectedItem: (id) => set({ selectedItemId: id }),
  }),
);
