// Generates the sample images used to tune and regression-test the layer extractor.
// Reads CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN from .env.local (never printed).
// Usage: node scripts/generate-samples.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

const sketch = (s) => `A clean pencil sketch of ${s}, white background, clear contours, single subject.`;
const SAMPLES = [
  ["cat", sketch("a sleepy cat sitting on a garden wall")],
  ["house", sketch("a small house with a tree")],
  ["portrait", sketch("an old man with a beard")],
  ["bicycle", sketch("a vintage bicycle leaning on a wall")],
  ["fruit", sketch("a bowl of fruit on a table")],
  ["landscape", sketch("a mountain lake with pine trees")],
  ["car", sketch("a sports car seen from the side")],
  ["sunflowers", sketch("a vase of sunflowers")],
  ["sailboat-painting", "A watercolor painting of a red sailboat on a blue sea, white background, single subject."],
  ["oranges-painting", "An oil painting of a bowl of oranges on a table, single subject."],
];

for (const [name, prompt] of SAMPLES) {
  const out = `tests/fixtures/samples/${name}.jpg`;
  if (existsSync(out)) { console.log("have", name); continue; }
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ prompt, steps: 4 }) });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 6000 * attempt)); continue; }
    if (!res.ok) { console.log("FAILED", name, res.status); break; }
    const json = await res.json();
    writeFileSync(out, Buffer.from(json.result.image, "base64"));
    console.log("saved", name);
    break;
  }
  await new Promise((r) => setTimeout(r, 5000));
}
