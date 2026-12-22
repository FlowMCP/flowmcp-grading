# Changelog

All notable changes to `flowmcp-grading` are documented here.

## Unreleased

### Added

- **Redaction hook for the island** — `DataPretest.run` takes an optional `redact` function
  `( { text } ) => ( { text } )`. Every `test-N.json` and `summary.json` passes through it before
  it is written, so a stored secret that a tool echoes back never reaches disk. Anything but a
  function or `null` is `DPT-002`.

### Changed (BREAKING)

- **Every pretest call has a time limit** — `DataPretest.run` and `DataPretest.runTypedTests`
  require `requestTimeout` (whole milliseconds, no default) and hand it to every `FlowMCP.fetch`
  (flowmcp-core pinned to 5e3fa86). A missing value is `DPT-001`; a tool that does not answer in
  time fails its test with `Timeout: no answer within <n> ms` instead of holding the whole run.

### Fixed

- **No file is replaced without a copy (#83)** — new `SafeFile` (`replace`, `create`, `move`,
  codes `SFE-001` to `SFE-004`). `RebuildIndex`, `ProviderProof`, `ProjectIndex.write` and
  `DataPretest` keep the previous file as `<file>.backup-<NNN>-<UTC>` before they replace it;
  temporary files are written exclusively under unique names instead of the fixed `.tmp` /
  `.tmp-<pid>` names. `ProjectIndex.init`, `SourceSnapshot`, `InlineSkillNormalizer`,
  `GradingExport` and `AreaScorer` only create a file where nothing exists. Stale pretest files
  move to `.trash/` without replacing anything there.
- **Per-skill gradings no longer replace each other** — `FleetRunner` wrote gradings with
  tmp+rename; two skills graded in the same second got the same file name and the second grading
  silently replaced the first. A grading entry is now only created; on a name taken in the same
  second it waits for the next second (at most three tries, then `FLEET-009`).

- **Pretest builds handlers the way core does** — `DataPretest` no longer calls a schema's
  `handlers` factory itself to discover route names. Route names come from `main.tools`, and
  `FlowMCP.createHandlers` receives `main` and the new `run( { resourcesFolder } )` parameter,
  so factories that use the core environment manager can be graded. A failing factory is
  reported as `DPT-004` with its coded cause.

## 2.5.0 — 2026-06-20 (Memo 141)

### Added

- **Persona-required Schema-Areas in emit composition** — `AreaPromptLoader` now
  composes the `about-namespace` area with the `schema-maintainer--documentation-dx-reviewer`
  persona (base `spec/personas/schema-maintainer.md`, lens
  `grading/personas/documentation-dx-reviewer.md`). Four persona name-tokens are wired into
  `NAME_TOKEN_TO_KEY`, and a `personaAreas` allow-list gates composition (about corpus-wide;
  namespace-skills only when skills are present). This unblocks the About-Persona grading path
  end-to-end (`about:graded`).

### Fixed

- `DataPretest.#persist` no longer caches a result that FAILED on an infrastructure
  error (sqlite bindings, TLS, network). Such errors are local and transient; caching
  them turned a fixable environment problem into a sticky FAIL that survived the fix.
  Infra-failed results are now dropped from the per-test cache, so the next run
  re-fetches them. A real HTTP status (4xx/5xx) is the API's verdict and is still cached.

## 2.3.0 — 2026-06-04

### Added

- **`DeterministicAreaMapper`** — a deterministic Answer-Mapper that turns a
  `DataPretest` result plus the structural-validation outcome into spec-conformant
  deterministic grading entries for the two "free" areas of the area-dependency graph:
  `single-test` (per tool, dimension `outputSchemaMatch`, derived from the working-test
  bar) and `tools-aggregate-schema` (per schema, dimension `schemaStructureValid`).
  It makes no LLM call — the grader kind is `script`, every grading is
  `determinism: deterministic`, and the produced entry is `gradingMode: partial`
  (tier-capped at grade B). Key-gated tools are skipped (not evaluable, never a fail).
  Exported from the package entry alongside `AreaScorer`.
- `AreaScorer` is now re-exported from the package entry (previously harness-internal),
  so consumers can resolve `_gradings/` dirs and write timestamped-additive entries.

### Changed

- `DataPretest` persistence now performs a **stale-test cleanup**: when a re-run
  produces fewer tests for a tool than a previous run, the surplus `test-<n>.json`
  files (index above the new count) are moved to a reversible `.trash/` snapshot under
  the grading-data root — never hard-deleted. Honours `dryRun` (no writes at all).

## 2.2.0 — 2026-06-04

- Deterministic data-pretest dry-run and per-tool classes (parameterless Bar=1,
  key-gated, needs-tests). See the grading specification for the normative model.

## 2.1.0

- Earlier release (see git history).
