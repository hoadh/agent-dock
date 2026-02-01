use serde::{Deserialize, Serialize};

/// Event payload emitted to the frontend when config files change.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigChangeEvent {
    pub changed_paths: Vec<String>,
    pub event_type: ChangeType,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChangeType {
    Created,
    Modified,
    Deleted,
    Unknown,
}
