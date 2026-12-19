import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import wrapped from "../wrapper.mjs";
import { types } from "../preset.mjs";

const require = createRequire(import.meta.url);
const config = require("../index.cjs");
const pkg = require("../package.json");

const pluginName = (plugin) => (Array.isArray(plugin) ? plugin[0] : plugin);
const optionsFor = (name) => config.plugins.find((p) => Array.isArray(p) && p[0] === name)[1];

test("releases from main only", () => {
  assert.deepStrictEqual(config.branches, ["main"]);
});

// CLAUDE.md calls plugin order a gotcha: commit-analyzer must decide the bump
// before release-notes-generator renders it, and both must precede publishing.
test("plugin chain is exactly the documented order", () => {
  assert.deepStrictEqual(config.plugins.map(pluginName), [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    "@semantic-release/npm",
    "@semantic-release/github",
  ]);
});

// The conventionalcommits preset is what parses the `!` in `chore(deps)!:`;
// angular, the plugins' fallback, cannot. It must arrive as a path to
// preset.mjs: a `preset` name is resolved from the plugin's own location, which
// in a consumer's tree finds the hoisted copy, not this package's dependency.
test("both analyzing plugins load preset.mjs by path, not a preset by name", () => {
  const presetPath = fileURLToPath(new URL("../preset.mjs", import.meta.url));
  for (const name of ["@semantic-release/commit-analyzer", "@semantic-release/release-notes-generator"]) {
    assert.strictEqual(optionsFor(name).config, presetPath, `${name} does not load preset.mjs`);
    assert.ok(!Object.hasOwn(optionsFor(name), "preset"), `${name} names a preset to resolve`);
  }
});

// A consumer's release imports preset.mjs from the installed tarball.
test("the preset module the plugins load is published", () => {
  assert.ok(pkg.files.includes("preset.mjs"), 'preset.mjs would not be published — add it to package.json "files"');
});

test("release rules are exactly the three intended rules, in order", () => {
  assert.deepStrictEqual(optionsFor("@semantic-release/commit-analyzer").releaseRules, [
    { breaking: true, type: "chore", scope: "deps", release: "major" },
    { type: "chore", scope: "deps", release: "patch" },
    { type: "chore", scope: "actions", release: false },
  ]);
});

// A bare `{ breaking: true }` rule would make chore(actions)! cut a major, and a
// bare `{ type: "chore" }` rule would make every chore release. Both must stay scoped.
test("no release rule matches without a scope", () => {
  for (const rule of optionsFor("@semantic-release/commit-analyzer").releaseRules) {
    assert.ok(Object.hasOwn(rule, "scope"), `unscoped release rule: ${JSON.stringify(rule)}`);
  }
});

test("release-notes sections and hidden types are complete", () => {
  assert.deepStrictEqual(types, [
    { type: "feat", section: "Features" },
    { type: "fix", section: "Bug Fixes" },
    { type: "perf", section: "Performance" },
    { type: "revert", section: "Reverts" },
    { type: "chore", section: "Maintenance" },
    { type: "docs", effect: "hidden" },
    { type: "style", effect: "hidden" },
    { type: "refactor", effect: "hidden" },
    { type: "test", effect: "hidden" },
    { type: "build", effect: "hidden" },
    { type: "ci", effect: "hidden" },
  ]);
});

// conventionalcommits 10 reads only `effect`; the `hidden: true` flag of 9.x is
// ignored, so a type keeps showing unless its effect is "hidden".
test("every commit type that cuts a release is visible in the notes", () => {
  for (const type of ["feat", "fix", "perf", "chore"]) {
    const entry = types.find((t) => t.type === type);
    assert.ok(entry, `${type} missing from release-notes types`);
    assert.notStrictEqual(entry.effect, "hidden", `${type} can cut a release but is hidden from the notes`);
  }
});

test("the ESM wrapper exposes the same config object as the CJS entry point", () => {
  assert.deepStrictEqual(wrapped, config);
});

// exports is a nested conditional map, so collect the leaf paths rather than
// the condition objects.
const exportPaths = Object.values(pkg.exports).flatMap((entry) =>
  typeof entry === "string" ? [entry] : Object.values(entry),
);

// The exports map is only useful if the files it names actually ship.
test("every entry point declared in package.json exists on disk", () => {
  const declared = [pkg.main, pkg.module, pkg.types, ...exportPaths];
  for (const entry of declared) {
    const resolved = fileURLToPath(new URL(`../${entry.replace(/^\.\//u, "")}`, import.meta.url));
    assert.ok(fs.existsSync(resolved), `${entry} is declared in package.json but missing`);
  }
});

test("every declared entry point is inside the published files allowlist", () => {
  const shipped = new Set(pkg.files);
  for (const entry of [pkg.main, pkg.module, pkg.types, ...exportPaths]) {
    const name = entry.replace(/^\.\//u, "");
    const covered = shipped.has(name) || [...shipped].some((f) => f.endsWith("/*") && name.startsWith(f.slice(0, -1)));
    assert.ok(covered, `${name} would not be published — add it to package.json "files"`);
  }
});

// types must resolve before default inside each condition, or TypeScript matches
// the JavaScript file and the consumer silently gets `any`.
test("every exports condition declares types first", () => {
  for (const [condition, entry] of Object.entries(pkg.exports)) {
    assert.strictEqual(typeof entry, "object", `${condition} should be a conditions object`);
    assert.strictEqual(Object.keys(entry)[0], "types", `${condition} must list types first`);
  }
});

// A single shared .d.ts cannot type both halves of a dual-format package: the
// CJS side needs `export =` and the ESM side `export default`. Pointing both at
// one file is what made `import x = require(...)` fail with TS1471.
test("each module format gets its own declaration file", () => {
  assert.strictEqual(pkg.exports.require.types, "./index.d.cts");
  assert.strictEqual(pkg.exports.import.types, "./index.d.mts");
  assert.match(fs.readFileSync(new URL("../index.d.cts", import.meta.url), "utf8"), /^export = config;$/mu);
  assert.match(fs.readFileSync(new URL("../index.d.mts", import.meta.url), "utf8"), /^export default config;$/mu);
});
