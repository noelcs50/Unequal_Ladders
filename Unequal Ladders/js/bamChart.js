/* ==========================================================================
   BamChart - "What has worked": Becoming a Man (BAM) randomized trials
   --------------------------------------------------------------------------
   Data: data/clean/bam_estimates.csv (Heller et al. 2017, QJE; Table IV)
   Each row is the change in arrests per 100 boys offered BAM vs. not offered
   (intent-to-treat). Dots are the estimate; lines are the 95% range
   (estimate +/- 1.96 x standard error, our calculation). Filled dot = the
   range excludes 0; hollow dot = the range includes 0.

   "Show" buttons: violent (by study and year), types (arrest type),
   after (program year vs. the year after, Study 1 only).
   ========================================================================== */

class BamChart {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.legendElement = options.legendElement;
        this.display = "violent";

        this.byId = new Map(data.map(d => {
            const low = d.estimate_per100 - 1.96 * d.se_per100;
            const high = d.estimate_per100 + 1.96 * d.se_per100;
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
        vis.height = vis.small ? 290 : 330;   // room for 5 rows; stays fixed across views

        vis.svg = d3.select(container).append("svg")
            .attr("width", fullWidth)
            .attr("height", vis.height + vis.margin.top + vis.margin.bottom)
            .append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        const ticks = d3.range(-18, 7, 6);
        vis.x = d3.scaleLinear().domain([-18, 6]).range([0, vis.width]);
        vis.y = d3.scaleBand().range([0, vis.height]).paddingInner(0.35).paddingOuter(0.15);

        vis.gridGroup = vis.svg.append("g").attr("class", "grid")
            .call(d3.axisBottom(vis.x).tickValues(ticks).tickSize(vis.height).tickFormat(""));
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis")
            .attr("transform", `translate(0,${vis.height})`)
            .call(d3.axisBottom(vis.x).tickValues(ticks)
                .tickFormat(v => v === 0 ? "0" : BamChart.sign(v, 0)).tickSizeOuter(0));
        vis.bandGroup = vis.svg.append("g");
        vis.svg.append("line").attr("class", "zero-line")
            .attr("x1", vis.x(0)).attr("x2", vis.x(0)).attr("y1", 0).attr("y2", vis.height);
        vis.rowsGroup = vis.svg.append("g");

        vis.svg.append("text").attr("class", "annotation")
            .attr("x", vis.x(0) - 6).attr("y", -12).attr("text-anchor", "end").text("← Fewer arrests");
        vis.svg.append("text").attr("class", "annotation")
            .attr("x", vis.x(0) + 6).attr("y", -12).text("More →");
        vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.width / 2).attr("y", vis.height + 46)
            .attr("text-anchor", "middle")
            .text(vis.small ? "Change per 100 boys" : "Change in arrests per 100 boys offered BAM");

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

    static sign(v, digits = 1) {
        return (v < 0 ? "−" : "+") + Math.abs(v).toFixed(digits);
    }

    updateVis() {
        const vis = this;
        const t = d3.transition().duration(600);
        vis.rows = BamChart.VIEWS[vis.display].map(id => vis.byId.get(id));
        vis.y.domain(vis.rows.map(d => d.id));
        vis.bandGroup.selectAll("rect").remove();

        const rowY = d => vis.y(d.id) + vis.y.bandwidth() / 2;
        const color = "var(--jobs-offered)";
        const noteText = d => [d.note, d.control_per100 != null ? `control ${d.control_per100.toFixed(1)}` : ""]
            .filter(Boolean).join(" · ");

        const rowG = vis.rowsGroup.selectAll(".bam-row")
            .data(vis.rows, d => d.id)
            .join(
                enter => {
                    const g = enter.append("g").attr("class", "bam-row")
                        .attr("opacity", 0)
                        .attr("transform", d => `translate(0,${rowY(d)})`);
                    g.append("line").attr("class", "bam-whisker");
                    g.append("circle").attr("class", "bam-dot rung-dot").attr("r", 7);
                    g.append("text").attr("class", "bam-row-label").attr("text-anchor", "end");
                    g.append("text").attr("class", "bam-row-note").attr("text-anchor", "end");
                    g.append("text").attr("class", "bam-end-label annotation-strong").attr("x", vis.width + 12).attr("y", 4);
                    return g;
                },
                update => update,
                exit => exit.transition(t).attr("opacity", 0).remove()
            );

        rowG.transition(t).attr("opacity", 1).attr("transform", d => `translate(0,${rowY(d)})`);
        rowG.select(".bam-whisker")
            .attr("x1", d => vis.x(d.low)).attr("x2", d => vis.x(d.high)).attr("y1", 0).attr("y2", 0)
            .attr("stroke", color);
        rowG.select(".bam-dot").attr("cx", d => vis.x(d.estimate_per100)).attr("cy", 0)
            .attr("fill", d => d.clear ? color : "var(--surface)")
            .attr("stroke", color).attr("stroke-width", 2.5);
        rowG.each(function (d) {
            const g = d3.select(this);
            const maxW = vis.margin.left - 20;
            const labelSel = g.select(".bam-row-label"), noteSel = g.select(".bam-row-note");
            const labelLines = BamChart.wrapLines(labelSel, d.label, maxW);
            const noteLines = vis.small ? [] : BamChart.wrapLines(noteSel, noteText(d), maxW);
            const LABEL_H = 17, NOTE_H = 14;
            let y = -(labelLines.length * LABEL_H + noteLines.length * NOTE_H) / 2 + 13;
            labelLines.forEach(line => { labelSel.append("tspan").attr("x", -14).attr("y", y).text(line); y += LABEL_H; });
            noteLines.forEach(line => { noteSel.append("tspan").attr("x", -14).attr("y", y).text(line); y += NOTE_H; });
        });
        rowG.select(".bam-end-label").text(d => BamChart.sign(d.estimate_per100));

        d3.select("#" + vis.legendElement).html(
            `<span class="legend-item"><span class="swatch" style="background:var(--jobs-offered)"></span>Filled dot: the 95% range excludes no change</span>` +
            `<span class="legend-item"><span class="swatch" style="background:var(--surface);border:2px solid var(--jobs-offered)"></span>Hollow dot: the range includes no change</span>` +
            `<span class="legend-item"><span class="legend-line" style="background:var(--text-muted)"></span>95% range</span>`);
    }

    onHover(event) {
        const vis = this;
        const [, my] = d3.pointer(event);
        const mid = r => vis.y(r.id) + vis.y.bandwidth() / 2;
        const d = vis.rows.reduce((best, r) => Math.abs(mid(r) - my) < Math.abs(mid(best) - my) ? r : best);

        vis.bandGroup.selectAll("rect")
            .data([d])
            .join("rect")
            .attr("class", "bam-row-band")
            .attr("x", 0).attr("width", vis.width)
            .attr("y", vis.y(d.id) - 6).attr("height", vis.y.bandwidth() + 12);

        const f = BamChart.sign;
        showTooltip(event,
            `<div class="tt-title">${d.label}</div><div class="tt-note">${d.note}</div>` +
            tooltipRow("var(--jobs-offered)", "Change", `${f(d.estimate_per100)} per 100 boys`) +
            tooltipRow(null, "95% range", `${f(d.low)} to ${f(d.high)}`) +
            tooltipRow(null, "Clear of no change?", d.clear ? "Yes" : "No: the range includes 0") +
            (d.control_per100 == null ? "" : tooltipRow(null, "Not offered BAM (per 100)", d.control_per100.toFixed(1))));
    }
}

BamChart.VIEWS = {
    violent: ["v_s1", "v_s2y1", "v_s2y2", "v_pool"],
    types:   ["t_violent", "t_property", "t_drug", "t_other", "t_total"],
    after:   ["a_v_during", "a_v_after", "a_t_during", "a_t_after"]
};
