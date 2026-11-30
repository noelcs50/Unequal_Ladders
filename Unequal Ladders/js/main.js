/* ==========================================================================
   main.js - loads the data, fills in story numbers, creates the charts
   --------------------------------------------------------------------------
   Load order (see index.html): d3 -> intro -> chart classes -> takeaway,
   votes, storyFlow -> main.js
   Shared settings (race colors, number formats, tooltip helpers, gender
   icons) live at the top of this file so every chart uses the same ones.
   ========================================================================== */

// ---------------------------------------------------------------------------
// Shared settings
// ---------------------------------------------------------------------------

// One entry per race, in a FIXED order. Colors point at CSS variables in
// css/style.css, so a race is the same color in every chart.
const RACE_ORDER = ["black", "white", "hisp", "asian", "aian"];
// Default comparison everywhere: Black and White only (the two groups published
// for every outcome). The one all-five-races chart is an optional extra in Insight 4.
const BW = ["black", "white"];
const RACE_INFO = {
    black: { label: "Black",    color: "var(--race-black)" },
    white: { label: "White",    color: "var(--race-white)" },
    hisp:  { label: "Hispanic", color: "var(--race-hisp)" },
    asian: { label: "Asian",    color: "var(--race-asian)" },
    aian:  { label: "AIAN",     color: "var(--race-aian)", long: "American Indian / Alaska Native" }
};

// The data follows CHILDREN into adulthood, so groups are "boys" and "girls"
// (critique: say boys and girls, not men and women).
const GENDER_NOUN   = { pooled: "child", male: "boy", female: "girl" };
const GENDER_PLURAL = { pooled: "children", male: "boys", female: "girls" };
const GENDER_LABEL  = { pooled: "All children", male: "Boys", female: "Girls" };

// Each outcome column: how to label it and format its values.
// Every axis says "Adult outcome" so readers never confuse it with the parents' income on x.
const MEASURES = {
    hh_income:         { label: "Adult household income", axis: "Adult outcome: household income (2015 $)", phrase: "household income as an adult" },
    indiv_income:      { label: "Adult own earnings", axis: "Adult outcome: own earnings (2015 $)", phrase: "own earnings as an adult" },
    incarceration_pct: { label: "Adult incarceration rate", axis: "Adult outcome: % incarcerated in 2010", phrase: "adult incarceration rate" }
};
const PARENT_AXIS = "Parents' income percentile when the child was growing up (1 = poorest, 100 = richest)";

// Number formatters
const fmtDollars  = d3.format("$,.0f");                            // $35,885
const fmtDollarsK = d => "$" + d3.format(".1f")(d / 1000) + "k";   // $35.9k
const fmtPct      = d => d3.format(".1f")(d) + "%";                // 11.0%
const fmtPP       = d => d3.format(".1f")(d) + " pp";              // 8.2 pp

function fmtMeasure(measure, value) {
    return measure === "incarceration_pct" ? fmtPct(value) : fmtDollarsK(value);
}

// 1 -> "1st", 22 -> "22nd", 75 -> "75th"
function ordinal(n) {
    const s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// ---------------------------------------------------------------------------
// Gender icons (restroom-style pictograms), drawn on a 24 × 24 grid
// ---------------------------------------------------------------------------
const GENDER_ICON_PATH = {
    male:   "M12 1.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 1 1 0-5Z" +
            "M8.5 7.5h7a1.5 1.5 0 0 1 1.5 1.5v6h-2v7h-2.5v-7h-1v7H9v-7H7V9a1.5 1.5 0 0 1 1.5-1.5Z",
    female: "M12 1.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 1 1 0-5Z" +
            "M9.8 7.5h4.4a1.5 1.5 0 0 1 1.4 1l2.9 8.5h-4v5h-2v-5h-1v5h-2v-5h-4l2.9-8.5a1.5 1.5 0 0 1 1.4-1Z"
};

// Inline HTML icon (inherits the text color unless a color is given)
function genderIconHTML(gender, color) {
    if (!GENDER_ICON_PATH[gender]) return "";
    const style = color ? ` style="color:${color}"` : "";
    return `<svg class="g-icon" viewBox="0 0 24 24" aria-hidden="true"${style}><path d="${GENDER_ICON_PATH[gender]}"/></svg>`;
}

// SVG icon for charts: appends a <g> centered on (x, y), `size` px tall
function appendGenderIcon(parent, gender, size) {
    const g = parent.append("g").attr("class", "g-mark");
    g.append("path")
        .attr("d", GENDER_ICON_PATH[gender])
        .attr("transform", `translate(${-size / 2},${-size / 2}) scale(${size / 24})`);
    return g;
}

// Fill every <span data-icon="male|female"> in the page with its icon
d3.selectAll("[data-icon]").each(function () {
    this.outerHTML = genderIconHTML(this.dataset.icon);
});

// ---------------------------------------------------------------------------
// Shared tooltip (a single <div id="tooltip"> used by all charts)
// ---------------------------------------------------------------------------
const tooltip = d3.select("#tooltip");

function showTooltip(event, html) {
    tooltip.html(html).style("opacity", 1);
    const box = tooltip.node().getBoundingClientRect();
    let left = event.clientX + 14;
    if (left + box.width > window.innerWidth - 8) left = event.clientX - box.width - 14;
    let top = event.clientY - box.height - 10;
    if (top < 8) top = event.clientY + 16;
    tooltip.style("left", left + "px").style("top", top + "px");
}

function hideTooltip() {
    tooltip.style("opacity", 0);
}

function tooltipRow(color, label, value) {
    const swatch = color ? `<span class="swatch" style="background:${color}"></span>` : "";
    return `<div class="tt-row"><span class="tt-key">${swatch}${label}</span><span>${value}</span></div>`;
}

// ---------------------------------------------------------------------------
// Button-group helper: makes one button "active" and calls onChange(value)
// ---------------------------------------------------------------------------
function setupButtonGroup(selector, onChange) {
    const group = d3.select(selector);
    group.selectAll("button").attr("aria-pressed", function () { return this.classList.contains("active"); });
    group.selectAll("button").on("click", function () {
        if (this.disabled) return;
        setActiveButton(selector, this.dataset.value);
        onChange(this.dataset.value);
    });
}

function setActiveButton(selector, value) {
    d3.select(selector).selectAll("button")
        .classed("active", function () { return this.dataset.value === value; })
        .attr("aria-pressed", function () { return this.dataset.value === value; });
}

function setStat(name, html) {
    d3.selectAll(`[data-stat="${name}"]`).html(html);
}

// ---------------------------------------------------------------------------
// Parents' income slider: long, big, notches at 1/25/50/75/100 that jump
// there when clicked; clicking anywhere on the track also jumps there.
// ---------------------------------------------------------------------------
function buildPercentileSlider(containerId, initial, onChange) {
    const box = d3.select("#" + containerId).html("");
    const head = box.append("div").attr("class", "pct-head");
    head.append("span").attr("class", "control-label").text("Parents' income percentile");
    const value = head.append("span").attr("class", "pct-value");
    const input = box.append("input")
        .attr("type", "range").attr("min", 1).attr("max", 100).attr("step", 1)
        .attr("aria-label", "Parents' income percentile");
    const notches = box.append("div").attr("class", "pct-notches");
    notches.selectAll("button")
        .data([1, 25, 50, 75, 100])
        .join("button")
        .attr("type", "button")
        .attr("aria-label", p => `Jump to the ${ordinal(p)} percentile`)
        .style("left", p => ((p - 1) / 99 * 100) + "%")
        .html(p => `${ordinal(p)}<small>${p === 1 ? "poorest" : p === 100 ? "richest" : "&nbsp;"}</small>`)
        .on("click", (event, p) => set(p));

    function set(p, silent) {
        input.property("value", p);
        value.text(ordinal(p));
        notches.selectAll("button").classed("on", m => m === p);
        if (!silent) onChange(p);
    }
    input.on("input", function () { set(+this.value); });
    set(initial, true);
    return { set };
}

// ---------------------------------------------------------------------------
// Load data (all CSVs at once) and start the page
// ---------------------------------------------------------------------------
let incomeLadder, rankChart, rankChartRace, gapChart, countyScatter, countyGenderGap, countyMap, jobsChart, headStartChart, bamChart;
let rankSlider;
const takeaways = {};

// Parse a county CSV row: keep text columns as text, everything else a number (blank -> null).
// We don't use d3.autoType because it would turn the FIPS code "01001" into the number 1001.
function parseCountyRow(row) {
    const out = {};
    for (const key in row) {
        if (key === "fips" || key === "name" || key === "czname") out[key] = row[key];
        else out[key] = row[key] === "" ? null : +row[key];
    }
    return out;
}

Promise.all([
    d3.csv("data/clean/national_by_percentile.csv", d3.autoType),
    d3.csv("data/clean/county_p25.csv", parseCountyRow),
    d3.csv("data/clean/county_explorer.csv", parseCountyRow),
    d3.csv("data/clean/summer_jobs_by_month.csv", d3.autoType),
    d3.csv("data/clean/summer_jobs_by_type.csv", d3.autoType),
    d3.csv("data/clean/head_start_estimates.csv", d3.autoType),
    d3.csv("data/clean/bam_estimates.csv", d3.autoType)
]).then(([national, counties, explorer, jobsByMonth, jobsByType, headStart, bam]) => {
    fillStoryNumbers(national, counties);
    DATA = { national, counties, explorer, jobsByMonth, jobsByType, headStart, bam };

    // Light / dark switch: the map's color scale lives in JavaScript, so redraw it
    // (everything else uses CSS colors and switches by itself)
    document.addEventListener("themechange", () => {
        if (countyMap && countyMap.counties) countyMap.wrangleData();
        if (takeaways.map) takeaways.map.render(false);
    });
    phaseDataReady();   // js/phases.js: build the charts of the phase on screen

    // Redraw charts at the new width when the window is resized
    let resizeTimer;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            [incomeLadder, rankChart, rankChartRace, gapChart, countyGenderGap, countyScatter, countyMap, jobsChart, headStartChart, bamChart]
                .filter(chart => chart && document.getElementById(chart.parentElement).offsetParent !== null)
                .forEach(chart => chart.resize());
        }, 150);
    });
}).catch(error => {
    console.error(error);
    d3.select("main").insert("p", ":first-child")
        .style("color", "var(--incarc)")
        .text("Could not load the data. Open this folder with Live Server (not by double-clicking index.html).");
});

let DATA = null;

// ---------------------------------------------------------------------------
// Build a phase's charts. Called by js/phases.js the first time the phase is
// shown (a hidden section has no width to draw into). Returns false while the
// data is still loading, so phases.js tries again once it has arrived.
// ---------------------------------------------------------------------------
function buildPhase(n) {
    if (!DATA) return false;
    if (n === 2) buildDataPhase();
    if (n === 3) buildImpactPhase();
    return true;
}

// Phase 2: the dataset and its findings
function buildDataPhase() {
    const { national, counties, explorer } = DATA;


    // ---- Insight 1: income ladder ----
    incomeLadder = new IncomeLadder("ladder-chart", national, {
        legendElement: "ladder-legend",
        rungElement: "ladder-rung"
    });
    setupButtonGroup("#ladder-measure", value => {
        incomeLadder.measure = value;
        // National incarceration is only published separately for boys and girls,
        // so "All children" is disabled in incarceration mode.
        const allBtn = d3.select("#ladder-gender button[data-value='pooled']");
        if (value === "incarceration_pct") {
            allBtn.property("disabled", true).attr("title", "Incarceration is only published for boys and girls separately");
            if (incomeLadder.gender === "pooled") {
                incomeLadder.gender = "male";
                setActiveButton("#ladder-gender", "male");
            }
        } else {
            allBtn.property("disabled", false).attr("title", null);
        }
        incomeLadder.wrangleData();
        takeaways.ladder && takeaways.ladder.sync();
    });
    setupButtonGroup("#ladder-gender", value => {
        incomeLadder.gender = value;
        incomeLadder.wrangleData();
        takeaways.ladder && takeaways.ladder.sync();
    });

    // ---- Insight 2: Black vs. White by parent income (dollar stacks / lines) ----
    gapChart = new GapChart("gap-chart", national, { legendElement: "gap-legend" });
    setupButtonGroup("#gap-outcome", value => {
        gapChart.outcome = value;
        gapChart.wrangleData();
        takeaways.gap && takeaways.gap.sync();
    });

    // ---- Insight 3: county map + biggest/smallest gaps ----
    countyMap = new CountyMap("county-map", counties, explorer, {
        legendElement: "county-map-legend",
        noteElement: "county-map-note",
        rankElement: "county-rank",
        onSelectCounty: fips => {
            renderCountyProfile(fips);
            if (countyScatter) {
                const shown = countyScatter.pinCounty(fips);
                countyMap.setPinned(fips);   // pinCounty may have cleared it if the county has no dot
                showMapPinStatus(fips, shown);
            } else {
                pendingPin = fips;           // the explorer pins it when the deep dive is opened
                showMapPinStatus(fips, null);
            }
        }
    });

    // ---- Insight 3 deep dive: the county explorer, drawn the first time it is
    // opened (a closed <details> has no width to draw into) ----
    d3.select("#explorer-dive").on("toggle", function () {
        if (this.open && !countyScatter) buildExplorer(explorer);
    });
    setupCountyLookup(counties, explorer);
    d3.selectAll("#county-map-zoom button").on("click", function () {
        const action = this.dataset.zoom;
        if (action === "reset") countyMap.resetZoom();
        else countyMap.zoomBy(action === "in" ? 2 : 0.5);
    });

    // ---- Insight 4: ranking Black and White boys and girls (income + incarceration) ----
    rankChart = new RankChart("rank-chart", national, {
        compare: "gender", measure: "indiv_income",
        legendElement: "rank-legend", noteElement: "rank-note"
    });
    setupButtonGroup("#rank-measure", value => {
        rankChart.measure = value;
        rankChart.wrangleData();
        takeaways.rank && takeaways.rank.sync();
    });
    rankSlider = buildPercentileSlider("rank-slider", 25, p => {
        rankChart.pctile = p;
        rankChart.wrangleData();
        takeaways.rank && takeaways.rank.sync();
    });

    // ---- Extra: all five races. Drawn the first time the reader opens it
    // (a closed <details> has no width to draw into). ----
    d3.select("#extra-races").on("toggle", function () {
        if (!this.open || rankChartRace) return;
        rankChartRace = new RankChart("rank-chart-race", national, {
            compare: "race", measure: "hh_income",
            legendElement: "rank-race-legend", noteElement: "rank-race-note"
        });
        buildPercentileSlider("rank-race-slider", 25, p => {
            rankChartRace.pctile = p;
            rankChartRace.wrangleData();
        });
    });

    buildDataTakeaways(national, counties, explorer);

    // Scroll-in animations (js/storyFlow.js)
    setupChartReveal();
    setupMessageReveal();
}

// Phase 3: impact. What has worked (summer jobs trial) and actions for leaders
function buildImpactPhase() {
    const { jobsByMonth, jobsByType } = DATA;
    const jobsNumbers = fillJobsNumbers(jobsByMonth, jobsByType);
    jobsChart = new JobsChart("jobs-chart", jobsByMonth, { legendElement: "jobs-legend" });
    setupButtonGroup("#jobs-display", value => {
        jobsChart.display = value;
        jobsChart.updateVis();
        takeaways.jobs && takeaways.jobs.sync();
    });
    buildJobsTakeaway(jobsNumbers);

    const bamNumbers = fillBamNumbers(DATA.bam);
    bamChart = new BamChart("bam-chart", DATA.bam, { legendElement: "bam-legend" });
    setupButtonGroup("#bam-display", value => {
        bamChart.display = value;
        bamChart.updateVis();
        takeaways.bam && takeaways.bam.sync();
    });
    buildBamTakeaway(bamNumbers);

    const headStartNumbers = fillHeadStartNumbers(DATA.headStart);
    headStartChart = new HeadStartChart("headstart-chart", DATA.headStart, { legendElement: "headstart-legend" });
    setupButtonGroup("#headstart-display", value => {
        headStartChart.display = value;
        headStartChart.updateVis();
        takeaways.headstart && takeaways.headstart.sync();
    });
    buildHeadStartTakeaway(headStartNumbers);
    setupChartReveal();
}

let pendingPin = null;

// ---------------------------------------------------------------------------
// "Find your county": type-ahead search -> pin + zoom on the map + county profile
// ---------------------------------------------------------------------------
let countyIndex = null;   // lookups for the profile, built once

function setupCountyLookup(counties, explorer) {
    const p25 = new Map(counties.map(d => [d.fips, d]));
    const ex = new Map(explorer.map(d => [d.fips, d]));
    const reliableGaps = counties
        .filter(d => d.bw_income_gap !== null && d.count_black >= CountyScatter.MIN_N)
        .map(d => d.bw_income_gap).sort(d3.ascending);
    const named = explorer.filter(d => d.name).map(d => ({ fips: d.fips, name: d.name }))
        .sort((a, b) => d3.ascending(a.name, b.name));
    countyIndex = { p25, ex, reliableGaps, median: d3.median(reliableGaps) };

    d3.select("#county-list").selectAll("option").data(named).join("option").attr("value", d => d.name);

    const msg = d3.select("#county-lookup-msg");
    d3.select("#county-lookup").on("submit", event => {
        event.preventDefault();
        const q = document.getElementById("county-search").value.trim().toLowerCase();
        if (!q) { msg.text("Type a county name, e.g. Cook County, IL."); return; }
        const exact = named.find(d => d.name.toLowerCase() === q);
        const matches = exact ? [exact] : named.filter(d => d.name.toLowerCase().includes(q));
        if (!matches.length) { msg.text("No county found. Try the name as \"County, ST\"."); return; }
        if (matches.length > 1) {
            msg.text(`${matches.length} matches, e.g. ${matches.slice(0, 3).map(d => d.name).join("; ")}. Pick one from the list.`);
            return;
        }
        msg.text("");
        const fips = matches[0].fips;
        countyMap.setPinned(fips);
        countyMap.onSelectCounty(fips);
        if (!countyMap.zoomToCounty(fips)) msg.text("The map is still loading; the profile is below.");
        document.getElementById("county-profile").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
}

// The county profile under the map: the numbers a leader needs for a briefing
function renderCountyProfile(fips) {
    const box = d3.select("#county-profile");
    if (!fips || !countyIndex) { box.attr("hidden", true).html(""); return; }
    const { p25, ex, reliableGaps, median } = countyIndex;
    const row = p25.get(fips), e = ex.get(fips);
    const name = (e && e.name) || countyMap.countyName(fips);
    const reliable = row && row.bw_income_gap !== null && row.count_black >= CountyScatter.MIN_N;
    const K = v => v == null ? "–" : fmtDollarsK(v);
    const jail = (race, g) => {
        if (!e) return "–";
        const v = e[`jail_${race}_${g}_p25`], n = e[`n_${race}_${g}`];
        return v == null || !n || n < CountyScatter.MIN_N ? "–" : fmtPct(Math.max(0, v));
    };
    const n = v => v == null ? "–" : d3.format(",")(v);

    let gapLine = "Not enough data for a reliable Black–White estimate (fewer than 100 Black children in the sample).";
    let share = null;
    if (reliable) {
        share = Math.round(100 * reliableGaps.filter(g => g < row.bw_income_gap).length / reliableGaps.length);
        gapLine = `National county median: ${K(median)}. This gap is larger than in ${share}% of counties with enough data.`;
    }

    box.attr("hidden", null).html(`
        <div class="cp-head">
            <div><p class="cp-kicker">County profile</p><h3>${name}</h3></div>
            <span class="cp-badge ${reliable ? "ok" : "warn"}">${reliable ? "Enough data" : "Limited data"}</span>
        </div>
        <div class="cp-grid">
            <div class="cp-stat">
                <p class="cp-label">Income gap, White − Black</p>
                <p class="cp-big">${reliable ? K(row.bw_income_gap) : "–"}</p>
                <p class="cp-sub">${gapLine}</p>
            </div>
            <div class="cp-stat">
                <p class="cp-label">Adult household income</p>
                <table class="cp-table"><tbody>
                    <tr><th><span class="swatch" style="background:var(--race-black)"></span>Black</th><td>${row ? K(row.kfr_black_dollars) : "–"}</td></tr>
                    <tr><th><span class="swatch" style="background:var(--race-white)"></span>White</th><td>${row ? K(row.kfr_white_dollars) : "–"}</td></tr>
                    <tr><th><span class="swatch" style="background:var(--race-hisp)"></span>Hispanic</th><td>${row ? K(row.kfr_hisp_dollars) : "–"}</td></tr>
                </tbody></table>
            </div>
            <div class="cp-stat">
                <p class="cp-label">In prison or jail as young adults (2010)</p>
                <table class="cp-table"><thead><tr><th></th><th>Boys</th><th>Girls</th></tr></thead><tbody>
                    <tr><th><span class="swatch" style="background:var(--race-black)"></span>Black</th><td>${jail("black", "male")}</td><td>${jail("black", "female")}</td></tr>
                    <tr><th><span class="swatch" style="background:var(--race-white)"></span>White</th><td>${jail("white", "male")}</td><td>${jail("white", "female")}</td></tr>
                </tbody></table>
            </div>
            <div class="cp-stat">
                <p class="cp-label">Children in the sample</p>
                <table class="cp-table"><tbody>
                    <tr><th>Black</th><td>${n(row && row.count_black)}</td></tr>
                    <tr><th>White</th><td>${n(row && row.count_white)}</td></tr>
                </tbody></table>
            </div>
        </div>
        <div class="cp-actions">
            <button class="btn-primary cp-copy" type="button">Copy summary</button>
            <button class="link-button cp-explorer" type="button">See it in the county explorer ↓</button>
            <span class="cp-copied" aria-live="polite"></span>
        </div>
        <p class="cp-note">All figures: children born 1978–83 whose parents were at the 25th income percentile (about $27,000 a year),
            in 2015 dollars. “–” = no estimate, or fewer than 100 children in that group. Source: Opportunity Insights, Opportunity Atlas.</p>`);

    const summary = [
        `${name}: Unequal Ladders county profile`,
        `(children whose parents were at the 25th income percentile, about $27,000 a year; 2015 dollars)`,
        reliable ? `Income gap, White − Black adult household income: ${K(row.bw_income_gap)} (national county median ${K(median)}; larger than in ${share}% of counties)`
                 : `Income gap: not enough data for a reliable Black–White estimate`,
        `Adult household income: Black ${row ? K(row.kfr_black_dollars) : "–"}, White ${row ? K(row.kfr_white_dollars) : "–"}, Hispanic ${row ? K(row.kfr_hisp_dollars) : "–"}`,
        `In prison or jail as young adults (2010): Black boys ${jail("black", "male")}, White boys ${jail("white", "male")}, Black girls ${jail("black", "female")}, White girls ${jail("white", "female")}`,
        `Source: Opportunity Insights (Opportunity Atlas; Chetty et al. 2018, 2020)`
    ].join("\n");
    box.select(".cp-copy").on("click", () => {
        const done = ok => box.select(".cp-copied").text(ok ? "Copied." : "Could not copy; select the text above instead.");
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(summary).then(() => done(true), () => done(false));
        else done(false);
    });
    box.select(".cp-explorer").on("click", openExplorer);
}

// The county explorer deep dive: charts, its takeaway card, and any county
// pinned on the map before it was opened
function buildExplorer(explorer) {
    setupCountyExplorer(explorer);
    buildExplorerTakeaway(explorer);
    if (pendingPin) {
        const fips = pendingPin;
        pendingPin = null;
        const shown = countyScatter.pinCounty(fips);
        countyMap.setPinned(fips);
        showMapPinStatus(fips, shown);
    }
    setupChartReveal();
}

// Open the deep dive (if needed) and bring the explorer into view
function openExplorer() {
    const dive = document.getElementById("explorer-dive");
    if (!dive.open) dive.open = true;
    if (!countyScatter) buildExplorer(DATA.explorer);
    requestAnimationFrame(() =>
        document.getElementById("explorer-section").scrollIntoView({ behavior: "smooth", block: "start" }));
}

// ---------------------------------------------------------------------------
// County explorer: create both charts and link them together.
// ---------------------------------------------------------------------------
function setupCountyExplorer(explorer) {
    countyGenderGap = new CountyGenderGap("county-gap", explorer, {
        titleElement: "county-gap-title",
        onSelectRace: race => {
            setActiveButton("#county-race", race);
            setCountyRace(race);
        }
    });

    countyScatter = new CountyScatter("county-scatter", explorer, {
        statElement: "county-stat",
        onHover: county => { countyGenderGap.county = county; countyGenderGap.wrangleData(); },
        onBrush: selection => {
            countyGenderGap.selection = selection;
            countyGenderGap.wrangleData();
            d3.select("#county-sel-clear").property("hidden", !selection);
        },
        onPin: county => {
            if (!countyMap) return;
            renderCountyProfile(county ? county.fips : null);
            countyMap.setPinned(county ? county.fips : null);
            showMapPinStatus(county ? county.fips : null, true);
        }
    });

    function setCountyRace(race) {
        countyScatter.race = race;
        countyGenderGap.race = race;
        countyScatter.wrangleData();
        countyGenderGap.wrangleData();
        takeaways.explorer && takeaways.explorer.sync();
    }

    setupButtonGroup("#county-race", setCountyRace);
    setupButtonGroup("#county-gender", gender => {
        countyScatter.gender = gender;
        countyScatter.wrangleData();
        takeaways.explorer && takeaways.explorer.sync();
    });

    d3.select("#county-sel-clear").on("click", () => countyScatter.clearSelection());
}

// Line under the map saying which county is pinned, with a link to the explorer.
// shownInScatter: true / false once the explorer exists; null before it is opened.
function showMapPinStatus(fips, shownInScatter) {
    const status = d3.select("#county-map-pin").html("");
    if (!fips) return;
    const name = `<strong>${countyMap.countyName(fips)}</strong>`;
    let text;
    if (shownInScatter === null) text = `${name} is pinned. `;
    else if (shownInScatter) text = `${name} is pinned in the county explorer. `;
    else text = `${name} has no incarceration estimate for ${RACE_INFO[countyScatter.race].label} ${GENDER_PLURAL[countyScatter.gender]} ` +
        `whose parents were at the ${ordinal(countyScatter.pctile)} percentile, so it isn't on the scatterplot. `;
    status.append("span").html(text);
    status.append("button").attr("class", "link-button")
        .text("See it in the county explorer ↓")
        .on("click", openExplorer);
}

// ---------------------------------------------------------------------------
// Put the real numbers from the data into the story text
// ---------------------------------------------------------------------------
function nationalGetter(national) {
    return (pctile, race, gender, column) => {
        const row = national.find(d => d.par_pctile === pctile && d.race === race && d.gender === gender);
        return row ? row[column] : null;
    };
}

// The parent percentile at which a group's line first reaches `target`
function equivalentPctile(national, race, gender, column, target) {
    const values = national
        .filter(d => d.race === race && d.gender === gender && d[column] !== null)
        .map(d => ({ pctile: d.par_pctile, value: d[column] }))
        .sort((a, b) => a.pctile - b.pctile);
    const p = IncomeLadder.equivalentPercentile(values, target);
    return p === null ? null : Math.round(p);
}

function fillStoryNumbers(national, counties) {
    const get = nationalGetter(national);

    setStat("hook-black75", fmtDollarsK(get(75, "black", "pooled", "hh_income")));
    setStat("hook-white25", fmtDollarsK(get(25, "white", "pooled", "hh_income")));
    setStat("hook-jailB25", fmtPct(get(25, "black", "male", "incarceration_pct")));
    setStat("hook-jailW25", fmtPct(get(25, "white", "male", "incarceration_pct")));

    // Insight 4: own earnings of girls and boys at the 25th percentile
    const wB = get(25, "black", "female", "indiv_income"), wW = get(25, "white", "female", "indiv_income");
    const mB = get(25, "black", "male", "indiv_income"),   mW = get(25, "white", "male", "indiv_income");
    setStat("gender-women", `<strong>${fmtDollarsK(wB)}</strong> (White girls: ${fmtDollarsK(wW)})`);
    setStat("gender-men", `<strong>${fmtDollarsK(mB)}</strong> (White boys: ${fmtDollarsK(mW)})`);
    setStat("men-indiv-gap", `<strong>${fmtDollarsK(mW - mB)}</strong>`);

    // Insight 2: income gap at the bottom and top of the parent distribution
    const gap = p => get(p, "white", "pooled", "hh_income") - get(p, "black", "pooled", "hh_income");
    setStat("gap-p1", `<strong>${fmtDollarsK(gap(1))}</strong>`);
    setStat("gap-p100", `<strong>${fmtDollarsK(gap(100))}</strong>`);
    const jail = (p, race) => get(p, race, "male", "incarceration_pct");
    setStat("jail-p1", `<strong>${fmtPct(jail(1, "black"))}</strong> of Black boys vs. ${fmtPct(jail(1, "white"))} of White boys`);
    setStat("jail-p100", `<strong>${fmtPct(jail(100, "black"))}</strong> vs. ${fmtPct(jail(100, "white"))}`);

    // Insight 3: county summary (counties with both estimates and at least MIN_N Black children)
    const gaps = counties
        .filter(d => d.bw_income_gap !== null && d.count_black >= CountyScatter.MIN_N)
        .map(d => d.bw_income_gap);
    setStat("county-n", d3.format(",")(gaps.length));
    setStat("county-positive", d3.format(",")(gaps.filter(g => g > 0).length));
    setStat("county-median", `<strong>${fmtDollarsK(d3.median(gaps))}</strong>`);

    // Numbers for the intro questions (js/intro.js). The questions are about how the
    // system works (money, sameness, place), not about guessing which group does worse.
    // Q1: how much lower incarceration is for children from the richest vs. the poorest
    // families, for every group published at both ends
    const drops = ["black", "white"].flatMap(r => ["male", "female"].map(g => {
        const lo = get(1, r, g, "incarceration_pct"), hi = get(100, r, g, "incarceration_pct");
        return lo && hi != null ? 100 * (1 - hi / lo) : null;
    })).filter(d => d !== null);
    // Q2: adult household income of children whose parents were all at the 25th percentile
    const at25 = RACE_ORDER.map(r => get(25, r, "pooled", "hh_income")).filter(v => v != null);
    // Q3: how the county gap varies (same rule as the map)
    const sortedGaps = gaps.slice().sort(d3.ascending);
    setIntroData({
        dropMin: Math.floor(d3.min(drops)), dropMax: Math.round(d3.max(drops)),
        low25: fmtDollarsK(d3.min(at25)), high25: fmtDollarsK(d3.max(at25)),
        groups25: RACE_ORDER.map(r => ({ label: RACE_INFO[r].long || RACE_INFO[r].label, color: RACE_INFO[r].color,
                                          value: get(25, r, "pooled", "hh_income") })).filter(d => d.value != null),
        nCounties: d3.format(",")(sortedGaps.length),
        gapMedian: fmtDollarsK(d3.median(sortedGaps)),
        gapMax: fmtDollarsK(d3.max(sortedGaps)),
        nSmall: sortedGaps.filter(g => g < 2000).length,
        nBig: sortedGaps.filter(g => g > 20000).length
    });
}

// ---------------------------------------------------------------------------
// "What has worked" section: numbers from the summer jobs trial
// ---------------------------------------------------------------------------
function fillJobsNumbers(byMonth, byType) {
    const f1 = d3.format(".1f"), pct = d3.format(".0%"), n = d3.format(",");
    const violent = byType.find(d => d.type === "violent");
    const last = byMonth.find(d => d.month === 16);
    const endOfJob = byMonth.find(d => d.month === 3);   // program end, as in the paper

    JobsChart.N_OFFERED = violent.n_offered;
    JobsChart.N_CONTROL = violent.n_control;

    const drop = pct(-violent.effect_per100 / violent.control_per100);
    setStat("jobs-pct", drop);
    setStat("jobs-n-total", n(violent.n_offered + violent.n_control));
    setStat("jobs-n-offered", n(violent.n_offered));
    setStat("jobs-n-control", n(violent.n_control));
    setStat("jobs-offered16", `<strong>${f1(last.offered_per100)}</strong>`);
    setStat("jobs-control16", `<strong>${f1(last.control_per100)}</strong>`);

    const after = (endOfJob.effect_per100 - last.effect_per100) / -last.effect_per100;
    setStat("jobs-after-share", `About <strong>${pct(after)}</strong>`);

    const others = byType.filter(d => d.type !== "violent");
    const unclear = others.filter(d => !d.significant).map(d => d.label.replace(" crime", "").toLowerCase());
    setStat("jobs-other", unclear.length === others.length
        ? `For ${unclear.slice(0, -1).join(", ")} and ${unclear[unclear.length - 1]} arrests, the trial found no clear change.`
        : "");

    return {
        drop, after: pct(after),
        offered16: f1(last.offered_per100), control16: f1(last.control_per100),
        prevented16: f1(-last.effect_per100)
    };
}

// ---------------------------------------------------------------------------
// Key-takeaway walkthroughs: one card per chart, one step per view.
// Each step is a headline plus ONE short sentence (about 25 words in all).
// Every number comes from the data.
// ---------------------------------------------------------------------------
const B_ = `<span style="color:var(--race-black)">Black</span>`;
const W_ = `<span style="color:var(--race-white)">White</span>`;

function buildDataTakeaways(national, counties, explorer) {
    const get = nationalGetter(national);
    const K = fmtDollarsK, P = fmtPct;

    // ---------------- Insight 1: income ladder ----------------
    const ladderView = (measure, gender) => () => {
        pressButton("#ladder-measure", measure);
        pressButton("#ladder-gender", gender);
    };
    const ladderIs = (measure, gender) => () => incomeLadder.measure === measure && incomeLadder.gender === gender;
    const hhB50m = get(50, "black", "male", "hh_income"), hhW50m = get(50, "white", "male", "hh_income");
    const hhB50f = get(50, "black", "female", "hh_income"), hhW50f = get(50, "white", "female", "hh_income");
    const eqBoy = equivalentPctile(national, "white", "male", "hh_income", hhB50m);
    const jailB25 = get(25, "black", "male", "incarceration_pct"), jailW25 = get(25, "white", "male", "incarceration_pct");
    const jailB100 = get(100, "black", "male", "incarceration_pct");
    const eqJail = equivalentPctile(national, "white", "male", "incarceration_pct", jailB100);
    const girlsJailMax = d3.max(national.filter(d => d.gender === "female" && d.incarceration_pct !== null), d => d.incarceration_pct);
    const boysJailMax = d3.max(national.filter(d => d.gender === "male" && d.incarceration_pct !== null), d => d.incarceration_pct);

    takeaways.ladder = new Takeaway("ladder-takeaway", [
        {
            view: "Household income · All children",
            headline: `${B_} children end up behind at <mark>every</mark> rung.`,
            text: `A Black child from the 75th percentile ends up with ${K(get(75, "black", "pooled", "hh_income"))}, less than a
                White child from the 25th (${K(get(25, "white", "pooled", "hh_income"))}). Both are circled.`,
            apply: ladderView("hh_income", "pooled"), match: ladderIs("hh_income", "pooled")
        },
        {
            view: "Household income · Boys",
            headline: `For boys, the gap is <mark>${K(hhW50m - hhB50m)}</mark> in the middle.`,
            text: `White boys from the ${eqBoy ? ordinal(eqBoy) : "lowest"} percentile already match Black boys from the 50th.`,
            apply: ladderView("hh_income", "male"), match: ladderIs("hh_income", "male")
        },
        {
            view: "Household income · Girls",
            headline: `Girls' households are <mark>${K(hhW50f - hhB50f)}</mark> apart.`,
            text: "Their own earnings are about equal, so the gap comes from the rest of the household.",
            apply: ladderView("hh_income", "female"), match: ladderIs("hh_income", "female")
        },
        {
            view: "Incarceration · Boys",
            headline: `${B_} boys are incarcerated far more, at <mark>every</mark> income.`,
            text: `At the 25th percentile: ${P(jailB25)} vs. ${P(jailW25)}. The richest Black boys match White boys from the
                ${eqJail ? ordinal(eqJail) : "poorest"} percentile.`,
            apply: ladderView("incarceration_pct", "male"), match: ladderIs("incarceration_pct", "male")
        },
        {
            view: "Incarceration · Girls",
            headline: `For girls, rates are <mark>low and close</mark>.`,
            text: `No group of girls goes above ${P(girlsJailMax)}; Black boys reach ${P(boysJailMax)}.`,
            apply: ladderView("incarceration_pct", "female"), match: ladderIs("incarceration_pct", "female")
        }
    ]);

    // ---------------- Insight 2: dollar stacks / incarceration ----------------
    const gapAt = p => get(p, "white", "pooled", "hh_income") - get(p, "black", "pooled", "hh_income");
    const jail = (p, race, g) => get(p, race, g, "incarceration_pct");
    const ratio = (p, g) => d3.format(".0f")(jail(p, "black", g) / jail(p, "white", g));
    takeaways.gap = new Takeaway("gap-takeaway", [
        {
            view: "Household income",
            headline: `In dollars, the gap gets <mark>wider</mark> as parents get richer.`,
            text: `The missing money (dashed bills) grows from ${K(gapAt(1))} to ${K(gapAt(100))}.`,
            apply: () => pressButton("#gap-outcome", "hh_income"), match: () => gapChart.outcome === "hh_income"
        },
        {
            view: "Incarceration · Boys",
            headline: `Richer families cut incarceration, but the gap <mark>never closes</mark>.`,
            text: `Richest families: ${P(jail(100, "black", "male"))} of Black boys vs. ${P(jail(100, "white", "male"))} of White boys,
                about ${ratio(100, "male")}× as likely.`,
            apply: () => pressButton("#gap-outcome", "jail_male"), match: () => gapChart.outcome === "jail_male"
        },
        {
            view: "Incarceration · Girls",
            headline: `For girls, both rates stay <mark>low and close</mark>.`,
            text: `From ${P(jail(1, "black", "female"))} vs. ${P(jail(1, "white", "female"))} in the poorest families to under 1%.`,
            apply: () => pressButton("#gap-outcome", "jail_female"), match: () => gapChart.outcome === "jail_female"
        }
    ]);

    // ---------------- Insight 3: county map ----------------
    const names = new Map(explorer.map(d => [d.fips, d.name]));
    const reliable = counties.filter(d => d.bw_income_gap !== null && d.count_black >= CountyScatter.MIN_N)
        .sort((a, b) => b.bw_income_gap - a.bw_income_gap);
    const nPos = reliable.filter(d => d.bw_income_gap > 0).length, nNeg = reliable.length - nPos;
    const top = reliable[0], bottom = reliable[reliable.length - 1];
    const nameOf = d => names.get(d.fips) || "County " + d.fips;
    takeaways.map = new Takeaway("map-takeaway", [
        {
            view: "Whole country",
            headline: `White children end up ahead in <mark>${d3.format(",")(nPos)} of ${d3.format(",")(reliable.length)}</mark> counties.`,
            text: () => `Median gap: ${K(d3.median(reliable, d => d.bw_income_gap))}. ${currentTheme() === "light" ? "Darker" : "Brighter"} counties have bigger gaps.`,
            apply: () => countyMap.resetZoom()
        },
        {
            view: "Biggest gap",
            focus: "#county-rank .county-rank-col:nth-child(1)",
            headline: `Biggest gap: <mark>${nameOf(top)}</mark>, ${K(top.bw_income_gap)}.`,
            text: `White children there reach ${K(top.kfr_white_dollars)}; Black children from the same rung, ${K(top.kfr_black_dollars)}.`
        },
        {
            view: "Smallest gaps",
            focus: "#county-rank .county-rank-col:nth-child(2)",
            headline: `In <mark>${nNeg}</mark> counties, Black children end up ahead.`,
            text: `Smallest gap: ${nameOf(bottom)}. These are places to learn from.`
        }
    ]);

    // ---------------- Insight 4: ranking ----------------
    const rankRows = (measure, p) => ["black", "white"].flatMap(r => ["male", "female"].map(g => ({
        label: `${RACE_INFO[r].label} ${GENDER_PLURAL[g]}`, race: r, gender: g,
        v: get(p, r, g, measure), jail: get(p, r, g, "incarceration_pct")
    }))).sort((a, b) => b.v - a.v);
    const r25 = rankRows("indiv_income", 25), h25 = rankRows("hh_income", 25), r75 = rankRows("indiv_income", 75);
    const lowest = r25[r25.length - 1], mostJail = r25.slice().sort((a, b) => b.jail - a.jail)[0];
    const sameOrder = r25.map(d => d.label).join() === r75.map(d => d.label).join();
    const bottomTwoBlack = h25.slice(-2).every(d => d.race === "black");
    const rankView = (measure, p) => () => { pressButton("#rank-measure", measure); rankSlider.set(p); };
    const rankIs = (measure, p) => () => rankChart.measure === measure && rankChart.pctile === p;
    takeaways.rank = new Takeaway("rank-takeaway", [
        {
            view: "Own earnings · 25th percentile",
            headline: lowest.label === mostJail.label
                ? `<mark>${lowest.label}</mark> earn the least and are incarcerated the most.`
                : `${lowest.label} earn the least; ${mostJail.label} are incarcerated the most.`,
            text: `Girls earn about the same (${K(get(25, "black", "female", "indiv_income"))} vs. ${K(get(25, "white", "female", "indiv_income"))});
                Black boys earn ${K(get(25, "white", "male", "indiv_income") - get(25, "black", "male", "indiv_income"))} less than White boys.`,
            apply: rankView("indiv_income", 25), match: rankIs("indiv_income", 25)
        },
        {
            view: "Household income · 25th percentile",
            headline: bottomTwoBlack
                ? `Counting the household, <mark>both Black groups</mark> fall to the bottom.`
                : `Counting the household changes the order.`,
            text: "Household income adds a partner's earnings.",
            apply: rankView("hh_income", 25), match: rankIs("hh_income", 25)
        },
        {
            view: "Own earnings · 75th percentile",
            headline: sameOrder
                ? `Richer parents lift everyone; the <mark>order stays the same</mark>.`
                : `Richer parents lift everyone, and the order shifts.`,
            text: `At the 75th percentile, ${r75[r75.length - 1].label} still earn the least (${K(r75[r75.length - 1].v)}).`,
            apply: rankView("indiv_income", 75), match: rankIs("indiv_income", 75)
        }
    ]);
}

// ---------------- Insight 3 deep dive: county explorer ----------------
function buildExplorerTakeaway(explorer) {
    const P = fmtPct;
    const weighted = (race, gender) => {
        const rate = `jail_${race}_${gender}_p25`, n = `n_${race}_${gender}`;
        let sum = 0, total = 0;
        explorer.forEach(d => { if (d[rate] !== null && d[n] >= CountyScatter.MIN_N) { sum += d[rate] * d[n]; total += d[n]; } });
        return total ? sum / total : null;
    };
    const avgBM = weighted("black", "male"), avgWM = weighted("white", "male"), avgBF = weighted("black", "female");
    const explorerView = (race, gender) => () => { pressButton("#county-race", race); pressButton("#county-gender", gender); };
    const explorerIs = (race, gender) => () => countyScatter.race === race && countyScatter.gender === gender;
    takeaways.explorer = new Takeaway("explorer-takeaway", [
        {
            view: "Black boys",
            headline: () => `<mark>${countyScatter.nZone != null ? d3.format(",")(countyScatter.nZone) : "…"}</mark> counties where Black boys are incarcerated above average.`,
            text: `The colored dots, top left: Black children are a minority there. Average: ${P(avgBM)}.`,
            apply: explorerView("black", "male"), match: explorerIs("black", "male")
        },
        {
            view: "White boys",
            headline: `White boys: <mark>${P(avgWM)}</mark>, about ${d3.format(".0f")(avgBM / avgWM)}× lower.`,
            text: "Same counties, same parents' income.",
            apply: explorerView("white", "male"), match: explorerIs("white", "male")
        },
        {
            view: "Black girls",
            focus: "#county-gap",
            headline: `Black girls: <mark>${P(avgBF)}</mark>. Boys carry the gap.`,
            text: "Compare boys and girls for any county in the chart below.",
            apply: explorerView("black", "female"), match: explorerIs("black", "female")
        }
    ]);
}

// ---------------- Phase 3: what has worked ----------------
function buildJobsTakeaway(jobs) {
    takeaways.jobs = new Takeaway("jobs-takeaway", [
        {
            view: "Both groups",
            headline: `A summer job cut violent-crime arrests by <mark>${jobs.drop}</mark>.`,
            text: `${jobs.offered16} vs. ${jobs.control16} arrests per 100 youth. A lottery picked who got the job, so the job caused the drop.`,
            apply: () => pressButton("#jobs-display", "both"), match: () => jobsChart.display === "both"
        },
        {
            view: "Arrests prevented",
            headline: `<mark>${jobs.after}</mark> of the drop came after the job ended.`,
            text: `About ${jobs.prevented16} arrests prevented per 100 youth offered a job.`,
            apply: () => pressButton("#jobs-display", "difference"), match: () => jobsChart.display === "difference"
        }
    ]);
}

// ---------------------------------------------------------------------------
// "What has worked" section: numbers from the Head Start study (Barr & Gibbs 2022)
// ---------------------------------------------------------------------------
function fillHeadStartNumbers(rows) {
    const get = id => rows.find(d => d.id === id).estimate_pts;
    const pts = v => `${d3.format(".1f")(Math.abs(v))} points`;
    const signed = v => (v < 0 ? "−" : "+") + d3.format(".1f")(Math.abs(v));
    setStat("hs-placebo", signed(get("placebo")));
    return {
        all: pts(get("all")),
        male: pts(get("male")),
        female: signed(get("female")),
        black: signed(get("black")),
        nonblack: signed(get("nonblack"))
    };
}

function buildHeadStartTakeaway(hs) {
    takeaways.headstart = new Takeaway("headstart-takeaway", [
        {
            view: "All children",
            headline: `The next generation was <mark>${hs.all}</mark> less likely to be arrested, convicted or on probation.`,
            text: `Where Head Start had more funding in the 1960s, for children whose grandmothers didn't finish high school.`,
            apply: () => pressButton("#headstart-display", "all"), match: () => headStartChart.display === "all"
        },
        {
            view: "Boys and girls",
            headline: `The drop was <mark>${hs.male}</mark> for boys. For girls, no clear change.`,
            text: `Girls: ${hs.female} points, and the range includes no change.`,
            apply: () => pressButton("#headstart-display", "gender"), match: () => headStartChart.display === "gender"
        },
        {
            view: "Black and non-Black",
            headline: `This study can't say whether Head Start narrows the Black–White gap.`,
            text: `Black children: ${hs.black} points, range includes no change. Non-Black: ${hs.nonblack} points. Read each on its own.`,
            apply: () => pressButton("#headstart-display", "race"), match: () => headStartChart.display === "race"
        }
    ]);
}


// ---------------------------------------------------------------------------
// "What has worked" section: Becoming a Man trials (Heller et al. 2017)
// ---------------------------------------------------------------------------
function fillBamNumbers(rows) {
    const get = id => rows.find(d => d.id === id);
    const pool = get("v_pool");
    const pct = Math.round(100 * Math.abs(pool.iv_per100) / pool.ccm_per100);
    setStat("bam-iv", d3.format(".1f")(Math.abs(pool.iv_per100)));
    setStat("bam-ccm", d3.format(".1f")(pool.ccm_per100));
    return { fewer: d3.format(".1f")(Math.abs(pool.estimate_per100)), pct: `${pct}%` };
}

function buildBamTakeaway(bam) {
    takeaways.bam = new Takeaway("bam-takeaway", [
        {
            view: "Violent-crime arrests",
            headline: `Boys offered BAM had <mark>${bam.fewer}</mark> fewer violent-crime arrests per 100 during the program year.`,
            text: `Both trials pooled. Among boys who took part, that is about ${bam.pct} fewer.`,
            apply: () => pressButton("#bam-display", "violent"), match: () => bamChart.display === "violent"
        },
        {
            view: "Types of arrest",
            headline: `Violent-crime arrests fell clearly. Property and drug arrests did not change.`,
            text: `Study 1, program year. Total and "other" arrests also fell, but their ranges just include no change.`,
            apply: () => pressButton("#bam-display", "types"), match: () => bamChart.display === "types"
        },
        {
            view: "After the program",
            headline: `The drop in violent-crime arrests did not last after the program year.`,
            text: `In the year after, violent arrests show no change. Total arrests stay lower, but the range includes no change.`,
            apply: () => pressButton("#bam-display", "after"), match: () => bamChart.display === "after"
        }
    ]);
}
