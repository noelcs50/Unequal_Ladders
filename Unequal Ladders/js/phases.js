/* ==========================================================================
   phases.js - the three phases of the experience, their navigation, and
   "Restart the experience"
   --------------------------------------------------------------------------
   The page is split into three phases. Only the current phase is shown.
     Phase 1  Your view       the opening, three questions, what this story is
     Phase 2  The data        the dataset and its findings (Insights 1-4, main message)
     Phase 3  What we can do  impact: what has worked, and actions for leaders
   Every section in index.html carries data-phase="1|2|3".

   A sticky bar at the top has:
     - the three phase tabs (enter any phase at any time)
     - "Restart the experience" (back to Phase 1, the opening plays again)
     - a second row: the segments of the current phase. In Phase 1 these are
       the opening, each question and the description; in Phases 2 and 3,
       every graph / part of that phase. Hovering a segment previews it.

   Charts are built the first time their phase is shown (main.js), because a
   hidden section has no width to draw into.
   ========================================================================== */

const PHASES = [
    {
        id: 1, label: "Your view", sub: "Three questions",
        segments: [
            { label: "Opening",          stage: "art",     preview: "Money and handcuffs" },
            { label: "Question 1",       stage: "q0",      preview: "Does money change a child's future? (a slider guess)" },
            { label: "Question 2",       stage: "q1",      preview: "Parents earn the same: do their children end up the same?" },
            { label: "Question 3",       stage: "q2",      preview: "Is the gap the same everywhere?" },
            { label: "About this story", stage: "purpose", preview: "The data, the purpose and the impact" }
        ]
    },
    {
        id: 2, label: "The data", sub: "Findings",
        segments: [
            { label: "Two children",                 target: "hook" },
            { label: "1 · Income ladder",            target: "ladder" },
            { label: "2 · Dollar stacks",            target: "gap" },
            { label: "3 · County map",               target: "county" },
            { label: "3 · Find your county",         target: "county-lookup", preview: "Look up a county: its gap, incarceration by race and gender, and a copyable summary" },
            { label: "3 · Biggest & smallest gaps",  target: "ranked",   preview: "The 5 biggest and 5 smallest gaps, for the area on the map" },
            { label: "3 · County explorer",          target: "explorer", preview: "Deep dive: incarceration by race, gender and county", open: true },
            { label: "4 · Boys vs. girls",           target: "gender" },
            { label: "Main message",                 target: "message" }
        ]
    },
    {
        id: 3, label: "What we can do", sub: "Impact",
        segments: [
            { label: "Summer jobs trial",    target: "jobs" },
            { label: "BAM trials",           target: "bam" },
            { label: "Head Start study",     target: "headstart" },
            { label: "Action plan",          target: "closing", preview: "Seven actions: who leads, the evidence, what to track" },
            { label: "Organizations",        target: "orgs", preview: "Organizations doing this work" },
            { label: "Using this data locally", target: "local-steps", preview: "Four steps for your community" }
        ]
    }
];

let currentPhase = 1;
const phaseBuilt = { 1: true, 2: false, 3: false };
const phaseWidth = {};
let phaseBar, segToggle, segMenu, activeSegment = null;

// Preview text for a segment: its section's label + heading
function segmentPreview(seg) {
    if (seg.preview) return { kicker: seg.label, title: seg.preview };
    const el = document.getElementById(seg.target);
    const section = el && (el.closest("section") || el);
    const kicker = section && section.querySelector(".step, .eyebrow");
    const heading = el && (el.matches("h2, h3") ? el : (el.querySelector("h2, h3") || section.querySelector("h2, h3")));
    return {
        kicker: kicker ? kicker.textContent.trim() : seg.label,
        title: heading ? heading.textContent.trim() : seg.label
    };
}

// ---------------------------------------------------------------------------
// The bar: ONE row. Brand (left) · Restart + phase tabs (centered) · "Sections" dropdown (right)
// ---------------------------------------------------------------------------
function buildPhaseBar() {
    phaseBar = d3.select("body").insert("nav", ":first-child")
        .attr("class", "phase-bar")
        .attr("aria-label", "Phases of the story");
    const inner = phaseBar.append("div").attr("class", "phase-bar-inner");

    inner.append("button").attr("class", "phase-brand").text("Unequal Ladders")
        .attr("title", "Back to the start")
        .on("click", () => restartExperience());

    // Centered group: Restart, then the three phase tabs
    const center = inner.append("div").attr("class", "phase-center");
    center.append("button").attr("class", "restart-btn")
        .attr("title", "Restart the experience")
        .html(`<span aria-hidden="true">↺</span><span class="restart-text"> Restart the experience</span>`)
        .on("click", () => restartExperience());
    const tabs = center.append("div").attr("class", "phase-tabs").attr("role", "tablist");
    tabs.selectAll("button")
        .data(PHASES)
        .join("button")
        .attr("role", "tab")
        .attr("class", "phase-tab")
        .attr("title", p => `Phase ${p.id} · ${p.sub}`)
        .html(p => `<span class="phase-num">${p.id}</span><span class="phase-label">${p.label}</span>`)
        .on("click", (event, p) => enterPhase(p.id));

    // Sections of the current phase, as a dropdown. Each item shows its title,
    // so the menu doubles as the "what is this part about" preview.
    const right = inner.append("div").attr("class", "phase-right");
    const seg = right.append("div").attr("class", "seg-dropdown");
    segToggle = seg.append("button").attr("class", "seg-toggle")
        .attr("aria-haspopup", "true").attr("aria-expanded", "false")
        .on("click", event => { event.stopPropagation(); toggleSegMenu(); });
    segMenu = seg.append("div").attr("class", "seg-menu").attr("role", "menu").attr("hidden", true);
    document.addEventListener("click", event => { if (!seg.node().contains(event.target)) toggleSegMenu(false); });
    document.addEventListener("keydown", event => { if (event.key === "Escape") toggleSegMenu(false); });

    // Light / dark mode (js/theme.js). The icon shows the mode you would switch TO.
    const SUN = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;
    const MOON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>`;
    const themeBtn = right.append("button").attr("class", "theme-toggle").on("click", () => toggleTheme());
    const showTheme = () => {
        const light = currentTheme() === "light";
        themeBtn.html(light ? MOON : SUN)
            .attr("aria-label", light ? "Switch to dark mode" : "Switch to light mode")
            .attr("title", light ? "Dark mode" : "Light mode");
    };
    showTheme();
    document.addEventListener("themechange", showTheme);

    // Keep scroll offsets below the bar
    const setHeight = () => document.documentElement.style.setProperty("--bar-h", phaseBar.node().offsetHeight + "px");
    setHeight();
    window.addEventListener("resize", setHeight);
}

function toggleSegMenu(open) {
    const isOpen = !segMenu.attr("hidden");
    const next = open === undefined ? !isOpen : open;
    segMenu.attr("hidden", next ? null : true);
    segToggle.attr("aria-expanded", next);
    if (next) {
        const on = segMenu.select(".seg-item.active").node() || segMenu.select(".seg-item").node();
        if (on) on.focus({ preventScroll: true });
    }
}

function renderSegments() {
    const phase = PHASES[currentPhase - 1];
    phaseBar.selectAll(".phase-tab")
        .classed("active", p => p.id === currentPhase)
        .attr("aria-selected", p => p.id === currentPhase);

    segMenu.selectAll(".seg-item")
        .data(phase.segments, s => phase.id + s.label)
        .join("button")
        .attr("class", "seg-item")
        .attr("role", "menuitem")
        .html(s => { const p = segmentPreview(s); return `<b>${s.label}</b><span>${p.title}</span>`; })
        .on("click", (event, s) => { toggleSegMenu(false); goToSegment(s); });
    updateActiveSegment();
}

function goToSegment(seg) {
    if (seg.stage) {
        introGoTo(seg.stage);
        scrollToEl(document.getElementById("intro"));
        return;
    }
    // A segment inside a closed <details> (the county explorer) opens it first
    if (seg.open && typeof openExplorer === "function" && seg.target === "explorer") { openExplorer(); return; }
    scrollToEl(document.getElementById(seg.target));
}

function scrollToEl(el, smooth = true) {
    if (!el) return;
    el.scrollIntoView({ behavior: smooth && !REDUCE_MOTION_PH ? "smooth" : "auto", block: "start" });
}

// Show which section the reader is in, on the dropdown button and in its menu
function updateActiveSegment(stage) {
    const phase = PHASES[currentPhase - 1];
    let active;
    if (currentPhase === 1) {
        const st = stage || introStage;
        active = phase.segments.find(s => s.stage === st);
    } else {
        const line = (phaseBar.node().offsetHeight || 0) + window.innerHeight * 0.3;
        phase.segments.forEach(s => {
            const el = document.getElementById(s.target);
            if (el && el.getBoundingClientRect().top <= line) active = s;
        });
    }
    active = active || phase.segments[0];
    activeSegment = active;
    segToggle.html(`<span class="seg-now">${active.label}</span><span class="seg-caret" aria-hidden="true">▾</span>`)
        .attr("aria-label", `Sections of this phase. Now: ${active.label}`);
    segMenu.selectAll(".seg-item")
        .classed("active", s => s === active)
        .attr("aria-current", s => s === active ? "step" : null);
}

// ---------------------------------------------------------------------------
// Entering a phase
// ---------------------------------------------------------------------------
function enterPhase(n, target) {
    currentPhase = n;
    document.querySelectorAll("[data-phase]").forEach(el => { el.hidden = +el.dataset.phase !== n; });
    document.body.dataset.currentPhase = n;   // not data-phase: that marks the sections
    hideTooltip();

    // Build this phase's charts the first time it is shown (needs the data).
    // If the window was resized while the phase was hidden, redraw its charts.
    if (!phaseBuilt[n] && typeof buildPhase === "function" && buildPhase(n)) phaseBuilt[n] = true;
    else if (phaseBuilt[n] && phaseWidth[n] && phaseWidth[n] !== window.innerWidth) window.dispatchEvent(new Event("resize"));
    phaseWidth[n] = window.innerWidth;

    renderSegments();
    if (target) scrollToEl(document.getElementById(target), false);
    else window.scrollTo({ top: 0, behavior: "auto" });
    requestAnimationFrame(() => updateActiveSegment());
}

// main.js calls this once the data has loaded, so a phase entered before
// that gets its charts as soon as they can be drawn
function phaseDataReady() {
    if (!phaseBuilt[currentPhase] && buildPhase(currentPhase)) phaseBuilt[currentPhase] = true;
    renderSegments();
}

function restartExperience() {
    enterPhase(1);
    restartIntro();
    // Walkthrough cards start from their first view again
    if (typeof takeaways === "object") Object.values(takeaways).forEach(t => t && t.go(0, true));
}

const REDUCE_MOTION_PH = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Links inside the story (e.g. "See Insight 2 ↑") may point into another
// phase: switch to that phase first, then jump to the spot.
document.addEventListener("click", event => {
    const a = event.target.closest("a[href^='#']");
    if (!a) return;
    const id = a.getAttribute("href").slice(1);
    const el = document.getElementById(id);
    const holder = el && el.closest("[data-phase]");
    if (!holder) return;
    event.preventDefault();
    const n = +holder.dataset.phase;
    if (n !== currentPhase) enterPhase(n, id);
    else scrollToEl(el);
});

// ---------------------------------------------------------------------------
// Start: Phase 1
// ---------------------------------------------------------------------------
buildPhaseBar();
onIntroStage = stage => { if (currentPhase === 1) updateActiveSegment(stage); };
let segScrollPending = false;
window.addEventListener("scroll", () => {
    if (segScrollPending || currentPhase === 1) return;
    segScrollPending = true;
    requestAnimationFrame(() => { segScrollPending = false; updateActiveSegment(); });
}, { passive: true });
d3.selectAll("[data-phase-go]").on("click", function () { enterPhase(+this.dataset.phaseGo); });
d3.selectAll("[data-restart]").on("click", () => restartExperience());

enterPhase(1);
startIntro();
