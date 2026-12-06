import type { Issue, Scene } from "./scene";
import { validate } from "./validator";

export type ParseResult =
  | { kind: "ok"; scene: Scene }
  | { kind: "invalid"; issues: Issue[] }
  | { kind: "malformed"; reason: string };

/** First balanced top-level `{...}` object, ignoring braces inside strings (fences and prose around it are tolerated). */
export function extractJson(raw: string): string | null {
  const start = raw.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < raw.length; i++) {
    const c = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return raw.slice(start, i + 1);
  }
  return null;
}

export function parseScene(raw: string): ParseResult {
  const json = extractJson(raw);
  if (json === null) return { kind: "malformed", reason: "no JSON object found" };
  let doc: unknown;
  try {
    doc = JSON.parse(json);
  } catch (e) {
    return { kind: "malformed", reason: e instanceof Error ? e.message : "invalid JSON" };
  }
  const issues = validate(doc);
  if (issues.length) return { kind: "invalid", issues };
  return { kind: "ok", scene: doc as Scene };
}
