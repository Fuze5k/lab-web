import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validate } from "../src/core/validator";
import { generateScene, type ModelClient } from "../src/core/generate";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("conceptlab/1 validator (24 broken fixtures from the PICO app)", () => {
  const fixtures = readdirSync(new URL("./invalid", import.meta.url)).filter((f) => f.endsWith(".json"));
  it("has all 24 fixtures", () => expect(fixtures).toHaveLength(24));
  for (const f of fixtures) {
    it(`rejects ${f} with ${f.split("__")[0]}`, () => {
      const codes = validate(JSON.parse(read(`./invalid/${f}`))).map((i) => i.code);
      expect(codes).toContain(f.split("__")[0]);
    });
  }
});

describe("bundled scenes", () => {
  const dir = new URL("../src/scenes/", import.meta.url);
  const scenes = readdirSync(dir).filter((f) => f.endsWith(".json"));
  it("has six", () => expect(scenes).toHaveLength(6));
  for (const f of scenes) it(`${f} is valid`, () => expect(validate(JSON.parse(readFileSync(new URL(f, dir), "utf8")))).toEqual([]));
});

describe("live flow: validator gate and one repair round", () => {
  const good = readFileSync(new URL("../src/core/example-scene.json", import.meta.url), "utf8");
  const broken = JSON.stringify({ ...JSON.parse(good), id: "Bad Id" });
  const run = (replies: string[]) => {
    const seen: string[] = [];
    const client: ModelClient = async (_s, messages) => {
      seen.push(messages[messages.length - 1].content);
      return replies[seen.length - 1];
    };
    return { client, seen };
  };
  it("repairs once with the exact issues", async () => {
    const { client, seen } = run([broken, "```json\n" + good + "\n```"]);
    const r = await generateScene(client, good, "heat pump");
    expect(r.ok && r.attempts).toBe(2);
    expect(seen[1]).toContain("$.id");
  });
  it("gives up after the repair round and renders nothing", async () => {
    const { client, seen } = run([broken, broken, good]);
    const r = await generateScene(client, good, "heat pump");
    expect(r.ok).toBe(false);
    expect(seen).toHaveLength(2);
  });
});
