use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ComponentType {
    Skill,
    Command,
    Agent,
    Hook,
    Workflow,
    OutputStyle,
    Plugin,
    McpServer,
}

impl ComponentType {
    /// Directory name under .claude/ for this component type
    pub fn dir_name(&self) -> &str {
        match self {
            ComponentType::Skill => "skills",
            ComponentType::Command => "commands",
            ComponentType::Agent => "agents",
            ComponentType::Hook => "hooks",
            ComponentType::Workflow => "workflows",
            ComponentType::OutputStyle => "output-styles",
            ComponentType::Plugin => "plugins",
            ComponentType::McpServer => "mcp-servers",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    Global,
    Local,
}

/// Metadata extracted from config files - sent as part of registry (lightweight).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigMetadata {
    pub frontmatter: Option<HashMap<String, serde_json::Value>>,
    pub description: Option<String>,
    pub version: Option<String>,
    pub dependencies: Vec<String>,
    pub file_size: u64,
    pub modified_at: u64,
    pub created_at: u64,
}

/// A single config item in the registry.
/// NOTE: No `content` field - registry is metadata-only. Content is lazy-loaded via IPC.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigItem {
    pub id: String,
    pub name: String,
    pub component_type: ComponentType,
    pub scope: Scope,
    pub file_path: PathBuf,
    pub relative_path: String,
    pub metadata: ConfigMetadata,
    pub is_valid: bool,
    pub validation_errors: Vec<String>,
}

impl ConfigItem {
    pub fn new(
        name: String,
        component_type: ComponentType,
        scope: Scope,
        file_path: PathBuf,
        relative_path: String,
        metadata: ConfigMetadata,
    ) -> Self {
        let scope_prefix = match &scope {
            Scope::Global => "global",
            Scope::Local => "local",
        };
        let type_prefix = match &component_type {
            ComponentType::Skill => "skill",
            ComponentType::Command => "command",
            ComponentType::Agent => "agent",
            ComponentType::Hook => "hook",
            ComponentType::Workflow => "workflow",
            ComponentType::OutputStyle => "output_style",
            ComponentType::Plugin => "plugin",
            ComponentType::McpServer => "mcp_server",
        };
        let id = format!("{}:{}:{}", scope_prefix, type_prefix, name);

        Self {
            id,
            name,
            component_type,
            scope,
            file_path,
            relative_path,
            metadata,
            is_valid: true,
            validation_errors: Vec::new(),
        }
    }
}

/// The full registry of all scanned config items.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Registry {
    pub items: Vec<ConfigItem>,
    pub global_path: PathBuf,
    pub local_path: Option<PathBuf>,
    pub last_scan: u64,
}

impl Registry {
    pub fn new() -> Self {
        Self {
            items: Vec::new(),
            global_path: PathBuf::new(),
            local_path: None,
            last_scan: 0,
        }
    }
}
