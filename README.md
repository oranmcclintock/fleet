# /fleet

Deterministic 7-agent engineering harness (`/fleet`) with blind test authoring, property-based Gate A, and live Gate B verification.

Paste a short task, bug report, infrastructure change, or app spec in any repository wired to this harness. The Commander routes the work across `CODE_OR_INFRA`, `WINDMILL_WORKFLOW`, and `BUILD_APP`, compiles a blueprint for approval, builds against immutable blind tests, verifies offline and live, and audits the result in a clean context.

## Architecture

```text
  [Task] -> @scout (triage & recon) -> @architect (+ @ui-ux / @ios-pwa) -> [Go/No-Go]
                                                                               |
  [Step 3a: Blind Test Author (immutable tests)] -> [Step 3b: @builder / Goldfish]
                                                                               |
  [Gate A: lint + property/unit tests] -> [Gate B: live runtime / Playwright audit]
                                                                               |
  [@red-team: clean-context audit (PASS/BLOCK)] -> [@evolver: rule patches] -> [Done]
```

## How the harness works

`/fleet` uses an Elephant-Goldfish orchestration model (`.agents/skills/fleet/SKILL.md`). The main Antigravity session acts as the Elephant, holding global state in `ELEPHANT_STATE.md` on multi-step missions while delegating atomic work to 7 specialized subagents (all set to `model: inherit` to respect your active session quota) and scoped `TypeName: "self"` Goldfish workers:

- `@scout`: read-only triage, targeted repo recon, and secret-key audit. Routes work into `CODE_OR_INFRA`, `WINDMILL_WORKFLOW`, or `BUILD_APP`.
- `@architect`: compiles a domain-locked blueprint with exact wire schemas, formal invariants, and a parallel task queue. Pauses once for Go/No-Go before any files change.
- `@ui-ux`: specifies layout shells, component trees, 5-state matrices (populated, loading, empty, error, pending), and WCAG AA rules for `BUILD_APP`.
- `@ios-pwa`: enforces iOS Safari and standalone PWA rules (`100dvh`, `>=16px` inputs, safe-area insets, manifest validation).
- `@builder`: authors Windmill Python 3.13 Workflows as Code drafts via MCP, runs mock tests, inspects logs, and self-repairs up to 3 times.
- `@red-team`: clean-context adversarial auditor that checks diffs, verbatim Gate A/B proofs, doc-vs-code parity, and security rules. Issues `PASS`, `CONDITIONAL PASS`, or `BLOCK`.
- `@evolver`: post-mortem agent that turns repair loops, `BLOCK` verdicts, and user critiques into minimal 1-3 line rule patches for `META_RULES.md` or the target repo's `AGENTS.md` (never auto-pushes).

## What deterministic verification means in practice

Most agent setups trust self-reported summaries or let the same agent write both the code and its tests. `/fleet` enforces four hard checks instead:

1. **Blind test authoring (Step 3a):** Before implementation starts, a separate Test Author Goldfish receives only the goal, `@architect`'s spec/invariants, and the repo's test setup. It writes unit, edge-case, and property-based tests (`hypothesis`, `fast-check`, `jqwik`, `proptest`). Implementers are forbidden from editing or weakening those tests.
2. **Gate A (offline deterministic checks):** Every build must pass static linters, compilers/typecheckers, schema dry-runs (`templates/infra-kit/gate-a-k8s.sh`), and the immutable blind test suite with verbatim stdout and exit code `0`.
3. **Gate B (live runtime and low-token visual verification):** Work does not stop at `git push`. Services are checked through their real consumer path; UI changes run `templates/ui-kit/playwright-audit.mjs` locally (`--serve` auto-starts and tears down the dev server). Broken images, blank screens, clipped text, overlapping controls, overflow, `STYLE_BIBLE.md` violations, and `axe-core` errors are caught at zero vision tokens. Only after deterministic checks pass does the agent inspect a single stitched `contact-sheet.jpg` instead of spawning an expensive browser agent.
4. **Non-skippable `@red-team` and `@evolver` gates:** A mission cannot be declared complete without a recorded `@red-team` `VERDICT: PASS` and an explicit `@evolver` check whenever repairs, defects, or user critiques occurred.

## Inspecting and adapting the harness

Everything in `/fleet` is plain Markdown and small standalone scripts, so you can read or customize any part without a framework build step:

- **Agent prompts:** Edit `.agents/agents/*.md` to change how any of the 7 roles reasons, audits, or formats output. Frontmatter intentionally omits `tools:` so subagents inherit your session's registered tools cleanly.
- **Orchestration loop:** Edit `.agents/skills/fleet/SKILL.md` to adjust the 7-step state machine, approval gates, or domain buckets.
- **Global rules:** Edit `META_RULES.md` to add or remove engineering guardrails (GitOps, Windmill WAC, verification gates, anti-slop).
- **UI design system:** Edit `STYLE_BIBLE.md` and `templates/ui-kit/tokens.css` if you want a different default palette or typography scale than Manpage Paper & Ink.
- **Per-repo onboarding:** Drop one of `templates/repo-agents/AGENTS.{app,infra,uni}.md` into any target repository to wire it into `/fleet`.

## Quickstart

1. Clone this repository:
   ```bash
   git clone https://github.com/oranmcclintock/windmill-factory.git ~/windmill-factory
   ```
2. Symlink the agents and skills globally so `/fleet` works in every repository:
   ```bash
   mkdir -p ~/.gemini/config/skills
   ln -s ~/windmill-factory/.agents/agents ~/.gemini/agents
   ln -s ~/windmill-factory/.agents/skills/fleet ~/.gemini/config/skills/fleet
   ln -s ~/windmill-factory/.agents/skills/humanizer ~/.gemini/config/skills/humanizer
   ln -s ~/windmill-factory/.agents/skills/find-skills ~/.gemini/config/skills/find-skills
   ```
3. Optional (for UI visual verification on non-Node apps): bootstrap the shared `playwright-core` cache once (uses system Chromium, no 400 MB browser download):
   ```bash
   mkdir -p ~/.cache/fleet-playwright
   npm --prefix ~/.cache/fleet-playwright install playwright-core @axe-core/playwright
   ```
4. Optional (for Windmill Tier 2 workflows): install `wmill` and `ruff`, configure `.agents/mcp_config.json` (gitignored), and update `wmill.yaml` with your Windmill URL.
5. Copy a starter template from `templates/repo-agents/` into a target repo as `AGENTS.md`, open Antigravity, and run `/fleet <your task>`.

## Repository map

| Path | Role |
| :--- | :--- |
| `AGENTS.md` | Root router and progressive context index |
| `META_RULES.md` | Engineering, GitOps, Windmill WAC, verification, and privacy guardrails |
| `STYLE_BIBLE.md` | Manpage Paper & Ink design system (OKLCH tokens, grid, anti-slop rules) |
| `.agents/skills/fleet/SKILL.md` | 7-step Commander state machine |
| `.agents/skills/humanizer/SKILL.md` | Prose cleanup rules for user-facing docs and copy |
| `.agents/skills/find-skills/SKILL.md` | Skill discovery via `skills.sh` |
| `.agents/agents/*.md` | The 7 specialized subagent definitions |
| `templates/ui-kit/` | `tokens.css`, `BLOCKS.md`, and `playwright-audit.mjs` (Gate B visual audit) |
| `templates/infra-kit/` | `gate-a-k8s.sh` (offline K8s/Helm/PromQL/secret check) |
| `templates/repo-agents/` | Drop-in `AGENTS.md` templates for apps, infra, and coursework |
| `f/` | Windmill Tier 2 workflow scripts synced via `wmill.yaml` |
| `reference/windmill-skills/` | On-demand Windmill reference docs (not auto-loaded) |

## License

MIT
