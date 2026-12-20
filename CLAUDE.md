# @ivuorinen/semantic-release-config

Shareable semantic-release configuration using the `conventionalcommits` preset, designed to align with Renovate bot commit conventions.

## Key Files

- `index.cjs` — the shared config (commit-analyzer rules, plugin chain)
- `preset.mjs` — the conventionalcommits preset both analyzing plugins load by path, with the release-notes sections
- `wrapper.mjs` — ESM re-export of `index.cjs`
- `index.d.ts`, `index.d.cts`, `index.d.mts` — published type declarations; typed `Options`, not `GlobalConfig`.
  `exports` serves `.d.mts` to `import` and `.d.cts` to `require`; keep all three in step
- `scripts/postinstall.cjs` — auto-creates `.releaserc.json` in consuming projects
- `.releaserc.json` — this repo's own release config, extends `./index.cjs`. `successCommentCondition: false` stops the
  release commenting on merged PRs, which its token may not do; consumers keep the comments
- `tsconfig.json` — exists only to typecheck the declaration files and `test/types`
- `test/release-rules.test.mjs` — asserts the release each commit pattern produces
- `test/config-shape.test.mjs` — asserts the plugin chain, preset, and exports map
- `test/release-notes.test.mjs` — renders real release notes, so a preset the writer cannot render fails the suite
- `test/preset-resolution.test.mjs` — runs both plugins from a consumer-shaped tree with a different preset hoisted
  to the root, which is how base-configs consumers' releases failed
- `test/postinstall.test.mjs` — asserts the postinstall scaffold, including that it never fails a consumer's install

## Verification

```sh
yarn test
```

Runs `tsc --noEmit` over the declaration files, then `node --test` over `test/**/*.test.mjs`.
The suite feeds real commit messages through `@semantic-release/commit-analyzer` and
asserts the exact release each one cuts, plus the config shape and the postinstall
behaviour. Always run this after touching `index.cjs` — the config load check below
passes for any syntactically valid object, including one with a release rule deleted.

```sh
yarn lint        # eslint
yarn typecheck   # tsc --noEmit, also run as part of yarn test
node -e "console.log(JSON.stringify(require('./index.cjs'), null, 2))"
```

## Commit Conventions

Uses Conventional Commits. Release rules:

- `feat:` → minor
- `fix:` → patch
- `chore(deps)!:` → major (breaking dep update; consumers on `^1.x` must not get it silently)
- `chore(deps):` → patch
- `chore(actions):` → no release

## Release Pipeline

Merging to `main` triggers `semantic-release` via GitHub Actions (`publish.yml`):
commit-analyzer → release-notes-generator → npm publish → GitHub release.

No changelog file or git commit-back — release notes live on GitHub Releases only.

## Code Quality

Pre-commit hooks enforce: trailing whitespace, YAML/JSON validation, markdownlint, actionlint, no private keys.

```sh
pre-commit run --all-files
yarn lint
```

CI runs the same suite through the reusable `.github/workflows/test.yml`, called by
both `pr-lint.yml` and `publish.yml` so the pre-merge and pre-publish gates cannot drift.

## Dependency Policy

`semantic-release` is a **hard `dependency`, deliberately — not a `peerDependency`**.
Like the other `base-configs-*` projects, this package is "install it and get the
required tooling instantly": a consumer adds one devDependency and has a working
release pipeline, with no second install step. Do not "fix" this into a peer
dependency; the extra install weight is the point.

Plugins that `semantic-release` already ships (`commit-analyzer`,
`release-notes-generator`, `npm`, `github`) are **not** declared here — they
resolve from its own tree, and pinning them separately only creates version drift
when `semantic-release` moves. `conventional-changelog-conventionalcommits` is the
exception and must stay direct (see Gotchas). The tests import `commit-analyzer` and
`release-notes-generator` from `semantic-release`'s tree as well, so the suite runs the
exact copies a release loads. Do not add them back as devDependencies: v3.0.13 shipped
`semantic-release` 26, whose writer 9 cannot render the 9.x preset, while devDependencies
on the old majors kept the suite green.

## Gotchas

- The `conventionalcommits` preset requires `conventional-changelog-conventionalcommits` as a direct dependency —
  `preset.mjs` imports it, and without it every release fails on that import
- Both analyzing plugins get the preset as `config: <absolute path to preset.mjs>`, never
  `preset: "conventionalcommits"`. A named preset is resolved from the plugin's own location, which in a consumer's
  tree finds the hoisted copy rather than this package's: `@ivuorinen/base-configs` installs hoisted the major of
  `@commitlint/config-conventional`, and releases failed with `Missing helper`. A `config` module is called without
  `presetConfig`, so the release-notes sections live in `preset.mjs`
- The `angular` preset cannot parse the `!` in `chore(deps)!:` — commits become invisible to semantic-release
- Plugin order matters: commit-analyzer must come first, release-notes-generator second
- `conventional-changelog-conventionalcommits` must stay on the major that `semantic-release`'s own
  `release-notes-generator` can render. release-notes-generator 15 ships `conventional-changelog-writer@9`, which
  renders 10.x and fails 9.x with `headerPartial is not a function`; writer 8 (release-notes-generator 14) was the
  reverse, failing 10.x with `Missing helper`. `test/release-notes.test.mjs` renders real notes with the generator
  `semantic-release` ships and fails on a mismatch
- conventionalcommits 10 hides a commit type with `effect: "hidden"`. The 9.x `hidden: true` flag is silently ignored,
  so the type shows up in the notes again

---

## context-mode — MANDATORY routing rules

You have context-mode MCP tools available. These rules are NOT optional — they protect your context window from
flooding. A single unrouted command can dump 56 KB into context and waste the entire session.

### BLOCKED commands — do NOT attempt these

#### curl / wget — BLOCKED

Any Bash command containing `curl` or `wget` is intercepted and replaced with an error message. Do NOT retry.
Instead use:

- `ctx_fetch_and_index(url, source)` to fetch and index web pages
- `ctx_execute(language: "javascript", code: "const r = await fetch(...)")` to run HTTP calls in sandbox

#### Inline HTTP — BLOCKED

Any Bash command containing `fetch('http`, `requests.get(`, `requests.post(`, `http.get(`, or `http.request(` is
intercepted and replaced with an error message. Do NOT retry with Bash.
Instead use:

- `ctx_execute(language, code)` to run HTTP calls in sandbox — only stdout enters context

#### WebFetch — BLOCKED

WebFetch calls are denied entirely. The URL is extracted and you are told to use `ctx_fetch_and_index` instead.
Instead use:

- `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` to query the indexed content

### REDIRECTED tools — use sandbox equivalents

#### Bash (>20 lines output)

Bash is ONLY for: `git`, `mkdir`, `rm`, `mv`, `cd`, `ls`, `npm install`, `pip install`, and other short-output commands.
For everything else, use:

- `ctx_batch_execute(commands, queries)` — run multiple commands + search in ONE call
- `ctx_execute(language: "shell", code: "...")` — run in sandbox, only stdout enters context

#### Read (for analysis)

If you are reading a file to **Edit** it → Read is correct (Edit needs content in context).
If you are reading to **analyze, explore, or summarize** → use `ctx_execute_file(path, language, code)` instead. Only
your printed summary enters context. The raw file content stays in the sandbox.

#### Grep (large results)

Grep results can flood context. Use `ctx_execute(language: "shell", code: "grep ...")` to run searches in sandbox. Only your printed summary enters context.

### Tool selection hierarchy

1. **GATHER**: `ctx_batch_execute(commands, queries)` — Primary tool. Runs all commands, auto-indexes output, returns
    search results. ONE call replaces 30+ individual calls.
2. **FOLLOW-UP**: `ctx_search(queries: ["q1", "q2", ...])` — Query indexed content. Pass ALL questions as array in ONE call.
3. **PROCESSING**: `ctx_execute(language, code)` | `ctx_execute_file(path, language, code)` — Sandbox execution. Only stdout enters context.
4. **WEB**: `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` — Fetch, chunk, index, query. Raw HTML never enters context.
5. **INDEX**: `ctx_index(content, source)` — Store content in FTS5 knowledge base for later search.

### Subagent routing

When spawning subagents (Agent/Task tool), the routing block is automatically injected into their prompt.
Bash-type subagents are upgraded to general-purpose so they have access to MCP tools.
You do NOT need to manually instruct subagents about context-mode.

### Output constraints

- Keep responses under 500 words.
- Write artifacts (code, configs, PRDs) to FILES — never return them as inline text. Return only: file path + 1-line description.
- When indexing content, use descriptive source labels so others can `ctx_search(source: "label")` later.

### ctx commands

| Command       | Action                                                       |
| ------------- | ------------------------------------------------------------ |
| `ctx stats`   | Display `ctx_stats` output verbatim                          |
| `ctx doctor`  | Run `ctx_doctor` shell command, display as checklist         |
| `ctx upgrade` | Run `ctx_upgrade` shell command, display as checklist        |
