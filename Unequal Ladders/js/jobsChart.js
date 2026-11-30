/* ==========================================================================
   JobsChart - "What has worked": the One Summer Plus summer jobs trial
   --------------------------------------------------------------------------
   Data: data/clean/summer_jobs_by_month.csv (from data-prep/clean_summer_jobs.py)
   A lottery offered 730 Chicago high-school students a summer job; 904 were
   not offered one. The chart shows the running total of violent-crime
   arrests per 100 youth in each group, month by month after the lottery.

   "Show" buttons:
     - both:       the two groups, with the gap between them shaded
     - difference: arrests prevented per 100 youth offered a job, with the
                   95% confidence range (the paper's Figure 2, flipped so
                   "prevented" reads as a positive number)
   A dashed line marks the end of the program (month 3, as in the paper).
   Hover anywhere for that month's exact numbers.
   ========================================================================== */

class JobsChart {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.legendElement = options.legendElement;
        this.display = "both";   // "both" or "difference"

        // Add month 0 (the lottery): a running total starts at 0 by definition.
        // Regression-adjusted values can dip a hair below 0 in month 1; show those as 0.
        this.data = [{ month: 0, control_per100: 0, offered_per100: 0, effect_per100: 0, ci_low: 0, ci_high: 0 }]
            .concat(data)
            .map(d => ({
                month: d.month,
                control: d.control_per100,
                offered: Math.max(0, d.offered_per100),
                offeredRaw: d.offered_per100,
                prevented: -d.effect_per100,      // positive = fewer arrests
                preventedLow: -d.ci_high,
                preventedHigh: -d.ci_low
            }));

        this.initVis();
    }

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        vis.small = fullWidth < 560;

        vis.margin = { top: 28, right: vis.small ? 88 : 120, bottom: 52, left: vis.small ? 48 : 64 };
        vis.width = Math.max(fullWidth - vis.margin.left - vis.margin.right, 50);
        vis.height = (vis.small ? 280 : 360) - vis.margin.top - vis.margin.bottom;

        vis.svg = d3.select(container).append("svg")
            .attr("width", fullWidth)
            .attr("height", vis.height + vis.margin.top + vis.margin.bottom)
            .append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        vis.x = d3.scaleLinear().domain([0, 16]).range([0, vis.width]);
        vis.y = d3.scaleLinear().range([vis.height, 0]);

        // Layers (back to front)
        vis.gridGroup = vis.svg.append("g").attr("class", "grid");
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis")
            .attr("transform", `translate(0,${vis.height})`);
        vis.yAxisGroup = vis.svg.append("g").attr("class", "axis y-axis");
        vis.area = vis.svg.append("path").attr("class", "jobs-area");
        vis.programGroup = vis.svg.append("g");
        vis.lineGroup = vis.svg.append("g");
        vis.annotationGroup = vis.svg.append("g");
        vis.hoverGroup = vis.svg.append("g").style("display", "none");

        // Program end marker (month 3, as in Heller 2014, Figure 2)
        vis.programGroup.append("line").attr("class", "program-end")
            .attr("x1", vis.x(3)).attr("x2", vis.x(3)).attr("y1", 0).attr("y2", vis.height);
        vis.programGroup.append("text").attr("class", "annotation")
            .attr("x", vis.x(3) + 6).attr("y", 10)
            .text(vis.small ? "Job ends" : "Summer job ends");

        vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.width / 2).attr("y", vis.height + 42)
            .attr("text-anchor", "middle")
            .text("Months after the lottery (summer 2012)");
        vis.yTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("transform", "rotate(-90)")
            .attr("x", -vis.height / 2).attr("y", -vis.margin.left + 14)
            .attr("text-anchor", "middle");

        vis.hoverGroup.append("line").attr("class", "crosshair").attr("y1", 0).attr("y2", vis.height);

        vis.svg.append("rect")
            .attr("width", vis.width).attr("height", vis.height)
            .attr("fill", "transparent")
            .on("mousemove", event => vis.onHover(event))
            .on("mouseleave", () => { vis.hoverGroup.style("display", "none"); hideTooltip(); });

        vis.updateVis();
    }

    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    // -----------------------------------------------------------------------
    // updateVis
    // -----------------------------------------------------------------------
    updateVis() {
        const vis = this;
        const t = d3.transition().duration(600);
        const data = vis.data;
        const last = data[data.length - 1];
        const both = vis.display === "both";
        vis.hoverGroup.style("display", "none");   // hover dots are recreated below

        let series, yDomain, yTitle;
        if (both) {
            series = [
                { key: "control", color: "var(--jobs-control)", label: "Not offered a job", accessor: d => d.control },
                { key: "offered", color: "var(--jobs-offered)", label: "Offered a job",     accessor: d => d.offered }
            ];
            yDomain = [0, d3.max(data, d => d.control) * 1.1];
            yTitle = vis.small ? "Violent-crime arrests per 100" : "Violent-crime arrests per 100 youth (running total)";
        } else {
            series = [{ key: "prevented", color: "var(--jobs-offered)", label: "Arrests prevented", accessor: d => d.prevented }];
            yDomain = [Math.min(0, d3.min(data, d => d.preventedLow)), d3.max(data, d => d.preventedHigh) * 1.08];
            yTitle = vis.small ? "Arrests prevented per 100" : "Violent-crime arrests prevented per 100 youth";
        }
        vis.y.domain(yDomain).nice();

        // Axes and grid
        vis.xAxisGroup.call(d3.axisBottom(vis.x).ticks(vis.small ? 8 : 16).tickFormat(d3.format("d")).tickSizeOuter(0));
        vis.yAxisGroup.transition(t).call(d3.axisLeft(vis.y).ticks(6).tickSizeOuter(0));
        vis.gridGroup.transition(t).call(d3.axisLeft(vis.y).ticks(6).tickSize(-vis.width).tickFormat(""));
        vis.yTitle.text(yTitle);

        // Shaded area: gap between the groups, or the 95% range of the difference
        const area = d3.area().x(d => vis.x(d.month));
        if (both) area.y0(d => vis.y(d.offered)).y1(d => vis.y(d.control));
        else area.y0(d => vis.y(d.preventedLow)).y1(d => vis.y(d.preventedHigh));
        vis.area.classed("ci", !both).transition(t).attr("d", area(data));

        // Zero line in "difference" mode (0 = the job made no difference)
        vis.annotationGroup.selectAll(".zero-line")
            .data(both ? [] : [0])
            .join("line")
            .attr("class", "zero-line")
            .attr("x1", 0).attr("x2", vis.width)
            .transition(t)
            .attr("y1", vis.y(0)).attr("y2", vis.y(0));

        // Lines
        const line = d3.line().x(d => vis.x(d.month));
        vis.lineGroup.selectAll(".series-line")
            .data(series, d => d.key)
            .join("path")
            .attr("class", "series-line")
            .attr("stroke", d => d.color)
            .transition(t)
            .attr("d", s => line.y(d => vis.y(s.accessor(d)))(data));

        // Raw numbers at month 16
        vis.annotationGroup.selectAll(".end-dot")
            .data(series, d => d.key)
            .join("circle")
            .attr("class", "end-dot rung-dot")
            .attr("r", 5)
            .attr("fill", s => s.color)
            .transition(t)
            .attr("cx", vis.x(16))
            .attr("cy", s => vis.y(s.accessor(last)));

        const fmt = d3.format(".1f");
        vis.annotationGroup.selectAll(".end-label")
            .data(series, d => d.key)
            .join("text")
            .attr("class", "end-label annotation-strong")
            .text(s => vis.small ? fmt(s.accessor(last)) : `${fmt(s.accessor(last))} ${both ? "per 100" : "fewer"}`)
            .transition(t)
            .attr("x", vis.x(16) + 9)
            .attr("y", s => vis.y(s.accessor(last)) + 4);

        // Bracket with the % change at month 16 ("both" mode only)
        const pct = last.prevented / last.control;
        const bracket = both ? [{ y1: vis.y(last.control), y2: vis.y(last.offered) }] : [];
        const bx = vis.x(16) + (vis.small ? 40 : 76);
        vis.annotationGroup.selectAll(".gap-bracket")
            .data(bracket)
            .join("path")
            .attr("class", "gap-bracket")
            .attr("d", b => `M${bx - 5},${b.y1 + 6} H${bx} V${b.y2 - 6} H${bx - 5}`);
        vis.annotationGroup.selectAll(".gap-bracket-label")
            .data(bracket)
            .join("text")
            .attr("class", "gap-bracket-label annotation-strong")
            .attr("x", bx + 6)
            .attr("y", b => (b.y1 + b.y2) / 2 + 4)
            .text(`−${d3.format(".0%")(pct)}`);

        // Legend
        const legend = d3.select("#" + vis.legendElement);
        if (both) {
            legend.html(series.map(s =>
                `<span class="legend-item"><span class="legend-line" style="background:${s.color}"></span>${s.label} (${s.key === "control" ? JobsChart.N_CONTROL : JobsChart.N_OFFERED} students)</span>`).join(""));
        } else {
            legend.html(
                `<span class="legend-item"><span class="legend-line" style="background:var(--jobs-offered)"></span>Arrests prevented per 100 youth offered a job</span>` +
                `<span class="legend-item"><span class="swatch" style="background:var(--jobs-ci)"></span>95% confidence range</span>`);
        }

        // Hover dots (recreated when the series change)
        vis.hoverGroup.selectAll(".hover-dot")
            .data(series, d => d.key)
            .join("circle")
            .attr("class", "hover-dot rung-dot")
            .attr("r", 5)
            .attr("fill", d => d.color);
        vis.currentSeries = series;
    }

    // -----------------------------------------------------------------------
    // Hover: crosshair + tooltip for the nearest month
    // -----------------------------------------------------------------------
    onHover(event) {
        const vis = this;
        const [mx] = d3.pointer(event);
        const m = Math.max(0, Math.min(16, Math.round(vis.x.invert(mx))));
        const d = vis.data.find(row => row.month === m);
        if (!d) return;

        vis.hoverGroup.style("display", null);
        vis.hoverGroup.select(".crosshair").attr("x1", vis.x(m)).attr("x2", vis.x(m));
        vis.hoverGroup.selectAll(".hover-dot")
            .attr("cx", vis.x(m))
            .attr("cy", s => vis.y(s.accessor(d)));

        const f = d3.format(".1f");
        const when = m === 0 ? "At the lottery" : `First ${m} month${m === 1 ? "" : "s"} after the lottery`;
        const phase = m === 0 ? "" : m <= 3 ? " (during the summer job)" : " (after the job ended)";
        showTooltip(event,
            `<div class="tt-title">Violent-crime arrests per 100 youth</div><div class="tt-note">${when}${phase}</div>` +
            tooltipRow("var(--jobs-control)", "Not offered a job", f(d.control)) +
            tooltipRow("var(--jobs-offered)", "Offered a job", f(d.offered)) +
            tooltipRow(null, "Prevented per 100", f(d.prevented)) +
            (m === 0 ? "" : tooltipRow(null, "95% range", `${f(d.preventedLow)} to ${f(d.preventedHigh)}`)));
    }
}

// Group sizes (filled from summer_jobs_by_type.csv in main.js)
JobsChart.N_OFFERED = 730;
JobsChart.N_CONTROL = 904;
