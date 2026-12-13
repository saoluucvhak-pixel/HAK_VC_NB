# Release CI Gate Design

## Intent

Prevent false release-workflow failures when a required CI check, especially `audit`, starts after the release job's fixed polling window. Keep the release blocked unless CI for the exact commit succeeds.

## Goals and non-goals

- Run the existing reusable CI workflow before every release build, whether triggered by `workflow_dispatch` or a version tag.
- Make the Windows build depend on successful completion of that CI workflow.
- Preserve the required checks, installer acceptance steps, QA/production separation, and release permissions.
- Do not change application code, release artifacts, signing, or publishing policy.

## Approaches

- **Run reusable CI directly and depend on its result (selected):** binds the release job to the same workflow execution and removes the bounded polling race; adds CI duration before packaging.
- **Increase the polling timeout:** minimal edit, but the same race remains if CI takes longer.
- **Keep polling but adjust API logic:** preserves a separate check-run discovery mechanism that caused the observed false failure.

The selected approach was approved by the user because it removes the timing race without relaxing CI requirements.

## Constraints

- Required CI jobs remain `test`, `test-sqlite`, `electron`, `quality`, and `audit`.
- The Windows release build must run only after reusable CI succeeds.
- No release can proceed when CI fails.
- Do not change existing artifact, installer, signing, or release behavior.

## Implementation

Update only `.github/workflows/release.yml`: make `candidate-ci` run for release dispatches and tags, have `windows` require it to succeed, and remove the separate polling loop against GitHub check-runs.

## Verification

Inspect the workflow diff and validate YAML/workflow structure. Confirm the reusable CI is invoked for both release triggers and that the Windows job cannot run when it fails. A real GitHub Actions run is required to validate the cross-workflow behavior after publication of the change.
