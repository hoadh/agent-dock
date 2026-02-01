import { create } from "zustand";
import { devtools, subscribeWithSelector } from "zustand/middleware";
import { temporal } from "zundo";
import type { EditorMode, EditorTab } from "@/lib/types";

interface EditorState {
  tabs: EditorTab[];
  activeTabId: string | null;
  content: string;
  originalContent: string;
  mode: EditorMode;
  isDirty: boolean;
}

interface EditorActions {
  openTab: (configId: string, name: string, content: string) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateContent: (content: string) => void;
  setMode: (mode: EditorMode) => void;
  markSaved: () => void;
}

export const useEditorStore = create<EditorState & EditorActions>()(
  devtools(
    temporal(
      subscribeWithSelector((set, get) => ({
        tabs: [],
        activeTabId: null,
        content: "",
        originalContent: "",
        mode: "raw" as EditorMode,
        isDirty: false,

        openTab: (configId, name, content) => {
          const tabId = configId;
          const existing = get().tabs.find((t) => t.id === tabId);
          if (existing) {
            set({
              activeTabId: tabId,
              content,
              originalContent: content,
              isDirty: false,
            });
          } else {
            set({
              tabs: [
                ...get().tabs,
                { id: tabId, config_id: configId, name, is_dirty: false },
              ],
              activeTabId: tabId,
              content,
              originalContent: content,
              isDirty: false,
            });
          }
        },

        closeTab: (tabId) => {
          const tabs = get().tabs.filter((t) => t.id !== tabId);
          const activeTabId =
            get().activeTabId === tabId
              ? (tabs[tabs.length - 1]?.id ?? null)
              : get().activeTabId;
          set({ tabs, activeTabId });
        },

        setActiveTab: (tabId) => set({ activeTabId: tabId }),

        updateContent: (content) => {
          const dirty = content !== get().originalContent;
          const tabs = get().tabs.map((t) =>
            t.id === get().activeTabId ? { ...t, is_dirty: dirty } : t,
          );
          set({ content, isDirty: dirty, tabs });
        },

        setMode: (mode) => set({ mode }),

        markSaved: () => {
          const tabs = get().tabs.map((t) =>
            t.id === get().activeTabId ? { ...t, is_dirty: false } : t,
          );
          set({ isDirty: false, originalContent: get().content, tabs });
        },
      })),
      {
        limit: 50,
        partialize: (state) => ({ content: state.content }),
      },
    ),
    { name: "editor" },
  ),
);
