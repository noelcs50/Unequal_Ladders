/* ==========================================================================
   takeaway.js - the key-takeaway walkthrough beside each chart
   --------------------------------------------------------------------------
   Each chart gets a card on its LEFT that pops up when the chart scrolls
   into view, before the reader touches anything. It states the major
   takeaway in one line, explains how it shows up in the chart ("Look for"),
   and steps through every tab / option of that chart (Next / Back), because
   each view has its own takeaway (e.g. income vs. incarceration, boys vs. girls).

   Clicking Next/Back switches the chart to that step's view. If the reader
   changes the chart with its own buttons instead, call sync() and the card
   jumps to the matching step.

   A step is:
     { view: "Household income · All children",   short label of the chart view
       headline: "...",                            the takeaway (bold, one line)
       text: "...",                                how it connects back to the chart
       look: "...",                                what to look for in the chart
       apply: () => {...},                         switches the chart to this view
       match: () => true/false }                   is the chart showing this view now?
   Texts may be functions, so numbers come from the data.
   ========================================================================== */

class Takeaway {

    /**
     * @param {string} elementId  the <aside class="takeaway">
     * @param {Array}  steps      see above; a step may also have `focus`: a CSS selector
     *                            for the part of the page that step is about (default:
     *                            options.focus, the chart beside the card)
     */
    constructor(elementId, steps, options = {}) {
        this.el = d3.select("#" + elementId);
        this.steps = steps;
        this.index = 0;
        this.eyebrow = options.eyebrow || "Finding";
        Takeaway.all.push(this);
        this.focus = options.focus || null;
        this.build();
        this.render(false);
        this.setupPop();
    }

    // Move to step i. Called by Next / Back / the dots.
    //   - The card's text changes right away (a short fade, no rebuild).
    //   - If the part of the page the step is about is fully on screen, the chart
    //     switches immediately, so its animation starts with the click.
    //   - If not, the page scrolls to it first and the chart switches when the
    //     scroll ends, so the reader sees the animation instead of missing it.
    //   - Then that part gets a short gold highlight.
    // `quiet` (used by "Restart the experience") switches without scrolling.
    go(i, quiet = false) {
        const tk = this;
        tk.index = Math.max(0, Math.min(tk.steps.length - 1, i));
        const step = tk.steps[tk.index];
        tk.render(!quiet);

        const target = quiet ? null : tk.focusElement(step);
        const apply = () => {
            tk.applying = true;          // the button clicks below call sync(); ignore those
            if (step.apply) step.apply();
            tk.applying = false;
            tk.render(false);            // texts that read the chart's new state (e.g. counts)
            if (target) tk.highlight(tk.focusElement(step));
        };

        const token = tk.goToken = (tk.goToken || 0) + 1;   // a newer click wins
        if (!target || isMostlyInView(target)) { apply(); return; }
        scrollIntoFocus(target).then(() => { if (token === tk.goToken) apply(); });
    }

    // The element this step is about
    focusElement(step) {
        const sel = step.focus || this.focus;
        if (sel) return document.querySelector(sel);
        // Default: the chart beside the card
        const layout = this.el.node().closest(".viz-layout");
        return layout && (layout.querySelector(".viz-main .chart") || layout.querySelector(".viz-main"));
    }

    // Short gold glow on what the step is about
    highlight(el) {
        if (!el || REDUCE_MOTION_TK) return;
        el.classList.remove("tk-focus");
        void el.offsetWidth;             // restart the animation
        el.classList.add("tk-focus");
        clearTimeout(el._tkFocusTimer);
        el._tkFocusTimer = setTimeout(() => el.classList.remove("tk-focus"), 1600);
    }

    // The chart was changed with its own controls: show the matching step
    sync() {
        if (this.applying) return;
        const i = this.steps.findIndex(s => s.match && s.match());
        const changed = i >= 0 && i !== this.index;
        if (changed) this.index = i;
        this.render(changed);            // same step: its numbers may still have changed
    }

    // Card skeleton, built once; render() only updates it, so the buttons keep
    // their place (and keyboard focus) between steps
    build() {
        const tk = this, n = tk.steps.length;
        tk.el.html("");
        const top = tk.el.append("div").attr("class", "tk-top");
        top.append("span").attr("class", "tk-eyebrow").text(tk.eyebrow);
        tk.countEl = n > 1 ? top.append("span").attr("class", "tk-count") : null;
        tk.body = tk.el.append("div").attr("class", "tk-body");

        if (n > 1) {
            const nav = tk.el.append("div").attr("class", "tk-nav");
            tk.prevBtn = nav.append("button").attr("class", "prev").text("← Back")
                .on("click", () => tk.go(tk.index - 1));
            tk.dots = nav.append("div").attr("class", "tk-dots")
                .selectAll("button")
                .data(tk.steps)
                .join("button")
                .on("click", (event, s) => tk.go(tk.steps.indexOf(s)));
            tk.nextBtn = nav.append("button").attr("class", "next")
                .on("click", () => tk.go(tk.index === n - 1 ? 0 : tk.index + 1));
        }
    }

    render(animate) {
        const tk = this, step = tk.steps[tk.index], n = tk.steps.length;
        const val = v => typeof v === "function" ? v() : v;

        const html =
            (step.view ? `<span class="tk-view">${val(step.view)}</span>` : "") +
            `<h3>${val(step.headline)}</h3>` +
            (step.text ? `<p>${val(step.text)}</p>` : "") +
            (step.look ? `<p class="tk-look"><strong>Look for:</strong> ${val(step.look)}</p>` : "");
        if (html !== tk.lastHtml) {
            tk.lastHtml = html;
            tk.body.html(html);
            if (animate && !REDUCE_MOTION_TK) {
                const node = tk.body.node();
                node.classList.remove("tk-in");
                void node.offsetWidth;
                node.classList.add("tk-in");
            }
        }

        if (n > 1) {
            tk.countEl.text(`${tk.index + 1} of ${n}`);
            tk.prevBtn.property("disabled", tk.index === 0);
            tk.nextBtn.text(tk.index === n - 1 ? "Start over" : "Next view →");
            tk.dots
                .classed("on", (s, i) => i === tk.index)
                .attr("aria-label", (s, i) => `Step ${i + 1}: ${val(s.view) || ""}`)
                .attr("aria-current", (s, i) => i === tk.index ? "step" : null);
        }
    }

    // Pop the card in from the left the first time its chart scrolls into view
    setupPop() {
        const node = this.el.node();
        if (!node || REDUCE_MOTION_TK || !("IntersectionObserver" in window)) return;
        const box = node.getBoundingClientRect();
        if (box.top < window.innerHeight && box.bottom > 0) return;   // already on screen
        node.classList.add("pop-wait");
        const observer = new IntersectionObserver(entries => {
            if (!entries[0].isIntersecting) return;
            observer.disconnect();
            node.classList.remove("pop-wait");
        }, { threshold: 0.3 });
        observer.observe(node);
    }
}

Takeaway.all = [];   // every card on the page (for the arrow keys)

const REDUCE_MOTION_TK = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Presenting: ← / → step through the views of the chart that is (mostly) on screen.
// Ignored while typing or using a slider, and when no chart is in view.
document.addEventListener("keydown", event => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const el = document.activeElement;
    if (el && (el.matches("input, textarea, select") || el.isContentEditable)) return;
    // The card whose chart area covers the most of the screen
    let best = null, bestArea = 0;
    Takeaway.all.forEach(tk => {
        const layout = tk.el.node().closest(".viz-layout");
        if (!layout) return;
        const r = layout.getBoundingClientRect();
        const visible = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, barHeight()));
        if (visible > bestArea) { bestArea = visible; best = tk; }
    });
    if (!best || bestArea < window.innerHeight * 0.3) return;
    const next = best.index + (event.key === "ArrowRight" ? 1 : -1);
    if (next < 0 || next >= best.steps.length) return;
    event.preventDefault();
    best.go(next);
});

// Click one of a chart's own buttons from a takeaway step (keeps the chart's
// handlers as the single place that changes chart state)
function pressButton(groupSelector, value) {
    const btn = document.querySelector(`${groupSelector} button[data-value="${value}"]`);
    if (btn && !btn.classList.contains("active")) btn.click();
}
function activeValue(groupSelector) {
    const btn = document.querySelector(`${groupSelector} button.active`);
    return btn ? btn.dataset.value : null;
}

// ---------------------------------------------------------------------------
// Scrolling helpers (the sticky phase bar covers the top --bar-h pixels)
// ---------------------------------------------------------------------------
function barHeight() {
    const bar = document.querySelector(".phase-bar");
    return bar ? bar.offsetHeight : 0;
}

// Is enough of the element on screen to watch it change?
function isMostlyInView(el) {
    const r = el.getBoundingClientRect();
    const top = barHeight(), bottom = window.innerHeight;
    const visible = Math.min(r.bottom, bottom) - Math.max(r.top, top);
    const needed = Math.min(r.height, bottom - top) * 0.85;
    return visible >= needed;
}

// Scroll so the element sits in the middle of the free screen (or at its top
// if it is taller); resolves when the scroll has finished
function scrollIntoFocus(el) {
    const r = el.getBoundingClientRect();
    const top = barHeight(), avail = window.innerHeight - top;
    const offset = r.height < avail - 32 ? (avail - r.height) / 2 : 16;
    return smoothScrollTo(window.scrollY + r.top - top - offset);   // js/intro.js
}

// Opening "Explore it yourself" (in the side column) brings its chart into full
// view if it isn't already, so the controls and the chart they change are seen together
document.addEventListener("toggle", event => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement) || !details.open || !details.classList.contains("explore")) return;
    const layout = details.closest(".viz-layout");
    if (!layout) return;
    const chart = layout.querySelector(".viz-main .chart") || layout.querySelector(".viz-main");
    // Fully in view already (chart and the open drawer)? Leave the page where it is.
    const fits = el => { const r = el.getBoundingClientRect(); return r.top >= barHeight() - 2 && r.bottom <= window.innerHeight + 2; };
    requestAnimationFrame(() => {
        if (fits(chart) && fits(details)) return;
        // Otherwise line the chart area up just under the top bar, so the takeaway,
        // the controls and the chart share the screen
        const y = window.scrollY + layout.getBoundingClientRect().top - barHeight() - 12;
        smoothScrollTo(y);
    });
}, true);   // "toggle" doesn't bubble, so listen while it is captured
