/* ==========================================================================
   HeadStartChart - "What has worked": Head Start and the next generation
   --------------------------------------------------------------------------
   Data: data/clean/head_start_estimates.csv (Barr & Gibbs 2022, JPE; Tables 2 and 3)
   Each row is one estimate: the change, in percentage points, in the share of
   children with any arrest, conviction or probation when their mother grew up
   where Head Start was more available (county funding, 1966-70).

   Dots are the estimate; lines are the 95% confidence range (estimate
   +/- 1.96 x standard error). A line that crosses 0 means the study cannot
   rule out no change.

   "Show" buttons:
     - all:    all children, plus the placebo (comparison) group
     - gender: all children, boys, girls
     - race:   all children, Black children, non-Black children
   Hover a row for its exact numbers.
   ========================================================================== */

class HeadStartChart {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.legendElement = options.legendElement;
        this.display = "all";   // "all", "gender" or "race"

        this.byId = new Map(data.map(d => {
            const low = d.estimate_pts - 1.96 * d.se_pts;
            const high = d.estimate_pts + 1.96 * d.se_pts;
            return [d.id, { ...d, low, high, clear: high < 0 || low > 0 }];
        }));
        this.initVis();
    }

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        vis.small = fullWidth < 560;

        vis.margin = { top: 34, right: vis.small ? 64 : 104, bottom: 56, left: vis.small ? 116 : 236 };
        vis.width = Math.max(fullWidth - vis.margin.left - vis.margin.right, 50);
        vis.height = vis.small ? 230 : 270;   // room for 3 rows; stays fixed across views

        vis.svg = d3.select(container).append("svg")
            .attr("width", fullWidth)
            .attr("height", vis.height + vis.margin.top + vis.margin.bottom)
            .append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        vis.x = d3.scaleLinear().domain([-40, 15]).range([0, vis.width]);
        vis.y = d3.scaleBand().range([0, vis.height]).paddingInner(0.35).paddingOuter(0.15);

        // Layers (back to front)
        vis.gridGroup = vis.svg.append("g").attr("class", "grid")
            .call(d3.axisBottom(vis.x).tickValues(d3.range(-40, 16, 10)).tickSize(vis.height).tickFormat(""));
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis")
            .attr("transform", `translate(0,${vis.height})`)
            .call(d3.axisBottom(vis.x).tickValues(d3.range(-40, 16, 10))
                .tickFormat(v => v === 0 ? "0" : HeadStartChart.sign(v, 0)).tickSizeOuter(0));
        vis.bandGroup = vis.svg.append("g");
        vis.svg.append("line").attr("class", "zero-line")
            .attr("x1", vis.x(0)).attr("x2", vis.x(0)).attr("y1", 0).attr("y2", vis.height);
        vis.rowsGroup = vis.svg.append("g");

        vis.svg.append("text").attr("class", "annotation")
            .attr("x", vis.x(0) - 6).attr("y", -12).attr("text-anchor", "end").text("← Fewer");
        vis.svg.append("text").attr("class", "annotation")
            .attr("x", vis.x(0) + 6).attr("y", -12).text("More →");
        vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.width / 2).attr("y", vis.height + 46)
            .attr("text-anchor", "middle")
            .text(vis.small ? "Change (percentage points)" : "Change in the share arrested, convicted or on probation (percentage points)");

        vis.svg.append("rect")
            .attr("width", vis.width + vis.margin.right).attr("height", vis.height)
            .attr("fill", "transparent")
            .on("mousemove", event => vis.onHover(event))
            .on("mouseleave", () => { vis.bandGroup.selectAll("rect").remove(); hideTooltip(); });

        vis.updateVis();
    }

    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    // Split a string into lines no wider than maxWidth (measured in the text element's own font).
    // Leaves the element empty; the caller adds one tspan per returned line.
    static wrapLines(textSel, str, maxWidth) {
        textSel.text("");
        const probe = textSel.append("tspan");
        const lines = [];
        let current = "";
        str.split(/\s+/).filter(Boolean).forEach(word => {
            const test = current ? current + " " + word : word;
            probe.text(test);
            if (current && probe.node().getComputedTextLength() > maxWidth) { lines.push(current); current = word; }
            else current = test;
        });
        if (current) lines.push(current);
        textSel.text("");
        return lines;
    }

    // "−12.5" / "+0.8" (a real minus sign, so the labels line up)
    static sign(v, digits = 1) {
        return (v < 0 ? "−" : "+") + Math.abs(v).toFixed(digits);
    }

    // -----------------------------------------------------------------------
    // updateVis
    // -----------------------------------------------------------------------
    updateVis() {
        const vis = this;
        const t = d3.transition().duration(600);
        vis.rows = HeadStartChart.VIEWS[vis.display].map(id => vis.byId.get(id));
        vis.y.domain(vis.rows.map(d => d.id));
        vis.bandGroup.selectAll("rect").remove();

        const color = d => d.id === "placebo" ? "var(--jobs-control)" : "var(--jobs-offered)";
        const rowY = d => vis.y(d.id) + vis.y.bandwidth() / 2;

        const rowG = vis.rowsGroup.selectAll(".hs-row")
            .data(vis.rows, d => d.id)
            .join(
                enter => {
                    const g = enter.append("g").attr("class", "hs-row")
                        .attr("opacity", 0)
                        .attr("transform", d => `translate(0,${rowY(d)})`);
                    g.append("line").attr("class", "hs-whisker");
                    g.append("circle").attr("class", "hs-dot rung-dot").attr("r", 7);
                    g.append("text").attr("class", "hs-row-label").attr("text-anchor", "end").attr("x", -14).attr("y", -2);
                    g.append("text").attr("class", "hs-row-note").attr("text-anchor", "end").attr("x", -14).attr("y", 14);
                    g.append("text").attr("class", "hs-end-label annotation-strong").attr("x", vis.width + 12).attr("y", 4);
                    return g;
                },
                update => update,
                exit => exit.transition(t).attr("opacity", 0).remove()
            );

        rowG.transition(t).attr("opacity", 1).attr("transform", d => `translate(0,${rowY(d)})`);
        rowG.select(".hs-whisker")
            .attr("x1", d => vis.x(d.low)).attr("x2", d => vis.x(d.high)).attr("y1", 0).attr("y2", 0)
            .attr("stroke", color);
        rowG.select(".hs-dot").attr("cx", d => vis.x(d.estimate_pts)).attr("cy", 0).attr("fill", color);
        // Row labels and notes wrap to fit the left margin, stacked as one block centered on the row
        rowG.each(function (d) {
            const g = d3.select(this);
            const maxW = vis.margin.left - 20;
            const labelSel = g.select(".hs-row-label"), noteSel = g.select(".hs-row-note");
            const labelLines = HeadStartChart.wrapLines(labelSel, d.label, maxW);
            const noteLines = vis.small ? [] : HeadStartChart.wrapLines(noteSel, d.note, maxW);
            const LABEL_H = 17, NOTE_H = 14;
            let y = -(labelLines.length * LABEL_H + noteLines.length * NOTE_H) / 2 + 13;   // first baseline
            labelLines.forEach(line => { labelSel.append("tspan").attr("x", -14).attr("y", y).text(line); y += LABEL_H; });
            noteLines.forEach(line => { noteSel.append("tspan").attr("x", -14).attr("y", y).text(line); y += NOTE_H; });
        });
        rowG.select(".hs-end-label").text(d => HeadStartChart.sign(d.estimate_pts) + (vis.small ? "" : " pts"));

        // Legend
        d3.select("#" + vis.legendElement).html(
            `<span class="legend-item"><span class="swatch" style="background:var(--jobs-offered)"></span>Children whose grandmothers did not finish high school</span>` +
            (vis.display === "all"
                ? `<span class="legend-item"><span class="swatch" style="background:var(--jobs-control)"></span>Placebo: grandmothers finished more than high school</span>`
                : "") +
            `<span class="legend-item"><span class="legend-line" style="background:var(--text-muted)"></span>95% confidence range</span>`);
    }

    // -----------------------------------------------------------------------
    // Hover: highlight the nearest row and show its numbers
    // -----------------------------------------------------------------------
    onHover(event) {
        const vis = this;
        const [, my] = d3.pointer(event);
        const mid = r => vis.y(r.id) + vis.y.bandwidth() / 2;
        const d = vis.rows.reduce((best, r) => Math.abs(mid(r) - my) < Math.abs(mid(best) - my) ? r : best);

        vis.bandGroup.selectAll("rect")
            .data([d])
            .join("rect")
            .attr("class", "hs-row-band")
            .attr("x", 0).attr("width", vis.width)
            .attr("y", vis.y(d.id) - 6).attr("height", vis.y.bandwidth() + 12);

        const f = HeadStartChart.sign;
        showTooltip(event,
            `<div class="tt-title">${d.label}</div><div class="tt-note">${d.note}</div>` +
            tooltipRow("var(--jobs-offered)", "Change", `${f(d.estimate_pts)} points`) +
            tooltipRow(null, "95% range", `${f(d.low)} to ${f(d.high)}`) +
            tooltipRow(null, "Clear of no change?", d.clear ? "Yes" : "No: the range includes 0") +
            (d.mean_pts == null ? "" : tooltipRow(null, "Group average", `${d.mean_pts.toFixed(1)}%`)));
    }
}

HeadStartChart.VIEWS = {
    all:    ["all", "placebo"],
    gender: ["all", "male", "female"],
    race:   ["all", "black", "nonblack"]
};
