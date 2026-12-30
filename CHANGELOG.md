# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.5.0] - 2026-12-30

### Added
- **Configurable Week Start Day (`settings.weekStartDay`)**: Weekly reports can start on any weekday (1 = Monday … 7 = Sunday, default Monday). The setting drives the weekly range, its `periodKey`, the AI optimize task window, and the dashboard "this week" statistics, while archived reports keep their stored ranges.
- **Chunked Parallel AI Optimization**: Long reports are split at `##` / `###` heading boundaries into up to six chunks (1600-character target) and optimized with up to three concurrent model calls. A failed or structurally broken chunk falls back to its original text instead of failing the whole report, and `degradedCount` reports how many chunks fell back.
- **Streaming AI Optimization (`POST /api/report-optimize-stream`)**: A new SSE endpoint emits `start`, `preview`, `chunk`, `done`, and `error` events, so the report drawer renders the optimized Markdown while it is still being generated, with throttled preview snapshots and token-level updates in single-pass mode. The JSON endpoint remains as a fallback.
- **AI Optimization Result Cache**: Successful results are cached for 10 minutes, keyed by period, title, style, model override, report content, and task notes, so repeated optimization requests return instantly.

### Changed
- **AI & Reports Settings Layout**: AI model, global polish style, default report period, and week start day now share two-column rows instead of full-width dropdowns.
- **Week Start Day Help Tooltip**: The persistent description was replaced by a question-mark icon whose tooltip explains the statistic window on hover.

### Fixed
- **No Streaming Output for Short Reports**: Single-pass optimization only refreshed the preview after the model finished; preview snapshots are now pushed while tokens arrive.
- **SSE Buffered by Response Compression**: Stream events are flushed after every write, marked `no-transform`, and sent over a `TCP_NODELAY` socket, so DSH's gzip middleware no longer delays previews.

## [1.4.1] - 2026-12-28

### Fixed
- **Tasks Could Not Be Recategorized After Creation**: The task-row category badge was display-only, so a category could only be picked in the quick-add box. The badge is now clickable and opens an inline category bar where the category can be switched or cleared (including categories already renamed or deleted in category management, which are shown as their historical name snapshot), and the change is reflected in later daily/weekly report aggregation.

### Changed
- **Inline Category Bar Instead of Dropdown**: The category picker expands below the task row like the existing start-time and progress editors. A floating dropdown was translucent and painted under following task rows because completed rows create an opacity stacking context.
- **Dropdown Accessibility**: Select triggers expose `aria-haspopup` and `aria-expanded` so assistive technology can follow the popup state.

## [1.4.0] - 2026-12-28

### Added
- **Task Completion Progress (`progress`)**: Every task now carries a 0–100% completion progress (new tasks start at 0, completing sets 100, reopening returns to 0). The task row shows it as an inline percentage chip with 0/25/50/75/100 shortcuts, and the field is exposed through `hpyer_pw_add_task`, `hpyer_pw_update_task`, `hpyer_pw_list_projects`, `hpyer_pw_complete_task`, and the HTTP task APIs; tasks stored before this release are normalized on read.
- **Start Time Support in Model Tools**: `hpyer_pw_add_task` and `hpyer_pw_update_task` accept an ISO 8601 `createdAt`, so a task's start time can be set or corrected without the UI.
- **Host Theme Follow**: The panel follows the DSH light/dark theme through `ctx.theme` plus `theme/change` and uses host alias tokens for neutral surfaces while the panel preference is "follow system"; explicit light/dark choices still override.
- **Localized Sidebar Title**: The sidebar entry registers its own locale namespace (`hpyer-personal-workspace`) and translates `sidebar.title` through the DSH locale service.

### Changed
- **DSH Version Requirement**: `engines.dsh` now declares only a minimum (`>=0.3.0-rc.4`) with no upper bound, matching the verified 0.3.x and 0.4.0-rc.1 runtimes; README and AGENTS were aligned.
- **Theme Tokens**: Replaced the obsolete `--dsw-alias-bg-primary` / `text-primary` style variables with DSH 0.4 alias tokens (`bg-base`, `bg-layer-1/2`, `bg-overlay`, `label-primary`, `label-secondary`, `border-l1/l2`).
- **WebRoute Alignment**: Route registration no longer passes the removed `method` field or the third `params` argument; a method mismatch is answered with 405 by the handler itself.

### Fixed
- **Task Start Time Not Settable by Model Tools**: Creating or updating a task through the model tools previously could not set `createdAt`; both tools now validate and persist ISO 8601 timestamps.
- **Stale Styles After Hot Reload**: `ensureStylesInjected()` now refreshes the existing style node when the CSS text changes, so plugin HMR or upgrades no longer keep outdated rules.

## [1.3.1] - 2026-12-23

### Added
- **Model Tool for Updating Tasks (`hpyer_pw_update_task`)**: Registered a new `hpyer_pw_update_task` tool to update task notes, titles, and categories for both todo and completed tasks, supporting overwrite, newline append (`appendNote: true`), and clearing notes (`note: ""`).
- **Completed Task Listing in `hpyer_pw_list_projects`**: Added an optional `includeDoneTasks` parameter to return completed tasks (sorted by completion time descending, with `taskId` and `note`) alongside todo tasks.

### Changed
- **Task Note Editing on Completion & Enhanced Tool Rendering**: Added optional `note` and `appendNote` parameters to `hpyer_pw_complete_task` so notes can be edited or appended when completing a task, and updated `hpyer_pw_list_projects`, `hpyer_pw_add_task`, `hpyer_pw_update_task`, and `hpyer_pw_complete_task` text rendering to display task notes clearly.

## [1.3.0] - 2026-12-22

### Added
- **Editable Todo Start Time**: Todo tasks now support editing their start time (`createdAt`) inline via a `datetime-local` editor (with a "Set to Now" shortcut) and `POST /api/task-update` validation, keeping completion duration statistics accurate.
- **Task Notes Expand/Collapse & Tooltip Preview**: Added a quick toggle button in the task header to expand or collapse inline task notes, showing full notes on hover via Tooltip when collapsed, plus a persistent `defaultShowTaskNotes` preference in System Settings.
- **Per-Period AI Report Styles & Split-Button Override**: Added optional per-period style overrides (`aiPeriodStyles`) in System Settings (falling back to the global default style) and upgraded both "AI Optimize" and "Re-optimize" controls in the Report Drawer into split dropdown buttons for one-off style selection without altering global settings.
- **Task Notes Context for AI Report Optimization**: `POST /api/report-optimize` now automatically gathers notes from covered tasks (`sourceTaskIds` or current period fallback) and provides them as bounded reference context to the LLM with style-aware prompt guidance, enriching `detailed` and `executive` reports while keeping raw drafts clean.

### Fixed
- **Long Directory Path Tooltip Alignment**: Reset tooltip coordinates/transforms before measurement, accounted for containing-block offsets and viewport clamping, and enabled `pre-line` + `overflow-wrap: anywhere` wrapping so long project directory paths display cleanly without misalignment.

### Changed
- **Documentation**: Added DSH Web UI / CLI plugin installation, update, and uninstall instructions to `README.md` and aligned the documented `engines.dsh` range (`>=0.1.7-0 <1.0.0`).

## [1.2.0] - 2026-12-21

### Added
- **AI Report Optimization Diff Preview**: Added a review comparison view after running AI report optimization, supporting both side-by-side rendered preview and LCS line-by-line diff with `+N / -M` change counts, accept/discard/re-optimize actions, and automatic drawer widening.

### Changed
- **Task Header Cleanup**: Removed the redundant category management button from the task list header now that category management lives in System Settings.
- **npm Provenance & Package Metadata**: Enabled npm provenance attestation (`--provenance` + `id-token: write`) in the GitHub Actions release workflow and added `license` (`MIT`), `repository`, `homepage`, and `bugs` fields to `package.json`.
- **README Preview Screenshots**: Cropped the sidebar from the light/dark preview images and switched to absolute GitHub raw URLs so screenshots render reliably on npmjs.com.

## [1.1.0] - 2026-12-21

### Added
- **System Settings & Personalization**: Added a tabbed System Settings modal with persistent workspace preferences (custom sidebar title, greeting user name, default expansion toggles, default report period, default task category, and Git import defaults).
- **Theme Color Presets**: Added 6 light/dark theme color presets (`indigo`, `ocean`, `emerald`, `amber`, `rose`, `violet`) with instant live preview.
- **AI Model Discovery & Report Preferences**: Added `GET /hpyer-personal-workspace/api/ai-models` with provider-grouped model discovery, custom model selection, report optimization styles (`balanced`, `concise`, `detailed`, `executive`), and custom prompt instructions.
- **Random Category Colors**: Automatically assigns a random unused palette color (or balanced HSL fallback) when creating new task categories while keeping manual color selection.

### Changed
- **Performance Optimization**: Decoupled remote AI model discovery from `GET /api/state`, added parallel provider querying with timeout & 60s TTL cache, and introduced client-side SWR state snapshots for instant panel re-entry.
- **DSH Version Compatibility**: Widened `engines.dsh` lower bound to `>=0.1.7-0 <1.0.0` to support all DSH versions with plugin manager and sidebar panel list support.
- **Header UI Refinements**: Replaced hero sync and settings controls with unified `32×32` SVG icon buttons matching the primary action height, and streamlined the settings modal layout.

### Fixed
- **Host HTTP Route Registration**: Explicitly declared `kind: 'exact'` on all `webServer.register` routes and enforced HTTP method checks (`405 Method Not Allowed` with `Allow` header).
- **Modal Popover Positioning**: Fixed `HpwSelect` and `ColorPickerPopover` fixed-position alignment inside modals with `backdrop-filter`/`transform` containing blocks, and added grouped option support in `HpwSelect`.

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