import createPreset from "conventional-changelog-conventionalcommits";

// The conventional-changelog preset that index.cjs hands to commit-analyzer and
// release-notes-generator by absolute path, through their `config` option.
//
// Naming the preset instead (`preset: "conventionalcommits"`) makes each plugin
// import conventional-changelog-conventionalcommits from its own install
// location first and the project root second. In a consumer's tree neither is
// this package's dependency: it is whichever copy npm or Yarn hoisted to the
// root. @ivuorinen/base-configs installs hoisted the major that
// @commitlint/config-conventional depends on, which the writer then shipped by
// semantic-release could not render ("Missing helper"), so the consumer's
// release failed. A path reaches this file in any tree, and the import above
// resolves from here, so the plugins always get the major this package
// declares: the one the writer semantic-release ships renders.
//
// conventionalcommits 10 hides a type with `effect: "hidden"`; the 9.x
// `hidden: true` flag is ignored and would put the type back in the notes.

export const types = [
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
];

/**
 * Build the conventionalcommits preset with this package's release-notes
 * sections. The plugins call a `config` module with no arguments
 * (`presetConfig` only reaches a named `preset`), so the sections are bound
 * here rather than in index.cjs.
 * @returns {Object} The preset: parser and writer options for the plugins.
 */
export default function preset() {
  return createPreset({ types });
}
