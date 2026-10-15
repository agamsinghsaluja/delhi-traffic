# Reference study — Delhi Traffic Intelligence

Inspected the rendered JavaScript application at https://dmdw-6.vercel.app/ on 15 October 2026. Clicked every sidebar section, all six tutorial steps, the advanced rule filters/metrics, and both chart-family tabs. This is a content reference only; styling and text are independently authored. The user subsequently supplied both inspiration images: image 1 guides the navy glass frame, compact panels, violet accents, tile mosaic and export chips; image 2 guides frosted pastel surfaces, uppercase labels and outlined badges. Neither image supplies content or data.

## Sections in observed order

| Reference section | Purpose | Our section | Adaptation |
| --- | --- | --- | --- |
| Start here | Introduces the question, first-visit route, and one real explained result. | Overview; How to read this dashboard | Brief research question, artifact summary, route through data, results, exports. |
| How to use | Navigation guide, chart reading, glossary and expandable FAQs. | How to read this dashboard (ADDED counterpart) | Explain camera-minutes, regimes vs classes, macro-F1, filters vs inference, missing exports. |
| Guided tutorial | Six steps: dataset, cleaning, real association, evidence, display filter, downloads. | How to read this dashboard | Guided data → audit → regimes → prediction → filter → export journey. |
| Overview | KPI snapshot, two distributions, pipeline, leading result, current configuration. | Overview | Raw wide rows, retained minutes, dates/cameras, chosen k, honest KNN/persistence comparison; pipeline and regime shares. |
| Check the data | Before/after counts, missingness, column audit, cleaning decisions, flagged labels. | Dataset & Schema; Cleaning Audit | Preserve inspection scope; separate all-day cleaning from single-day source inspection, explain coverage and overlapping flags. |
| Explore the dataset | Selectable attribute distribution and demographic category charts. | Traffic Patterns | Day/camera/approach selectors, density and hourly distributions, heatmaps, peak hours. |
| Common combinations | Searchable itemsets, support/size filters, scatter, frequency bars and table. | Traffic Regimes — K-Means | k diagnostics, scatter, original-unit centroids, share plots, real worked example. |
| Explore patterns | Search/filter/sort all rules, basic/advanced metrics, filtered export. | Prediction Models — KNN | Searchable/sortable baseline comparison, validation grid, confusion matrices, per-class metrics. |
| Disease associations | Focused rule subset, leading result in plain language, frequency chart and table. | Prediction Models — KNN; Prediction Timeline | Focused HIGH-class evidence and errors, real examples, baseline context. |
| Understand the charts | Two rule-family tabs, paired bubble plots, ranked bars and companion tables. | Traffic Regimes; Prediction Models; reader guide | Explain each mark/unit, link chart to accessible table, keep class/regime semantics distinct. |
| Analysis settings | Numeric inputs, duplicate policy, explicit rerun and defaults; parameter effects. | Live Predictor | Browser sample KNN, k/weight controls, density/time/camera inputs, nearest neighbours, scenario export. |
| Download reports | PDF hero CTA, six export cards, prose current-report snapshot and advanced metrics. | Exports & Downloads; Methodology & About | Artifact library, summary MD/JSON, ZIP, CSV, PNG, SQL, DB and conditional existing PDF. |
| No direct counterpart | Project-specific content. | Features & Labels — NEW | Temporal split, train thresholds, feature dictionary and leakage checks. |
| No direct counterpart | Project-specific content. | Prediction Timeline — NEW | Aligned observed/predicted class bands, density and errors. |
| No direct counterpart | Project-specific content. | Star Schema — NEW | Interactive facts/dimensions and verified row counts. |
| No direct counterpart | Project-specific content. | SQL Explorer — NEW | Local sql.js, preset queries, result table, CSV and two-column charts. |

Methodology & About consolidates explanatory content spread across Start here, How to use, Analysis settings and the reference's report snapshot. Add the reader-guide destination after Methodology & About; it is planned but not implemented before Overview approval.

## Component inventory

Grouped sidebar navigation; workspace breadcrumb and theme button; page title/subtitle; onboarding hero and linked action cards; numbered tutorial stepper with progress/previous/next; KPI cards with explanatory sublabels; pipeline arrows; source/provenance link; plain-language worked result with metric definitions; policy and limitation callouts; checklist/list; definition list; expandable FAQs; horizontal category/ranking bars; bubble scatterplots with hover details; chart-family segmented buttons; companion ranking tables; column-audit table and flagged-label table; search inputs; category selectors; numeric threshold/row-limit controls; advanced-filter disclosure; checkbox for advanced metrics; sortable table headings; reset/default buttons; explicit Run action; contextual CSV links; export card grid; PDF CTA; prose report snapshot. No slider was observed: the current analysis-settings controls are numeric inputs.

## Every observed download and location

| Item | Format | Location |
| --- | --- | --- |
| Complete academic report | PDF | Download reports hero; last tutorial step |
| Academic report | Markdown | First Download reports card |
| All association rules with full metrics | CSV | Download reports card |
| Disease-oriented rules | CSV | Download reports card |
| Frequent itemsets | CSV | Download reports card; above Common combinations table (All itemsets CSV) |
| Cleaned dataset | CSV | Download reports card |
| Complete analysis snapshot/audit/metadata/configuration | JSON | Download reports card |
| Filtered rules including row limit/sort | CSV | Above table in Explore patterns and Disease associations |

Observed endpoint links are `/api/export/pdf`, `/report`, `/all-rules`, `/disease-rules`, `/itemsets`, `/cleaned`, `/analysis` (under `/api/export/`), plus query-parameter `/api/export/rules`. No chart PNG, SQL, DB or ZIP controls were observed. Our per-panel CSV/JSON/chart PNG, scenario JSON, SQL results CSV and full ZIP extend this coverage. PDF parity depends on the actual existence of `public/report.pdf`; never fabricate an academic report asset. Full cleaned-minute CSV is currently absent; disclose rather than mislabel a sample as complete.

## Interactive equivalence

| Reference interaction | Delhi equivalent |
| --- | --- |
| Theme switch and navigation | Dark-default/light glass themes; grouped sidebar and command palette |
| Tutorial with section jumps | Reader guide and clickable pipeline stages |
| Attribute selection/category search | Traffic day/camera/approach selectors |
| Itemset support/length/row limits | Regime diagnostics and searchable centroids/evidence |
| Rule search, category/symptom selectors, thresholds, sorting, reset | Model search/sort and contextual camera/partition filters; no retraining implied |
| Show advanced metrics | Per-class measures and timing/training-size details |
| Chart rule-family tabs | Model/partition/chart selectors with captions |
| Numeric mining parameters, duplicate policy, Run, defaults | Live KNN sample inference and presets; parameters do not overwrite saved evaluated metrics |
| Filtered CSV preserves current selection | Panel and SQL exports preserve their selection/scope |
| Full report snapshot and downloads | Artifact-derived executive summary plus summary MD/JSON and ZIP |

## Review milestone and parity status

This task first delivers only the Overview, shared shell, theme tokens and typed data foundation. Other destinations remain visibly marked as awaiting Overview approval. Full content/download parity is a later acceptance check, not a claim of this milestone. The reference's remote Run analysis action was inspected but not executed because it replaces that site's current results/report.
