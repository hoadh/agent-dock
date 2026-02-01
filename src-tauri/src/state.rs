use std::sync::Mutex;

use crate::scanner::types::Registry;

/// Application state shared across all IPC commands.
pub struct AppState {
    pub registry: Mutex<Registry>,
}

impl AppState {
    pub fn new() -> Self {
        let mut registry = Registry::new();
        registry.scan_global();
        Self {
            registry: Mutex::new(registry),
        }
    }
}
