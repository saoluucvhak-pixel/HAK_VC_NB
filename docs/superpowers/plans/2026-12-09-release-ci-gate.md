# Release CI Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate false release failures caused by delayed CI check-run discovery without weakening the release gate.

**Architecture:** Call the existing reusable CI workflow for every release trigger and make the Windows packaging job depend on that workflow's success. Remove the separate check-run polling loop.

**Tech Stack:** GitHub Actions YAML, reusable workflows, `gh` CLI for remote status verification.

**Spec:** [2026-12-09-release-ci-gate-design.md](../specs/2026-12-09-release-ci-gate-design.md)

## Global Constraints

- Required CI jobs remain `test`, `test-sqlite`, `electron`, `quality`, and `audit`.
- The Windows release build must run only after reusable CI succeeds.
- No release can proceed when CI fails.
- Do not change existing artifact, installer, signing, or release behavior.

## Review Focus

- `workflow_dispatch` with `publish=true`: CI must run before Windows packaging, not get skipped.
- A `v*` tag push: CI must run before Windows packaging, not get skipped.
- Any required CI failure: Windows packaging and release creation must not run.
- Candidate dispatch with `publish=false`: CI and Windows candidate packaging must continue to run.
- Slow but successful CI: must not be rejected by an independent fixed polling timeout.

---

### Task 1: Gate Windows releases directly on reusable CI

**Files:**
- Modify: `.github/workflows/release.yml`

**Interfaces:**
- Consumes: reusable workflow `./.github/workflows/ci.yml`, including jobs `test`, `test-sqlite`, `electron`, `quality`, and `audit`.
- Produces: a Windows release job that runs only after the reusable CI workflow reports success for this release event.

- [ ] **Step 1: Update reusable CI invocation and dependency**

Run the reusable CI workflow for all `workflow_dispatch` and `push`-tag events. Configure the `windows` job's dependency and condition so it runs only when `candidate-ci` succeeds. Remove the `gh api` check-run polling step; do not change CI job definitions or release steps.

- [ ] **Step 2: Inspect and validate the workflow**

Run a YAML/workflow syntax check if available. Inspect the diff to confirm there is no condition that skips CI for published dispatches or tag pushes, the Windows job depends on successful CI, and no existing packaging or publishing behavior changed.

- [ ] **Step 3: Record integrated verification limitation**

Confirm the currently available GitHub Actions run is for the changed workflow revision before claiming end-to-end verification. If the branch is not pushed or no run exists, report that integrated verification remains pending; do not publish or push as part of this task.
