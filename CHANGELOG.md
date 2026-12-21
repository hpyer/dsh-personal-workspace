# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-21

### Added
- **Plugin Foundation & Persistence**: Initialized `@hpyer/dsh-personal-workspace` with atomic `JsonWorkspaceStore`, serial write queue, schema validation, `.bak` & daily rolling backups, and `0o700`/`0o600` file permissions.
- **Model Tools**: Registered `hpyer_pw_list_projects`, `hpyer_pw_create_project`, `hpyer_pw_add_task`, `hpyer_pw_complete_task`, and `hpyer_pw_generate_report` with structured JSON outputs and DSH `ContentBlock[]` rendering.
- **Bento Dashboard UI**: Implemented DSH native slot integration (`sidebar.panellist` + `main`) with light/dark theme adaptation, 7-day completion trend chart, and total project count indicator.
- **Project & Task Management**: Added folder drag-and-drop project creation with `README` title auto-extraction, project rename/delete modals, compact repo path chip with copy action, task notes, created/completed timestamps with duration helpers, and Git commit import modal.
- **Report Generation & AI Optimization**: Added periodic Markdown report roll-up engine (daily/weekly/monthly) with optional one-click AI report optimization and revert controls via `ctx.llm` and `ctx.agentDefaultModel`.
- **Host HTTP API & Release Automation**: Added authenticated HTTP API routes under `/hpyer-personal-workspace/api/*` and GitHub Actions workflow for automated npm publishing and GitHub Release creation.

### Fixed
- **DSH Runtime & Routing Compatibility**: Flattened static API routes and used unique sub-paths to prevent DSH prefix matching collisions and `405` errors; enforced CJS + `window.__ModuleLoader__.load` client bundle format, optional service injection (`webServer`, `llm`), and `output.render` `ContentBlock[]` contract alignment.
- **UI & Report Refinements**: Fixed fixed-position dropdown alignment inside cards, stabilized Git commit import fetching, distinguished zero-count bars in the 7-day trend chart, and omitted task completion timestamps from generated report items.
