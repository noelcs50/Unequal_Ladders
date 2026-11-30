/* ==========================================================================
   CountyScatter - county explorer scatterplot (rebuilt from Gender Gap Visual 1 & 2)
   --------------------------------------------------------------------------
   Each dot is a county.
     x = the selected group's share of all children in the county
     y = share of that group's men (or women) incarcerated in 2010
   Controls (wired in main.js): race (Black / White) and boys/girls.
   The pinned county is drawn as a bigger solid black dot (critique: a ring
   around the dot was too easy to miss).
   After user testing we cut this from eight controls to four, then (declutter
   pass) to two: the threshold slider and the 25th/75th toggle are gone.
   Parents are at the 25th percentile, the same as the county map, and the
   shaded corner's cutoff is the average rate for the group shown.
   Groups with fewer than MIN_N children are always hidden (too noisy).

   From Visual 1: the shaded "zone" (group is under half of the county's
   children AND its rate is above average) and the count of counties
   in it; click a county to pin it.
   From Visual 2: drag a box to select counties; the gender-gap chart
   (CountyGenderGap) recalculates for just those counties.

   Callbacks passed in options:
     onHover(county | null)   - a county was hovered / un-hovered (or pinned)
     onBrush(Set | null)      - the brushed set of counties changed
     onPin(county | null)     - a county was pinned / unpinned here (the map outlines it)
   ========================================================================== */

class CountyScatter {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.data = data;
        this.statElement = options.statElement;
        this.onHover = options.onHover || (() => {});
        this.onBrush = options.onBrush || (() => {});
        this.onPin = options.onPin || (() => {});

        // State, changed by the controls in main.js
        this.race = "black";      // "black" or "white"
        this.gender = "male";     // "male", "female"
        this.pctile = 25;         // parents' income percentile (fixed, as on the county map)
        this.threshold = null;    // = the average rate, set in wrangleData
        this.pinned = null;       // pinned county (clicked)
        this.selection = null;    // Set of brushed counties, or null

        this.initVis();
    }

    static MIN_N = 100;

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        const small = fullWidth < 560;
        vis.small = small;

        vis.margin = { top: 16, right: 20, bottom: 52, left: small ? 52 : 64 };
        vis.width = Math.max(fullWidth - vis.margin.left - vis.margin.right, 50);   // never negative
        vis.height = (small ? 320 : 440) - vis.margin.top - vis.margin.bottom;

        vis.svg = d3.select(container).append("svg")
            .attr("width", fullWidth)
            .attr("height", vis.height + vis.margin.top + vis.margin.bottom)
            .append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        vis.x = d3.scaleLinear().domain([0, 1]).range([0, vis.width]);
        vis.y = d3.scaleLinear().range([vis.height, 0]);

        // Layers (back to front)
        vis.zone = vis.svg.append("rect").attr("class", "zone").attr("fill", "var(--zone)");
        vis.gridGroup = vis.svg.append("g").attr("class", "grid");
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis")
            .attr("transform", `translate(0,${vis.height})`);
        vis.yAxisGroup = vis.svg.append("g").attr("class", "axis y-axis");
        vis.halfLine = vis.svg.append("line").attr("class", "ref-line")
            .attr("x1", vis.x(0.5)).attr("x2", vis.x(0.5)).attr("y1", 0).attr("y2", vis.height);
        vis.halfLabel = vis.svg.append("text").attr("class", "annotation")
            .attr("x", vis.x(0.5) + 5).attr("y", 12);
        vis.thrLine = vis.svg.append("line").attr("class", "ref-line").attr("x1", 0).attr("x2", vis.width);
        vis.thrLabel = vis.svg.append("text").attr("class", "annotation").attr("text-anchor", "end").attr("x", vis.width);
        vis.dotGroup = vis.svg.append("g");

        // Axis titles
        vis.xTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.width / 2).attr("y", vis.height + 42).attr("text-anchor", "middle");
        vis.yTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("transform", "rotate(-90)")
            .attr("x", -vis.height / 2).attr("y", -vis.margin.left + 14)
            .attr("text-anchor", "middle");

        // Brush on top: drag to select counties. Hover/click are handled on the
        // brush overlay too, by finding the nearest dot (Delaunay, as in Visual 2).
        vis.brush = d3.brush()
            .extent([[0, 0], [vis.width, vis.height]])
            .on("brush end", event => vis.onBrushEvent(event));
        vis.brushGroup = vis.svg.append("g").attr("class", "brush").call(vis.brush);
        vis.brushGroup
            .on("mousemove.tip", event => vis.onPointerMove(event))
            .on("mouseleave.tip", () => { hideTooltip(); vis.setHover(null); });

        // Pinned county: a bigger solid black dot, drawn above the brush so it stays visible
        vis.pinRing = vis.svg.append("circle").attr("class", "pin-dot").attr("r", 8).style("display", "none");

        // A fresh chart starts with nothing brushed
        vis.selection = null;
        vis.onBrush(null);

        vis.wrangleData();
    }

    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    // Column name for the current race / gender / percentile
    rateKey() { return `jail_${this.race}_${this.gender}_p${this.pctile}`; }

    wrangleData() {
        const vis = this;
        const rate = vis.rateKey();
        const share = `share_${vis.race}`;
        const n = `n_${vis.race}_${vis.gender}`;

        // Counties with a share and a rate for this group (and enough children, if hiding small groups)
        vis.displayData = vis.data
            .filter(d => d[share] !== null && d[rate] !== null)
            // The pinned county stays visible even if its group is small, so a county
            // picked on the map always shows up here
            .filter(d => (d[n] || 0) >= CountyScatter.MIN_N || d === vis.pinned)
            .map(d => ({ county: d, x: d[share], y: d[rate], n: d[n] || 0 }));

        // Reference point for the threshold: average rate over the counties shown,
        // weighted by the number of children in the group
        const weight = d3.sum(vis.displayData, p => p.n);
        vis.average = weight ? d3.sum(vis.displayData, p => p.y * p.n) / weight : null;
        // The shaded corner's cutoff: "above average" needs no extra explanation
        vis.threshold = vis.average === null ? Infinity : vis.average;

        // A new set of dots means the old brush box no longer applies
        if (vis.selection) vis.brushGroup.call(vis.brush.move, null);
        if (vis.pinned && !vis.displayData.some(p => p.county === vis.pinned)) {
            vis.pinned = null;
            vis.onPin(null);
        }

        vis.updateVis();
    }

    // Is a point in the shaded zone (minority + above threshold)?
    inZone(p) { return p.x < 0.5 && p.y > this.threshold; }

    updateVis() {
        const vis = this;
        const race = RACE_INFO[vis.race].label;
        const who = GENDER_PLURAL[vis.gender];

        // Y domain: fit to the 99th percentile so a few extreme counties don't flatten
        // everything; points above the top are drawn at the top edge (tooltip shows real value).
        const q99 = d3.quantile(vis.displayData.map(p => p.y).sort(d3.ascending), 0.99) || 1;
        vis.y.domain([0, Math.max(q99 * 1.1, isFinite(vis.threshold) ? vis.threshold * 1.2 : 0)]).nice();
        vis.yTop = vis.y.domain()[1];

        vis.xAxisGroup.call(d3.axisBottom(vis.x).ticks(10, "%").tickSizeOuter(0));
        vis.yAxisGroup.call(d3.axisLeft(vis.y).ticks(6).tickFormat(d => d + "%").tickSizeOuter(0));
        vis.gridGroup.call(d3.axisLeft(vis.y).ticks(6).tickSize(-vis.width).tickFormat(""));
        vis.xTitle.text(`${race} children's share of all children in the county`);
        vis.yTitle.text(vis.small ? `% of ${race} ${who} incarcerated (2010)` : `Adult outcome: % of ${race} ${who} incarcerated in 2010`);

        // Shaded zone + threshold line
        const thrY = vis.y(Math.min(vis.threshold, vis.yTop));
        vis.zone.attr("x", 0).attr("width", vis.x(0.5)).attr("y", 0).attr("height", thrY);
        vis.thrLine.attr("y1", thrY).attr("y2", thrY);
        vis.thrLabel.attr("y", thrY - 5).text(`average: ${fmtPct(vis.threshold)}`);
        vis.halfLabel.text(vis.small ? "half" : `${race} children are half`);

        // Dots: in-zone counties use the race color, others are gray. Zone dots drawn last (on top).
        const sorted = vis.displayData.slice().sort((a, b) => vis.inZone(a) - vis.inZone(b));
        vis.cy = p => vis.y(Math.min(p.y, vis.yTop));
        vis.dotGroup.selectAll(".county-dot")
            .data(sorted, p => p.county.fips)
            .join("circle")
            .attr("class", "county-dot")
            .attr("r", 3.2)
            .attr("cx", p => vis.x(p.x))
            .attr("cy", vis.cy)
            .attr("fill", p => vis.inZone(p) ? RACE_INFO[vis.race].color : "var(--dot)")
            .attr("fill-opacity", p => vis.inZone(p) ? 0.9 : 0.6);
        vis.applySelectionStyle();

        // Nearest-dot lookup for hover/click
        vis.delaunay = d3.Delaunay.from(vis.displayData, p => vis.x(p.x), vis.cy);

        vis.drawPin();

        // Summary sentence (from Visual 1). Its colored count doubles as the legend:
        // colored dots = the shaded corner, gray dots = every other county.
        const nZone = vis.displayData.filter(p => vis.inZone(p)).length;
        vis.nZone = nZone;   // read by the takeaway card
        const color = RACE_INFO[vis.race].color;
        let html = `In <strong style="color:${color}">${nZone.toLocaleString()} of ${vis.displayData.length.toLocaleString()} counties</strong> ` +
            `(colored dots), ${race} children are a minority <em>and</em> ${race} ${who} are incarcerated as adults more often than the ` +
            `${vis.average === null ? "" : fmtPct(vis.average) + " "}average.`;
        if (vis.selection) html += ` <span class="muted">· ${vis.selection.size.toLocaleString()} counties selected.</span>`;
        d3.select("#" + vis.statElement).html(html);
    }

    // Dim dots outside the brushed box
    applySelectionStyle() {
        const vis = this;
        vis.dotGroup.selectAll(".county-dot")
            .attr("opacity", p => !vis.selection || vis.selection.has(p.county) ? 1 : 0.15);
    }

    drawPin() {
        const vis = this;
        const p = vis.pinned && vis.displayData.find(q => q.county === vis.pinned);
        vis.pinRing.style("display", p ? null : "none");
        if (p) vis.pinRing.attr("cx", vis.x(p.x)).attr("cy", vis.cy(p));
    }

    // ---- Interaction ----

    nearest(event) {
        const vis = this;
        const [px, py] = d3.pointer(event, vis.svg.node());
        const i = vis.delaunay.find(px, py);
        const p = vis.displayData[i];
        if (!p || Math.hypot(vis.x(p.x) - px, vis.cy(p) - py) > 12) return null;
        return p;
    }

    onPointerMove(event) {
        const vis = this;
        const p = vis.nearest(event);
        if (!p) { hideTooltip(); vis.setHover(null); return; }
        const d = p.county, race = RACE_INFO[vis.race].label, pc = vis.pctile;
        const m = d[`jail_${vis.race}_male_p${pc}`], w = d[`jail_${vis.race}_female_p${pc}`];
        showTooltip(event,
            `<div class="tt-title">${d.name}</div>` +
            `<div class="tt-note">Adults whose parents were at the ${ordinal(pc)} percentile</div>` +
            tooltipRow(null, `${race} share of children`, d3.format(".0%")(p.x)) +
            tooltipRow(RACE_INFO[vis.race].color, `${race} boys incarcerated as adults`, m === null ? "–" : fmtPct(m)) +
            tooltipRow(null, `${race} girls incarcerated as adults`, w === null ? "–" : fmtPct(w)) +
            tooltipRow(null, `${race} ${GENDER_PLURAL[vis.gender]} in sample`, d[`n_${vis.race}_${vis.gender}`] == null ? "–" : d3.format(",")(d[`n_${vis.race}_${vis.gender}`])) +
            `<div class="tt-hint">${d === vis.pinned ? "Click to unpin" : "Click to pin"}</div>`);
        vis.setHover(d);
    }

    // Hovering shows a county; leaving falls back to the pinned county
    setHover(county) {
        if (county === this.hovered) return;
        this.hovered = county;
        this.onHover(county || this.pinned);
    }

    onBrushEvent(event) {
        const vis = this;
        const sel = event.selection;

        // A click without dragging ends with no selection: treat it as pin / unpin
        if (event.type === "end" && !sel && event.sourceEvent && event.sourceEvent.type === "mouseup") {
            const p = vis.nearest(event.sourceEvent);
            vis.pinned = p && p.county !== vis.pinned ? p.county : null;
            vis.drawPin();
            vis.onHover(vis.hovered || vis.pinned);
            vis.onPin(vis.pinned);
        }

        if (!sel) {
            vis.selection = null;
        } else {
            const [[x0, y0], [x1, y1]] = sel;
            vis.selection = new Set(vis.displayData
                .filter(p => vis.x(p.x) >= x0 && vis.x(p.x) <= x1 && vis.cy(p) >= y0 && vis.cy(p) <= y1)
                .map(p => p.county));
        }
        vis.applySelectionStyle();
        vis.onBrush(vis.selection);
        // Redraw once the drag ends so the summary sentence shows the selected count
        if (event.type === "end") vis.updateVis();
    }

    // Pin a county by FIPS code (from the county map), or unpin with null.
    // Returns false if the county has no dot for the current race / gender / percentile.
    pinCounty(fips) {
        const vis = this;
        vis.pinned = (fips && vis.data.find(d => d.fips === fips)) || null;
        const wanted = vis.pinned;
        vis.wrangleData();   // re-filters (keeping the pinned county) and redraws the pin ring
        vis.onHover(vis.hovered || vis.pinned);
        return !wanted || vis.pinned === wanted;
    }

    clearSelection() { this.brushGroup.call(this.brush.move, null); }
}
