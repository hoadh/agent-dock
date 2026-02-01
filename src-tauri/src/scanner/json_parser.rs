use serde_json::Value;
use std::collections::HashMap;

/// Parse a JSON file into a HashMap.
pub fn parse_json_file(content: &str) -> Result<HashMap<String, Value>, String> {
    let parsed: Value = serde_json::from_str(content).map_err(|e| e.to_string())?;

    match parsed {
        Value::Object(map) => Ok(map.into_iter().collect()),
        _ => Err("JSON root is not an object".to_string()),
    }
}

/// Parse mcp.json and extract individual MCP server entries.
/// mcp.json structure: { "mcpServers": { "server-name": { ...config } } }
pub fn parse_mcp_servers(content: &str) -> Result<Vec<(String, HashMap<String, Value>)>, String> {
    let parsed: Value = serde_json::from_str(content).map_err(|e| e.to_string())?;
    let mut servers = Vec::new();

    let root = match &parsed {
        Value::Object(map) => map,
        _ => return Err("mcp.json root is not an object".to_string()),
    };

    // Try "mcpServers" key (standard format)
    let servers_obj = root
        .get("mcpServers")
        .or_else(|| root.get("mcp_servers"))
        .or_else(|| root.get("servers"));

    if let Some(Value::Object(map)) = servers_obj {
        for (name, config) in map {
            let config_map = match config {
                Value::Object(m) => m.iter().map(|(k, v)| (k.clone(), v.clone())).collect(),
                _ => HashMap::new(),
            };
            servers.push((name.clone(), config_map));
        }
    } else {
        // Fallback: treat the whole file as server entries
        for (name, config) in root {
            if let Value::Object(m) = config {
                let config_map = m.iter().map(|(k, v)| (k.clone(), v.clone())).collect();
                servers.push((name.clone(), config_map));
            }
        }
    }

    Ok(servers)
}

/// Parse plugin.json from a plugin directory.
pub fn parse_plugin_json(content: &str) -> Result<HashMap<String, Value>, String> {
    parse_json_file(content)
}
