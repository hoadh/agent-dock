use super::types::*;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

impl Registry {
    /// Scan the global ~/.claude/ directory.
    pub fn scan_global(&mut self) {
        if let Some(home) = dirs::home_dir() {
            let claude_dir = home.join(".claude");
            if claude_dir.exists() {
                self.global_path = claude_dir.clone();
                let items = super::scan_directory(&claude_dir, Scope::Global);
                self.items.extend(items);
                self.last_scan = now_unix();
            }
        }
    }

    /// Scan a local project .claude/ directory.
    pub fn scan_local(&mut self, project_path: &Path) {
        let claude_dir = project_path.join(".claude");
        if claude_dir.exists() {
            // Remove previous local items
            self.items.retain(|i| i.scope != Scope::Local);
            let items = super::scan_directory(&claude_dir, Scope::Local);
            self.items.extend(items);
            self.local_path = Some(claude_dir);
            self.last_scan = now_unix();
        }
    }

    /// Clear and rescan all known paths.
    pub fn rescan(&mut self) {
        let global = self.global_path.clone();
        let local = self.local_path.clone();
        self.items.clear();

        if global.exists() {
            self.items
                .extend(super::scan_directory(&global, Scope::Global));
        }
        if let Some(ref local_path) = local {
            if local_path.exists() {
                self.items
                    .extend(super::scan_directory(local_path, Scope::Local));
            }
        }
        self.last_scan = now_unix();
    }

    /// Get items by component type.
    pub fn get_by_type(&self, t: &ComponentType) -> Vec<&ConfigItem> {
        self.items.iter().filter(|i| &i.component_type == t).collect()
    }

    /// Get a single item by ID.
    pub fn get_by_id(&self, id: &str) -> Option<&ConfigItem> {
        self.items.iter().find(|i| i.id == id)
    }

    /// Get items by scope.
    pub fn get_by_scope(&self, s: &Scope) -> Vec<&ConfigItem> {
        self.items.iter().filter(|i| &i.scope == s).collect()
    }

    /// Simple search across name, description, and relative_path.
    pub fn search(&self, query: &str) -> Vec<&ConfigItem> {
        let q = query.to_lowercase();
        self.items
            .iter()
            .filter(|item| {
                item.name.to_lowercase().contains(&q)
                    || item.relative_path.to_lowercase().contains(&q)
                    || item
                        .metadata
                        .description
                        .as_ref()
                        .map(|d| d.to_lowercase().contains(&q))
                        .unwrap_or(false)
            })
            .collect()
    }
}

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
