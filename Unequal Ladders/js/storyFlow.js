/* ==========================================================================
   storyFlow.js - progress dots and scroll-in chart animations
   --------------------------------------------------------------------------
   (The old 1 · 2 · 3 · 4 progress dots were replaced by the phase bar and
   its segment nav in js/phases.js.)
   setupChartReveal(): each chart stays hidden until it scrolls into view,
     then animates in once (lines draw, bars grow, dots pop, the map sweeps
     west to east). Charts already on screen at load just appear.
   Both respect "reduce motion": no animation, everything simply shows.
   Called from main.js after the charts are created.
   ========================================================================== */

const REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------------------
// Chart reveal
// ---------------------------------------------------------------------------
const REVEAL_MS = 900;

// How each chart animates in, keyed by container id. Each function animates
// from an empty state to whatever the chart has already drawn, then cleans up
// so the chart's own later updates aren't affected.
const REVEALS = {
    "ladder-chart": svg => drawLines(svg, ".series-line", ".direct-label, .rung-dot, .hook-ring"),
    "gap-chart":    svg => gapChart.isIncome ? gapChart.dropBills() : drawLines(svg, ".series-line", ".end-dot, .end-label"),
    "jobs-chart":   svg => drawLines(svg, ".series-line", ".end-dot, .end-label, .gap-bracket, .gap-bracket-label"),
    "rank-chart":   svg => growFromZero(svg, ".bar", "width", 70, ".value-label, .jail-label"),
    "rank-chart-race": svg => growFromZero(svg, ".bar", "width", 70, ".value-label"),
    "county-gap":   svg => fadeIn(svg.selectAll(".gap-row"), (d, i) => i * 90),
    "county-scatter": svg => fadeIn(svg.selectAll(".county-dot"), () => Math.random() * 600),
    // The map sweeps west to east by each county's position
    "county-map": svg => {
        const counties = svg.selectAll(".county");
        fadeIn(counties, function () {
            const box = this.getBBox();
            return (box.x / 975) * 900;
        }, 300);
    }
};

function setupChartReveal() {
    if (REDUCE_MOTION || !("IntersectionObserver" in window)) return;

    // Let each chart finish its own first-draw transition (600 ms) before reading its final state
    const readyAt = performance.now() + 700;

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            observer.unobserve(entry.target);
            const wait = Math.max(0, readyAt - performance.now());
            setTimeout(() => revealChart(entry.target), wait);
        });
    }, { threshold: 0.25 });

    Object.keys(REVEALS).forEach(id => {
        const el = document.getElementById(id);
        // Only charts that exist and haven't been set up yet (this runs once per phase)
        if (!el || el.dataset.revealSet || !el.querySelector(":scope > svg")) return;
        el.dataset.revealSet = "1";
        // Charts already on screen at load are left alone
        const box = el.getBoundingClientRect();
        if (box.top < window.innerHeight && box.bottom > 0) return;
        el.classList.add("reveal-wait");
        observer.observe(el);
    });
}

function revealChart(el) {
    el.classList.remove("reveal-wait");
    const svg = d3.select(el).select(":scope > svg");
    if (!svg.empty()) REVEALS[el.id](svg);
}

// Draw each line from left to right, then fade in its labels / end dots
function drawLines(svg, lineSelector, afterSelector) {
    svg.selectAll(lineSelector).each(function (d, i) {
        const length = this.getTotalLength();
        d3.select(this)
            .style("stroke-dasharray", `${length} ${length}`)
            .style("stroke-dashoffset", length)
            .transition("reveal").delay(i * 120).duration(REVEAL_MS).ease(d3.easeCubicOut)
            .style("stroke-dashoffset", 0)
            .on("end", function () { d3.select(this).style("stroke-dasharray", null).style("stroke-dashoffset", null); });
    });
    fadeIn(svg.selectAll(afterSelector), () => REVEAL_MS * 0.8);
}

// Grow an attribute (bar width, dot radius) from 0 to its drawn value
function growFromZero(svg, selector, attr, stagger, afterSelector) {
    svg.selectAll(selector).each(function (d, i) {
        const final = this.getAttribute(attr);
        d3.select(this).attr(attr, 0)
            .transition("reveal").delay(i * stagger).duration(REVEAL_MS * 0.8).ease(d3.easeCubicOut)
            .attr(attr, final);
    });
    if (afterSelector) fadeIn(svg.selectAll(afterSelector), (d, i) => i * stagger + REVEAL_MS * 0.6);
}

// Fade elements in using style opacity, so the charts' own opacity attributes
// (e.g. dimmed dots outside a brush) are left untouched
function fadeIn(selection, delay, duration = 450) {
    selection
        .style("opacity", 0)
        .transition("reveal").delay(delay).duration(duration)
        .style("opacity", 1)
        .on("end", function () { d3.select(this).style("opacity", null); });
}

// ---------------------------------------------------------------------------
// Main message: its lines fade up one after another as the slide scrolls in
// ---------------------------------------------------------------------------
function setupMessageReveal() {
    const el = document.getElementById("message");
    if (!el || REDUCE_MOTION || !("IntersectionObserver" in window)) return;
    // Already on screen at load (e.g. after a refresh partway down): just show it
    const box = el.getBoundingClientRect();
    if (box.top < window.innerHeight && box.bottom > 0) return;

    el.classList.add("reveal-ready");
    const observer = new IntersectionObserver(entries => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        el.classList.add("revealed");
    }, { threshold: 0.2 });
    observer.observe(el);
}
