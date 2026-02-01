// Shared TypeScript types matching Rust structs (Phase 2+)

export type ComponentType =
  | "skill"
  | "command"
  | "agent"
  | "hook"
  | "workflow"
  | "output_style"
  | "plugin"
  | "mcp_server";

export type Scope = "global" | "local";

export interface ConfigMetadata {
  frontmatter: Record<string, unknown> | null;
  description: string | null;
  version: string | null;
  dependencies: string[];
  file_size: number;
  modified_at: number;
  created_at: number;
}

export interface ConfigItem {
  id: string;
  name: string;
  component_type: ComponentType;
  scope: Scope;
  file_path: string;
  relative_path: string;
  metadata: ConfigMetadata;
  is_valid: boolean;
  validation_errors: string[];
}

export interface Registry {
  items: ConfigItem[];
  global_path: string;
  local_path: string | null;
  last_scan: number;
}

export type ChangeType = "created" | "modified" | "deleted" | "unknown";

export interface ConfigChangeEvent {
  changed_paths: string[];
  event_type: ChangeType;
}

export type EditorMode = "raw" | "form" | "diff";

export interface EditorTab {
  id: string;
  config_id: string;
  name: string;
  is_dirty: boolean;
}
