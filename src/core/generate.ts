// Live "Ask anything": the browser calls the Anthropic Messages API directly with the visitor's own key.
// Same flow as the Kotlin app (Live.kt): ask, validate, send the exact issues back once, then give up.
import { parseScene } from "./parse";
import type { Issue, Scene } from "./scene";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export type ModelClient = (system: string, messages: ChatMessage[], signal?: AbortSignal) => Promise<string>;

export type GenerateResult =
  | { ok: true; scene: Scene; attempts: number }
  | { ok: false; reason: string; issues: Issue[] };

export const MAX_TOPIC = 160;
export const DEFAULT_MODEL = "claude-sonnet-5-5";

export function systemPrompt(exampleJson: string): string {
  return `You design small 3D explainers for a web viewer. Reply with ONE JSON object in format conceptlab/1 and nothing else.
The user gives a topic. Build a simple 3D model of how the thing works from primitive parts, plus 4 to 6 steps that teach it.

Rules (they are checked by a program; a violation is rejected):
- Space is metres, +Y up, origin at the centre of the base. Everything must fit x,z in [-0.6,0.6] and y in [-0.05,1.1].
- 6 to 30 parts. shape is one of box, sphere, cylinder, cone. size is [x,y,z] in metres, each 0.005 to 1.2 (cylinder and cone: x,z are the diameter, y is the height).
- Every part has id (lowercase letters, digits, underscore), name, shape, pos, size, color (#RRGGBB), info (one or two plain sentences, at most 240 characters).
  Optional: rot (degrees), opacity 0.15 to 1, anim {type spin|pulse|bob, axis x|y|z, speed 0.05 to 2}.
- Use flows (0 to 6) for things that move along a path: liquids, heat, electricity, signals. A flow has id, label, color, points (2 to 16 positions) and speed 0.05 to 1.
- 3 to 8 steps, each with title (at most 48 characters), text (at most 280 characters), optional highlight (part ids), flows (flow ids) and moves (part id and its new pos).
- Spread parts out so the shapes read clearly. Use opacity for casings so inner parts stay visible. Use colour to separate roles.
- Be factually correct and plain. No brand names, no people, nothing unsafe. If the topic is not something that can be explained this way, still return the closest harmless explainer.
- Output only the JSON object, no markdown, no commentary. Keys other than those listed are rejected.

Here is a complete valid example for a different topic:
${exampleJson}`;
}

export function repairRequest(issues: Issue[]): string {
  return (
    "The JSON broke these rules. Fix every one and reply with only the corrected JSON object:\n" +
    issues
      .slice(0, 12)
      .map((i) => `- ${i.path}: ${i.message}`)
      .join("\n")
  );
}

export async function generateScene(
  client: ModelClient,
  exampleJson: string,
  topic: string,
  opts: { maxRepairs?: number; signal?: AbortSignal; onAttempt?: (n: number) => void } = {},
): Promise<GenerateResult> {
  const clean = topic.trim();
  if (!clean) return { ok: false, reason: "Type something you want to understand.", issues: [] };
  if ([...clean].length > MAX_TOPIC) return { ok: false, reason: `Keep the topic under ${MAX_TOPIC} characters.`, issues: [] };
  const system = systemPrompt(exampleJson);
  const messages: ChatMessage[] = [{ role: "user", content: `Topic: ${clean}` }];
  let lastIssues: Issue[] = [];
  const maxRepairs = opts.maxRepairs ?? 1;
  for (let attempt = 1; attempt <= maxRepairs + 1; attempt++) {
    opts.onAttempt?.(attempt);
    let reply: string;
    try {
      reply = await client(system, messages, opts.signal);
    } catch (e) {
      return { ok: false, reason: e instanceof Error ? e.message : "The model request failed.", issues: [] };
    }
    const parsed = parseScene(reply);
    if (parsed.kind === "ok") return { ok: true, scene: parsed.scene, attempts: attempt };
    messages.push({ role: "assistant", content: reply });
    if (parsed.kind === "invalid") {
      lastIssues = parsed.issues;
      messages.push({ role: "user", content: repairRequest(parsed.issues) });
    } else {
      lastIssues = [{ code: "malformed", path: "$", message: parsed.reason }];
      messages.push({
        role: "user",
        content: `That was not a single valid JSON object (${parsed.reason}). Reply with only the JSON object.`,
      });
    }
  }
  return { ok: false, reason: "The model could not produce a valid scene for this topic. Try rephrasing it.", issues: lastIssues };
}

function describeError(status: number, body: string): string {
  let detail: string | undefined;
  try {
    detail = JSON.parse(body)?.error?.message;
  } catch {
    detail = undefined;
  }
  if (status === 401 || status === 403) return "The API key was rejected.";
  if (status === 429) return "Rate limited. Wait a moment and try again.";
  return `Model request failed (${status})${detail ? `: ${detail}` : ""}`;
}

export function extractText(body: unknown): string {
  const root = body as { content?: { type: string; text?: string }[]; stop_reason?: string } | null;
  if (!root || !Array.isArray(root.content)) throw new Error("The model answer has no content.");
  const text = root.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  if (!text.trim()) {
    const types = root.content.map((b) => b.type).join(",");
    throw new Error(`The model answer was empty (stop_reason=${root.stop_reason ?? "unknown"}, blocks=[${types}]).`);
  }
  return text;
}

/** Anthropic Messages API straight from the browser. The key lives only in the closure: never stored, never logged. */
export function anthropicClient(apiKey: string, opts: { model?: string; endpoint?: string; maxTokens?: number } = {}): ModelClient {
  if (!apiKey.trim()) throw new Error("API key is empty");
  const endpoint = opts.endpoint ?? "https://api.anthropic.com/v1/messages";
  return async (system, messages, signal) => {
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        signal,
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey.trim(),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({ model: opts.model ?? DEFAULT_MODEL, max_tokens: opts.maxTokens ?? 8000, system, messages }),
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw new Error("Cancelled.");
      throw new Error("Network problem: could not reach api.anthropic.com.");
    }
    const bodyText = await res.text();
    if (!res.ok) throw new Error(describeError(res.status, bodyText));
    try {
      return extractText(JSON.parse(bodyText));
    } catch (e) {
      if (e instanceof SyntaxError) throw new Error("The model answered with something that is not JSON.");
      throw e;
    }
  };
}
