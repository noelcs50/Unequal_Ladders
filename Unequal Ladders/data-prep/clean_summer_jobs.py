"""
clean_summer_jobs.py - "So what?" data: One Summer Plus (Chicago, 2012)
=======================================================================

Reads the public replication file for

    Heller, S. B. (2014). Summer jobs reduce violence among disadvantaged
    youth. Science, 346(6214), 1219-1223.
    Data: ICPSR 100036, https://doi.org/10.3886/E100036V3 (CC BY 4.0)

and writes two small CSVs for the website's closing section.

The study: 1,634 Chicago high-school students applied for a summer jobs
program. A lottery decided who was offered a job (730) and who was not
(904). Because the lottery was random, the two groups were alike before the
program, so differences in later arrests were caused by the job offer.

How we estimate the effect (same as the paper's replication code)
-----------------------------------------------------------------
The lottery was held separately inside 26 "blocks" (school x gender), and the
chance of winning differed between blocks. So we cannot simply compare the
raw group averages. Like the paper, we run a regression of arrests on
"offered a job", with a dummy for each block and the paper's 41 baseline
covariates, and robust (HC1) standard errors. This is Stata's
`areg y treat base_covs, a(block_number) robust`.

  control mean      = average arrests per 100 youth NOT offered a job (raw)
  effect            = regression estimate of the job offer (per 100 youth)
  offered mean      = control mean + effect (the paper's "regression-adjusted
                      treatment mean", Figure 1)

Outputs (data/clean/)
---------------------
1. summer_jobs_by_type.csv  - one row per arrest type (violent, property,
   drug, other), 16 months after the lottery.
2. summer_jobs_by_month.csv - cumulative violent-crime arrests for each of
   the 16 months after the lottery (the program ran in months 1-2).

Uses only the Python standard library.
"""

import csv
import math
import os

from read_dta import read_dta

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "data", "raw", "one_summer_plus",
                   "Replication_data_OneSummerPlus2012.dta")
CLEAN = os.path.join(HERE, "..", "data", "clean")

# The paper's baseline covariates (copied from OneSummerPlus_ReplicationCode.do)
BASE_COVS = """DI_frlunch DI_age_15to16 DI_age_16to17 DI_age_17to18
DI_age_18up DI_hisp DI_reg_grade0 DI_reg_grade9 DI_reg_grade10
DI_reg_grade11 DI_reg_grade12 DI_nogrades_fa1112 DI_reg_numAs_fa1112
DI_reg_numBs_fa1112 DI_reg_numCs_fa1112 DI_reg_numDs_fa1112
DI_reg_numFs_fa1112 DI_att_sumsch11 DI_missing_1112
DI_reg_totaloutsusp_disc1112 DI_reg_totalinsusp_disc1112
DI_reg_tot_min_inc_1112 DI_reg_tot_sev_inc_1112
DI_reg_perc_daysabs_1112 DI_unemp DI_med_inc DI_bel_pov DI_atleast_hs
DI_reg_vio_cr basevict_viol_0 basevict_viol_1 basevict_nonviol_0
basearr_viol_0 basearr_viol_1 basearr_prop_0 basearr_prop_1
basearr_drugs_0 basearr_drugs_1 basearr_oth_0 basearr_oth_1""".split()

ARREST_TYPES = [
    ("violent", "Violent crime", "numarrest_post_viol"),
    ("property", "Property crime", "numarrest_post_prop"),
    ("drug", "Drug crime", "numarrest_post_drugs"),
    ("other", "Other crime", "numarrest_post_oth"),
]


# ---------------------------------------------------------------------------
# Small linear-algebra helpers (the matrices are at most ~70 x 70)
# ---------------------------------------------------------------------------
def invert(m):
    """Gauss-Jordan inverse with partial pivoting."""
    n = len(m)
    a = [row[:] + [1.0 if i == j else 0.0 for j in range(n)] for i, row in enumerate(m)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(a[r][col]))
        if abs(a[piv][col]) < 1e-10:
            raise ValueError("Design matrix is singular (collinear columns)")
        a[col], a[piv] = a[piv], a[col]
        p = a[col][col]
        a[col] = [v / p for v in a[col]]
        for r in range(n):
            if r != col and a[r][col] != 0.0:
                f = a[r][col]
                a[r] = [rv - f * cv for rv, cv in zip(a[r], a[col])]
    return [row[n:] for row in a]


def ols_robust(X, y):
    """OLS coefficients and HC1 robust standard errors."""
    n, p = len(X), len(X[0])
    xtx = [[0.0] * p for _ in range(p)]
    xty = [0.0] * p
    for xi, yi in zip(X, y):
        for j in range(p):
            if xi[j] == 0.0:
                continue
            xty[j] += xi[j] * yi
            row = xtx[j]
            for k in range(p):
                row[k] += xi[j] * xi[k]
    inv = invert(xtx)
    beta = [sum(inv[j][k] * xty[k] for k in range(p)) for j in range(p)]

    # "Meat" of the sandwich: sum of e_i^2 x_i x_i'
    meat = [[0.0] * p for _ in range(p)]
    for xi, yi in zip(X, y):
        e2 = (yi - sum(b * v for b, v in zip(beta, xi))) ** 2
        for j in range(p):
            if xi[j] == 0.0:
                continue
            row = meat[j]
            for k in range(p):
                row[k] += e2 * xi[j] * xi[k]
    tmp = [[sum(inv[j][m] * meat[m][k] for m in range(p)) for k in range(p)] for j in range(p)]
    scale = n / (n - p)  # HC1 small-sample correction
    se = [math.sqrt(scale * sum(tmp[j][m] * inv[m][j] for m in range(p))) for j in range(p)]
    return beta, se


# ---------------------------------------------------------------------------
# Load data and build the regression design (treat + covariates + blocks)
# ---------------------------------------------------------------------------
_, rows = read_dta(RAW)
blocks = sorted({int(r["block_number"]) for r in rows})

usable = [r for r in rows if all(r[c] is not None for c in BASE_COVS)]
if len(usable) != len(rows):
    print(f"NOTE: dropped {len(rows) - len(usable)} rows with missing covariates")

X = []
for r in usable:
    x = [float(r["treat"])] + [float(r[c]) for c in BASE_COVS]
    x += [1.0 if int(r["block_number"]) == b else 0.0 for b in blocks]  # no intercept
    X.append(x)


def estimate(outcome):
    """Return (control mean, effect, CI low, CI high) per 100 youth."""
    y = [float(r[outcome]) for r in usable]
    beta, se = ols_robust(X, y)
    control = [float(r[outcome]) for r in usable if r["treat"] == 0]
    cm = sum(control) / len(control)
    eff, s = beta[0], se[0]
    return 100 * cm, 100 * eff, 100 * (eff - 1.96 * s), 100 * (eff + 1.96 * s)


def f2(v):
    return f"{v:.2f}"


n_offered = sum(1 for r in usable if r["treat"] == 1)
n_control = len(usable) - n_offered

# ---------------------------------------------------------------------------
# Output 1: arrests by type, 16 months after the lottery
# ---------------------------------------------------------------------------
type_rows = []
for key, label, col in ARREST_TYPES:
    cm, eff, lo, hi = estimate(col)
    type_rows.append({
        "type": key, "label": label,
        "control_per100": f2(cm), "offered_per100": f2(cm + eff),
        "effect_per100": f2(eff), "ci_low": f2(lo), "ci_high": f2(hi),
        "pct_change": f"{100 * eff / cm:.1f}",
        "significant": int(lo > 0 or hi < 0),
        "n_offered": n_offered, "n_control": n_control,
    })

with open(os.path.join(CLEAN, "summer_jobs_by_type.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(type_rows[0].keys()))
    w.writeheader()
    w.writerows(type_rows)

# ---------------------------------------------------------------------------
# Output 2: cumulative violent-crime arrests, month by month
# ---------------------------------------------------------------------------
month_rows = []
for m in range(1, 17):
    cm, eff, lo, hi = estimate(f"numarrest_viol_m{m}")
    month_rows.append({
        "month": m, "control_per100": f2(cm), "offered_per100": f2(cm + eff),
        "effect_per100": f2(eff), "ci_low": f2(lo), "ci_high": f2(hi),
    })

with open(os.path.join(CLEAN, "summer_jobs_by_month.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(month_rows[0].keys()))
    w.writeheader()
    w.writerows(month_rows)

# ---------------------------------------------------------------------------
# Sanity check against the paper (3.95 fewer violent arrests per 100, -43%)
# ---------------------------------------------------------------------------
print(f"summer_jobs_by_type.csv: {len(type_rows)} rows; "
      f"summer_jobs_by_month.csv: {len(month_rows)} rows "
      f"({n_offered} offered a job, {n_control} not)")
for r in type_rows:
    print(f"  {r['label']:15s} control {r['control_per100']:>6} per 100, effect "
          f"{r['effect_per100']:>6} [{r['ci_low']}, {r['ci_high']}] = {r['pct_change']}%")
