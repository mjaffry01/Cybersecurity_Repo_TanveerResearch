# Risk Assessment Software — VBA logic migration, version 2

The original VBA's active workflows have been translated into a **React web interface + Node.js API + SQLite database**. Excel is not needed at runtime.

## Start on Windows

1. Install **Node.js 24 or later** if it is not installed.
2. Extract the ZIP to a normal writable folder. Do not run it from inside the ZIP.
3. Close the command window running version 1, if any. Both versions use port 4173.
4. Double-click **START-WINDOWS.cmd**.
5. Open **http://127.0.0.1:4173** in your browser. Keep the command window open.

On macOS/Linux, open a terminal in the extracted folder and run `npm start`.

No npm install is needed. The backend uses Node's built-in modules. The browser loads pinned React 19.2.0 / React DOM from esm.sh and optional fonts from Google, so an internet connection is needed for those browser assets. Assessment records are not sent to these services.

## Application workflow

1. **Template:** review the first block's defaults, edit them, then use Populate from library to generate all 93 controls. Keep first block only is the equivalent of CleanTemplate.
2. **Configuration:** enter one unit name per line and create assessment units. The current template is copied exactly, including score/date/owner defaults. Existing names are skipped.
3. **Controls:** select a unit, open a control, record findings and evidence, then click Save to database.
4. **Control panel:** generate summaries, dashboard, requirement matrix and charts. Reports derive from current included records.
5. **Configuration:** exclude units from reports, archive/restore them, set chart print layout, and download/restore database backups.
6. **VBA mapping:** inspect exactly how each macro was translated, superseded, or corrected.

The initial database contains the four active workbook assessment sheets: 37 organizational, 8 people, 14 physical and 34 technology controls. Template blocks and legacy sheets are separate from live assessment records.

## Persistent data

Data is saved in **`data/risk-assessment.sqlite`** alongside this application. Closing the browser or clearing browser storage no longer removes assessment records. Edits are saved only when Save to database is clicked. The application rejects stale saves from another tab instead of overwriting newer changes.

Use Configuration → Download backup to save a JSON copy. To move to another computer, start the application there and restore that backup. To update this app in the same folder, preserve the `data` folder. For a filesystem backup, stop the server and copy the entire `data` folder, including any SQLite companion files.

Version 1 browser data is not silently transferred. Use **Import previous browser data** when running on the same browser and origin, or import a JSON backup exported by version 1. Restore replaces the current workspace only after confirmation. Invalid imports leave existing records unchanged.

## Scope

This is a local web application with a persistent backend. The server listens only on 127.0.0.1. It has no shared user login, multi-tenant permissions, uploaded evidence attachments, automatic email, or production hosting configuration. Evidence fields store text/references. The activity log records local operations and is not an authenticated or tamper-proof audit trail.

The prior static-only hosting setup cannot host this Node/SQLite edition. Deploying it as a shared hosted service requires a supported Node host and an agreed authentication/access model. The application has not been published online.

## Source organization

- `src/ui-v2.js`: React forms, navigation, reports and database API client.
- `src/business.js`: translated VBA workflow rules and report services.
- `src/model.js`: workbook scoring, rounding and legacy backup migration validation.
- `src/seed.json`: 93 imported live controls, 93 template blocks and configured score scales.
- `src/vba-map.json` / `VBA_MIGRATION.md`: routine-to-feature mapping and known source corrections.
- `server/store.mjs`: SQLite transactions, revisions, backup restore and operation history.
- `server/api.mjs`: state, command, report, backup and audit API handlers.
- `server.mjs`: localhost HTTP server; `PORT` and `RISK_DATA_DIR` can override port and data location.
- `dist/`: ready-to-serve React client assets.
- `tests/`: calculation, workflow, SQLite and API regression tests.

Run `npm test` for checks and `npm run build` after client-source changes. The tests compare every original likelihood and residual-risk value. Browser automation could not reach the local server in the build session, so visual and end-to-end browser verification remains outstanding.

## Scoring

Likelihood = ROUND(Threat × Vulnerability / Control Effectiveness, 0); Residual risk = ROUND(Likelihood × Impact, 0). Excel half-away-from-zero rounding is preserved. Zero effectiveness returns zero in the workbook, and the app marks that result Review instead of Low. N/A inputs also require review. Thresholds remain ≤6, 7–15 and >15. See the migration document for reporting defects corrected during conversion.

Source workbook author: Rishit Shah. The active sheets identify ISO 27001:2022; this application does not independently certify compliance.

## MVP scoring profiles

Configuration lets you select the V3 worksheet (default), legacy decimal likelihood, or VBA control-effectiveness utility. The utility returns likelihood 25 at zero effectiveness. Both workbook revisions (V2 and V3) contain identical source for all 22 routines.

## Local MCP connection

Use a desktop MCP client with stdio support. Set its command to node and pass the absolute path to mcp.mjs in this extracted application folder as the single argument. Node 24 or later is required. The client starts the process. The web server can run separately. Both use the same data folder. Set RISK_DATA_DIR identically if using a custom database location.

Example configuration (replace the path):

    {"mcpServers":{"risk-assessment":{"command":"node","args":["C:/RiskAssessment/mcp.mjs"]}}}

Call dashboard to obtain unit IDs and revision. Use find_controls for control IDs and assessment details. Call update_control with assetId, controlId, revision and changes. A stale revision returns an error. Refresh the dashboard before retrying. Configure this server only in a client you trust with your assessment records.
