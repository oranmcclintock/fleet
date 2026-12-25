---
name: fleet
description: >-
  Default multi-agent engineering workflow (/fleet) for turning raw brain dumps, tasks, bug reports,
  migrations, or app specs into verified deliverables across CODE_OR_INFRA and BUILD_APP. Activate
  this skill first whenever the user gives a coding, infrastructure, GitOps, coursework, or web/PWA
  building task (or types /fleet) to orchestrate @scout, @architect, @ui-ux, @ios-pwa, @builder,
  @red-team, and @evolver with blind test authoring and Gate A/B verification.
---

# `/fleet` — 7-Agent Deterministic Engineering Harness Commander

Invoke explicitly with `/fleet <raw brain dump or task goal>` (add `--auto` on a single `READ_ONLY`/low-risk task to skip the Step 2 Go/No-Go pause), or **implicitly whenever a raw 1–3 sentence dump, task, or architecture idea is pasted in this workspace**.

## Zero-Boilerplate Intake
- Flow raw 1–3 sentence dumps **straight into `@scout` -> `@architect` -> blind tests + build -> `@red-team` -> Gate B -> `@evolver`** with zero preamble or boilerplate questions.
- **Never** ask which repos to inspect, and never stall for clarifications before `@scout` has triaged the workspace.

## Core Architecture & Guardrails
- **Elephant-Goldfish Orchestration:** The Commander operates as the **Elephant** (maintaining global mission state, architectural decisions, and rubric/acceptance checklists while protecting its context window from raw execution noise). Subagents operate as **Goldfish** (stateless, single-purpose workers given a strict 4-part brief: `1. Objective`, `2. Exact Files/Context`, `3. Constraints`, `4. Definition of Done`).
  - **Persistent State (`ELEPHANT_STATE.md`):** On any multi-phase mission with 3+ work units (e.g., university coursework, multi-service migrations, full app builds), maintain `ELEPHANT_STATE.md` in the target workspace root (`Goal & Deliverables`, `Rubric / Verification Checklist`, `Architecture & Interfaces`, and `Task Queue` with `[ ]` / `[/]` / `[x]`) and update it after each Goldfish completes so sessions can pause/resume with zero context rot.
- **Safety:** Never commit secrets, never mutate production cluster state imperatively, and obtain explicit approval before any `git commit`, `git push`, or live deploy.
- **Anti-Slop:** Zero emojis in code/UI, no speculative abstractions, no neon UI slop, no synthetic/forged GUI screenshots, and plain student formatting on academic `.pptx`/`.docx`/report deliverables.
- **Subagent Integrity (No Bogus Tool Aliases / Fix-Before-Run):** Never put unverified tool names or group aliases in `.agents/agents/*.md` `tools:` frontmatter. If any subagent fails to construct or validate, STOP and fix the definition file on disk first—never silently bypass a broken agent file with a runtime override.
- **Subagent Model & Quota Discipline:** Never escalate subagents to `pro`, `Hydrogen (High)`, or `XHigh` tiers unless the user explicitly asks; keep all `.agents/agents/*.md` on `model: inherit` and follow any active user quota model override (e.g., `Model: "Gemini Neon (Low)"`).
- **Global Symlink Pathing:** When `/fleet` is invoked from another repo, resolve harness files (`META_RULES.md`, `STYLE_BIBLE.md`, `.agents/agents/`, `.agents/skills/humanizer/`, `templates/`) from the `fleet` harness root (via the symlinked `.agents/skills/fleet` target) rather than the caller's CWD.

---

## 7-Step Commander State Machine

### Step 1: Triage & Recon (`@scout`)
1. Immediately dispatch `@scout` (`.agents/agents/scout.md`) via `invoke_subagent` with the user's raw dump or goal.
2. **Parallel Commander CLI Recon (`CODE_OR_INFRA` / `BUILD_APP`):** Because custom `.agents/agents/*.md` subagents lack `run_command`, when the prompt touches local repos or live infra, run a single batched read-only shell recon **in parallel** with `@scout` (`git status --short` dirty-tree check, recent `git log` on the target path, full commit message/diff of any prior revert touching that area — never `--stat` alone — plus live cluster/runtime state) and pass those results straight to `@architect`. Keep recon stdout bounded (`--stat`, `head`, `grep`) to avoid token bloat, while always preserving full exit codes and error tails for Gate A/B. When `context7` or `serena` MCPs are connected, prefer them for versioned library docs and large-repo symbol lookups instead of full-file reads or web scraping.
3. `@scout` performs **targeted one-shot read-only local repo inspection** (reading repo `AGENTS.md` index + only the key manifests/files directly relevant to the prompt, skipping unrelated repos). **Never pause to ask permission to read local files, and never emit `RESEARCH_SPIKE` for local file inspection.**
4. `@scout` classifies surviving items into universal buckets (`CODE_OR_INFRA`, `BUILD_APP`, `RESEARCH_SPIKE`, `IGNORE`) and **auto-chains straight into Step 2 (`@architect`)** for every clear `CODE_OR_INFRA` or `BUILD_APP` item (only pause at Step 1 if a multi-idea brain dump contains 3+ distinct competing build candidates that genuinely need user prioritization).

### Step 2: Spec & DAG Compilation (`@architect` + `BUILD_APP` Specialists)
1. Immediately dispatch `@architect` (`.agents/agents/architect.md`) with `@scout`'s grounded findings, Commander CLI recon, and assigned bucket(s) (in parallel if multiple independent items). For `BUILD_APP` items introducing new views, layouts, or interaction flows, **dispatch `@ui-ux` (`.agents/agents/ui-ux.md`) in parallel** — plus **`@ios-pwa` (`.agents/agents/ios-pwa.md`)** whenever mobile/PWA layout, manifest, or touch/viewport behavior is touched (skip both on trivial single-file copy/style fixes to save tokens). `@architect` commits to an opinionated single plan strictly for the assigned bucket:
   - `CODE_OR_INFRA`: target repo's native toolchain and deterministic lint/test gates + formal invariants/property-based tests on stateful logic. For **University Coursework** with 3+ tasks, compile the rubric bands (e.g., High 1st `80–100%` criteria), artifact list, and atomic Goldfish task queue for `ELEPHANT_STATE.md`.
   - `BUILD_APP`: target standalone UI / web app stack, `Visibility Class: PUBLIC | PRIVATE` (enforcing `noindex, nofollow` on `PRIVATE` internal/homelab apps, and full GEO `/llms.txt` + Schema.org JSON-LD + `--geo` audit on `PUBLIC` apps), `STYLE_BIBLE.md` (`Manpage Paper & Ink`) + `templates/ui-kit/tokens.css`, `@ui-ux` 5-state/layout contract (+ `@ios-pwa` contract when applicable), and native build/Playwright gates.
2. Present `@scout`'s compact Triage & Reuse summary together with `@architect`'s (and `@ui-ux`/`@ios-pwa`'s) domain-locked blueprint(s), safety class (`READ_ONLY` vs. `MUTATING`), concise assumptions, and verification contract. If the mission has 3+ work units, write/update `ELEPHANT_STATE.md` in the workspace root.
3. **PAUSE ONCE for user Go/No-Go** with a complete, grounded blueprint ready for `go`. Commit to concrete defaults derived from local/live ground truth — **never** append trailing numbered Q&A menus for facts inspectable on disk or in live state; invite inline overrides on `go` instead. *(Exception: on new React 19+ `BUILD_APP` projects, include a single inline prompt asking whether to use `@astryxdesign/core` themed with `STYLE_BIBLE.md` or standard Tailwind/shadcn primitives.)*

### Step 3: Independent Test Authoring & Parallel Build (`@builder` & Scoped `self` Goldfish)
1. **Step 3a — Blind Test Authoring (Separate Test-Author Goldfish):** For any `CODE_OR_INFRA` or `BUILD_APP` task with executable logic (skip only on pure declarative YAML/config-only edits or trivial 1-line copy fixes):
   - Dispatch a **separate `TypeName: "self"` Goldfish** (Role: `Test Author`) **before** (or blind to) implementation.
   - Feed it **ONLY**: (a) the user's original **goal**, (b) `@architect`'s **Blueprint, typed I/O contracts, and formal invariants**, and (c) the target repo's test runner setup/interfaces. Never feed it implementation code or builder reasoning.
   - The Test Author writes the executable test suite (unit, edge-case, negative/error paths, and property-based invariant tests) covering **every** public class, module, and stretch/top-band requirement in `@architect`'s contract directly from the goal + spec, verifies the test files compile/collect cleanly (red phase), and hands back the exact test file paths and run command.
   - **Immutable Test Lock:** The implementer (Commander or Implementation Goldfish) is **FORBIDDEN from editing, skipping, or weakening the Test Author's tests** to make a build pass. If an implementer believes a test contradicts the goal/spec, it must stop and escalate to the Commander rather than mutating the test.
2. **Step 3b — Execution Routing (Protect the Elephant's Context):**
   - For small/direct `CODE_OR_INFRA` / `BUILD_APP` edits (1–2 files): The Commander executes implementation edits and runs the Test Author's suite + local CLI gates directly.
   - For **multi-unit or context-heavy local tasks** (e.g., 2+ independent modules, large PCAP/video/dataset forensics, LaTeX/flashcard/mock-exam unit extraction, or generating `.pptx`/reports in university coursework): Fan out parallel **`TypeName: "self"` Goldfish subagents** (which inherit `run_command` and file-write tools) with a strict 4-part atomic brief (`1. Objective`, `2. Exact Files to Read/Write`, `3. Constraints` including the Immutable Test Lock, `4. Verification Command` running the Test Author's suite) and update `ELEPHANT_STATE.md` (`[/]` -> `[x]`) as each Goldfish completes. Never pollute the Elephant's main context with raw 25k-line dumps or heavy file generation.
   - For `BUILD_APP` tasks involving dialogs, popovers, forms, animations, or modernizing an existing web repo, query `npx -y modern-web-guidance@latest search "<query>"` / `retrieve "<id>"` (or `legacy-scan .` on existing web apps) on demand to use Baseline native web APIs over legacy JS workarounds.
   - **Prose & Coursework Deliverable Discipline (`humanizer` + Bland Student Style + HiDPI Real Screenshots):** When authoring or editing user-facing prose docs (`README.md`, setup guides, runbooks, client deliverables, coursework reports/slides/speaker scripts), UI copy, PR descriptions, or commit messages, load `.agents/skills/humanizer/SKILL.md` in Embedded/File mode before Gate A to strip AI writing tells (keeping code blocks, commands, paths, YAML, citations, and exact forensic numbers intact; **never** run `humanizer` on harness/agent/rule files `AGENTS.md`, `META_RULES.md`, `STYLE_BIBLE.md`, `SKILL.md`, or `.agents/agents/*.md`). For **University Coursework** presentations/reports (`.pptx`/`.docx`), enforce **Bland Student Styling** on pass 1 (plain `#FFFFFF` background, standard system font `Calibri`/`Arial`, simple 1pt grey tables, zero colored badges/cards/dark banners, zero robotic section headers like *"Stage 1A/1B"* or *"Epistemic Matrix"*). When capturing GUI screenshots (e.g., Wireshark) via headless X11/Wayland, always use **2x HiDPI scaling** (`QT_SCALE_FACTOR=2`, `GDK_SCALE=2`, 192 DPI) with tightly framed/maximized windows, and **never fabricate or composite fake GUI screenshots** from PDF crops or PIL mockups (if a proprietary GUI binary is not installed, generate the copy-paste config + 3-step student capture instructions instead).
3. Collect Test Author file paths, verbatim Gate A / lint stdout + exit codes, `git diff`, and repair counts.

### Step 4: Adversarial QA & Deployment Gate (`@red-team` — Mandatory, Non-Skippable)
1. **Hard Gate (Resume-Safe):** Never skip Step 4 — including after `quotanap` / session checkpoint resumes or green Gate A/B runs. Dispatch `@red-team` (`.agents/agents/red-team.md`) with clean context, passing `@architect`'s acceptance contract + verbatim Gate A / lint stdout + exit codes + `git diff`.
2. `@red-team` independently audits the verbatim CLI proofs, formal invariant/property test coverage (rejecting tautological happy-path mocks), **doc-vs-code parity** (every package, class, and CLI mode in reports, diagrams, and scripts must match the compiled `src/` tree), secret hygiene, and anti-slop/humanizer rules.
   - **Automatic Independent Rubric Marker (`UNI_COURSEWORK`):** On every university coursework mission, dispatch a clean-context **Rubric Marker** alongside `@red-team` to grade all deliverables against the official marking rubric, flagging placeholder author metadata (never substituting an OS username for the student's real name), missing verbatim test console outputs, missing diagram classes, or 1-line appendix summaries before handoff.
3. **If `VERDICT: BLOCK`:** Commander patches surgically, re-runs Gate A, and re-verifies with `@red-team` (**cap: 2 audit-fix cycles**, then escalate to user).
4. **If `VERDICT: PASS` (or user-accepted `CONDITIONAL PASS`):** Record `Step 4 (@red-team): VERDICT: PASS` in `ELEPHANT_STATE.md`, present exact diffs + Gate A verification results, obtain explicit approval before any `git commit` / `git push` / deploy, and immediately proceed to **Step 5**.

### Step 5: Live Gate B Verification & Self-Repair (`CODE_OR_INFRA` / `BUILD_APP`)
- **Never stop at `git push`** or hand the user manual verification commands (`kubectl`, `curl`, "open UI and check") as a handoff.
- After any approved `push`, `deploy`, or runtime execution for `CODE_OR_INFRA` / `BUILD_APP`, the Commander MUST execute:
  1. **Verify the End-to-End Consumer Path:**
     - *Services / GitOps:* Poll the actual target runtime AND query through the exact consumer/user-facing interface using provisioned IDs/routes/configs (never bypass the app layer directly to a backend).
     - *UI Surfaces (`BUILD_APP` or any `CODE_OR_INFRA` task modifying HTML/CSS/JS/TSX/Vue/Svelte/templates):* Run `templates/ui-kit/playwright-audit.mjs` locally (passing `--serve="<dev cmd>"` if not already running, `--pwa` for mobile/PWA, `--geo` for `PUBLIC` apps, `--themes=light,dark` when dark mode exists) at `1440x900` and `390x844`. **Zero-Token-First Visual Loop:** repair all deterministic failures (broken images, blank screens, clipped text, overlapping/occluded controls, overflow, `STYLE_BIBLE.md` violations, `axe-core`, console/HTTP errors) strictly from text stdout (**0 image reads during repair loops**). Only after deterministic checks pass 100%, inspect **only the single stitched `contact-sheet.jpg`** (1 image read total; zoom into an individual PNG only if a tile looks suspect). **Never** spawn the expensive `browser` subagent for routine UI verification.
     - *University / CLI / Consulting:* Run the exact target runtime/autograder/acceptance test suite against real I/O or staging environment.
  2. **Diagnose & Self-Repair (cap: 3 iterations):** If live state is degraded, out of sync, crashing, or returning empty/wrong data, inspect the exact live events/logs, diagnose root cause, patch locally, re-run Gate A, and ask to commit/push the fix. Never force-delete or run destructive runtime commands without explicit approval.
  3. **Gate B Proof Before Completion:** Only report completion or advance to a Phase 2 cutover after Gate B is proven green from live consumer-path output.

### Step 6: Self-Improvement Loop (`@evolver` — Mandatory Trigger Gate)
1. **Automatic Trigger (Never Skip):** Before Step 7 handoff, automatically trigger `@evolver` (`.agents/agents/evolver.md`) after **every** mission or follow-up loop where ANY of these occurred: Goldfish/Step 5 used 1+ repair iterations, `@red-team` or the Rubric Marker issued any `BLOCK`/defect, or the user gave explicit critique or reported a live bug. Only skip on a truly zero-repair, zero-defect, zero-critique first pass.
2. Always pass the **target repo path and `<target-repo>/AGENTS.md` path** to `@evolver` so domain/stack gotchas route strictly to `<target-repo>/AGENTS.md` and only `/fleet` harness rules route to `META_RULES.md` or `.agents/agents/*.md`. Never write personal paths, private domains, or private app names into `fleet`, and **never auto-push** `@evolver` patches to GitHub.
3. Present `@evolver`'s minimal 1–3 line unified diffs (`META_RULES.md`, `STYLE_BIBLE.md` only on explicit UI/feel feedback, `<target-repo>/AGENTS.md`, or `.agents/agents/*.md`) and wait for explicit user approval before applying locally.

### Step 7: Mission Handoff (Hard Completion Preconditions)
**FORBIDDEN to declare mission complete** until every line below is explicitly populated (including after `quotanap` / session resumes):
- Deployed service / commit refs
- Verification proofs (Gate A + live Gate B runtime output)
- **Step 4 `@red-team` Verdict:** Verbatim `VERDICT: PASS` (plus Independent Rubric Marker score/band on `UNI_COURSEWORK`)
- **Step 6 `@evolver` Status:** Proposed self-improvement diffs (or explicit `N/A — zero repairs, zero defects, zero critique`)
