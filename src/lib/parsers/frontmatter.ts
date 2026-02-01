import YAML from "yaml";

export interface ParsedConfig {
  frontmatter: Record<string, unknown>;
  body: string;
  raw: string;
}

/**
 * Parse YAML frontmatter from content.
 * Handles --- delimited frontmatter blocks.
 */
export function parseFrontmatter(content: string): ParsedConfig {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: content, raw: content };
  }

  try {
    const frontmatter = YAML.parse(match[1]) ?? {};
    return {
      frontmatter: typeof frontmatter === "object" ? frontmatter : {},
      body: match[2],
      raw: content,
    };
  } catch {
    return { frontmatter: {}, body: content, raw: content };
  }
}

/**
 * Serialize frontmatter + body back into a complete document.
 */
export function serializeFrontmatter(
  frontmatter: Record<string, unknown>,
  body: string,
): string {
  const cleaned = Object.fromEntries(
    Object.entries(frontmatter).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ),
  );

  if (Object.keys(cleaned).length === 0) {
    return body;
  }

  const yaml = YAML.stringify(cleaned, { lineWidth: 0 }).trimEnd();
  return `---\n${yaml}\n---\n${body}`;
}
