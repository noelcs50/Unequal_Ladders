# Unequal Ladders

A scrolling data story built with D3.js about how adult income and incarceration differ by race and parent income, using Opportunity Insights data.
Audience: community leaders (local officials, organizers, educators).

CS 1710 final project by Kim Cortes-Martinez, Jacari Dillard and Noel Mendez.

## Project links

- **Project website:** https://noelcs50.github.io/Unequal_Ladders/Unequal%20Ladders/
- **GitHub repository:** https://github.com/noelcs50/Unequal_Ladders (the site's code is in the `Unequal Ladders/` folder)
- **2-minute video:** https://youtu.be/pYcnvAlT__U (also included as `UnequalLadders_FinalSubmission.mp4`, 1:55)
- **Process book:** https://docs.google.com/document/d/1obcr7QQBTOjvDpf6YfsHHQHlM-j7uJlJZ0JUq7i1ABI/edit?usp=sharing (all links are also in `Final Progress Book.pdf`)
- **Data fields:** see [`DATA_DICTIONARY.md`](DATA_DICTIONARY.md)

To view the project without installing anything, open the project website above. To run it from this folder, follow *How to run* below.

## How to run

1. Open this folder in VS Code.
2. Install the **Live Server** extension (Ritwick Dey) if you don't have it.
3. Right-click `index.html` and choose **Open with Live Server**.

You need Live Server (or another local web server) because browsers block `d3.csv()` on pages opened as `file://`.
You also need an internet connection, because D3 and the fonts load from a CDN.

To regenerate the clean data (optional, it is already included):

```
python3 data-prep/clean_data.py
```

The script uses only Python's standard library, so there is nothing to install.

## Files

| File | What it does |
|---|---|
| `index.html` | Page structure, in storyboard order: intro (money and handcuffs → three questions → what this story is), title slide, hook + vote, Insight 1 (ladder) + vote, Insight 2 (dollar stacks), Insight 3 (county map + top/bottom 5, county explorer), Insight 4 (boys/girls ranking, with an optional all-races extra), main message, then Phase 3: *What has worked* (summer jobs trial, Becoming a Man trials, Head Start study), the seven-action plan, organizations doing this work, and four steps for using the data locally. Each chart sits beside its key-takeaway card. Sources and data notes sit in collapsible “Source and notes” boxes. |
| `preview.png` | 1200×630 link-preview image (screenshot of the opening section) used by the `og:image` tag. |
| `css/style.css` | All styling: one dark theme built from the team palette (twilight indigo, cool steel, dusty grape, deep purple, golden pollen, blood red, palm leaf), Rubik headings and text with Bebas Neue for large numbers, plus a light mode (see below). **Race colors are defined once here** as CSS variables (`--race-black` = golden pollen, `--race-white` = cool steel, etc.), so they match across charts. |
| `js/main.js` | Loads the CSVs with `Promise.all` + `d3.csv`, fills in the story numbers from the data, creates the charts, the votes and the key-takeaway walkthroughs (`buildTakeaways`: every number in them comes from the data), and wires up the buttons and the big parents'-income sliders (`buildPercentileSlider`). It also holds shared settings: race labels and colors, boys/girls labels, number formatters, tooltip helpers, and the restroom-style gender icons (`genderIconHTML`, `appendGenderIcon`). |
| `js/phases.js` | Splits the page into **three phases**, showing one at a time: **1 · Your view** (opening, three questions, what this story is), **2 · The data** (the dataset and its findings), **3 · What we can do** (the summer jobs trial and actions for leaders). A sticky bar has the phase tabs, a **Restart the experience** button, and a row with every segment of the current phase (in Phase 1 the opening, each question and the description; in Phases 2 and 3 each graph), with hover previews. Links into another phase switch to it first. Charts are built the first time their phase is shown. |
| `js/theme.js` | Light / dark mode (see below). |
| `js/intro.js` | The opening: a stack of money and a pair of handcuffs, which fade into three questions about how the system works, never asking the reader to guess which group of children does worse: (1) a slider guess of how much lower incarceration is for children from the richest vs. the poorest families (89–97% for every group with data at both ends); (2) whether equal family incomes lead to equal adult incomes (no: $23.3k–$50.8k at the 25th percentile); (3) whether the gap is the same everywhere (no: it varies a lot by county). Each answer is revealed with the real number. Then a “what this story is” screen (data, purpose, impact). |
| `js/takeaway.js` | The key-takeaway card on the left of every chart. It pops in when the chart scrolls into view, states the takeaway and what to look for, and steps through every tab of the chart (Next / Back); changing the chart's own buttons moves the card to the matching step. |
| `js/storyFlow.js` | Story flow: the fixed 1 · 2 · 3 · 4 progress dots for the insight sections (right side on wide screens, bottom pill on narrow ones; hovering a dot previews that section's title) and the scroll-in chart animations (lines draw, bills drop onto their stacks, bars grow, dots pop, the map sweeps west to east). It also fades in the main-message slide line by line. All of this turns off when the reader's system asks for reduced motion. |
| `js/incomeLadder.js` | **Functional vis #1 + novel view.** Line chart of parents' income percentile vs. adult outcome for Black and White children, with raw values at the end of each line. Includes an income/incarceration toggle, an all children/boys/girls toggle, and the *equivalent rung* interaction. The two open circles (the children from the opening) are labeled on the chart and in the legend; in the boys/girls views, points are boy/girl icons in the race color. |
| `js/rankChart.js` | Sorted bar chart for Insight 4, used for **two separate charts**: Black and White boys and girls (own earnings or household income, **always with incarceration bars beside them**), and all five races (household income only, an optional extra). Rows are marked with boy/girl icons in the race color. Each has its own big parents' income slider with notches at 1/25/50/75/100. |
| `js/countyScatter.js` | **County explorer scatterplot** (rebuilt from our Gender Gap Visual 1 & 2 prototypes). x = group's share of the county's children, y = incarceration rate, parents at the 25th percentile (same as the map). Two controls: Black/White and boys/girls. The shaded corner holds counties where the group is a minority (from Visual 1) and its rate is above the average for the counties shown; one sentence above the chart gives the count in the dots' color, so it doubles as the legend. Brushing (from Visual 2) and hover/click-to-pin; the pinned county is a bigger solid black dot. Groups under 100 children are always hidden. |
| `js/countyMap.js` | **County map** for Insight 3: White − Black household income gap at the 25th percentile, on a grape → blood red → gold scale (brighter = bigger gap), gray (“not enough data”) for counties with fewer than 100 Black children. Below it, a ranked top 5 biggest and top 5 smallest gaps in the map's colors, for whatever area is zoomed into. Zoom buttons in the corner, pinch/Ctrl+scroll/double-click zoom, drag to pan. County shapes load from the `us-atlas` package on a CDN. |
| `js/countyGenderGap.js` | **Boys vs. girls chart** (rebuilt from the prototypes' `dumbbell()`). Boy/girl icons show children-weighted adult incarceration for Black, White and all children over all or brushed counties, with both raw rates labeled, plus a row for the hovered or pinned county. The x-axis is fixed (0–35%), so it never changes while hovering. Clicking a row switches the scatterplot's race. |
| `js/gapChart.js` | **Functional vis #2.** Household income as **stacks of dollar bills** (one bill = $5,000) for Black and White children at the 1st, 25th, 50th, 75th and 100th parent percentiles, with the money missing from the Black stack drawn as dashed bills; incarceration (boys or girls) as two lines with the gap shaded and icons at the ends. “← Poorer families / Richer families →” under the axis. Hover for exact values. |
| `js/jobsChart.js` | **"What has worked" chart** (decision 11). Running total of violent-crime arrests per 100 youth for students offered vs. not offered a summer job, months 0–16 after the lottery, with a dashed line where the job ended (month 3, as in the paper). A *Show* toggle switches to arrests prevented with the 95% confidence range. Hover for each month's numbers. Steel-gray and a deep-purple tint are used instead of race colors because the groups are job offers, not races. |
| `js/bamChart.js` | **"What has worked": Becoming a Man (BAM).** Dot-and-whisker chart of the change in arrests per 100 boys offered BAM, with 95% ranges (estimate ± 1.96 × SE). *Show* toggle: violent arrests by study and year, arrest type, and program year vs. the year after. Filled dot = range excludes 0. |
| `js/headStartChart.js` | **"What has worked": Head Start.** Dot-and-whisker chart of the change (percentage points) in the share of children arrested, convicted or on probation when their mother grew up with more Head Start funding, with 95% ranges. *Show* toggle: all children + placebo group, boys vs. girls, Black vs. non-Black children. |
| `data/raw/` | Original, unmodified source files (see Data sources). |
| `data/clean/national_by_percentile.csv` | Long format: one row per parent percentile × race × gender, with household and individual income (rank and 2015 $) and incarceration %. |
| `data/clean/county_p25.csv` | One row per county (25th percentile): 5-digit FIPS, income in $, incarceration of men in %, counts, and the White–Black income gap. Used for the Insight 4 summary sentence and the county map. |
| `data/clean/county_explorer.csv` | One row per county: name, each group's share of children, counts by gender, and incarceration % for men and women at the 25th and 75th percentiles. Replaces the data that was embedded in the prototypes. |
| `data-prep/clean_data.py` | Reads `data/raw/`, writes `data/clean/`. Each step is commented. |
| `data-prep/clean_summer_jobs.py` | Step 6 of `clean_data.py`: reads the One Summer Plus trial file and writes the two `summer_jobs_*.csv` files. Re-runs the paper's regression (block dummies + 41 covariates, robust standard errors), so the results match Heller (2014): −3.95 violent-crime arrests per 100 youth (−43.6%). |
| `data-prep/read_dta.py` | Small standard-library reader for Stata 13 `.dta` files, so no pandas is needed. |
| `data/clean/summer_jobs_by_type.csv` | One row per arrest type (violent, property, drug, other): arrests per 100 youth not offered a job, the job offer's effect with a 95% confidence interval, and the % change. 16 months after the lottery. |
| `data/clean/bam_estimates.csv` | Published BAM estimates (Heller et al. 2017, Table IV), typed in from the paper: arrests per 100 boys, standard errors and control means. |
| `data/clean/head_start_estimates.csv` | Published Head Start estimates (Barr & Gibbs 2022, Tables 2 and 3), typed in from the paper: percentage-point changes, standard errors and group means. |
| `data/geo/counties-albers-10m.json` | US county shapes (TopoJSON, from the `us-atlas` package) for the county map. |
| `data/ICPSR_100036-V3.1.zip` | The One Summer Plus download as it came from ICPSR (same files as `data/raw/one_summer_plus/`). ZIP submission only. |
| `DATA_DICTIONARY.md` | Every data file and column, with units. |
| `UnequalLadders_FinalSubmission.mp4` | The 2-minute project video (also on YouTube, see Project links). ZIP submission only. |
| `Final Progress Book.pdf` | One page with links to the video, GitHub repository, website and process book. ZIP submission only. |
| `data/clean/summer_jobs_by_month.csv` | Cumulative violent-crime arrests per 100 youth for months 1–16 after the lottery, with the effect and 95% confidence interval. The paper marks the end of the program at month 3. |

Every chart class follows the same pattern: `constructor(parentElement, data)` → `initVis()` → `wrangleData()` → `updateVis()`.
Each class also has a `resize()` method that redraws the chart when the window size changes.

## Changes after the think-aloud study (Week 12)

From the progress book's decision list:

1. **Title slide** before the opening statistic.
2. **Shorter text**: each section's intro is one or two sentences; sources and data notes are collapsed.
3. **Same groups everywhere**: Black and White is the default. All five races appear only in their own separate ranking chart. Hispanic was removed from the county explorer.
4. **Parents vs. adults labeled**: every axis and control says “Parents' income percentile” or “Adult outcome”.
5. **No ratio**: Insight 2 shows the gap (and percentages), with a one-line definition of how the gap is measured. The men ÷ women ratio was also replaced by the two raw rates.
6. **Insight 3 gender gaps explained**: own earnings vs. household income are defined in plain words and shown side by side, with a data-driven note saying whether household income behaves the same way.
7. **Simpler county explorer**: four controls instead of eight; the threshold is explained in plain words, with the average rate as a yardstick.
   *Declutter pass (V3):* down to two controls (Black/White, men/women). The threshold slider and its explanation box were removed (the cutoff is now simply the average rate), the 25th/75th toggle was removed (25th, matching the map), and the separate stat line and legend were merged into one colored sentence.
8. **Transitions**: a bridge sentence ends every section and leads into the next.
9. **Raw numbers** on line ends, dumbbells, bars, the county men/women chart, and in tooltips.
10. **Restroom-style gender icons** for men and women in buttons, legends and charts.

Decision 11 (a new dataset showing what reduces crime): **done**. A new *What has worked* section before the closing uses the public data from the One Summer Plus randomized trial (data source 5 below), and the closing has a takeaway linking to it. We only show results we can compute from data we have, The Becoming a Man trials and the Head Start study were added later in Phase 3. Their records are not public, so those two charts show the published estimates from the papers (data sources 6 and 7), not our own computation.

## Changes after the progress-book critiques (Prototype V2)

| Critique | What changed |
|---|---|
| Colors too plain; white/black background switch; replace blue and orange | One dark theme built from the new palette. Black = golden pollen, White = cool steel; Hispanic/Asian/AIAN = palm leaf and lighter tints of blood red and dusty grape (the originals are too dark to read on the dark page). Indigo and grape for cards and backgrounds. |
| Font too plain | Fraunces (headings, numbers) + DM Sans (text). |
| Graph 1: what is the open circle? | Each circle is labeled on the chart (“Black child from the opening (75th)”), and the legend has an open-circle entry. |
| Boys and girls, not men and women | Every button, legend, tooltip and sentence now says boys / girls (children followed into adulthood). |
| Graph 2: remove “the gap”; poor vs. rich label; stacks of dollars | “The gap” view removed. Household income is now stacks of dollar bills with the missing money dashed in. “← Poorer families / Richer families →” under the axis. |
| Key takeaway first, walkthrough of every tab | A takeaway card pops up on the left of every chart, with one step per view (e.g. income/incarceration × all/boys/girls). Next/Back switch the chart. |
| Graph 3: remove (dumbbell) | Removed (`genderCompare.js` deleted). |
| Graph 4: incarceration always shown; no incarceration button; bigger notched clickable slider | Incarceration bars always sit beside income; the button is gone. New full-width slider with notches at 1/25/50/75/100 that jump there when clicked (the track is clickable too). |
| Gender icons with race colors | Boy/girl icons in the race color replace plain dots in the ladder, the gap chart's incarceration views, the ranking and the legends. |
| Graph 5 (all races): not integral | Moved into an optional “Extra” box after Insight 4. |
| Graph 6 (map): “not enough data”; top/bottom 5; zoom-aware; move higher | Done. The map section is now Insight 3 (was 4). The ranked list follows the zoomed area. |
| Graph 7: bolder takeaway; pinned county = bigger black dot | The explorer's sentence is a large callout; pinned county is a bigger solid black dot with a white rim. |
| Graph 9: x-axis must not change on hover | Fixed at 0–35% (the highest county rate). |
| Intro: purpose; 3 questions; money and handcuffs first | New intro sequence (`js/intro.js`). |
| Nav bar hover preview | Hovering a segment in the phase bar shows the section's label and title. |
| Restart button; three phases with their own nav bars | Phase bar at the top with Restart (`js/phases.js`); the old 1–4 progress dots were replaced by each phase's segment row. Phase 3 now has five action cards and a large Restart button at the end. |
| Interactive votes | Added (“Unlucky / A pattern” after the hook, “Yes / No” after Insight 1), then removed at the team's request. |
| Remove bridge questions | The four listed bridge sentences were removed; the two vote questions replace the other two. |

Graph 10 (summer jobs) had no change requests beyond “more like this”; adding another evidence-backed program needs a new dataset.

### Declutter pass (readability)

Feedback: the page was overwhelming. Each insight had 270–550 words, 8–18 buttons and up to 27 text blocks on screen.

1. **One idea per screen.** Insight 3 is split into the map, the biggest/smallest gaps list, and the county explorer, which is now an optional **deep dive** (drawn the first time it is opened; a county pinned on the map before then is pinned when it opens).
2. **The takeaway strip is the only text beside a chart:** a headline and one short sentence (about 25 words, down from about 80). Intro paragraphs, hints, notes and definition boxes moved into "Source and notes".
3. **Gold is only for data** (Black children's lines, bars and bills, and the map scale). Interface accents are cream.
4. **"Explore it yourself":** each chart's own buttons and slider are folded into a drawer under the chart. The walkthrough's Next view still drives the chart.
5. **One-row top bar** (51px, was 125px): phase tabs, a **Sections** dropdown listing every part of the current phase with its title, and Restart.
6. **Full-width charts:** the takeaway is a strip above the chart instead of a column beside it.
7. **More space:** bigger gaps between sections and shorter text lines.

Visible words per insight are now about 40–115, down from 270–550.

### Visual style: explainer-infographic look

Inspired by explainer-video infographics (The Infographics Show), not a copy, and still using the team palette:
flat panels with thick dark outlines and hard offset shadows, chunky buttons that press in, tilted ribbon labels
for sections and takeaways, Rubik (headings and text) with Bebas Neue poster numbers, round icon badges on the
main-message stats and action cards, and a flat cartoon in the hook: two children on unequal ladders (the Black
child's ladder starts in a pit, so the 75th rung reaches about the height of the 25th rung on level ground).
The two children share one neutral head color and are told apart only by their shirt (the race's data color).
Chart data colors are unchanged. All of it is one style layer at the end of `css/style.css`.

### Geared to community leaders (audience pass)

Audience: community leaders with medium-to-high visualization literacy (including government), who know their region's
demographics and education policy and work with educators. The page is built to support prevention and intervention,
backed by actions.

- **Wording:** cards are labeled "Finding"; chart controls are "Filters & detail"; the intro's last screen explains
  how to use the briefing; the title slide names the audience.
- **"For leaders" under every chart:** one sentence on what the finding means for policy or practice, at the bottom of the chart panel (kept out of the side column so the Finding card, the open "Filters & detail" controls and the chart always fit on one screen; checked at 1400×900 and 1366×768).
- **Find your county** (Insight 3): type-ahead search of 3,219 counties. It pins and zooms the map and opens a
  **county profile**: the White − Black income gap vs. the national county median (and its percentile rank), adult household
  income by group, incarceration by race and gender, and sample sizes (“–” below 100 children). **Copy summary** puts a
  plain-text version on the clipboard for briefing notes. Clicking a county on the map, in the ranking or in the explorer
  updates the profile too.
- **Phase 3 is an action plan:** seven actions, each with who leads it, the evidence (tagged **Causal**, from the randomized
  summer-jobs trial, or **Descriptive**, a pattern rather than a cause) linked to its chart, and what to track. Then
  "Using this data in your community", four steps.
- **Presenting:** ← / → step through the views of the chart on screen (ignored while typing or using a slider).

### Light and dark mode; charts in full view

- **Light / dark mode** (`js/theme.js`, loaded in `<head>` so there is no flash): starts from the device setting and
  remembers the reader's choice; the sun/moon button sits at the right of the top bar. Light mode keeps the outlined
  infographic look on a paper background and uses deeper shades of the same palette for data (gold and steel are too
  pale on white). The county map's scale flips (dark mode: brighter = bigger gap; light mode: darker = bigger gap), and
  its takeaway wording follows.
- **Takeaway + controls + chart share the screen:** on wide screens the takeaway card and the "Explore it yourself"
  drawer sit in a sticky column left of the chart; opening the drawer brings the chart area up under the top bar.
  Checked for every chart with its drawer open. On phones the column stacks above the chart.
- **Opening questions:** after each answer the page scrolls just enough to show the whole answer (and its chart) and
  the "Next question" button.
- Smooth scrolling is animated in JavaScript (`smoothScrollTo` in `js/intro.js`), so it behaves the same everywhere.

## Novel view: the equivalent rung

Hover over any point on the income ladder. A dashed horizontal line connects it to the point where each other group reaches the **same adult outcome**, and the chart labels that group's parent percentile.
The panel below the chart turns this into a sentence, for example: *"A Black child from the 75th percentile has the same household income as a White child from the 22nd percentile (53 percentiles lower)."*

Additions to the original idea:

- **Pinning.** Click a point to keep its rung on screen. The hook comparison (Black child, 75th percentile) is pinned when the page loads, so readers see the idea before they discover the hover.
- **It works for incarceration too.** For example, a Black man from the 75th percentile has the same incarceration rate (4.1%) as a White man from the 13th.
- **The percentile shift is stated** ("53 percentiles lower"), which gives readers a single number for the gap.
- **No match is stated honestly.** When a group never reaches that level at any parent percentile, the panel says so and does not guess.

## Data sources

All data is from Opportunity Insights (https://opportunityinsights.org/data/).

1. `data/raw/table_1_national_percentile_outcomes.csv`: *Race and Economic Opportunity in the United States*, **Online Data Table 1** (national statistics by parent income percentile, gender, and race). Chetty, Hendren, Jones & Porter (2020), *QJE*. Children born 1978–1983.
   Downloaded from `https://opportunityinsights.org/wp-content/uploads/2018/04/table_1.csv`.
2. `data/raw/pctile_to_dollar_cw.csv`: Opportunity Insights **percentile-to-dollar crosswalk**, used to convert mean ranks into 2015 dollars.
   Downloaded from `https://opportunityinsights.org/wp-content/uploads/2018/10/pctile_to_dollar_cw.csv`.
3. `data/raw/county_outcomes_simple.csv`: **Opportunity Atlas** county outcomes for parents at the 25th percentile (provided by our team).
4. `data/raw/cty_allIndicators_allSubgroups.csv` (~140 MB, **not included in the zip**): Opportunity Atlas county file with every outcome × race × gender × parent percentile (column names like `jail_rB_gM_p75`; r = race B/H/W/P = pooled, g = gender M/F). It's our team's copy from the shared `171/` folder. We use it only for **75th percentile incarceration and county names**. Its 25th percentile values match file 3 exactly, except that negative estimates are set to 0. To re-run `clean_data.py` with 75th percentile data, put this file back in `data/raw/`. Without it, the script still runs, but the 75th button is disabled.

5. `data/raw/one_summer_plus/`: **One Summer Plus** replication data (`Replication_data_OneSummerPlus2012.dta`, `ReadMe.txt`, `OneSummerPlus_ReplicationCode.do`). Heller, S. B. (2014), *Summer jobs reduce violence among disadvantaged youth*, *Science* 346(6214), 1219–1223. ICPSR 100036, https://doi.org/10.3886/E100036V3, CC BY 4.0 (free ICPSR sign-in needed to download). 1,634 Chicago high-school applicants; a lottery offered 730 of them a summer job and 904 were not offered one.

6. `data/clean/bam_estimates.csv`: **Becoming a Man** trials. Heller, S. B., Shah, A. K., Guryan, J., Ludwig, J., Mullainathan, S., & Pollack, H. A. (2017), *Thinking, Fast and Slow? Some Field Experiments to Reduce Crime and Dropout in Chicago*, *Quarterly Journal of Economics* 132(1). Estimates from Table IV. The individual records are not public.
7. `data/clean/head_start_estimates.csv`: **Head Start** and the next generation. Barr, A., & Gibbs, C. R. (2022), *Breaking the Cycle? Intergenerational Effects of an Antipoverty Program in Early Childhood*, *Journal of Political Economy* 130(12), 3253. https://doi.org/10.1086/720764. Estimates from Tables 2 and 3. The county-level data is restricted.

### Data limitations (also noted on the page)

- Table 1 reports income in **percentile ranks**. We convert them to dollars with the official crosswalk, using linear interpolation between whole percentiles.
- National **incarceration** is published only for **Black and White** children, and only for **men and women separately**. There are no Hispanic, Asian, or AIAN values and no "all genders" value.
- National income **by gender** is published only for Black and White children.
- A few values are suppressed in Table 1. For example, incarceration for Black women is blank at the highest percentiles, so the lines end early.
- `county_outcomes_simple.csv` has **only the 25th percentile** and **no county names**. Both come from the all-indicators file (source 4).
- County explorer averages ("all counties", "selected counties") are **weighted by the number of children**. They are not official national figures, although they come close: for example, 4.1% for Black men at the 75th percentile vs. 4.06% in Table 1.
- "Share of children" is the group's share of children in the county's Atlas sample, which stands in for population share.
- **One Summer Plus** is one city (Chicago), one summer (2012) and 1,634 students, so it shows what one program did, not what every program will do. Arrests are measured for 16 months after the lottery. To protect privacy, the public file has school and neighborhood variables shifted by their group average (`DI_` columns), so group demographics (e.g. % Black) cannot be recovered from it. The arrest columns are unchanged, and the effects match the paper. The effect on property, drug and other arrests is not statistically different from zero. In month 1, the regression-adjusted value for the offered group is slightly below 0 (−0.02 per 100) because it's a regression estimate; charts should show it as 0.
- A few small counties have slightly negative estimated incarceration rates, which is statistical noise in the Atlas estimates. We keep the raw values.

## Libraries

- [D3.js v7.9.0](https://d3js.org/) (loaded from jsDelivr)
- [topojson-client v3.1.0](https://github.com/topojson/topojson-client) (loaded from jsDelivr), to draw the county map
- Google Fonts: Rubik (headings and text), Bebas Neue (large numbers)
- Python 3 standard library only (data prep); no pip packages
