# Skill — Time Chart, Univer Spreadsheet, and Process Flow

## Purpose
Build and maintain an editable cycle-time tool where spreadsheet data is the source of truth and Process Flow / simulation are derived views.

## Architectural invariants
1. Keep the real spreadsheet engine (Univer 1.4.0) rather than implementing a fragile home-made grid.
2. Treat workbook data and formulas as authoritative; charts and Process Flow are projections.
3. Use stable Operation identity across row insertions/deletions. Never use visible row numbers as durable dependency identity.
4. Preserve Excel order in the operation list and timeline.
5. Keep saved chart compatibility; use existing `chart_data` unless a schema change is demonstrably essential.
6. Do not silently overwrite user-authored formulas or manual links when regenerating automatic suggestions.
7. Keep Process Flow dependency types distinct in data, but render both dependency types dashed on the Time Chart: Manual muted gray, Formula cyan. Do not confuse Time Chart styling with Process Flow editor styling.

## Spreadsheet and import workflow
- Inspect current workbook/sheet lifecycle before changing import code. A recurring bug pattern was reading data from an imported workbook while the visible Univer instance still displayed a different/blank workbook.
- When importing multiple rectangular ranges, append in explicit user-selected order and validate consistent column count.
- Formula offsets must be translated when a region is appended. Do not assume that copying formula text unchanged preserves references.
- Test formula references and arithmetic: `=B1`, `=B1+C5`, `=B1-C5`, `=B1*C5`, `=B1/C5`, and parentheses if supported.
- Distinguish formula text, cached result, calculated value, and rendered cell value. A parser recognizing a formula is not proof that Univer recalculates it.
- Retain user-selected Start/Duration/End/Cluster column roles and range configuration after importing another worksheet/range where the user's workflow expects it.
- Parse operations from the actual row sequence, tolerating blank rows. Deleting blank rows in Excel must not cause unrelated rows to stop being recognized.
- Reconcile imported rows to workflow nodes using stable IDs and source mapping, not brittle absolute row indices.

## Timeline semantics
- Operation bar begins at Start and ends at End; Duration may be derived from End - Start or Start + Duration depending on configured source roles.
- Validate missing/negative/inconsistent timing values before rendering.
- Do not reorder rows by cluster/mechanism unless the user explicitly requests it.
- Cluster rows may show idle gaps as gray intervals; ensure they do not change actual operation timing.
- Repeating N cycles must use operation start/end bounds and the intended cycle boundary semantics.
- Resource constraints and continuous simulation must remain separate from the visualization-only layout.

## Process Flow graph
- Formula-derived edges are suggestions. Dismissing one must not alter the Spreadsheet formula.
- Persist dismissed suggestions by stable Operation IDs in `cycleLogic.suppressedFormulaLinks` (existing implementation noted in master history).
- Manual links are independent; removing a dashed suggestion must not remove a solid manual edge for the same pair.
- Manual links need duplicate and cycle/loop checks.
- Restore suggestions should restore formula-derived visual edges without mutating workbook cells.
- Auto layout should be deterministic: dependency layering, crossing-reduction, direction option, orthogonal paths, shortest endpoint ports. Current shortest-port method evaluates all 16 source/target side pairs and uses Manhattan distance; it is not full obstacle avoidance.
- Keep pointer hit targets separate from canvas marquee selection. SVG pointer-events CSS can override earlier interactivity rules.
- Preserve existing node dragging, multi-select, alignment guides, undo/redo, AND joins, and simulation dependencies when adjusting routing.

## Debugging checklist
1. Does the workbook actually load into the visible Univer instance?
2. Does the saved snapshot match the imported workbook and selected sheet?
3. Do formulas have cached results? Does Univer calculate them?
4. Are operation mappings derived from current row data or fixed row coordinates?
5. Are blank rows, merged cells, duplicate headers, hidden rows, and formula errors handled?
6. Do Operation IDs remain stable after row insertion/deletion?
7. Are formula and manual dependencies stored separately and merged only at the intended stage?
8. Are SVG hit paths receiving pointer events, or is another CSS rule / marquee handler intercepting the click?
9. Does save/reload preserve chart, formulas, manual links, and suppressed suggestions?

## Regression test matrix
- Import one range; import multiple disjoint ranges; append with formula references.
- Delete a blank row; insert a row; reorder operations; ensure the same operation retains its links.
- Save, reload, export, and re-import.
- Formula-derived dashed edge dismiss/restore; solid manual edge create/remove; same-pair coexistence.
- Fork/merge graph, multiple branches, disconnected operations, AND join, long wrapped labels.
- Drag nodes after auto-layout; verify layout does not rerun unexpectedly.
- Undo/redo after layout, link create/remove, suggestion dismiss/restore.
- Continuous simulation with resources and N cycles; confirm layout-only edits do not alter schedule semantics.

## Known history references
- XLSX/Univer workbook mismatch and saved Start Time misleading startup error: commits `ba66401`, `a216a0d`, `6e22cac`.
- Start→End bars and Excel row-order preservation: `9bf79d79`.
- Layered layout and orthogonal routing: `9fa8522`.
- Shortest connection ports: `a347614`.
- Dismissible formula suggestions: `a40e626`; pointer hit-testing fix: `263f693`.
- Full chronology and exact caveats: `docs/PROJECT_MASTER_HISTORY.md`.

 
## Time Chart dependency-arrow projection (2026-11-15)
- Render Time Chart arrows from `allFlowDependencies(records)`; do not create a second link store or infer links from bar timing.
- Keep Process Flow as the single source of truth. The renderer must respect formula suggestion suppression, manual links, and formula+manual same-pair merging already handled by `allFlowDependencies`.
- Anchor each arrow at the source bar end and target bar start; use orthogonal SVG paths and arrowheads. Respect visible Operation rows after cluster filtering.
- Rebuild the overlay after the Time Chart DOM is rendered. Do not mutate workbook formulas, manual dependency records, stable Operation IDs, or simulation state from the renderer.
- Initial midpoint routing is not obstacle-aware. Verify fork/merge and dense/crossing graphs in a real browser before attempting more advanced lane allocation.
- Regression: chain, fork, merge, multiple branches, same-pair formula+manual, dismissed/restored suggestion, cluster filter, earlier target time, chart scroll, window resize, save/reload.

 
## Dependency-arrow routing refinement (2026-11-15)
- Avoid the original direct midpoint route: it can cross unrelated bars and looks noisy.
- For a source/target pair with a positive time gap, route through a candidate vertical channel between source-bar end and target-bar start. Reject candidate channels that intersect any intermediate Operation bar; prefer channels with clearance from bars and already-used channels.
- When there is no safe time-axis gap (overlapping or reversed time positions), route around the bottom of the timeline in a dedicated lane. Add bottom padding proportional to the number of detours so the SVG is not clipped.
- Use thin, muted solid arrows for manual dependencies and quieter dashed cyan arrows for formula suggestions.
- Keep this renderer read-only and derive all edges from `allFlowDependencies(records)`.
- Visual QA remains mandatory: dense branch/merge, overlapping bars, reversed time, filtered rows, chart scrolling, resize, and bottom-lane clipping.

 
## Screenshot-driven arrow routing correction (2026-11-15)
- The previous bottom-detour fallback caused long horizontal rails across the chart. Do not route fallback paths along `trackRight` then across to `trackLeft` beneath every row.
- Select source and target bar sides according to their relative time centers (right-to-left for forward time, left-to-right for reverse time).
- Route through a vertical x-channel between the endpoint rows. Generate candidate channels from the endpoint midpoint, endpoint x positions, track margins, and intermediate bar edges ± clearance.
- Reject channels intersecting any intermediate visible Operation bar. Score remaining channels by total horizontal travel and penalize reuse/crowding of already allocated channels.
- If no safe internal channel exists, use the nearer outer track edge. Avoid full-width bottom rails and artificial bottom padding.
- Keep the renderer read-only and derive edges exclusively from `allFlowDependencies(records)`.
- Validate with screenshot/browser tests; syntax checks alone do not establish visual correctness.

 
## Semantic arrow filtering — adjacent continuous operations (2026-12-06)
- Do not render every Process Flow edge blindly. Keep Process Flow as the dependency source of truth, but apply a presentation-only redundancy filter on the Time Chart.
- Suppress an edge only when its target is the immediately following recognized worksheet/Time Chart record and target Start matches source End within 0.01 seconds.
- Keep non-adjacent dependencies even when target Start equals source End (e.g. Operation 10 → Operation 15); that non-local relationship is exactly what the arrow should communicate.
- Keep adjacent links visible if there is a real idle gap, temporal overlap, or reverse dependency.
- Determine adjacency from the full recognized record sequence, not the cluster-filtered visible rows. Use visible rows only to decide whether both endpoints can currently be drawn.
- This filter must never delete or modify the actual formula/manual dependency graph or simulation semantics.
- Regression cases: adjacent exact/rounded continuity; adjacent idle gap; adjacent overlap; non-adjacent exact continuity; reverse dependency; blank worksheet rows; hidden cluster endpoint; manual and formula-derived edges.

 
## Stepped connector geometry (2026-12-06)
- Follow the supplied yellow reference: source bar endpoint → horizontal escape to a vertical rail → vertical travel → short horizontal segment in a lane immediately above the target bar → vertical target approach → arrow into the target endpoint.
- Preserve the established colors and stroke patterns; this is a geometry change only.
- Choose the source rail from candidate x-coordinates, rejecting positions that intersect intermediate Operation bars; penalize reuse of nearby rails to reduce overlap.
- Give multiple incoming edges to the same target separate small approach-lane offsets.
- Keep adjacent-continuous suppression and the Process Flow dependency source unchanged.
- Browser QA: long source-target span, several intervening bars, same-target multiple incoming links, reverse-time dependency, hidden cluster endpoint, horizontal/vertical scroll and resize. Check that approach lanes remain above the destination bar and SVG bounds do not clip.

 
## Solid vs dashed Time Chart dependency styles (2026-12-06)
- There is one Time Chart dependency SVG renderer: `renderTimeChartConnections(records)`. Do not add a parallel legacy overlay.
- `allFlowDependencies(records)` merges manual `cycleLogic.dependencies` and formula-derived suggestions. Manual links are real user-authored graph data, not obsolete display remnants; never delete them merely to remove solid lines.
- Render both link types dashed on Time Chart to keep a consistent visual language: manual links muted gray dashed, formula suggestions cyan dashed. Preserve their underlying classifications and Process Flow editability.
- Before removing any line, trace its `data-from` / `data-to` edge to the source dependency collection. A visual duplicate and a legitimate manual dependency are not the same thing.

 
## Compact AND junctions and adjustable Time Chart routing (2026-12-06)
- Derive dependencies only from allFlowDependencies(records); do not create duplicate link data or change Process Flow semantics.
- Count all incoming dependencies per target before applying the visual rule that hides a single adjacent, time-continuous link. If a target has two or more prerequisites, retain all visible prerequisite edges and render a compact AND junction. Otherwise the chart could hide one required input and misrepresent the AND condition.
- Route each prerequisite into a compact amber AND node, then draw one outgoing connector from that node to the target Operation. Keep the gate near the target and avoid placing it over the timeline's left boundary/metadata columns; if there is no room before the target, place it just after the target.
- Use separate vertical routing rails for unrelated links. Expose a user control for preferred vertical-rail spacing (default 28 px, 12–72 px range); changing it redraws only the SVG overlay and does not mutate Process Flow data.
- Preserve manual gray dashed and formula cyan dashed styling. Do not delete dependencies to improve appearance.
- Visual QA: two/three prerequisites, mixed manual/formula inputs, continuous adjacent prerequisite feeding AND, hidden clusters, left-edge target, slider extremes, export view, scrolling and resize.

 
## Rollback note — AND junction / spacing iteration (2026-12-06)
- The first compact AND-junction and adjustable routing-spacing implementation was rolled back after user visual feedback that arrow routing became worse.
- Active Time Chart frontend was restored to the pre-AND version (same content as commit ab2b9dee). The earlier orthogonal routing and dashed manual/formula styles remain active.
- Treat AND-node rendering and the spacing slider described above as a rejected experiment, not current behavior. Do not reintroduce unless a revised design is reviewed and explicitly approved.

 
## Active production baseline — 2026-12-20 (supersedes earlier routing experiments)

- Active file: `frontend/cycle-time-univer.html`; current baseline blob SHA at audit: `65df40bb4cb5e83b2da86a00f0c92b8b83c52d77`.
- Dependency source remains `allFlowDependencies(records)`; it merges manual `cycleLogic.dependencies` and formula-derived dependencies, respects dismissed formula suggestions by stable Operation IDs, and merges same-pair formula/manual relationships.
- Both dependency types render dashed on Time Chart: Manual muted gray; Formula cyan. The underlying dependency type remains distinct for Process Flow editing.
- Presentation filter: hide an edge only when its target is the immediately next recognized Time Chart record and target Start equals source End within 0.01 s. Keep non-adjacent edges even when their times are contiguous; keep adjacent edges with gap, overlap or reverse timing.
- Active routing is stepped orthogonal: source bar side → horizontal escape → selected vertical rail → short approach lane above target → final vertical/horizontal entry into target. Candidate rails are checked against intermediate visible bars and penalized for reuse/crowding. This is a heuristic, not a global obstacle-free graph router.
- The renderer is a read-only SVG projection. It must not change formulas, manual dependency records, stable IDs, saved chart JSON or simulation state.
- The Time Chart AND-node plus adjustable vertical-spacing slider experiment was rolled back after user feedback that the chart looked worse. It is not active and must not be reintroduced without explicit user approval.
- The Process Flow editor's own AND-gate behavior is a separate feature and remains part of the existing flow editor. Do not remove or conflate it with the rejected Time Chart overlay experiment.
- Browser visual QA is mandatory; JavaScript syntax checks alone are insufficient. Record the exact workbook case, screenshots, expected route, actual route and commit.


## AI column detection (2026-12-30)
- `frontend/tools/column-detect.js` holds header matching and the AI client; `ai-suggest-flow` task `columns` (`columns.ts`) reads at most 40 rows.
- After an XLSX import the AI answer is applied only when no mapping existed, none was edited meanwhile and there are no warnings; otherwise the user confirms.
- Imported formulas keep Excel's cached result; a formula string without a value is never read as a number.
- Deploy: workflow "H871 deploy Supabase Edge Functions", target `ai-suggest-flow`. Verified only with a stubbed Univer/AI browser test.
- Multi-sheet import (2026-12-30): all sheets keep their Excel names so cross-sheet formulas resolve. `chartSheetId` (saved in `chart_data`) is the sheet the Time Chart reads; never assume `sheetOrder[0]`. Process Flow links follow formulas through other sheets. Named ranges and external-workbook links are not imported. Not yet verified against the real Univer engine.
- Process Flow (2026-12-31): main-line layout only (longest linked chain, branches both sides, no lanes); cards are tinted by cluster. AI requests go through `ai-suggest-flow` task `adjust` and are previewed before applying. Window heights are draggable. HTML export must include every page `<style>` block and has its own white-paper colours.
- Process Flow positions are sticky: only first view, Auto layout, direction or AI arrangement re-arranges. Coordinates may be negative; the canvas draws them relative to `flowOrigin` with free space on all sides.
