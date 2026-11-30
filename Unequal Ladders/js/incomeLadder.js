/* ==========================================================================
   IncomeLadder - Functional vis #1 + our NOVEL VIEW ("equivalent rung")
   --------------------------------------------------------------------------
   Line chart: parent income percentile (x) vs. adult outcome (y), one line per
   race (Black and White only: the two groups published for every outcome;
   all five races are compared in a separate chart in Insight 3). The y-axis
   can switch between household income and incarceration, and the gender can
   switch between all children / boys / girls.

   Equivalent rung: hovering a point on one race's line draws a horizontal
   line to where each other race's line reaches the SAME adult outcome, and
   labels that parent percentile. e.g. "A Black child from the 75th percentile
   reaches the same household income as a White child from the 24th."
   Click to pin a rung so it stays when the mouse leaves.
   ========================================================================== */

class IncomeLadder {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.data = data;
        this.legendElement = options.legendElement;
        this.rungElement = options.rungElement;

        // Chart state, changed by the buttons in main.js
        this.measure = "hh_income";        // "hh_income" or "incarceration_pct"
        this.gender = "pooled";            // "pooled", "male", "female"

        // Pinned rung. Start with the hook comparison pinned so readers see
        // the novel view without having to discover the hover first.
        this.pinned = { race: "black", pctile: 75 };

        this.initVis();
    }

    // -----------------------------------------------------------------------
    // initVis: create the SVG, scales, axes, and layers (runs once, and again on resize)
    // -----------------------------------------------------------------------
    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        const small = fullWidth < 560;

        vis.margin = { top: 20, right: small ? 96 : 116, bottom: 52, left: small ? 52 : 70 };
        vis.width = Math.max(fullWidth - vis.margin.left - vis.margin.right, 50);   // never negative
        vis.height = (small ? 300 : 420) - vis.margin.top - vis.margin.bottom;

        vis.svg = d3.select(container).append("svg")
            .attr("width", fullWidth)
            .attr("height", vis.height + vis.margin.top + vis.margin.bottom)
            .append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        // Scales: x is fixed (1-100), y domain is set in updateVis
        vis.x = d3.scaleLinear().domain([1, 100]).range([0, vis.width]);
        vis.y = d3.scaleLinear().range([vis.height, 0]);

        // Line generator
        vis.line = d3.line()
            .x(d => vis.x(d.pctile))
            .y(d => vis.y(d.value))
            .curve(d3.curveLinear);   // straight segments, so rung points sit exactly on the line

        // Layers, drawn in this order (back to front)
        vis.gridGroup = vis.svg.append("g").attr("class", "grid");
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis")
            .attr("transform", `translate(0,${vis.height})`);
        vis.yAxisGroup = vis.svg.append("g").attr("class", "axis y-axis");
        vis.lineGroup = vis.svg.append("g");
        vis.labelGroup = vis.svg.append("g");
        vis.rungGroup = vis.svg.append("g");
        vis.hookGroup = vis.svg.append("g");   // rings around the two children from the opening

        // Axis titles (with units)
        vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.width / 2).attr("y", vis.height + 42)
            .attr("text-anchor", "middle")
            .text(small ? "Parents' income percentile (1 = poorest)" : PARENT_AXIS);
        vis.yTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("transform", "rotate(-90)")
            .attr("x", -vis.height / 2).attr("y", -vis.margin.left + 16)
            .attr("text-anchor", "middle");

        // Transparent rectangle on top that captures mouse events for the rung
        vis.svg.append("rect")
            .attr("width", vis.width).attr("height", vis.height)
            .attr("fill", "transparent")
            .style("cursor", "crosshair")
            .on("mousemove", event => vis.onHover(event))
            .on("mouseleave", () => vis.drawRung(vis.pinned))
            .on("click", event => vis.onClick(event));

        vis.wrangleData();
    }

    // Redraw from scratch at a new width (state is kept on `this`)
    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    // -----------------------------------------------------------------------
    // wrangleData: filter to the selected measure + gender, one series per race
    // -----------------------------------------------------------------------
    wrangleData() {
        const vis = this;

        // Rows for this gender that have a value for this measure
        const rows = vis.data.filter(d => d.gender === vis.gender && d[vis.measure] !== null);

        // Group into one array per race: [{race, values: [{pctile, value}, ...]}]
        const byRace = d3.group(rows, d => d.race);

        vis.series = BW
            .filter(r => byRace.has(r))
            .map(race => ({
                race: race,
                values: byRace.get(race)
                    .map(d => ({ pctile: d.par_pctile, value: d[vis.measure] }))
                    .sort((a, b) => a.pctile - b.pctile)
            }));

        // If the pinned race is no longer drawn, drop the pin
        if (vis.pinned && !vis.series.some(s => s.race === vis.pinned.race)) vis.pinned = null;

        vis.updateVis();
    }

    // -----------------------------------------------------------------------
    // updateVis: draw axes, lines, labels, legend, and the current rung
    // -----------------------------------------------------------------------
    updateVis() {
        const vis = this;
        const isIncome = vis.measure !== "incarceration_pct";
        const t = d3.transition().duration(600);

        // Y domain from 0 to the max of the visible lines
        const maxValue = d3.max(vis.series, s => d3.max(s.values, d => d.value)) || 1;
        vis.y.domain([0, maxValue * 1.05]).nice();

        // Axes and grid
        vis.xAxisGroup.call(d3.axisBottom(vis.x).tickValues([1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]).tickSizeOuter(0));
        const yFormat = isIncome ? (d => "$" + d / 1000 + "k") : (d => d + "%");
        vis.yAxisGroup.transition(t).call(d3.axisLeft(vis.y).ticks(6).tickFormat(yFormat).tickSizeOuter(0));
        vis.gridGroup.transition(t).call(d3.axisLeft(vis.y).ticks(6).tickSize(-vis.width).tickFormat(""));
        vis.yTitle.text(MEASURES[vis.measure].axis);

        // Lines (one path per race, keyed by race so colors never shuffle)
        vis.lineGroup.selectAll(".series-line")
            .data(vis.series, d => d.race)
            .join(
                enter => enter.append("path").attr("class", "series-line")
                    .attr("stroke", d => RACE_INFO[d.race].color)
                    .attr("d", d => vis.line(d.values))
                    .attr("opacity", 0)
                    .call(e => e.transition(t).attr("opacity", 1)),
                update => update.call(u => u.transition(t).attr("d", d => vis.line(d.values))),
                exit => exit.remove()
            );

        // Direct labels at the right end of each line (race + raw value at the
        // last published percentile), nudged apart if they overlap
        const labels = vis.series.map(s => {
            const last = s.values[s.values.length - 1];
            return { race: s.race, y: vis.y(last.value), value: last.value };
        }).sort((a, b) => a.y - b.y);
        for (let i = 1; i < labels.length; i++) {
            if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
        }
        vis.labelGroup.selectAll(".direct-label")
            .data(labels, d => d.race)
            .join("text")
            .attr("class", "direct-label")
            .attr("x", vis.width + 8)
            .attr("dy", "0.35em")
            .text(d => `${RACE_INFO[d.race].label} ${fmtMeasure(vis.measure, d.value)}`)
            .transition(t)
            .attr("y", d => d.y);

        vis.renderLegend();

        vis.drawRung(vis.pinned);
        vis.drawHookChildren(t);
    }

    // Ring the two children from the opening (Black, 75th; White, 25th) whenever
    // the chart shows household income for everyone, so the story's first image
    // reappears on the chart. The caption in index.html explains the rings.
    drawHookChildren(t) {
        const vis = this;
        const show = vis.measure === "hh_income" && vis.gender === "pooled";
        const points = !show ? [] : [{ race: "black", pctile: 75 }, { race: "white", pctile: 25 }]
            .map(p => {
                const s = vis.series.find(s => s.race === p.race);
                const v = s && s.values.find(d => d.pctile === p.pctile);
                return v ? { ...p, value: v.value } : null;
            })
            .filter(Boolean);

        vis.hookGroup.selectAll(".hook-ring")
            .data(points, d => d.race)
            .join(enter => enter.append("circle").attr("class", "hook-ring").attr("r", 11)
                .attr("cx", d => vis.x(d.pctile)).attr("cy", d => vis.y(d.value)))
            .attr("stroke", d => RACE_INFO[d.race].color)
            .transition(t)
            .attr("cx", d => vis.x(d.pctile)).attr("cy", d => vis.y(d.value));

        // Say on the chart itself what each open circle is
        vis.hookGroup.selectAll(".hook-ring-label")
            .data(points, d => d.race)
            .join("text")
            .attr("class", "hook-ring-label")
            .attr("fill", d => RACE_INFO[d.race].color)
            .attr("text-anchor", "middle")
            .text(d => `○ ${RACE_INFO[d.race].label} child from the opening (${ordinal(d.pctile)})`)
            .attr("x", d => vis.x(d.pctile))
            .attr("y", d => vis.y(d.value) - 30);
    }

    // Legend: one line per race, with the gender icon when men or women are shown
    renderLegend() {
        const vis = this;
        d3.select("#" + vis.legendElement).html(BW.map(r =>
            `<span class="legend-item"><span class="legend-line" style="background:${RACE_INFO[r].color}"></span>` +
            `${genderIconHTML(vis.gender, RACE_INFO[r].color)}${RACE_INFO[r].label} ${GENDER_PLURAL[vis.gender]}</span>`
        ).join("") + (vis.measure === "hh_income" && vis.gender === "pooled"
            ? `<span class="legend-item"><span class="legend-ring"></span>Open circles: the two children from the opening</span>`
            : ""));
    }

    // -----------------------------------------------------------------------
    // Novel view: equivalent rung
    // -----------------------------------------------------------------------

    // Which line is the mouse closest to (vertically), at which percentile?
    findNearest(event) {
        const vis = this;
        const [mx, my] = d3.pointer(event);
        const pctile = Math.max(1, Math.min(100, Math.round(vis.x.invert(mx))));
        let best = null;
        vis.series.forEach(s => {
            const point = s.values.find(d => d.pctile === pctile);
            if (!point) return;
            const dist = Math.abs(vis.y(point.value) - my);
            if (!best || dist < best.dist) best = { race: s.race, pctile, dist };
        });
        return best;
    }

    onHover(event) {
        const nearest = this.findNearest(event);
        if (nearest) this.drawRung(nearest);
    }

    onClick(event) {
        const nearest = this.findNearest(event);
        if (!nearest) return;
        // Clicking the pinned point again un-pins it
        const same = this.pinned && this.pinned.race === nearest.race && this.pinned.pctile === nearest.pctile;
        this.pinned = same ? null : { race: nearest.race, pctile: nearest.pctile };
        this.drawRung(this.pinned);
    }

    // Find the parent percentile where a line first reaches `target`.
    // Walks along the line and linearly interpolates inside the segment that
    // crosses the target. Returns null if the line never reaches it.
    static equivalentPercentile(values, target) {
        for (let i = 0; i < values.length - 1; i++) {
            const a = values[i], b = values[i + 1];
            if (a.value === target) return a.pctile;
            if ((a.value - target) * (b.value - target) < 0) {
                return a.pctile + (target - a.value) / (b.value - a.value) * (b.pctile - a.pctile);
            }
        }
        const last = values[values.length - 1];
        return last.value === target ? last.pctile : null;
    }

    // A point on a line: a dot for all children, a boy / girl icon in the race color otherwise
    drawMark(x, y, race, r) {
        const vis = this;
        if (vis.gender === "pooled") {
            vis.rungGroup.append("circle").attr("class", "rung-dot")
                .attr("cx", x).attr("cy", y).attr("r", r).attr("fill", RACE_INFO[race].color);
        } else {
            appendGenderIcon(vis.rungGroup, vis.gender, r * 4.2)
                .attr("transform", `translate(${x},${y})`)
                .attr("fill", RACE_INFO[race].color);
        }
    }

    drawRung(selection) {
        const vis = this;
        vis.rungGroup.selectAll("*").remove();
        const panel = d3.select("#" + vis.rungElement);

        if (!selection) {
            panel.html(`<p class="rung-hint">Hover over any line to compare rungs. Click to pin one.</p>`);
            return;
        }

        const source = vis.series.find(s => s.race === selection.race);
        if (!source) return;
        const sourcePoint = source.values.find(d => d.pctile === selection.pctile);
        if (!sourcePoint) return;
        const v = sourcePoint.value;
        const yPos = vis.y(v);

        // Compute the matching percentile on every other visible line
        const targets = vis.series
            .filter(s => s.race !== source.race)
            .map(s => ({
                race: s.race,
                pctile: IncomeLadder.equivalentPercentile(s.values, v),
                min: d3.min(s.values, d => d.value),
                max: d3.max(s.values, d => d.value)
            }));

        // Horizontal rung lines + drop lines down to the x-axis
        targets.filter(d => d.pctile !== null).forEach(d => {
            vis.rungGroup.append("line").attr("class", "rung-line")
                .attr("x1", vis.x(sourcePoint.pctile)).attr("x2", vis.x(d.pctile))
                .attr("y1", yPos).attr("y2", yPos);
            vis.rungGroup.append("line").attr("class", "rung-drop")
                .attr("x1", vis.x(d.pctile)).attr("x2", vis.x(d.pctile))
                .attr("y1", yPos).attr("y2", vis.height);
            vis.drawMark(vis.x(d.pctile), yPos, d.race, 5);
            vis.rungGroup.append("text").attr("class", "rung-label")
                .attr("x", vis.x(d.pctile)).attr("y", yPos - 10)
                .attr("text-anchor", "middle")
                .text(ordinal(Math.round(d.pctile)));
        });

        // Source point
        vis.rungGroup.append("line").attr("class", "rung-drop")
            .attr("x1", vis.x(sourcePoint.pctile)).attr("x2", vis.x(sourcePoint.pctile))
            .attr("y1", yPos).attr("y2", vis.height);
        vis.drawMark(vis.x(sourcePoint.pctile), yPos, source.race, 6);
        vis.rungGroup.append("text").attr("class", "rung-label")
            .attr("x", vis.x(sourcePoint.pctile)).attr("y", yPos + 20)
            .attr("text-anchor", "middle")
            .text(`${ordinal(sourcePoint.pctile)} · ${fmtMeasure(vis.measure, v)}`);

        // ---- Sentence read-out ----
        const noun = GENDER_NOUN[vis.gender];
        const phrase = MEASURES[vis.measure].phrase;
        const article = w => /^[AEIOU]/.test(w) ? "An" : "A";
        const srcLabel = RACE_INFO[source.race].label;
        const swatch = r => vis.gender === "pooled"
            ? `<span class="swatch" style="background:${RACE_INFO[r].color}"></span>`
            : genderIconHTML(vis.gender, RACE_INFO[r].color);

        let html = `<p>${swatch(source.race)} <strong>${article(srcLabel)} ${srcLabel} ${noun}</strong> whose parents were at the
            <strong>${ordinal(sourcePoint.pctile)}</strong> percentile: ${phrase} of <strong>${fmtMeasure(vis.measure, v)}</strong>.</p>`;

        targets.forEach(d => {
            const label = RACE_INFO[d.race].label;
            if (d.pctile === null) {
                const where = v > d.max ? "higher than" : "lower than";
                html += `<p>${swatch(d.race)} ${label} ${GENDER_PLURAL[vis.gender]}
                    never reach this level: it is ${where} their outcome at every parent percentile
                    (${fmtMeasure(vis.measure, d.min)}–${fmtMeasure(vis.measure, d.max)}).</p>`;
            } else {
                const q = Math.round(d.pctile);
                const diff = sourcePoint.pctile - q;
                const shift = diff === 0 ? "the same rung"
                    : `${Math.abs(diff)} percentile${Math.abs(diff) === 1 ? "" : "s"} ${diff > 0 ? "lower" : "higher"}`;
                html += `<p>${swatch(d.race)} Same ${phrase} as ${article(label).toLowerCase()} <strong>${label} ${noun}</strong>
                    from the <strong>${ordinal(q)}</strong> percentile (${shift}).</p>`;
            }
        });
        if (vis.pinned && selection === vis.pinned) html += `<p class="rung-hint">Pinned. Click the same point again to unpin.</p>`;
        panel.html(html);
    }
}
