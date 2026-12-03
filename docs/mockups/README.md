# Dashboard and pipeline mockups

Three design directions for the MVP, plus D, the mix chosen from them, following `docs/spec.md` and the brand skill. Each has a dashboard and a pipeline page, with a screenshot beside each HTML file (1440px wide, full page). All six use the same sample data from `data.js`, so the figures match across them. "Today" is 2 December 2026.

| | Dashboard | Pipeline |
|---|---|---|
| **A. Classic**: white sidebar, KPI tiles, charts in a grid | `a-dashboard.html` | `a-pipeline.html`: tinted columns, compact cards |
| **B. Data-dense**: top navigation, dark KPI column beside a large revenue chart, donut of open pipeline | `b-dashboard.html` | `b-pipeline.html`: share-of-pipeline strip, colored column headers, probability bar on each card |
| **C. Editorial**: slim Midnight sidebar, serif greeting with a plain-English summary, wide tapered funnel | `c-dashboard.html` | `c-pipeline.html`: no column backgrounds, value first on each card, narrower Won and Lost columns |
| **D. Chosen** (2026-12-02): A's dashboard and C's pipeline, both in A's white sidebar so they read as one app, with A's light initials circles on the cards | `d-dashboard.html` | `d-pipeline.html` |

Each pipeline shows one card mid-drag and where it will drop. Late deals and overdue follow-ups use Raspberry.

The mockups load fonts from Google Fonts, so they need an internet connection to look right. The real app bundles the fonts (spec, Concern 2).

To retake the screenshots: `sh docs/mockups/shoot.sh a-dashboard.html` (needs Google Chrome; uses `npx playwright`).
