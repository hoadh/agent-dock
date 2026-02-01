use gray_matter::engine::YAML;
use gray_matter::Matter;
use serde_json::Value;
use std::collections::HashMap;

/// Parse YAML frontmatter from markdown content.
/// Returns (frontmatter_map, body_content).
pub fn parse_frontmatter(content: &str) -> (HashMap<String, Value>, String) {
    let matter = Matter::<YAML>::new();
    let parsed = matter.parse(content);

    let data = match parsed.data {
        Some(pod) => {
            // Pod implements Into<serde_json::Value>
            let value: Value = pod.into();
            match value {
                Value::Object(map) => map.into_iter().collect(),
                _ => HashMap::new(),
            }
        }
        None => HashMap::new(),
    };

    (data, parsed.content)
}

/// Extract a description from frontmatter or first paragraph of body.
pub fn extract_description(
    frontmatter: &HashMap<String, Value>,
    body: &str,
) -> Option<String> {
    // Try frontmatter keys first
    for key in &["description", "desc", "summary"] {
        if let Some(Value::String(s)) = frontmatter.get(*key) {
            return Some(s.clone());
        }
    }

    // Fall back to first non-empty line of body
    body.lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty() && !l.starts_with('#'))
        .map(|l| {
            if l.chars().count() > 200 {
                let truncated: String = l.chars().take(197).collect();
                format!("{}...", truncated)
            } else {
                l.to_string()
            }
        })
}

/// Extract dependencies from frontmatter.
pub fn extract_dependencies(frontmatter: &HashMap<String, Value>) -> Vec<String> {
    for key in &["dependencies", "deps", "requires"] {
        if let Some(val) = frontmatter.get(*key) {
            match val {
                Value::Array(arr) => {
                    return arr
                        .iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect();
                }
                Value::String(s) => {
                    return s.split(',').map(|s| s.trim().to_string()).collect();
                }
                _ => {}
            }
        }
    }
    Vec::new()
}

/// Extract version from frontmatter.
pub fn extract_version(frontmatter: &HashMap<String, Value>) -> Option<String> {
    frontmatter
        .get("version")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
}
