# VBA business logic migration

This application translates VBA into JavaScript services. It does not execute VBA, use Excel automation, or require Office. React is the interface; Node.js runs the API; SQLite stores records.

| Workbook routine | Application behavior | Implementation |
| --- | --- | --- |
| GenerateExcludeList, isExcludedSheet | Exclude units from all generated reports | activeAssets, collect |
| SheetExists | Case-insensitive name uniqueness and duplicate skipping | createAssets |
| CurrentStatus | Operation progress, success and error feedback | React command handler |
| GetSheetData_v4 | Typed collection with AllValues, NotInPlace and InPlace filters | collect |
| Dashboard_v4 | Status, due-date buckets, update age, weekly/monthly activity | dashboard |
| DrawCharts_v4 | Status/remediation charts with paper/layout settings | charts + Charts page |
| CreateMatrix_v4 | Master requirements against units; No/Pending/Yes/N/A/absent | requirementMatrix |
| GenerateSummaries_v4 | Both summary datasets | summaries, /api/reports |
| Action_Items_Summary_v4 | Actions, owners, tracking, updated/start/due dates, risk | summaryCSV: actions |
| In_Place_Summary_v4 | In-place controls, completed actions, evidence, sample, comments | summaryCSV: inPlace |
| PopulateTemplate_v4 | Expand first template block across all 93 requirements | populateTemplate |
| CreateAssetSheets_v4 | Copy current template for each new unit name | createAssets |
| CreateControlPanel | Seven main VBA actions exposed through application commands | Control panel |
| CleanTemplate | Keep first template block, retain existing assessment records | cleanTemplate |
| RemoveAssetSheets | Reversible archive/restore of selected units | archiveAssets, restoreAsset |
| ApplyRiskFormattingToAll, ApplyRiskBlockFormatting | Score display, thresholds and entry fields | score + React forms |
| FixRiskRounding, SwitchToControlEffectiveness | Repairs become permanent central calculations | excelRound, score |
| PopulateTemplateOldFormula_v4, CreateControlPanel_old | Legacy decimal likelihood is selectable. Both panels invoke the same seven workflows | Scoring profile + Control panel |

## Deliberate differences

- Typed fields replace fragile VBA array indexes. Dashboard and action-summary mappings now use the actual updated date and risk.
- The source searches for `Sub. Req. Risk` while active sheets use `Residual Risk`. The app calculates risk directly.
- The chart macro's independent second If counts on-track dates as overdue too. App categories are mutually exclusive.
- Source summary tracking/start columns are blank despite source values existing. The app preserves those values.
- Source Date Closed is empty. No closure date is invented; the summary retains an empty Date closed column and shows Updated separately.
- Removal is reversible archive/restore rather than permanent deletion. Exclusion is a separate setting.
- Excel formatting, merges, sheet protection, selection, freeze panes and screen-update toggles become application layout and validated forms.
- VBA mailto hyperlinks do not constitute automatic email delivery. The application stores assignee text and sends no email.
- Zero-effectiveness arithmetic is preserved and flagged Review. N/A (-1) arithmetic is flagged; blank scores are Unscored.
- Template dates are imported source defaults. Creating units copies them exactly. Review defaults before creating fresh assessments.

All 186 original likelihood and residual-risk values across 93 controls match the workbook caches. Tests cover exclusions, matrix status precedence, template creation, duplicate names, archive/restore, chart partitions, date/report mappings, SQLite restarts and rollback, stale saves, API validation and legacy imports.

Source workbook author: Rishit Shah. The software follows the supplied workbook, not an independent compliance interpretation.
