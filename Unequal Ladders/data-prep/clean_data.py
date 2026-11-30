"""
clean_data.py - Prototype V1 data cleaning
==========================================

Reads the original Opportunity Insights files in data/raw/ and writes the
smaller, tidy files the website loads from data/clean/.

Run from the project root:
    python3 data-prep/clean_data.py

Uses only the Python standard library (no pandas needed).

Inputs (data/raw/)
------------------
1. table_1_national_percentile_outcomes.csv
   Opportunity Insights "Race and Economic Opportunity" Online Data Table 1:
   national outcomes for each parent income percentile (1-100) by race and
   gender. Income outcomes are given as PERCENTILE RANKS (0-100), not dollars.
2. pctile_to_dollar_cw.csv
   Opportunity Insights crosswalk that converts a percentile rank into a
   dollar amount (2015 dollars). Used to turn ranks into $ for the charts.
3. county_outcomes_simple.csv
   Opportunity Atlas county outcomes for children whose parents were at the
   25th income percentile (p25 only). Ranks/rates are stored as fractions (0-1).

Outputs (data/clean/)
---------------------
1. national_by_percentile.csv  - long format, one row per
   (parent percentile, race, gender). Used by the income ladder, the
   men/women comparison, and the gap chart.
2. county_p25.csv              - one row per county, with ranks converted
   to dollars and rates converted to percents. Loaded now; will drive the
   county map and scatterplot in later prototypes.
"""

import csv
import os

# ---------------------------------------------------------------------------
# Paths (relative to this script, so it works from any working directory)
# ---------------------------------------------------------------------------
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "data", "raw")
CLEAN = os.path.join(HERE, "..", "data", "clean")
os.makedirs(CLEAN, exist_ok=True)


def to_float(value):
    """Convert a CSV string to float; blank / missing becomes None."""
    if value is None or value.strip() == "":
        return None
    return float(value)


def fmt(value, digits=4):
    """Format a number for CSV output; None becomes an empty cell."""
    if value is None:
        return ""
    return int(round(value)) if digits == 0 else round(value, digits)


# ---------------------------------------------------------------------------
# STEP 1: Load the percentile -> dollar crosswalk
# ---------------------------------------------------------------------------
# The crosswalk has one row per integer percentile 0-100. We keep two columns:
#   kid_hh_income    - household income of the child in adulthood
#   kid_indiv_income - individual income of the child in adulthood
crosswalk = {}
with open(os.path.join(RAW, "pctile_to_dollar_cw.csv"), newline="") as f:
    for row in csv.DictReader(f):
        p = int(row["percentile"])
        crosswalk[p] = {
            "hh": to_float(row["kid_hh_income"]) or 0.0,
            "indiv": to_float(row["kid_indiv_income"]) or 0.0,
        }


def rank_to_dollars(rank, kind="hh"):
    """Convert a percentile rank (0-100, can be fractional) to dollars.

    Mean ranks are fractional (e.g. 44.47), so we linearly interpolate between
    the two neighbouring integer percentiles in the crosswalk. This is the
    same approach the Opportunity Atlas uses to show dollar values.
    """
    if rank is None:
        return None
    rank = max(0.0, min(100.0, rank))      # keep inside the crosswalk range
    lo = int(rank)
    hi = min(lo + 1, 100)
    frac = rank - lo
    a = crosswalk[lo][kind]
    b = crosswalk[hi][kind]
    return a + (b - a) * frac


# ---------------------------------------------------------------------------
# STEP 2: Reshape the national table from wide to long
# ---------------------------------------------------------------------------
# Table 1 has one row per parent percentile and one column per
# (outcome, race, gender), e.g. kfr_black_male. We turn it into one row per
# (percentile, race, gender) so the JavaScript can filter easily.
#
# Not every combination exists in Table 1:
#   - household income (kfr): all 5 races pooled; Black & White also by gender
#   - individual income (kir): Black & White only
#   - incarceration (kid_jail): Black & White, men and women only (no pooled,
#     and no Hispanic/Asian/AIAN). Missing combinations are left blank.
RACES = ["black", "white", "hisp", "asian", "aian"]
GENDERS = ["pooled", "male", "female"]

national_rows = []
with open(os.path.join(RAW, "table_1_national_percentile_outcomes.csv"), newline="") as f:
    for row in csv.DictReader(f):
        pctile = int(row["par_pctile"])
        for race in RACES:
            for gender in GENDERS:
                hh_rank = to_float(row.get(f"kfr_{race}_{gender}"))
                indiv_rank = to_float(row.get(f"kir_{race}_{gender}"))
                jail = to_float(row.get(f"kid_jail_{race}_{gender}"))

                # Skip combinations with no data at all
                if hh_rank is None and indiv_rank is None and jail is None:
                    continue

                national_rows.append({
                    "par_pctile": pctile,
                    "race": race,
                    "gender": gender,
                    "hh_income_rank": fmt(hh_rank, 2),
                    "hh_income": fmt(rank_to_dollars(hh_rank, "hh"), 0),
                    "indiv_income_rank": fmt(indiv_rank, 2),
                    "indiv_income": fmt(rank_to_dollars(indiv_rank, "indiv"), 0),
                    # Table 1 already stores incarceration as a percent (11.04 = 11.04%)
                    "incarceration_pct": fmt(jail, 3),
                })

with open(os.path.join(CLEAN, "national_by_percentile.csv"), "w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=list(national_rows[0].keys()))
    writer.writeheader()
    writer.writerows(national_rows)
print(f"national_by_percentile.csv: {len(national_rows)} rows")


# ---------------------------------------------------------------------------
# STEP 3: Clean the county file (25th percentile)
# ---------------------------------------------------------------------------
# - Build a 5-digit FIPS code (state 2 digits + county 3 digits) to join with
#   map shapes (TopoJSON) later.
# - kfr is a rank stored as a fraction (0.36 = 36th percentile): multiply by
#   100 and convert to dollars with the same crosswalk as the national data.
# - jail is a fraction (0.11 = 11%): multiply by 100 for percent.
#   NOTE: a few small-sample counties have slightly NEGATIVE estimated jail
#   rates (statistical noise from the Atlas' estimation). We keep the raw
#   estimate so nothing is hidden; the charts should treat them as ~0.
# - Keep the population counts so later charts can filter out tiny samples.
# - The file has NO county names (only FIPS codes and commuting-zone name).
county_rows = []
with open(os.path.join(RAW, "county_outcomes_simple.csv"), newline="") as f:
    for row in csv.DictReader(f):
        out = {
            "fips": f"{int(row['state']):02d}{int(row['county']):03d}",
            "state": int(row["state"]),
            "cz": row["cz"],
            "czname": row["czname"],
        }
        # Household income rank -> dollars, for each race (pooled gender)
        for race in ["pooled", "black", "white", "hisp"]:
            frac = to_float(row[f"kfr_{race}_pooled_p25"])
            rank = None if frac is None else frac * 100
            out[f"kfr_{race}_rank"] = fmt(rank, 2)
            out[f"kfr_{race}_dollars"] = fmt(rank_to_dollars(rank, "hh"), 0)
        # Incarceration rate for men, as a percent
        for race in ["pooled", "black", "white", "hisp"]:
            frac = to_float(row[f"jail_{race}_male_p25"])
            out[f"jail_{race}_male_pct"] = fmt(None if frac is None else frac * 100, 3)
        # Sample sizes (number of children in the estimate)
        for race in ["pooled", "black", "white", "hisp"]:
            out[f"count_{race}"] = fmt(to_float(row[f"{race}_pooled_count"]), 0)

        # Derived: White minus Black household income gap ($), when both exist
        w, b = out["kfr_white_dollars"], out["kfr_black_dollars"]
        out["bw_income_gap"] = "" if "" in (w, b) else w - b
        county_rows.append(out)

with open(os.path.join(CLEAN, "county_p25.csv"), "w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=list(county_rows[0].keys()))
    writer.writeheader()
    writer.writerows(county_rows)
print(f"county_p25.csv: {len(county_rows)} rows "
      f"({sum(1 for r in county_rows if r['bw_income_gap'] != '')} with a Black-White gap)")


# ---------------------------------------------------------------------------
# STEP 4: County explorer file (incarceration by race, gender, 25th AND 75th)
# ---------------------------------------------------------------------------
# Rebuilds the data that was embedded in our earlier prototypes
# (Gender Gap Visual 1 & 2), plus the 75th percentile for the new selector.
#
# - 25th percentile rates and all counts come from county_outcomes_simple.csv.
# - 75th percentile rates and county names come from the Opportunity Atlas
#   all-indicators file (cty_allIndicators_allSubgroups.csv). We checked that
#   its 25th percentile values match county_outcomes_simple.csv exactly
#   (other than negative estimates, which that file sets to 0).
#   Its column names look like jail_rB_gM_p75:
#       r = race  (B = Black, H = Hispanic, W = White, P = pooled/all races)
#       g = gender (M = male, F = female)
#       p = parent income percentile
# - "share" = the group's share of all children in the county's Atlas sample
#   (e.g. black_pooled_count / pooled_pooled_count). It stands in for the
#   group's share of the population, as in the prototypes.
# - Negative incarceration estimates (noise in small groups) are set to 0 so
#   25th and 75th are treated the same way.
# The big file is ~140 MB, so it is NOT in the submission zip. If it is
# missing, this step writes the 25th percentile only and the 75th button on
# the page is disabled automatically.
EXPLORER_RACES = {"black": "B", "hisp": "H", "white": "W", "pooled": "P"}
EXPLORER_GENDERS = {"male": "M", "female": "F"}

# 4a. Read names + 75th percentile rates from the big file (if present)
atlas_path = os.path.join(RAW, "cty_allIndicators_allSubgroups.csv")
atlas = {}
if os.path.exists(atlas_path):
    with open(atlas_path, newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        idx = {name: i for i, name in enumerate(header)}
        wanted = [f"jail_r{r}_g{g}_p75" for r in EXPLORER_RACES.values() for g in EXPLORER_GENDERS.values()]
        for row in reader:
            fips = row[idx["cty"]].replace("cty", "").zfill(5)
            atlas[fips] = {"name": row[idx["name"]], **{c: to_float(row[idx[c]]) for c in wanted}}
else:
    print("NOTE: cty_allIndicators_allSubgroups.csv not found; county explorer will have 25th percentile only.")


def rate_pct(frac):
    """Fraction -> percent, with negative noise set to 0."""
    return None if frac is None else max(0.0, frac) * 100


# 4b. Build one row per county
explorer_rows = []
with open(os.path.join(RAW, "county_outcomes_simple.csv"), newline="") as f:
    for row in csv.DictReader(f):
        fips = f"{int(row['state']):02d}{int(row['county']):03d}"
        big = atlas.get(fips, {})
        out = {"fips": fips, "name": big.get("name") or f"{row['czname']} area (FIPS {fips})"}
        total = to_float(row["pooled_pooled_count"])
        for race, r in EXPLORER_RACES.items():
            count = to_float(row[f"{race}_pooled_count"])
            out[f"share_{race}"] = fmt(None if (count is None or not total) else min(1.0, count / total), 4)
            for gender, g in EXPLORER_GENDERS.items():
                out[f"n_{race}_{gender}"] = fmt(to_float(row[f"{race}_{gender}_count"]), 0)
                out[f"jail_{race}_{gender}_p25"] = fmt(rate_pct(to_float(row[f"jail_{race}_{gender}_p25"])), 3)
                out[f"jail_{race}_{gender}_p75"] = fmt(rate_pct(big.get(f"jail_r{r}_g{g}_p75")), 3)
        explorer_rows.append(out)

with open(os.path.join(CLEAN, "county_explorer.csv"), "w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=list(explorer_rows[0].keys()))
    writer.writeheader()
    writer.writerows(explorer_rows)
print(f"county_explorer.csv: {len(explorer_rows)} rows "
      f"({sum(1 for r in explorer_rows if r['jail_black_male_p75'] != '')} with Black men at the 75th)")


# ---------------------------------------------------------------------------
# STEP 5: Print the headline numbers so we can sanity-check the story text
# ---------------------------------------------------------------------------
def lookup(p, race, gender, col):
    for r in national_rows:
        if r["par_pctile"] == p and r["race"] == race and r["gender"] == gender:
            return r[col]


print("\nSanity checks (national, 2015 dollars):")
print("  Black child, parents at 75th pct, household income:", lookup(75, "black", "pooled", "hh_income"))
print("  White child, parents at 25th pct, household income:", lookup(25, "white", "pooled", "hh_income"))
print("  Black men, parents at 25th pct, incarcerated %:   ", lookup(25, "black", "male", "incarceration_pct"))
for p in (1, 100):
    gap = lookup(p, "white", "pooled", "hh_income") - lookup(p, "black", "pooled", "hh_income")
    print(f"  White-Black household income gap at {p}th pct:    {gap}")


# ---------------------------------------------------------------------------
# STEP 6: "So what?" data - One Summer Plus summer jobs trial (Chicago, 2012)
# See clean_summer_jobs.py for details. Skipped if the ICPSR file is missing.
# ---------------------------------------------------------------------------
import runpy

SUMMER_JOBS_DTA = os.path.join(RAW, "one_summer_plus", "Replication_data_OneSummerPlus2012.dta")
if os.path.exists(SUMMER_JOBS_DTA):
    print()
    runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "clean_summer_jobs.py"))
else:
    print("NOTE: One Summer Plus file not found; skipping summer_jobs_*.csv.")
