/* ==========================================================================
   CountyGenderGap - boys vs. girls incarceration (as adults) by race
   (rebuilt from the dumbbell() chart in Gender Gap Visual 1 & 2)
   --------------------------------------------------------------------------
   One row per group (Black, White, All children). Each row shows:
     man icon    = men's incarceration rate (value to the right)
     woman icon  = women's incarceration rate (value to the left)
     gray bar    = the difference between them
   After user testing: Hispanic was dropped (Black/White is the default
   comparison everywhere), restroom-style icons replace the dot/ring, and the
   men ÷ women ratio was replaced by the two raw percentages.
   Rates are averages over counties, weighted by the number of children.
   - With no counties brushed: all counties.
   - With counties brushed in CountyScatter: just those counties, plus a
     dashed "all counties" reference (from Visual 2).
   - Hovering / pinning a county adds a "this county" row (from Visual 1).
   Clicking a race row switches the scatterplot to that race.
   ========================================================================== */

class CountyGenderGap {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.data = data;
        this.titleElement = options.titleElement;
        this.onSelectRace = options.onSelectRace || (() => {});

        // State, changed through main.js / CountyScatter callbacks
        this.pctile = 25;
        this.race = "black";      // highlighted row (matches the scatterplot)
        this.selection = null;    // Set of counties, or null for all
        this.county = null;       // hovered or pinned county

        this.groups = ["black", "white", "pooled"];

        // FIXED x-axis (critique: it must not change while hovering counties):
        // 0 to the highest rate of any Black or White boy / girl group with at
        // least MIN_N children in any county. The rare pinned small county above
        // that is drawn at the edge with its real value printed.
        const rates = [];
        data.forEach(d => ["black", "white"].forEach(r => ["male", "female"].forEach(g => {
            const v = d[`jail_${r}_${g}_p${this.pctile}`], n = d[`n_${r}_${g}`];
            if (v !== null && n >= CountyScatter.MIN_N) rates.push(v);
        })));
        this.xMax = Math.ceil(d3.max(rates) / 5) * 5;

        this.initVis();
    }

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        const small = fullWidth < 560;
        vis.small = small;

        vis.rowHeight = 46;
        vis.margin = { top: 8, right: small ? 56 : 72, bottom: 44, left: small ? 132 : 150 };
        vis.width = Math.max(fullWidth - vis.margin.left - vis.margin.right, 50);   // never negative

        vis.svgRoot = d3.select(container).append("svg").attr("width", fullWidth);
        vis.svg = vis.svgRoot.append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        vis.x = d3.scaleLinear().range([0, vis.width]);
        vis.gridGroup = vis.svg.append("g").attr("class", "grid");
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis");
        vis.rowGroup = vis.svg.append("g");
        vis.xTitle = vis.svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle");

        vis.wrangleData();
    }

    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    // Weighted average of men's and women's rates for one group over a list of counties
    // (same method as weighted() in the prototypes: weights = number of children of that gender)
    weighted(counties, race) {
        const avg = gender => {
            const rate = `jail_${race}_${gender}_p${this.pctile}`, n = `n_${race}_${gender}`;
            let sum = 0, total = 0;
            counties.forEach(d => {
                if (d[rate] !== null && d[n]) { sum += d[rate] * d[n]; total += d[n]; }
            });
            return total ? sum / total : null;
        };
        return { m: avg("male"), w: avg("female") };
    }

    wrangleData() {
        const vis = this;
        const list = vis.selection ? [...vis.selection] : vis.data;

        vis.displayData = vis.groups.map(race => {
            const v = vis.weighted(list, race);
            const ref = vis.selection ? vis.weighted(vis.data, race) : null;   // "all counties" reference
            return {
                key: race,
                label: race === "pooled" ? "All children" : RACE_INFO[race].label + " children",
                color: race === "pooled" ? "var(--text-secondary)" : RACE_INFO[race].color,
                m: v.m, w: v.w,
                refM: ref && ref.m, refW: ref && ref.w,
                note: vis.selection ? `${list.length.toLocaleString()} selected counties` : "All counties"
            };
        });

        // Extra row for the hovered / pinned county (uses the scatterplot's race)
        if (vis.county) {
            const d = vis.county;
            vis.displayData.push({
                key: "county",
                label: "This county",
                color: RACE_INFO[vis.race].color,
                m: d[`jail_${vis.race}_male_p${vis.pctile}`],
                w: d[`jail_${vis.race}_female_p${vis.pctile}`],
                note: `${d.name} · ${RACE_INFO[vis.race].label} children`
            });
        }

        vis.updateVis();
    }

    updateVis() {
        const vis = this;
        const rows = vis.displayData;
        const height = rows.length * vis.rowHeight;

        vis.svgRoot.attr("height", height + vis.margin.top + vis.margin.bottom);

        // X domain: fixed (see constructor), never rescaled by hovering or brushing
        vis.x.domain([0, vis.xMax]);

        vis.xAxisGroup.attr("transform", `translate(0,${height})`)
            .call(d3.axisBottom(vis.x).ticks(6).tickFormat(d => d + "%").tickSizeOuter(0));
        vis.gridGroup.attr("transform", `translate(0,${height})`)
            .call(d3.axisBottom(vis.x).ticks(6).tickSize(-height).tickFormat(""));
        vis.xTitle.attr("x", vis.width / 2).attr("y", height + 38)
            .text(vis.small
                ? `% incarcerated in 2010 (parents at ${ordinal(vis.pctile)} pct.)`
                : `Adult outcome: % incarcerated in 2010 (parents at the ${ordinal(vis.pctile)} income percentile)`);

        if (vis.titleElement) {
            d3.select("#" + vis.titleElement).text(vis.selection
                ? `Boys vs. girls in the ${vis.selection.size.toLocaleString()} selected counties`
                : "Boys vs. girls, all counties");
        }

        const clamp0 = v => Math.max(0, Math.min(vis.xMax, v));

        // One <g> per row; rebuild contents each update (only a handful of rows)
        const row = vis.rowGroup.selectAll(".gap-row")
            .data(rows, d => d.key)
            .join("g")
            .attr("class", "gap-row")
            .attr("transform", (d, i) => `translate(0,${i * vis.rowHeight + vis.rowHeight / 2})`)
            .style("cursor", d => d.key === "county" || d.key === "pooled" ? "default" : "pointer");
        row.selectAll("*").remove();

        // Highlight band for the race shown in the scatterplot
        row.append("rect")
            .attr("x", -vis.margin.left).attr("y", -vis.rowHeight / 2 + 3)
            .attr("width", vis.width + vis.margin.left + vis.margin.right).attr("height", vis.rowHeight - 6)
            .attr("rx", 5)
            .attr("fill", d => d.key === vis.race ? "var(--zone)" : "transparent");

        // Row label
        row.append("text")
            .attr("class", d => d.key === vis.race ? "row-label active" : "row-label")
            .attr("x", -vis.margin.left + 8).attr("dy", "0.35em")
            .text(d => d.label);

        // Dashed "all counties" reference above the row (only when counties are brushed)
        const withRef = row.filter(d => d.refM != null && d.refW != null);
        withRef.append("line").attr("class", "ref-gap")
            .attr("x1", d => vis.x(clamp0(d.refW))).attr("x2", d => vis.x(clamp0(d.refM)))
            .attr("y1", -11).attr("y2", -11);
        withRef.append("text").attr("class", "annotation")
            .attr("x", d => vis.x(clamp0(d.refM)) + 6).attr("y", -8)
            .style("font-size", "10px")
            .text("all counties");

        // Gap bar, then a woman icon and a man icon in the group's color
        const both = row.filter(d => d.m != null && d.w != null);
        both.append("line").attr("class", "gap-bar")
            .attr("x1", d => vis.x(clamp0(d.w))).attr("x2", d => vis.x(clamp0(d.m)));
        row.filter(d => d.w != null).each(function (d) {
            appendGenderIcon(d3.select(this), "female", 22)
                .attr("class", "g-mark mark-women")
                .attr("transform", `translate(${vis.x(clamp0(d.w))},0)`)
                .attr("fill", d.color);
        });
        row.filter(d => d.m != null).each(function (d) {
            appendGenderIcon(d3.select(this), "male", 22)
                .attr("class", "g-mark mark-men")
                .attr("transform", `translate(${vis.x(clamp0(d.m))},0)`)
                .attr("fill", d.color);
        });

        // Raw numbers: women's rate left of the woman icon, men's rate right of the man icon
        row.filter(d => d.w != null).append("text")
            .attr("class", "annotation")
            .attr("text-anchor", "end")
            .attr("x", d => vis.x(clamp0(d.w)) - 12).attr("dy", "0.35em")
            .text(d => fmtPct(d.w));
        row.filter(d => d.m != null).append("text")
            .attr("class", "annotation-strong")
            .attr("x", d => vis.x(clamp0(d.m)) + 12).attr("dy", "0.35em")
            .text(d => (d.m > vis.xMax ? "▸ " : "") + fmtPct(d.m));

        row.filter(d => d.m == null && d.w == null).append("text")
            .attr("class", "annotation").attr("x", 0).attr("dy", "0.35em")
            .text("No estimate for this group here");

        // Tooltip + click to switch the scatterplot's race
        row.on("mousemove", (event, d) => showTooltip(event,
                `<div class="tt-title">${d.label}</div><div class="tt-note">${d.note}</div>` +
                tooltipRow(d.color, "Boys", d.m == null ? "–" : d3.format(".2f")(d.m) + "%") +
                tooltipRow(null, "Girls", d.w == null ? "–" : d3.format(".2f")(d.w) + "%") +
                tooltipRow(null, "Boys − girls", d.m == null || d.w == null ? "–" : fmtPP(d.m - d.w)) +
                (d.refM != null ? tooltipRow(null, "All counties: boys / girls", `${fmtPct(d.refM)} / ${fmtPct(d.refW)}`) : "")))
            .on("mouseleave", hideTooltip)
            .on("click", (event, d) => {
                if (d.key === "county" || d.key === "pooled") return;
                vis.onSelectRace(d.key);
            });
    }
}
