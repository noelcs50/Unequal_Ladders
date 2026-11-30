/* ==========================================================================
   RankChart - Insight 4 (ranking race × gender groups)
   --------------------------------------------------------------------------
   Sorted horizontal bar chart ranking groups by an adult income measure at
   the chosen parent percentile. Rows slide to their new rank when the
   percentile or measure changes. Two separate charts (options.compare):
     - "gender": Black and White boys and girls (the only groups published
                 by gender). After the progress-book critiques, incarceration
                 is ALWAYS drawn as a second set of bars beside income (no
                 more incarceration button), so the reader sees that the
                 groups with the least income are the ones most often
                 incarcerated. Each row is marked with a boy / girl icon in
                 the race color.
     - "race":   all five races, boys and girls combined; household income
                 only (the only outcome published for all five). Shown as an
                 optional extra chart.
   ========================================================================== */

class RankChart {

    constructor(parentElement, data, options = {}) {
        this.parentElement = parentElement;
        this.data = data;
        this.legendElement = options.legendElement;
        this.noteElement = options.noteElement;

        this.compare = options.compare || "gender";   // "gender" or "race"
        this.measure = options.measure || "indiv_income";
        this.pctile = 25;
        this.showJail = this.compare === "gender";

        this.initVis();
    }

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);
        const fullWidth = container.getBoundingClientRect().width;
        const small = fullWidth < 560;
        vis.small = small;

        vis.rowHeight = 40;
        vis.margin = { top: 30, right: small ? 44 : 56, bottom: 48, left: small ? 118 : 140 };
        const inner = Math.max(fullWidth - vis.margin.left - vis.margin.right, 80);
        // Income panel on the left, incarceration panel on the right
        vis.panelGap = vis.showJail ? (small ? 52 : 64) : 0;
        vis.incomeW = vis.showJail ? Math.round(inner * 0.56) : inner;
        vis.jailW = vis.showJail ? Math.max(40, inner - vis.incomeW - vis.panelGap) : 0;
        vis.jailX0 = vis.incomeW + vis.panelGap;

        vis.svgRoot = d3.select(container).append("svg").attr("width", fullWidth);
        vis.svg = vis.svgRoot.append("g")
            .attr("transform", `translate(${vis.margin.left},${vis.margin.top})`);

        vis.x = d3.scaleLinear().range([0, vis.incomeW]);
        vis.xJail = d3.scaleLinear().range([0, vis.jailW]);
        vis.y = d3.scaleBand().padding(0.28);

        vis.gridGroup = vis.svg.append("g").attr("class", "grid");
        vis.xAxisGroup = vis.svg.append("g").attr("class", "axis x-axis");
        vis.incomeTitle = vis.svg.append("text").attr("class", "panel-title").attr("x", 0).attr("y", -12);
        if (vis.showJail) {
            vis.jailGrid = vis.svg.append("g").attr("class", "grid");
            vis.jailAxis = vis.svg.append("g").attr("class", "axis x-axis");
            vis.svg.append("text").attr("class", "panel-title incarc").attr("x", vis.jailX0).attr("y", -12)
                .text(vis.small ? "Incarcerated (2010)" : "…and % incarcerated as adults (2010)");
        }
        vis.barGroup = vis.svg.append("g");
        vis.xTitle = vis.svg.append("text").attr("class", "axis-title")
            .attr("x", vis.incomeW / 2).attr("text-anchor", "middle");

        // Legend: one swatch per race (boy / girl is shown by the icon in each row)
        d3.select("#" + vis.legendElement).html("")
            .selectAll(".legend-item")
            .data(vis.compare === "gender" ? BW : RACE_ORDER)
            .join("span")
            .attr("class", "legend-item")
            .html(r => vis.compare === "gender"
                ? `${genderIconHTML("male", RACE_INFO[r].color)}${genderIconHTML("female", RACE_INFO[r].color)}${RACE_INFO[r].label} boys / girls`
                : `<span class="swatch" style="background:${RACE_INFO[r].color}"></span>${RACE_INFO[r].long || RACE_INFO[r].label}`);

        vis.wrangleData();
    }

    resize() {
        d3.select("#" + this.parentElement).select("svg").remove();
        this.initVis();
    }

    wrangleData() {
        const vis = this;

        const inView = d => vis.compare === "race" ? d.gender === "pooled" : d.gender !== "pooled";
        const relevant = vis.data.filter(d => inView(d) && d[vis.measure] !== null);

        // Fixed x-domains across all percentiles, so moving the slider shows real
        // movement instead of a rescaled axis
        vis.xMax = d3.max(relevant, d => d[vis.measure]);
        vis.jailMax = d3.max(vis.data.filter(d => d.gender !== "pooled" && d.incarceration_pct !== null), d => d.incarceration_pct);

        vis.displayData = relevant
            .filter(d => d.par_pctile === vis.pctile)
            .map(d => ({
                id: d.race + "-" + d.gender,
                race: d.race,
                gender: d.gender,
                label: RACE_INFO[d.race].label + (d.gender === "pooled" ? "" : " " + GENDER_PLURAL[d.gender]),
                value: d[vis.measure],
                jail: d.incarceration_pct
            }))
            .sort((a, b) => b.value - a.value);

        vis.updateVis();
    }

    updateVis() {
        const vis = this;
        const t = d3.transition().duration(600);
        const fmt = v => fmtMeasure(vis.measure, v);

        vis.height = vis.displayData.length * vis.rowHeight;
        vis.svgRoot.transition(t).attr("height", vis.height + vis.margin.top + vis.margin.bottom);
        vis.y.domain(vis.displayData.map(d => d.id)).range([0, vis.height]);

        // Income axis
        vis.x.domain([0, vis.xMax]).nice();
        vis.xAxisGroup.transition(t).attr("transform", `translate(0,${vis.height})`)
            .call(d3.axisBottom(vis.x).ticks(vis.showJail ? 4 : 5).tickFormat(d => "$" + d / 1000 + "k").tickSizeOuter(0));
        vis.gridGroup.transition(t).attr("transform", `translate(0,${vis.height})`)
            .call(d3.axisBottom(vis.x).ticks(vis.showJail ? 4 : 5).tickSize(-vis.height).tickFormat(""));
        vis.incomeTitle.text(`${MEASURES[vis.measure].label}`);
        vis.xTitle.transition(t).attr("y", vis.height + 40);
        vis.xTitle.text(`Parents at the ${ordinal(vis.pctile)} income percentile (2015 $)`);

        // Incarceration axis
        if (vis.showJail) {
            vis.xJail.domain([0, vis.jailMax]).nice();
            vis.jailAxis.transition(t).attr("transform", `translate(${vis.jailX0},${vis.height})`)
                .call(d3.axisBottom(vis.xJail).ticks(4).tickFormat(d => d + "%").tickSizeOuter(0));
            vis.jailGrid.transition(t).attr("transform", `translate(${vis.jailX0},${vis.height})`)
                .call(d3.axisBottom(vis.xJail).ticks(4).tickSize(-vis.height).tickFormat(""));
        }

        // One <g> per group, keyed so rows slide to their new rank
        const rows = vis.barGroup.selectAll(".rank-row")
            .data(vis.displayData, d => d.id)
            .join(
                enter => {
                    const g = enter.append("g").attr("class", "rank-row")
                        .attr("transform", d => `translate(0,${vis.y(d.id)})`)
                        .style("opacity", 0);
                    g.append("text").attr("class", "rank-num annotation")
                        .attr("x", -vis.margin.left + 4).attr("dy", "0.35em");
                    g.append("text").attr("class", "row-label")
                        .attr("x", -10).attr("text-anchor", "end").attr("dy", "0.35em");
                    // Boy / girl icon in the race color
                    g.filter(d => d.gender !== "pooled").each(function (d) {
                        appendGenderIcon(d3.select(this), d.gender, 24)
                            .attr("class", "g-mark row-icon")
                            .attr("transform", `translate(${-vis.margin.left + 32},${vis.y.bandwidth() / 2})`)
                            .attr("fill", RACE_INFO[d.race].color);
                    });
                    g.append("rect").attr("class", "bar").attr("rx", 3).attr("width", 0);
                    g.append("text").attr("class", "annotation-strong value-label").attr("dy", "0.35em").attr("x", 0);
                    if (vis.showJail) {
                        g.append("rect").attr("class", "bar incarc-bar").attr("rx", 3).attr("x", vis.jailX0).attr("width", 0);
                        g.append("text").attr("class", "annotation-strong jail-label").attr("dy", "0.35em").attr("x", vis.jailX0);
                    }
                    return g;
                },
                update => update,
                exit => exit.transition(t).style("opacity", 0).remove()
            );

        rows.transition(t)
            .style("opacity", 1)
            .attr("transform", d => `translate(0,${vis.y(d.id)})`);

        rows.select(".rank-num").attr("y", vis.y.bandwidth() / 2).text((d, i) => vis.displayData.indexOf(d) + 1);
        rows.select(".row-label").attr("y", vis.y.bandwidth() / 2).text(d => d.label);

        rows.select(".bar:not(.incarc-bar)")
            .attr("height", vis.y.bandwidth())
            .attr("fill", d => RACE_INFO[d.race].color)
            .transition(t)
            .attr("width", d => vis.x(d.value));

        rows.select(".value-label")
            .attr("y", vis.y.bandwidth() / 2)
            .text(d => fmt(d.value))
            .transition(t)
            .attr("x", d => vis.x(d.value) + 6);

        if (vis.showJail) {
            rows.select(".incarc-bar")
                .attr("height", vis.y.bandwidth())
                .attr("fill", d => RACE_INFO[d.race].color)
                .transition(t)
                .attr("width", d => d.jail == null ? 0 : vis.xJail(d.jail));
            rows.select(".jail-label")
                .attr("y", vis.y.bandwidth() / 2)
                .text(d => d.jail == null ? "not published" : fmtPct(d.jail))
                .transition(t)
                .attr("x", d => vis.jailX0 + (d.jail == null ? 0 : vis.xJail(d.jail)) + 6);
        }

        rows.style("cursor", "pointer")
            .on("mousemove", function (event, d) {
                const rank = vis.displayData.indexOf(d) + 1;
                const exact = fmtDollars(d.value);
                showTooltip(event,
                    `<div class="tt-title">${RACE_INFO[d.race].long || d.label}</div><div class="tt-note">Parents at the ${ordinal(vis.pctile)} percentile</div>` +
                    tooltipRow(RACE_INFO[d.race].color, MEASURES[vis.measure].label, exact) +
                    (vis.showJail ? tooltipRow(null, "Incarcerated as adults", d.jail == null ? "not published" : fmtPct(d.jail)) : "") +
                    tooltipRow(null, "Income rank", `${rank} of ${vis.displayData.length}`));
            })
            .on("mouseleave", hideTooltip);

        vis.updateNote();
    }

    // "Highest: White boys, $28.3k. Lowest: Black boys, $19.9k. That's $8.4k apart."
    updateNote() {
        const vis = this;
        const top = vis.displayData[0], bottom = vis.displayData[vis.displayData.length - 1];
        if (!top || !bottom) return;
        let html = `Highest income: <strong>${top.label}</strong>, ${fmtMeasure(vis.measure, top.value)}. ` +
            `Lowest: <strong>${bottom.label}</strong>, ${fmtMeasure(vis.measure, bottom.value)}. ` +
            `That's ${fmtDollarsK(top.value - bottom.value)} apart.`;
        if (vis.showJail) {
            const mostJail = vis.displayData.filter(d => d.jail != null).sort((a, b) => b.jail - a.jail)[0];
            if (mostJail) html += ` Most often incarcerated: <strong>${mostJail.label}</strong> (${fmtPct(mostJail.jail)}).`;
        }
        d3.select("#" + vis.noteElement).html(html);
    }
}
