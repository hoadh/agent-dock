pub mod frontmatter;
pub mod hook_parser;
pub mod json_parser;
pub mod registry;
pub mod types;
pub mod yaml_parser;

use log::warn;
use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;
use types::*;

/// Scan a .claude/ directory and return all discovered config items.
pub fn scan_directory(base_path: &Path, scope: Scope) -> Vec<ConfigItem> {
    let mut items = Vec::new();

    let scan_dirs = vec![
        ("skills", ComponentType::Skill),
        ("commands", ComponentType::Command),
        ("agents", ComponentType::Agent),
        ("hooks", ComponentType::Hook),
        ("workflows", ComponentType::Workflow),
        ("output-styles", ComponentType::OutputStyle),
        ("plugins", ComponentType::Plugin),
    ];

    for (dir_name, comp_type) in scan_dirs {
        let dir_path = base_path.join(dir_name);
        if dir_path.exists() && dir_path.is_dir() {
            items.extend(scan_component_dir(&dir_path, base_path, &comp_type, &scope));
        }
    }

    // Special: .mcp.json files at various levels
    for mcp_name in &[".mcp.json", "mcp.json"] {
        let mcp_path = base_path.join(mcp_name);
        if mcp_path.exists() {
            match parse_mcp_config(&mcp_path, base_path, &scope) {
                Ok(mcp_items) => items.extend(mcp_items),
                Err(e) => warn!("Failed to parse {}: {}", mcp_path.display(), e),
            }
        }
    }

    // Special: settings.json
    let settings_path = base_path.join("settings.json");
    if settings_path.exists() {
        if let Some(item) = parse_settings_file(&settings_path, base_path, &scope) {
            items.push(item);
        }
    }

    items
}

/// Scan a component-type directory recursively.
fn scan_component_dir(
    dir: &Path,
    base_path: &Path,
    comp_type: &ComponentType,
    scope: &Scope,
) -> Vec<ConfigItem> {
    let mut items = Vec::new();

    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) => {
            warn!("Cannot read directory {}: {}", dir.display(), e);
            return items;
        }
    };

    for entry in entries.flatten() {
        let path = entry.path();

        if path.is_dir() {
            // For plugins: look for plugin.json inside subdirectory
            if matches!(comp_type, ComponentType::Plugin) {
                let plugin_json = path.join("plugin.json");
                if plugin_json.exists() {
                    if let Some(item) =
                        parse_plugin_dir(&path, &plugin_json, base_path, scope)
                    {
                        items.push(item);
                    }
                }
            }
            // Recurse into subdirectories for other types
            items.extend(scan_component_dir(&path, base_path, comp_type, scope));
            continue;
        }

        if !path.is_file() {
            continue;
        }

        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();

        let item = match ext.as_str() {
            "md" => parse_markdown_file(&path, base_path, comp_type, scope),
            "json" => parse_json_config(&path, base_path, comp_type, scope),
            "yaml" | "yml" => parse_yaml_config(&path, base_path, comp_type, scope),
            "cjs" | "js" => parse_hook_file(&path, base_path, scope),
            _ => None,
        };

        if let Some(item) = item {
            items.push(item);
        }
    }

    items
}

/// Parse a markdown file with YAML frontmatter (skills, commands, agents, output-styles).
fn parse_markdown_file(
    path: &Path,
    base_path: &Path,
    comp_type: &ComponentType,
    scope: &Scope,
) -> Option<ConfigItem> {
    let content = fs::read_to_string(path).ok()?;
    let (fm, body) = frontmatter::parse_frontmatter(&content);

    let name = derive_name_from_path(path);
    let description = frontmatter::extract_description(&fm, &body);
    let dependencies = frontmatter::extract_dependencies(&fm);
    let version = frontmatter::extract_version(&fm);
    let (file_size, modified_at, created_at) = file_stats(path);

    let relative_path = path
        .strip_prefix(base_path)
        .unwrap_or(path)
        .to_string_lossy()
        .to_string();

    let metadata = ConfigMetadata {
        frontmatter: if fm.is_empty() { None } else { Some(fm) },
        description,
        version,
        dependencies,
        file_size,
        modified_at,
        created_at,
    };

    Some(ConfigItem::new(
        name,
        comp_type.clone(),
        scope.clone(),
        path.to_path_buf(),
        relative_path,
        metadata,
    ))
}

/// Parse a JSON config file.
fn parse_json_config(
    path: &Path,
    base_path: &Path,
    comp_type: &ComponentType,
    scope: &Scope,
) -> Option<ConfigItem> {
    let content = fs::read_to_string(path).ok()?;
    let data = json_parser::parse_json_file(&content).ok()?;

    let name = derive_name_from_path(path);
    let description = data
        .get("description")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let version = data
        .get("version")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let (file_size, modified_at, created_at) = file_stats(path);

    let relative_path = path
        .strip_prefix(base_path)
        .unwrap_or(path)
        .to_string_lossy()
        .to_string();

    let metadata = ConfigMetadata {
        frontmatter: Some(data),
        description,
        version,
        dependencies: Vec::new(),
        file_size,
        modified_at,
        created_at,
    };

    Some(ConfigItem::new(
        name,
        comp_type.clone(),
        scope.clone(),
        path.to_path_buf(),
        relative_path,
        metadata,
    ))
}

/// Parse a YAML config file (workflows).
fn parse_yaml_config(
    path: &Path,
    base_path: &Path,
    comp_type: &ComponentType,
    scope: &Scope,
) -> Option<ConfigItem> {
    let content = fs::read_to_string(path).ok()?;
    let data = yaml_parser::parse_yaml_file(&content).ok()?;

    let name = derive_name_from_path(path);
    let description = data
        .get("description")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let version = data
        .get("version")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let (file_size, modified_at, created_at) = file_stats(path);

    let relative_path = path
        .strip_prefix(base_path)
        .unwrap_or(path)
        .to_string_lossy()
        .to_string();

    let metadata = ConfigMetadata {
        frontmatter: Some(data),
        description,
        version,
        dependencies: Vec::new(),
        file_size,
        modified_at,
        created_at,
    };

    Some(ConfigItem::new(
        name,
        comp_type.clone(),
        scope.clone(),
        path.to_path_buf(),
        relative_path,
        metadata,
    ))
}

/// Parse a CJS/JS hook file.
fn parse_hook_file(path: &Path, base_path: &Path, scope: &Scope) -> Option<ConfigItem> {
    let content = fs::read_to_string(path).ok()?;
    let meta = hook_parser::parse_hook_file(&content);
    let description = hook_parser::extract_hook_description(&content, &meta);

    let name = derive_name_from_path(path);
    let (file_size, modified_at, created_at) = file_stats(path);

    let relative_path = path
        .strip_prefix(base_path)
        .unwrap_or(path)
        .to_string_lossy()
        .to_string();

    let metadata = ConfigMetadata {
        frontmatter: if meta.is_empty() { None } else { Some(meta) },
        description,
        version: None,
        dependencies: Vec::new(),
        file_size,
        modified_at,
        created_at,
    };

    Some(ConfigItem::new(
        name,
        ComponentType::Hook,
        scope.clone(),
        path.to_path_buf(),
        relative_path,
        metadata,
    ))
}

/// Parse MCP config file (.mcp.json) into individual server items.
fn parse_mcp_config(
    path: &Path,
    base_path: &Path,
    scope: &Scope,
) -> Result<Vec<ConfigItem>, String> {
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let servers = json_parser::parse_mcp_servers(&content)?;
    let (file_size, modified_at, created_at) = file_stats(path);

    let relative_path = path
        .strip_prefix(base_path)
        .unwrap_or(path)
        .to_string_lossy()
        .to_string();

    let items = servers
        .into_iter()
        .map(|(name, config)| {
            let description = config
                .get("description")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| {
                    config
                        .get("command")
                        .and_then(|v| v.as_str())
                        .map(|s| format!("MCP: {}", s))
                });

            let metadata = ConfigMetadata {
                frontmatter: Some(config),
                description,
                version: None,
                dependencies: Vec::new(),
                file_size,
                modified_at,
                created_at,
            };

            ConfigItem::new(
                name,
                ComponentType::McpServer,
                scope.clone(),
                path.to_path_buf(),
                relative_path.clone(),
                metadata,
            )
        })
        .collect();

    Ok(items)
}

/// Parse a plugin directory with plugin.json.
fn parse_plugin_dir(
    dir: &Path,
    plugin_json: &Path,
    base_path: &Path,
    scope: &Scope,
) -> Option<ConfigItem> {
    let content = fs::read_to_string(plugin_json).ok()?;
    let data = json_parser::parse_plugin_json(&content).ok()?;

    let name = dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("unknown")
        .to_string();

    let description = data
        .get("description")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let version = data
        .get("version")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let (file_size, modified_at, created_at) = file_stats(plugin_json);

    let relative_path = dir
        .strip_prefix(base_path)
        .unwrap_or(dir)
        .to_string_lossy()
        .to_string();

    let metadata = ConfigMetadata {
        frontmatter: Some(data),
        description,
        version,
        dependencies: Vec::new(),
        file_size,
        modified_at,
        created_at,
    };

    Some(ConfigItem::new(
        name,
        ComponentType::Plugin,
        scope.clone(),
        plugin_json.to_path_buf(),
        relative_path,
        metadata,
    ))
}

/// Parse settings.json as a special config item.
fn parse_settings_file(
    path: &Path,
    base_path: &Path,
    scope: &Scope,
) -> Option<ConfigItem> {
    let content = fs::read_to_string(path).ok()?;
    let data = json_parser::parse_json_file(&content).ok()?;
    let (file_size, modified_at, created_at) = file_stats(path);

    let relative_path = path
        .strip_prefix(base_path)
        .unwrap_or(path)
        .to_string_lossy()
        .to_string();

    // Extract hook configs from settings if present
    let has_hooks = data.contains_key("hooks");

    let metadata = ConfigMetadata {
        frontmatter: Some(data),
        description: Some(if has_hooks {
            "Settings with hook configurations".to_string()
        } else {
            "Claude Code settings".to_string()
        }),
        version: None,
        dependencies: Vec::new(),
        file_size,
        modified_at,
        created_at,
    };

    // Settings is not a standard component type, but we still track it
    // Use Hook type for settings.json since it primarily contains hook configs
    Some(ConfigItem::new(
        "settings".to_string(),
        ComponentType::Hook,
        scope.clone(),
        path.to_path_buf(),
        relative_path,
        metadata,
    ))
}

/// Derive a display name from file path (stem without extension).
fn derive_name_from_path(path: &Path) -> String {
    path.file_stem()
        .and_then(|n| n.to_str())
        .unwrap_or("unknown")
        .to_string()
}

/// Get file metadata: (size, modified_at, created_at).
fn file_stats(path: &Path) -> (u64, u64, u64) {
    match fs::metadata(path) {
        Ok(meta) => {
            let size = meta.len();
            let modified = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let created = meta
                .created()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            (size, modified, created)
        }
        Err(_) => (0, 0, 0),
    }
}
