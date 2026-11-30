/* ==========================================================================
   CountyMap - choropleth of the Black–White household-income gap (Insight 4)
   --------------------------------------------------------------------------
   One shape per county, colored by White minus Black adult household income
   for children raised at the 25th percentile. Sequential scale from the team
   palette: dusty grape -> blood red -> golden pollen. Dark mode: brighter = bigger gap;
   light mode reverses it so darker = bigger gap (redrawn on "themechange").
   Counties with fewer than MIN_N Black children, or with no estimate, are
   gray ("not enough data").
   Beside the map: a ranked top 5 biggest and top 5 smallest gaps, in the
   map's colors, for whatever part of the country is zoomed into.
   County shapes come from the us-atlas TopoJSON (Census 2017 counties,
   already projected to Albers USA), loaded from a CDN. It has no Puerto Rico.
   ========================================================================== */

// County shapes: us-atlas@3.0.1 counties-albers-10m.json, saved in the project so the map
// works offline and on hosts that block runtime downloads from other sites
const COUNTY_MAP_GEO = "data/geo/counties-albers-10m.json";

class CountyMap {

    constructor(parentElement, counties, explorer, options = {}) {
        this.parentElement = parentElement;
        this.legendElement = options.legendElement;
        this.noteElement = options.noteElement;
        this.rankElement = options.rankElement;
        this.onSelectCounty = options.onSelectCounty || (() => {});   // clicked county's FIPS, or null
        this.pinnedFips = null;
        this.minN = CountyScatter.MIN_N;   // same small-group cutoff as the county explorer and summary sentence

        // Lookups by 5-digit FIPS: income data, and county names (county_p25.csv has none)
        this.byFips = new Map(counties.map(d => [d.fips, d]));
        this.names = new Map(explorer.map(d => [d.fips, d.name]));

        d3.json(COUNTY_MAP_GEO).then(us => {
            this.us = us;
            this.initVis();
        }).catch(error => {
            console.error(error);
            d3.select("#" + this.parentElement).append("p").attr("class", "chart-note")
                .text("Could not load the county map shapes (data/geo/counties-albers-10m.json).");
        });
    }

    initVis() {
        const vis = this;
        const container = document.getElementById(vis.parentElement);

        // The shapes are pre-projected to a 975 × 610 frame, so a viewBox makes
        // the map scale to the container width without recomputing anything
        vis.svg = d3.select(container).append("svg")
            .attr("viewBox", "0 0 975 610")
            .attr("role", "img")
            .attr("aria-label", "Map of the Black–White household income gap by county");

        vis.path = d3.geoPath();
        vis.counties = topojson.feature(vis.us, vis.us.objects.counties).features;
        vis.stateBorders = topojson.mesh(vis.us, vis.us.objects.states, (a, b) => a !== b);
        vis.nation = topojson.mesh(vis.us, vis.us.objects.nation);

        // Everything that moves when zooming lives in one group
        vis.mapGroup = vis.svg.append("g");
        vis.countyGroup = vis.mapGroup.append("g");
        vis.mapGroup.append("path").attr("class", "map-states").attr("d", vis.path(vis.stateBorders));
        vis.mapGroup.append("path").attr("class", "map-nation").attr("d", vis.path(vis.nation));
        vis.pinOutline = vis.mapGroup.append("path").attr("class", "map-pin");
        vis.highlight = vis.mapGroup.append("path").attr("class", "map-highlight");

        // Projected centroid of each county, for the zoom-linked ranking
        vis.centroids = new Map(vis.counties.map(f => [f.id, vis.path.centroid(f)]));
        vis.view = [[0, 0], [975, 610]];

        vis.initZoom();
        vis.wrangleData();
    }

    // Zoom and pan: buttons, double-click, pinch, Ctrl/⌘ + scroll, and drag to pan.
    // Plain scrolling and one-finger swipes are left alone so the story still scrolls.
    initZoom() {
        const vis = this;

        vis.zoom = d3.zoom()
            .scaleExtent([1, 12])
            .translateExtent([[0, 0], [975, 610]])
            .filter(event => {
                if (event.type === "wheel") return event.ctrlKey || event.metaKey;   // trackpad pinch sets ctrlKey
                if (event.type === "touchstart") return event.touches.length > 1;   // two-finger pinch only
                return !event.button;
            })
            .on("zoom", event => {
                const t = event.transform;
                vis.mapGroup.attr("transform", t);
                vis.svg.classed("zoomed", t.k > 1);
                hideTooltip();
                // The part of the map on screen, in map coordinates
                vis.view = [[t.invertX(0), t.invertY(0)], [t.invertX(975), t.invertY(610)]];
                vis.zoomK = t.k;
                vis.scheduleRank();
            });

        // d3.zoom sets touch-action: none, which would block page scrolling over
        // the map on phones; allow one-finger scrolling and keep pinch for the map
        vis.svg.call(vis.zoom).style("touch-action", "pan-x pan-y");
    }

    // Outline the pinned county (also called when a county is pinned in the scatterplot)
    setPinned(fips) {
        this.pinnedFips = fips;
        if (!this.counties) return;   // shapes still loading
        const feature = fips && this.counties.find(c => c.id === fips);
        this.pinOutline.attr("d", feature ? this.path(feature) : null);
        d3.select("#" + this.rankElement).selectAll("li[data-fips]")
            .classed("pinned", function () { return this.dataset.fips === fips; });
    }

    countyName(fips) {
        const row = this.byFips.get(fips);
        return this.names.get(fips) || (row && row.czname ? `${row.czname} area` : "County " + fips);
    }

    zoomBy(factor) {
        if (!this.zoom) return;   // shapes still loading
        this.svg.transition().duration(400).call(this.zoom.scaleBy, factor);
    }

    // Zoom smoothly onto one county (used by "Find your county")
    zoomToCounty(fips) {
        if (!this.zoom) return false;   // shapes still loading
        const f = this.counties.find(c => c.id === fips);
        if (!f) return false;
        const [[x0, y0], [x1, y1]] = this.path.bounds(f);
        const k = Math.max(1, Math.min(8, 0.35 / Math.max((x1 - x0) / 975, (y1 - y0) / 610)));
        const t = d3.zoomIdentity.translate(975 / 2 - k * (x0 + x1) / 2, 610 / 2 - k * (y0 + y1) / 2).scale(k);
        this.svg.transition().duration(750).call(this.zoom.transform, t);
        return true;
    }

    resetZoom() {
        if (!this.zoom) return;
        this.svg.transition().duration(600).call(this.zoom.transform, d3.zoomIdentity);
    }

    resize() {
        // The viewBox already scales with the page; only the legend needs redrawing
        if (this.us) this.drawLegend();
    }

    wrangleData() {
        const vis = this;

        // A county is "reliable" if it has a gap estimate and at least minN Black children
        vis.reliable = d => d && d.bw_income_gap !== null && d.count_black >= vis.minN;

        const gaps = Array.from(vis.byFips.values()).filter(vis.reliable).map(d => d.bw_income_gap);
        vis.nShown = gaps.length;
        vis.nNegative = gaps.filter(g => g < 0).length;

        // Color domain: $0 to the 95th percentile of the gap, rounded up to $5k.
        // Larger gaps and gaps below $0 (Black higher) clamp to the ends of the scale.
        const q95 = d3.quantile(gaps.slice().sort(d3.ascending), 0.95);
        vis.maxGap = Math.ceil(q95 / 5000) * 5000;
        // Dark mode: dusty grape -> blood red -> golden pollen, so BRIGHTER = bigger gap.
        // Light mode: the same colors the other way round, so DARKER = bigger gap.
        // (Lightness changes steadily either way; js/theme.js sets the theme.)
        const stops = currentTheme() === "light"
            ? ["#F6E7B4", "#C9603C", "#3E3578"]
            : ["#3E3578", "#A8352F", "#FBCF60"];
        vis.color = d3.scaleSequential(d3.piecewise(d3.interpolateLab, stops))
            .domain([0, vis.maxGap]).clamp(true);

        vis.updateVis();
    }

    updateVis() {
        const vis = this;

        vis.countyGroup.selectAll(".county")
            .data(vis.counties, d => d.id)
            .join("path")
            .attr("class", "county")
            .attr("d", vis.path)
            .attr("fill", d => {
                const row = vis.byFips.get(d.id);
                return vis.reliable(row) ? vis.color(row.bw_income_gap) : "var(--map-nodata)";
            })
            .on("mousemove", function (event, d) {
                vis.highlight.attr("d", vis.path(d));
                showTooltip(event, vis.tooltipHtml(d));
            })
            .on("mouseleave", () => {
                vis.highlight.attr("d", null);
                hideTooltip();
            })
            // Click pins the county here and in the county explorer; click it again to unpin.
            // (d3.zoom swallows the click that ends a drag, so panning doesn't pin.)
            .on("click", (event, d) => {
                const fips = d.id === vis.pinnedFips ? null : d.id;
                vis.setPinned(fips);
                vis.onSelectCounty(fips);
            });

        vis.drawLegend();

        d3.select("#" + vis.noteElement).html(
            `${d3.format(",")(vis.nShown)} counties shown in color. ` +
            `In ${vis.nNegative} of them, Black children grow up to higher household incomes than White children (the smallest-gap end of the scale). ` +
            `Gray: not enough data (fewer than ${vis.minN} Black children, or no estimate).`);

        vis.renderRank();
    }

    // -----------------------------------------------------------------------
    // Ranked top 5 biggest and smallest gaps, for the counties on screen
    // -----------------------------------------------------------------------
    scheduleRank() {
        if (this.rankPending) return;
        this.rankPending = true;
        requestAnimationFrame(() => { this.rankPending = false; this.renderRank(); });
    }

    renderRank() {
        const vis = this;
        if (!vis.rankElement) return;
        const [[x0, y0], [x1, y1]] = vis.view;
        const zoomed = (vis.zoomK || 1) > 1.01;

        const inView = vis.counties
            .map(f => ({ fips: f.id, row: vis.byFips.get(f.id), c: vis.centroids.get(f.id) }))
            .filter(d => vis.reliable(d.row) && d.c && d.c[0] >= x0 && d.c[0] <= x1 && d.c[1] >= y0 && d.c[1] <= y1)
            .map(d => ({ fips: d.fips, gap: d.row.bw_income_gap }));

        const sorted = inView.slice().sort((a, b) => b.gap - a.gap);
        const biggest = sorted.slice(0, 5);
        // Smallest: the 5 lowest gaps, not repeating any county already in "biggest"
        const smallest = sorted.slice().reverse().filter(d => !biggest.includes(d)).slice(0, 5);

        const el = d3.select("#" + vis.rankElement).html("");
        const head = el.append("div").attr("class", "county-rank-head");
        head.append("h3").text("Ranked: the 5 biggest and 5 smallest gaps");
        head.append("span").attr("class", "county-rank-scope").text(zoomed
            ? `In the area you're zoomed into · ${d3.format(",")(inView.length)} counties with enough data`
            : `Across the whole country · ${d3.format(",")(inView.length)} counties with enough data`);

        const absMax = d3.max(inView, d => Math.abs(d.gap)) || 1;
        const cols = el.append("div").attr("class", "county-rank-cols");
        [["Biggest gaps (White ahead)", biggest], ["Smallest gaps", smallest]].forEach(([title, list]) => {
            const col = cols.append("div").attr("class", "county-rank-col");
            col.append("h4").text(title);
            const ol = col.append("ol");
            if (!list.length) {
                ol.append("li").attr("class", "rk-empty").text("No county with enough data in this area. Zoom out.");
                return;
            }
            const li = ol.selectAll("li").data(list).join("li")
                .attr("data-fips", d => d.fips)
                .classed("pinned", d => d.fips === vis.pinnedFips)
                .attr("title", "Click to pin this county")
                .on("mouseenter", (event, d) => {
                    const f = vis.counties.find(c => c.id === d.fips);
                    vis.highlight.attr("d", f ? vis.path(f) : null);
                })
                .on("mouseleave", () => vis.highlight.attr("d", null))
                .on("click", (event, d) => {
                    const fips = d.fips === vis.pinnedFips ? null : d.fips;
                    vis.setPinned(fips);
                    vis.onSelectCounty(fips);
                });
            li.append("span").attr("class", "rk").text((d, i) => i + 1);
            li.append("span").attr("class", "rk-name").text(d => vis.countyName(d.fips));
            li.append("span").attr("class", "rk-val")
                .text(d => d.gap < 0 ? `−${fmtDollarsK(-d.gap)}` : fmtDollarsK(d.gap));
            li.append("span");   // empty first cell under the rank number
            li.append("span").attr("class", "rk-bar")
                .style("background", d => vis.color(d.gap))
                .style("width", d => Math.max(4, 100 * Math.abs(d.gap) / absMax) + "%")
                .style("box-shadow", "0 0 0 1px rgba(162,169,185,0.35)");
        });
        el.append("p").attr("class", "chart-note")
            .text("White − Black adult household income, parents at the 25th percentile. A minus sign = Black children ahead. Click a county to pin it.");
    }

    tooltipHtml(feature) {
        const vis = this;
        const row = vis.byFips.get(feature.id);
        const title = `<div class="tt-title">${vis.countyName(feature.id)}</div>`;

        if (!row || row.bw_income_gap === null) {
            return title + `<div class="tt-row">No Black–White estimate for this county</div>` +
                `<div class="tt-row tt-hint">Click to pin in the county explorer</div>`;
        }
        const rows =
            tooltipRow(RACE_INFO.black.color, "Black", fmtDollars(row.kfr_black_dollars)) +
            tooltipRow(RACE_INFO.white.color, "White", fmtDollars(row.kfr_white_dollars)) +
            tooltipRow(null, "White − Black", fmtDollars(row.bw_income_gap)) +
            tooltipRow(null, "Black children in sample", d3.format(",")(row.count_black));
        const warning = vis.reliable(row) ? "" : `<div class="tt-row">Not enough data for a reliable estimate</div>`;
        const hint = `<div class="tt-row tt-hint">${feature.id === vis.pinnedFips ? "Click to unpin" : "Click to pin in the county explorer"}</div>`;
        return title + rows + warning + hint;
    }

    // Continuous color bar with $ ticks, plus a gray "no data" swatch
    drawLegend() {
        const vis = this;
        const legend = d3.select("#" + vis.legendElement).html("");
        const width = Math.min(320, document.getElementById(vis.parentElement).getBoundingClientRect().width - 120);
        if (width < 120) return;

        const pad = 24;   // room for the end tick labels
        const svg = legend.append("svg").attr("width", width + 2 * pad).attr("height", 40);
        const x = d3.scaleLinear().domain([0, vis.maxGap]).range([pad, width + pad]);

        const gradientId = "county-map-gradient";
        const gradient = svg.append("defs").append("linearGradient").attr("id", gradientId);
        d3.range(0, 1.01, 0.1).forEach(t => gradient.append("stop")
            .attr("offset", t).attr("stop-color", vis.color(t * vis.maxGap)));

        svg.append("rect").attr("x", pad).attr("y", 4).attr("width", width).attr("height", 12)
            .attr("rx", 2).attr("fill", `url(#${gradientId})`);
        svg.append("g").attr("class", "axis").attr("transform", "translate(0,16)")
            .call(d3.axisBottom(x).ticks(5).tickSize(4)
                .tickFormat(d => d === 0 ? "≤ $0" : d === vis.maxGap ? "$" + d / 1000 + "k+" : "$" + d / 1000 + "k"))
            .call(g => g.select(".domain").remove());

        legend.append("span").attr("class", "legend-item")
            .html(`<span class="swatch" style="background:var(--map-nodata);border:1px solid var(--axis)"></span>Not enough data`);
    }
}
