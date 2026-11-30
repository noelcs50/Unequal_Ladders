/* ==========================================================================
   GapChart - Functional vis #2 (Black vs. White by parent income)
   --------------------------------------------------------------------------
   Outcome buttons (main.js):
     - hh_income:   STACKS OF DOLLAR BILLS. At five parent-income levels
                    (1st, 25th, 50th, 75th, 100th percentile) a Black and a
                    White stack; each bill = $5,000 of adult household income.
                    The money missing from the Black stack is drawn as dashed
                    "ghost" bills with the gap in red.
     - jail_male / jail_female: the Black and White lines with the gap
                    shaded between them; boy / girl icons in the race color
                    mark the ends.
   After the progress-book critiques the "The gap" view was removed (the gap
   is visible in both views, and a third view confused readers), and a
   "Poorer families ← → Richer families" label sits under the x-axis.
   Hover anywhere for exact values.
   ========================================================================== */

class GapChart {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.data = data;
        this.legendElement = options.legendElement;

        // State, changed by the buttons in main.js
        this.outcome = "hh_income";   // "hh_income", "jail_male", "jail_female"

        this.initVis();
    }

    static BILL = 5000;                          // dollars per bill
    static LEVELS = [1, 25, 50, 75, 100];        // parent percentiles shown as stacks

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        const small = fullWidth < 560;
        vis.small = small;

        vis.margin = { top: 28, right: small ? 72 : 100, bottom: 78, left: small ? 52 : 70 };
        vis.width = Math.max(fullWidth - vis.margin.left - vis.margin.right, 50);   // never negative
        vis.height = (small ? 300 : 400) - vis.margin.top - 52;

        vis.svg = d3.select(container).append("svg")
            .attr("width", fullWidth)
            .attr("height", vis.height + vis.margin.top + vis.margin.bottom)
            .append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        vis.x = d3.scaleLinear().domain([1, 100]).range([0, vis.width]);
        // Phones get three levels instead of five so the labels have room
        vis.levels = small ? [1, 50, 100] : GapChart.LEVELS;
        vis.band = d3.scaleBand().domain(vis.levels).range([0, vis.width]).paddingInner(0.32).paddingOuter(0.12);
        vis.y = d3.scaleLinear().range([vis.height, 0]);

        // Layers (back to front)
        vis.gridGroup = vis.svg.append("g").attr("class", "grid");
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis")
            .attr("transform", `translate(0,${vis.height})`);
        vis.yAxisGroup = vis.svg.append("g").attr("class", "axis y-axis");
        vis.lineLayer = vis.svg.append("g");                 // incarceration view
        vis.area = vis.lineLayer.append("path").attr("fill", "var(--gap-fill)");
        vis.lineGroup = vis.lineLayer.append("g");
        vis.annotationGroup = vis.lineLayer.append("g");
        vis.stackLayer = vis.svg.append("g");                // household income view
        vis.hoverGroup = vis.svg.append("g").style("display", "none");

        // X-axis title, and the poorer / richer label under it
        vis.xTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.width / 2).attr("y", vis.height + 40)
            .attr("text-anchor", "middle");
        vis.svg.append("text").attr("class", "poor-rich")
            .attr("x", 0).attr("y", vis.height + 66).text(small ? "← POORER" : "← POORER FAMILIES");
        vis.svg.append("text").attr("class", "poor-rich")
            .attr("x", vis.width).attr("y", vis.height + 66).attr("text-anchor", "end").text(small ? "RICHER →" : "RICHER FAMILIES →");
        vis.yTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("transform", "rotate(-90)")
            .attr("x", -vis.height / 2).attr("y", -vis.margin.left + 16)
            .attr("text-anchor", "middle");

        // Hover crosshair
        vis.hoverGroup.append("line").attr("class", "crosshair").attr("y1", 0).attr("y2", vis.height);

        // Mouse capture
        vis.svg.append("rect")
            .attr("width", vis.width).attr("height", vis.height)
            .attr("fill", "transparent")
            .on("mousemove", event => vis.onHover(event))
            .on("mouseleave", () => {
                vis.hoverGroup.style("display", "none");
                vis.stackLayer.selectAll(".stack-group").style("opacity", null);
                hideTooltip();
            });

        vis.drawnMode = null;   // which view is currently drawn ("stacks" or "lines")
        vis.wrangleData();
    }

    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    // -----------------------------------------------------------------------
    // wrangleData: one row per percentile with Black, White, gap
    // -----------------------------------------------------------------------
    wrangleData() {
        const vis = this;

        const config = {
            hh_income:   { column: "hh_income",         gender: "pooled" },
            jail_male:   { column: "incarceration_pct", gender: "male" },
            jail_female: { column: "incarceration_pct", gender: "female" }
        }[vis.outcome];
        vis.isIncome = config.column === "hh_income";
        vis.gender = config.gender;

        const lookup = d3.rollup(
            vis.data.filter(d => d.gender === config.gender && d[config.column] !== null),
            v => v[0][config.column],
            d => d.race, d => d.par_pctile
        );

        vis.displayData = d3.range(1, 101).map(p => {
            const black = lookup.get("black").get(p);
            const white = lookup.get("white").get(p);
            return {
                pctile: p,
                black,
                white,
                // Gap is always "how far behind / above" Black children are, as a positive number
                gap: vis.isIncome ? white - black : black - white
            };
        })
            // A few values are suppressed in the source table (e.g. Black women at the
            // 100th percentile); skip percentiles where either group is missing.
            .filter(d => d.black != null && d.white != null);

        vis.updateVis();
    }

    fmtValue(v) { return this.isIncome ? fmtDollarsK(v) : fmtPct(v); }

    updateVis() {
        const vis = this;
        if (vis.isIncome) vis.drawStacks();
        else vis.drawLines();
    }

    // -----------------------------------------------------------------------
    // Household income: stacks of dollar bills
    // -----------------------------------------------------------------------
    drawStacks() {
        const vis = this;
        const firstTime = vis.drawnMode !== "stacks";
        vis.drawnMode = "stacks";
        vis.lineLayer.style("display", "none");
        vis.stackLayer.style("display", null);

        const levels = vis.levels.map(p => vis.displayData.find(d => d.pctile === p)).filter(Boolean);
        const yMax = d3.max(levels, d => d.white);
        vis.y.domain([0, Math.ceil(yMax * 1.12 / GapChart.BILL) * GapChart.BILL]);

        // Axes: categories along x, dollars along y
        vis.xAxisGroup.call(d3.axisBottom(vis.band)
            .tickFormat(p => vis.small ? ordinal(p) : p === 1 ? "1st (poorest)" : p === 100 ? "100th (richest)" : ordinal(p))
            .tickSizeOuter(0));
        vis.yAxisGroup.call(d3.axisLeft(vis.y).ticks(6).tickFormat(d => "$" + d / 1000 + "k").tickSizeOuter(0));
        vis.gridGroup.call(d3.axisLeft(vis.y).ticks(6).tickSize(-vis.width).tickFormat(""));
        vis.xTitle.text("Parents' income percentile when the child was growing up");
        vis.yTitle.text("Adult outcome: household income (2015 $)");

        d3.select("#" + vis.legendElement).html(
            BW.map(r => `<span class="legend-item"><span class="swatch" style="background:${RACE_INFO[r].color}"></span>${RACE_INFO[r].label} children</span>`).join("") +
            `<span class="legend-item"><span class="swatch" style="background:var(--text-secondary)"></span>One bill = ${fmtDollars(GapChart.BILL)}</span>` +
            `<span class="legend-item"><span class="swatch" style="border:1px dashed var(--text-muted)"></span>Money missing from the Black stack</span>`);

        if (!firstTime) return;   // stacks never change once drawn

        vis.stackLayer.selectAll("*").remove();
        const unitH = vis.y(0) - vis.y(GapChart.BILL);
        const stackW = Math.min(64, vis.band.bandwidth() / 2 - 4);
        const showSign = unitH >= 13 && stackW >= 26;

        levels.forEach((d, gi) => {
            const g = vis.stackLayer.append("g").attr("class", "stack-group")
                .attr("transform", `translate(${vis.band(d.pctile)},0)`);
            const center = vis.band.bandwidth() / 2;

            BW.forEach((race, si) => {
                const value = d[race];
                const x0 = si === 0 ? center - stackW - 3 : center + 3;
                const stack = g.append("g").attr("class", "bill-stack");
                const full = Math.floor(value / GapChart.BILL);
                const bills = d3.range(full).map(i => ({ y0: i * GapChart.BILL, y1: (i + 1) * GapChart.BILL }));
                if (value > full * GapChart.BILL) bills.push({ y0: full * GapChart.BILL, y1: value });

                bills.forEach((b, i) => {
                    const top = vis.y(b.y1) + 0.75, h = Math.max(1, vis.y(b.y0) - vis.y(b.y1) - 1.5);
                    const bx = x0 + (i % 2 ? 1.5 : -1.5);
                    const bill = stack.append("g").attr("class", "bill")
                        .attr("transform", `translate(${bx},${top})`)
                        .attr("data-x", bx).attr("data-y", top)
                        .attr("data-delay", gi * 140 + i * 28 + si * 60);
                    bill.append("rect").attr("class", "bill-rect")
                        .attr("width", stackW).attr("height", h).attr("rx", 2)
                        .attr("fill", RACE_INFO[race].color);
                    if (showSign && h > unitH * 0.7) {
                        bill.append("text").attr("x", stackW / 2).attr("y", h / 2).attr("dy", "0.35em")
                            .attr("text-anchor", "middle").attr("font-size", Math.min(11, h - 3)).attr("font-weight", 700)
                            .attr("fill", "rgba(10,14,34,0.55)").text("$");
                    }
                });

                // Value above each stack
                g.append("text").attr("class", "stack-label")
                    .attr("x", x0 + stackW / 2).attr("y", vis.y(value) - (race === "black" && d.white > value ? 6 : 8))
                    .attr("text-anchor", "middle")
                    .style("font-size", vis.small ? "10.5px" : null)
                    .text(vis.small ? fmtDollarsK(value).replace(".0k", "k") : fmtDollarsK(value));
            });

            // Ghost bills: the money missing from the Black stack, and the gap in red
            const xB = center - stackW - 3;
            g.append("rect").attr("class", "bill-ghost")
                .attr("x", xB).attr("width", stackW).attr("rx", 2)
                .attr("y", vis.y(d.white)).attr("height", Math.max(0, vis.y(d.black) - vis.y(d.white) - 18));
            // The gap in red: above the ghost bills, or inside them on phones
            // (skipped on phones when the ghost is too short to hold it; the tooltip has it)
            if (vis.small && vis.y(d.black) - vis.y(d.white) < 40) return;
            g.append("text").attr("class", "gap-callout")
                .attr("x", xB + stackW / 2)
                .attr("y", vis.small ? (vis.y(d.white) + vis.y(d.black)) / 2 - 6 : vis.y(d.white) - 8)
                .attr("dy", vis.small ? "0.35em" : null)
                .attr("text-anchor", "middle")
                .style("font-size", vis.small ? "10px" : null)
                .text("−" + (vis.small ? fmtDollarsK(d.gap).replace(".0k", "k") : fmtDollarsK(d.gap)));
        });
        vis.dropBills();
    }

    // Bills drop onto their stacks one after another (also replayed by
    // storyFlow.js when the chart scrolls into view)
    dropBills() {
        const vis = this;
        if (REDUCE_MOTION) return;
        const labels = vis.stackLayer.selectAll(".stack-label, .gap-callout, .bill-ghost");
        labels.interrupt().style("opacity", 0)
            .transition().delay(900).duration(400).style("opacity", 1);
        vis.stackLayer.selectAll(".bill").each(function () {
            const x = this.dataset.x, y = +this.dataset.y, delay = +this.dataset.delay;
            d3.select(this).interrupt()
                .style("opacity", 0)
                .attr("transform", `translate(${x},${y - 40})`)
                .transition().delay(delay).duration(380).ease(d3.easeBackOut.overshoot(1.2))
                .style("opacity", 1)
                .attr("transform", `translate(${x},${y})`);
        });
    }

    // -----------------------------------------------------------------------
    // Incarceration: Black and White lines, gap shaded, icons at the ends
    // -----------------------------------------------------------------------
    drawLines() {
        const vis = this;
        vis.drawnMode = "lines";
        vis.lineLayer.style("display", null);
        vis.stackLayer.style("display", "none");

        const t = d3.transition().duration(600);
        const data = vis.displayData;
        const who = GENDER_PLURAL[vis.gender];
        const series = [
            { key: "black", color: RACE_INFO.black.color, label: "Black", accessor: d => d.black },
            { key: "white", color: RACE_INFO.white.color, label: "White", accessor: d => d.white }
        ];

        vis.y.domain([0, d3.max(data, d => Math.max(d.black, d.white)) * 1.08]).nice();

        vis.xAxisGroup.call(d3.axisBottom(vis.x).tickValues([1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]).tickSizeOuter(0));
        vis.yAxisGroup.transition(t).call(d3.axisLeft(vis.y).ticks(6).tickFormat(d => d + "%").tickSizeOuter(0));
        vis.gridGroup.transition(t).call(d3.axisLeft(vis.y).ticks(6).tickSize(-vis.width).tickFormat(""));
        vis.xTitle.text(vis.small ? "Parents' income percentile (1 = poorest)" : PARENT_AXIS);
        vis.yTitle.text(`Adult outcome: % of ${who} incarcerated in 2010`);

        const area = d3.area().x(d => vis.x(d.pctile)).y0(d => vis.y(d.black)).y1(d => vis.y(d.white));
        vis.area.transition(t).attr("d", area(data));

        const line = d3.line().x(d => vis.x(d.pctile));
        vis.lineGroup.selectAll(".series-line")
            .data(series, d => d.key)
            .join("path")
            .attr("class", "series-line")
            .attr("stroke", d => d.color)
            .transition(t)
            .attr("d", s => line.y(d => vis.y(s.accessor(d)))(data));

        // Boy / girl icons in the race color at the poorest and richest ends, with raw numbers
        const ends = [];
        series.forEach(s => [data[0], data[data.length - 1]].forEach(d => ends.push({ series: s, d })));
        vis.annotationGroup.selectAll("*").remove();
        ends.forEach(e => {
            const x = vis.x(e.d.pctile), y = vis.y(e.series.accessor(e.d));
            appendGenderIcon(vis.annotationGroup, vis.gender, 22)
                .attr("class", "g-mark end-dot")
                .attr("transform", `translate(${x},${y})`)
                .attr("fill", e.series.color);
            const left = e.d === data[0];
            vis.annotationGroup.append("text").attr("class", "end-label annotation-strong")
                .attr("x", x + (left ? 12 : 14)).attr("y", y + (left ? -12 : 4))
                .text(left ? fmtPct(e.series.accessor(e.d)) : `${e.series.label} ${fmtPct(e.series.accessor(e.d))}`);
        });

        d3.select("#" + vis.legendElement).html(series.map(s =>
            `<span class="legend-item">${genderIconHTML(vis.gender, s.color)}${s.label} ${who}</span>`).join("") +
            `<span class="legend-item"><span class="swatch" style="background:var(--gap-fill);border:1px solid var(--axis)"></span>Gap</span>`);

        vis.currentSeries = series;
    }

    // -----------------------------------------------------------------------
    // Hover: exact numbers at that percentile (or that stack)
    // -----------------------------------------------------------------------
    onHover(event) {
        const vis = this;
        const [mx] = d3.pointer(event);
        let d;

        if (vis.isIncome) {
            const step = vis.band.step();
            const i = Math.floor((mx - vis.band(vis.levels[0]) + step * vis.band.paddingInner() / 2) / step);
            const p = vis.levels[Math.max(0, Math.min(vis.levels.length - 1, i))];
            d = vis.displayData.find(row => row.pctile === p);
            const groups = vis.stackLayer.selectAll(".stack-group").nodes();
            groups.forEach((node, j) => { node.style.opacity = j === vis.levels.indexOf(p) ? 1 : 0.45; });
        } else {
            const p = Math.max(1, Math.min(100, Math.round(vis.x.invert(mx))));
            d = vis.displayData.find(row => row.pctile === p);
            if (!d) return;
            vis.hoverGroup.style("display", null);
            vis.hoverGroup.select(".crosshair").attr("x1", vis.x(p)).attr("x2", vis.x(p));
        }
        if (!d) return;

        const who = vis.isIncome ? "Adult household income"
            : `Adult incarceration, ${GENDER_PLURAL[vis.gender]}`;
        showTooltip(event,
            `<div class="tt-title">${who}</div><div class="tt-note">Parents at the ${ordinal(d.pctile)} percentile</div>` +
            tooltipRow(RACE_INFO.black.color, "Black", vis.isIncome ? fmtDollars(d.black) : fmtPct(d.black)) +
            tooltipRow(RACE_INFO.white.color, "White", vis.isIncome ? fmtDollars(d.white) : fmtPct(d.white)) +
            tooltipRow(null, vis.isIncome ? "Gap (White − Black)" : "Gap (Black − White)",
                vis.isIncome ? fmtDollars(d.gap) : fmtPP(d.gap)) +
            (vis.isIncome ? tooltipRow(null, "Gap in bills", `${d3.format(".1f")(d.gap / GapChart.BILL)} × $5k`) : ""));
    }
}
