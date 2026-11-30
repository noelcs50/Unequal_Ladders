# Data dictionary: Unequal Ladders

Every file the site loads is in `data/clean/` (made by `data-prep/clean_data.py` from `data/raw/`, except the two
typed-in study files). Sources and full citations are in `README.md` → *Data sources*.

Common terms

- **Parent percentile** (`par_pctile`, `_p25`, `_p75`): the parents' household income rank in the national
  distribution, 1 = poorest, 100 = richest. `p25` = 25th percentile, `p75` = 75th.
- **Race codes:** `black`, `white`, `hisp` (Hispanic), `asian`, `aian` (American Indian / Alaska Native),
  `pooled` (all races together).
- **Gender codes:** `male` (boys), `female` (girls), `pooled` (both).
- **Children** are the 1978–1983 birth cohorts, followed into adulthood (incomes measured around 2014–15, age ~31–37).
- **Dollars** are 2015 US dollars. **Incarceration** = share in jail or prison on April 1, 2010 (Census), in percent.
- An empty cell means the value is not published or is suppressed (too few children).

---

## `data/clean/national_by_percentile.csv` (900 rows)

One row per parent percentile × race × gender. Source: Opportunity Insights Online Data Table 1 + percentile-to-dollar crosswalk.

| Column | Type | Meaning |
|---|---|---|
| `par_pctile` | integer 1–100 | Parents' income percentile |
| `race` | text | `black`, `white`, `hisp`, `asian`, `aian` |
| `gender` | text | `pooled` for every race; `male` / `female` for Black and White only |
| `hh_income_rank` | number 0–100 | Child's mean adult **household** income rank |
| `hh_income` | dollars | `hh_income_rank` converted to dollars (crosswalk, linear interpolation) |
| `indiv_income_rank` | number 0–100 | Child's mean adult **individual** (own) earnings rank |
| `indiv_income` | dollars | `indiv_income_rank` converted to dollars |
| `incarceration_pct` | percent | Share incarcerated in 2010. Published only for Black and White, male / female |

## `data/clean/county_p25.csv` (3,219 rows)

One row per county, children whose parents were at the 25th percentile. Source: Opportunity Atlas (`county_outcomes_simple.csv`).

| Column | Type | Meaning |
|---|---|---|
| `fips` | text, 5 digits | County FIPS code (state + county, zero-padded) |
| `state` | integer | State FIPS code |
| `cz`, `czname` | integer, text | Commuting zone ID and name |
| `kfr_{race}_rank` | number 0–100 | Mean adult household income rank, race = `pooled`, `black`, `white`, `hisp` |
| `kfr_{race}_dollars` | dollars | Same, converted to dollars |
| `jail_{race}_male_pct` | percent | Incarceration rate for boys (men in 2010) |
| `count_{race}` | integer | Number of children in the Atlas sample |
| `bw_income_gap` | dollars | `kfr_white_dollars − kfr_black_dollars` (used for the county map; empty if either is missing) |

## `data/clean/county_explorer.csv` (3,219 rows)

One row per county, for the county explorer, county lookup and boys-vs-girls chart. Sources: `county_outcomes_simple.csv`
(25th percentile) and the full Opportunity Atlas county file (75th percentile and names; not included, ~140 MB).
Columns repeat for each race `{race}` = `black`, `hisp`, `white`, `pooled` and gender `{gender}` = `male`, `female`.

| Column | Type | Meaning |
|---|---|---|
| `fips` | text, 5 digits | County FIPS code |
| `name` | text | County name and state, e.g. "Autauga County, AL" |
| `share_{race}` | fraction 0–1 | Group's share of the county's children in the Atlas sample (stand-in for population share) |
| `n_{race}_{gender}` | integer | Number of children of that race and gender |
| `jail_{race}_{gender}_p25` | percent | Incarceration rate, parents at the 25th percentile (small negative estimates set to 0) |
| `jail_{race}_{gender}_p75` | percent | Incarceration rate, parents at the 75th percentile |

## `data/clean/summer_jobs_by_type.csv` (4 rows)

One Summer Plus trial (Chicago, 2012), 16 months after the lottery. Computed by `data-prep/clean_summer_jobs.py` from the ICPSR replication file.

| Column | Type | Meaning |
|---|---|---|
| `type` | text | `violent`, `property`, `drug`, `other` |
| `label` | text | Display name |
| `control_per100` | number | Arrests per 100 youth **not** offered a job |
| `offered_per100` | number | Control mean + effect (arrests per 100 youth offered a job) |
| `effect_per100` | number | Effect of the job offer (regression with block dummies + covariates), per 100 youth |
| `ci_low`, `ci_high` | number | 95% confidence interval of the effect (robust SE) |
| `pct_change` | percent | `effect_per100 / control_per100 × 100` |
| `significant` | 0 / 1 | 1 if the 95% interval excludes 0 |
| `n_offered`, `n_control` | integer | Youth offered (730) / not offered (904) a job |

## `data/clean/summer_jobs_by_month.csv` (16 rows)

Same trial, violent-crime arrests, running total by month.

| Column | Type | Meaning |
|---|---|---|
| `month` | integer 1–16 | Months after the lottery (the program ended at month 3) |
| `control_per100` | number | Cumulative violent arrests per 100 youth not offered a job |
| `offered_per100` | number | Same, for youth offered a job |
| `effect_per100` | number | Difference (offered − not offered) |
| `ci_low`, `ci_high` | number | 95% confidence interval of the difference |

## `data/clean/bam_estimates.csv` (13 rows)

Becoming a Man trials (Heller et al. 2017, QJE, Table IV). Typed in from the paper; the records are not public.
Intent-to-treat effects of being offered BAM.

| Column | Type | Meaning |
|---|---|---|
| `id` | text | Row ID. Prefix `v_` = violent arrests by study/year, `t_` = arrest type (Study 1), `a_` = program year vs. year after (Study 1) |
| `label`, `note` | text | Display label and sub-label |
| `estimate_per100` | number | Change in arrests per 100 boys offered BAM |
| `se_per100` | number | Standard error (the chart's 95% range = estimate ± 1.96 × SE) |
| `control_per100` | number | Arrests per 100 boys not offered BAM (control mean) |
| `iv_per100` | number | Effect of participating (instrumental-variables estimate), pooled row only |
| `ccm_per100` | number | Control-complier mean, pooled row only |

## `data/clean/head_start_estimates.csv` (6 rows)

Head Start and the next generation (Barr & Gibbs 2022, JPE, Tables 2 and 3). Typed in from the paper; the county data is restricted.

| Column | Type | Meaning |
|---|---|---|
| `id` | text | `all`, `male`, `female`, `black`, `nonblack`, `placebo` |
| `label`, `note` | text | Display label and which grandmothers the group covers |
| `estimate_pts` | percentage points | Change in the share of children ever arrested, convicted or on probation when their mother grew up with more Head Start funding |
| `se_pts` | percentage points | Standard error (95% range = estimate ± 1.96 × SE) |
| `mean_pts` | percent | Group's average share with any arrest, conviction or probation |

## `data/geo/counties-albers-10m.json`

US county boundaries (TopoJSON, Albers projection, from the `us-atlas` package). Each county's `id` is its 5-digit FIPS code,
which joins to `fips` above.

## Raw files (`data/raw/`, unmodified)

| File | What it is |
|---|---|
| `table_1_national_percentile_outcomes.csv` | Opportunity Insights Online Data Table 1. Columns follow `{outcome}_{race}_{gender}`, e.g. `kfr_black_male` (household income rank), `kir_` (individual income rank), `kid_jail_` (incarceration share), `count_`, `density_` |
| `pctile_to_dollar_cw.csv` | Percentile → dollars crosswalk: `percentile`, `kid_hh_income`, `kid_indiv_income`, `parent_hh_income`, and age-26 variants |
| `county_outcomes_simple.csv` | Opportunity Atlas county outcomes at the 25th percentile: `kfr_{race}_{gender}_p25` (income rank, fraction 0–1), `jail_{race}_{gender}_p25` (incarceration, fraction), `_se` standard errors, `{race}_{gender}_count` |
| `one_summer_plus/` | One Summer Plus replication data (Stata 13 `.dta`), the authors' `.do` file and `ReadMe.txt` (variable descriptions) |
