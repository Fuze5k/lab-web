import example from "../core/example-scene.json";
import { DEFAULT_MODEL, MAX_TOPIC, anthropicClient, generateScene } from "../core/generate";
import type { Issue, Scene } from "../core/scene";
import { clear, h } from "../dom";

const EXAMPLES = ["How does a refrigerator work?", "How does a mechanical watch keep time?", "How do bicycle gears work?", "How does a vaccine train the immune system?"];
const MODELS: [string, string][] = [
  [DEFAULT_MODEL, "Claude Sonnet 5.5 (default)"],
  ["claude-opus-5-5", "Claude Opus 5.5 (slower, costs more)"],
  ["claude-haiku-5-5", "Claude Haiku 5.5 (fastest, cheapest)"],
];

const exampleJson = () => JSON.stringify(example);

export function openAsk(onScene: (scene: Scene) => void) {
  const dialog = h("dialog", { class: "ask-dialog", "aria-labelledby": "ask-title" });
  // The key is read from this field at submit time and passed to the client closure. It is never put in
  // storage, the URL, a cookie or the page text.
  const key = h("input", { id: "ask-key", type: "password", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "sk-ant-…", "data-lpignore": "true" });
  const topic = h("input", { id: "ask-topic", type: "text", maxlength: MAX_TOPIC, placeholder: "How does a refrigerator work?", autocomplete: "off" });
  const model = h("select", { id: "ask-model" }, ...MODELS.map(([v, l]) => h("option", { value: v }, l)));
  const status = h("div", { class: "ask-status", role: "status", "aria-live": "polite" });
  const issuesBox = h("details", { class: "ask-issues", hidden: true });
  const go = h("button", { class: "btn primary", type: "submit" }, "Generate explainer");
  const cancel = h("button", { class: "btn ghost", type: "button" }, "Close");
  let abort: AbortController | null = null;

  const chips = h(
    "div",
    { class: "ask-examples" },
    ...EXAMPLES.map((e) =>
      h("button", { class: "chip", type: "button", onclick: () => { topic.value = e; topic.focus(); } }, e),
    ),
  );

  const form = h(
    "form",
    { class: "ask-form", method: "dialog" },
    h("div", { class: "ask-head" }, h("h2", { id: "ask-title" }, "Ask anything"), h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => close() }, "×")),
    h("p", { class: "ask-lead" }, "Type a topic. Claude builds a new step-by-step 3D explainer from simple shapes, and a checker rejects anything that breaks the format. It cannot tell whether the facts are right, so read the result with care."),
    h("label", { for: "ask-topic" }, "What do you want to understand?"),
    topic,
    chips,
    h("label", { for: "ask-key" }, "Your Anthropic API key"),
    key,
    h("p", { class: "ask-note" }, "The key stays in this tab’s memory and is sent only to api.anthropic.com, straight from your browser. There is no server here. Close the tab and it is gone. Anthropic bills your account. Our estimate, not measured: a few cents per explainer on Sonnet, at most about 20 cents if the first answer has to be repaired."),
    h("label", { for: "ask-model" }, "Model"),
    model,
    status,
    issuesBox,
    h("div", { class: "ask-actions" }, cancel, go),
  );
  dialog.append(form);
  document.body.append(dialog);

  function close() {
    abort?.abort();
    dialog.close();
  }
  cancel.addEventListener("click", close);
  dialog.addEventListener("close", () => dialog.remove());

  function showIssues(issues: Issue[]) {
    clear(issuesBox);
    issuesBox.hidden = issues.length === 0;
    if (!issues.length) return;
    issuesBox.append(h("summary", {}, `What the checker rejected (${issues.length})`), h("ul", {}, ...issues.slice(0, 12).map((i) => h("li", {}, `${i.path}: ${i.message}`))));
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showIssues([]);
    status.className = "ask-status";
    if (!key.value.trim()) {
      status.textContent = "Paste your API key first.";
      status.classList.add("err");
      key.focus();
      return;
    }
    go.disabled = true;
    abort = new AbortController();
    status.textContent = "Asking the model…";
    try {
      const client = anthropicClient(key.value, { model: model.value });
      const result = await generateScene(client, exampleJson(), topic.value, {
        signal: abort.signal,
        onAttempt: (n) => (status.textContent = n === 1 ? "Asking the model…" : "The checker found problems. Asking once more with the exact issues…"),
      });
      if (result.ok) {
        dialog.close();
        onScene(result.scene);
      } else {
        status.textContent = result.reason;
        status.classList.add("err");
        showIssues(result.issues);
      }
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : "Something went wrong.";
      status.classList.add("err");
    } finally {
      go.disabled = false;
      abort = null;
    }
  });

  dialog.showModal();
  topic.focus();
}
