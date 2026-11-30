/* ==========================================================================
   intro.js - the opening sequence (added after the progress-book critiques)
   --------------------------------------------------------------------------
   1. Money and handcuffs: a stack of bills drops in, the handcuffs swing in.
   2. It fades into three questions about how the reader thinks the SYSTEM
      works: does money change a child's future, do equal incomes lead to equal
      outcomes, does place matter. The questions never ask the reader to guess
      which group of children does worse. One is a slider guess, two are choices;
      each answer is revealed with the real number from the data (filled in by
      main.js through setIntroData once the CSV has loaded).
   3. Then a short "what this story is" screen (data, purpose, impact),
      with a button down into the story.
   Answers stay in the browser; nothing is stored or sent anywhere.
   ========================================================================== */

const INTRO_REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const INTRO_ART_MS = INTRO_REDUCE_MOTION ? 1800 : 3400;   // how long the money + handcuffs stage stays up

// Smooth scroll that we animate ourselves (one step per frame), so it behaves the same
// in every browser and embedded view. Resolves when the scroll is done. Shared by
// takeaway.js and phases.js too (this file loads first).
function smoothScrollTo(y, ms = 520) {
    const start = window.scrollY;
    const end = Math.max(0, Math.min(y, document.documentElement.scrollHeight - window.innerHeight));
    if (INTRO_REDUCE_MOTION || Math.abs(end - start) < 2) { window.scrollTo(0, end); return Promise.resolve(); }
    const token = smoothScrollTo.token = (smoothScrollTo.token || 0) + 1;   // a newer scroll cancels this one
    const t0 = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 3);
    return new Promise(resolve => {
        let done = false;
        const finish = () => { if (!done) { done = true; clearTimeout(fallback); resolve(); } };
        // If frames stall (e.g. a background tab), land on the target anyway
        const fallback = setTimeout(() => { if (token === smoothScrollTo.token) window.scrollTo(0, end); finish(); }, ms + 250);
        const step = now => {
            if (done) return;
            if (token !== smoothScrollTo.token) { finish(); return; }
            const t = Math.min(1, (now - t0) / ms);
            window.scrollTo(0, start + (end - start) * ease(t));
            if (t < 1) requestAnimationFrame(step); else finish();
        };
        requestAnimationFrame(step);
    });
}

let introData = null;                // set by main.js: numbers used in the answers
let introStarted = false;

// Called by main.js once national_by_percentile.csv has loaded
function setIntroData(data) {
    introData = data;
}

// ---- The three questions ----
// Choice questions: `options`, the correct `answer` index, and `reveal(data, picked)`.
// Slider questions: `slider` {min, max, step, unit, start}, `isClose(value, data)` and
// `reveal(data, value)`; the reveal draws the reader's guess against the real range.
const INTRO_QUESTIONS = [
    {
        q: "Does money change a child's future? Compared with children from the poorest families, how much LOWER do you think the incarceration rate is for children from the richest families?",
        slider: { min: 0, max: 100, step: 5, unit: "% lower", start: 50 },
        isClose: (v, d) => v >= d.dropMin - 10,
        reveal: (d, v) => `<p class="verdict">About ${d.dropMin}–${d.dropMax}% lower.</p>
            <p>For every group of children in the data, the share who were in prison or jail as young adults
            falls steeply as family income rises. Family income matters enormously.</p>
            ${guessBar(v, d.dropMin, d.dropMax)}`
    },
    {
        // Parents at the 25th percentile of family income earned about $27,000 a year
        // (2015 dollars, Opportunity Insights percentile-to-dollar crosswalk, parent_hh_income)
        q: "Picture children from five racial groups whose parents all earned the same: about $27,000 a year. As adults, do they end up with about the same household income?",
        options: ["Yes, about the same", "No, far apart"],
        answer: 1,
        reveal: d => `<p class="verdict">No, far apart.</p>
            <p>Same family income, but average adult household income ranges from <strong>${d.low25}</strong> to
            <strong>${d.high25}</strong> across the five groups. Money alone doesn't decide where children end up.</p>
            ${groupBars(d.groups25)}`
    },
    {
        q: "Is that gap the same everywhere in the country?",
        options: ["About the same everywhere", "It changes a lot from place to place"],
        answer: 1,
        reveal: d => `<p class="verdict">It changes a lot from place to place.</p>
            <p>Across ${d.nCounties} counties, the typical (median) gap between White and Black children raised at the same
            family income is <strong>${d.gapMedian}</strong>. In ${d.nSmall} counties
            it is under $2k or reversed; in ${d.nBig} it is over $20k. Place matters, which means local action can too.
            You'll find your own county on the map.</p>`
    }
];

// Bring a stage (a question, or the "About this story" screen) to the middle of the
// screen, below the top bar; a stage taller than the screen lines up under the bar.
// `delay` waits for the previous stage's fade-out, which still takes up space.
function centerIntro(id, delay = 0) {
    setTimeout(() => requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (!el || el.hidden || currentPhase !== 1) return;
        const bar = document.querySelector(".phase-bar");
        const top = (bar ? bar.offsetHeight : 0) + 12;
        const r = el.getBoundingClientRect(), avail = window.innerHeight - top;
        const offset = r.height < avail ? (avail - r.height) / 2 : 0;
        smoothScrollTo(window.scrollY + r.top - top - offset);
    }), delay);
}

// After an answer: scroll just enough to show the whole answer (with its chart) AND the
// "Next question" button. Never scrolls the top of the answer under the top bar.
function showAnswer(quiz) {
    requestAnimationFrame(() => {
        const reveal = quiz.select(".quiz-reveal").node();
        const next = quiz.select(".quiz-next:not(.quiz-lock)").node();
        if (!reveal || !next) return;
        const bar = document.querySelector(".phase-bar");
        const top = (bar ? bar.offsetHeight : 0) + 12;
        const r = reveal.getBoundingClientRect(), n = next.getBoundingClientRect();
        const overflow = n.bottom + 24 - window.innerHeight;       // how far the button is below the fold
        if (overflow <= 0) return;                                  // already all visible
        const maxScroll = r.top - top;                              // keep the answer's top in view
        const dy = Math.min(overflow, Math.max(0, maxScroll));
        if (dy > 0) smoothScrollTo(window.scrollY + dy);
    });
}

// Small bar chart: adult household income for each group (same colors as the story's charts)
function groupBars(groups) {
    const max = d3.max(groups, g => g.value);
    return `<div class="group-bars">` + groups.map(g =>
        `<div class="gb-row"><span class="gb-label">${g.label}</span>
            <span class="gb-track"><span class="gb-bar" style="width:${100 * g.value / max}%;background:${g.color}"></span></span>
            <span class="gb-val">${fmtDollarsK(g.value)}</span></div>`).join("") + `</div>`;
}

// The reader's guess drawn on a 0–100 track against the real range
function guessBar(guess, lo, hi) {
    return `<div class="guess-bar" aria-hidden="true">
            <div class="guess-real" style="left:${lo}%;width:${Math.max(1, hi - lo)}%"></div>
            <div class="guess-you" style="left:${guess}%"><span>You: ${guess}%</span></div>
            <div class="guess-real-label" style="${(lo + hi) / 2 > 80 ? "right:0;transform:none" : `left:${(lo + hi) / 2}%`}">Data: ${lo}–${hi}%</div>
        </div>`;
}

// ---- Stage 1 art: a stack of dollar bills (drawn here so the stack is easy to change) ----
function drawIntroBills() {
    const g = d3.select("#intro-bills");
    const n = 7;
    for (let i = 0; i < n; i++) {
        const y = 160 - i * 17;
        // Position on an outer <g>; the CSS drop animation runs on the inner one
        // (a CSS transform would otherwise replace the SVG position)
        const bill = g.append("g")
            .attr("transform", `translate(${(i % 2 ? 6 : -4) + 30},${y}) rotate(${i % 2 ? 2 : -2})`)
            .append("g").attr("class", "bill-g")
            .style("animation-delay", `${i * 0.12}s`);
        const inner = bill;
        inner.append("rect").attr("class", "bill").attr("width", 200).attr("height", 30).attr("rx", 4).attr("y", -15);
        inner.append("rect").attr("class", "bill-inner").attr("x", 6).attr("y", -10).attr("width", 188).attr("height", 20).attr("rx", 3);
        inner.append("circle").attr("cx", 100).attr("cy", 0).attr("r", 9).attr("fill", "none").attr("stroke", "rgba(251,207,96,0.5)");
        if (i === n - 1) {
            inner.append("text").attr("class", "bill-sign").attr("x", 100).attr("y", 6)
                .attr("text-anchor", "middle").attr("font-size", 16).text("$");
        }
    }
}

// ---- Stage switching ----
// Stages: "art" (money + handcuffs), "q0" / "q1" / "q2" (questions), "purpose".
// Phase 1's segment nav (js/phases.js) calls introGoTo(stage) and listens
// through onIntroStage(stage) to highlight the current one.
let introStage = null;
let onIntroStage = () => {};
let introTimer = null;

function showStage(id) {
    const stages = ["intro-art", "intro-quiz", "intro-purpose"];
    stages.forEach(s => {
        const el = document.getElementById(s);
        if (s === id) {
            el.hidden = false;
            el.classList.remove("leave");
            el.classList.add("enter");
        } else if (!el.hidden) {
            el.classList.remove("enter");
            el.classList.add("leave");
            setTimeout(() => { if (introStageEl() !== s) { el.hidden = true; } el.classList.remove("leave"); }, INTRO_REDUCE_MOTION ? 0 : 550);
        }
    });
}
// Which stage element is current (so a quick back-and-forth never hides it)
function introStageEl() {
    if (introStage === "art") return "intro-art";
    if (introStage === "purpose") return "intro-purpose";
    return "intro-quiz";
}
function setStage(stage) {
    introStage = stage;
    onIntroStage(stage);
}

// The reader's answer to each question (index of the option), or null
let introAnswers = [null, null, null];
const introScore = () => introAnswers.filter((a, i) => {
    const q = INTRO_QUESTIONS[i];
    if (a === null) return false;
    return q.slider ? (introData ? q.isClose(a, introData) : false) : a === q.answer;
}).length;

function renderQuestion(i) {
    clearTimeout(introTimer);
    setStage("q" + i);
    const quiz = d3.select("#intro-quiz").html("");
    const item = INTRO_QUESTIONS[i];

    const progress = quiz.append("div").attr("class", "quiz-progress").attr("aria-label", `Question ${i + 1} of 3`);
    INTRO_QUESTIONS.forEach((_, j) => progress.append("span").classed("done", j <= i));

    quiz.append("p").attr("class", "eyebrow").text(`Question ${i + 1} of 3 · What do you think?`);
    quiz.append("h2").attr("class", "quiz-q").text(item.q);

    const options = quiz.append("div").attr("class", "quiz-options");
    const reveal = quiz.append("div").attr("class", "quiz-reveal").style("display", "none");

    // ---- Slider guess ----
    if (item.slider) {
        options.remove();
        const sl = item.slider;
        const box = quiz.insert("div", ".quiz-reveal").attr("class", "quiz-slider");
        const value = box.append("div").attr("class", "quiz-slider-value");
        const input = box.append("input").attr("type", "range")
            .attr("min", sl.min).attr("max", sl.max).attr("step", sl.step)
            .attr("aria-label", "Your guess");
        const ends = box.append("div").attr("class", "quiz-slider-ends");
        ends.append("span").text(sl.min + sl.unit.replace(" lower", "")); ends.append("span").text(sl.max + "%");
        const lock = box.append("button").attr("class", "quiz-next quiz-lock").text("Lock in my guess");
        const show = v => value.text(`${v}${sl.unit}`);
        input.property("value", introAnswers[i] ?? sl.start).on("input", function () { show(+this.value); });
        show(introAnswers[i] ?? sl.start);

        const submit = v => {
            introAnswers[i] = v;
            input.property("disabled", true);
            lock.remove();
            const render = () => reveal.html(item.reveal(introData, v));
            reveal.style("display", null);
            if (introData) render();
            else { reveal.html("<p>Loading the data…</p>"); const w = setInterval(() => { if (introData) { clearInterval(w); render(); showAnswer(quiz); } }, 200); }
            quiz.selectAll(".quiz-next:not(.quiz-lock)").remove();
            quiz.append("button").attr("class", "quiz-next").text("Next question →")
                .on("click", () => renderQuestion(i + 1))
                .node().focus({ preventScroll: true });
            if (!restoring) showAnswer(quiz);
        };
        let restoring = false;
        lock.on("click", () => submit(+input.property("value")));
        if (introAnswers[i] !== null) { restoring = true; submit(introAnswers[i]); restoring = false; }
        showStage("intro-quiz");
        if (!restoring) centerIntro("intro-quiz");
        return;
    }

    // ---- Choice ----
    function answer(picked) {
        introAnswers[i] = picked;
        options.selectAll("button")
            .property("disabled", true)
            .classed("picked", (o, j) => j === picked)
            .classed("correct", (o, j) => j === item.answer)
            .classed("wrong", (o, j) => j === picked && j !== item.answer);

        reveal.style("display", null)
            .html(introData ? item.reveal(introData) : "<p>Loading the data…</p>");
        // If the data was still loading, fill the answer in as soon as it arrives
        if (!introData) {
            const wait = setInterval(() => {
                if (introData) { clearInterval(wait); reveal.html(item.reveal(introData)); }
            }, 200);
        }

        const last = i === INTRO_QUESTIONS.length - 1;
        quiz.selectAll(".quiz-next").remove();
        return quiz.append("button").attr("class", "quiz-next")
            .text(last ? "See what this story is about →" : "Next question →")
            .on("click", () => last ? showPurpose() : renderQuestion(i + 1));
    }

    options.selectAll("button")
        .data(item.options)
        .join("button")
        .text(d => d)
        .on("click", (event, d) => {
            answer(item.options.indexOf(d)).node().focus({ preventScroll: true });
            showAnswer(quiz);
        });

    // Coming back to a question already answered: show the answer again
    if (introAnswers[i] !== null) answer(introAnswers[i]);

    showStage("intro-quiz");
    centerIntro("intro-quiz");
}

function showPurpose() {
    clearTimeout(introTimer);
    setStage("purpose");
    const answered = introAnswers.filter(a => a !== null).length;
    const score = introScore();
    d3.select("#intro-score").text(answered < 3
        ? `You answered ${answered} of 3 questions. You can go back to them in the bar above.`
        : `You got ${score} of 3 close. ${score === 3 ? "You already know how the system works; the data shows how big the gaps are." : "These patterns are easy to underestimate."}`);
    showStage("intro-purpose");
    centerIntro("intro-purpose", INTRO_REDUCE_MOTION ? 0 : 600);
}

// Money + handcuffs, then fade into the first question
function showArt() {
    clearTimeout(introTimer);
    setStage("art");
    // Rebuild the art so its drop / swing animations play again
    d3.select("#intro-bills").selectAll("*").remove();
    drawIntroBills();
    const art = document.querySelector(".intro-art");
    art.classList.remove("anim");
    void art.offsetWidth;   // restart the CSS animations
    art.classList.add("anim");
    showStage("intro-art");
    introTimer = setTimeout(() => renderQuestion(0), INTRO_ART_MS);
}

// Jump to a stage from the Phase 1 nav
function introGoTo(stage) {
    if (stage === "art") showArt();
    else if (stage === "purpose") showPurpose();
    else renderQuestion(+stage.slice(1));
}

// Start over: forget the answers and play the opening again
function restartIntro() {
    introAnswers = [null, null, null];
    showArt();
}

function startIntro() {
    if (introStarted) return;
    introStarted = true;
    showArt();
    // "Start" and "Skip" move on to Phase 2 (js/phases.js)
    d3.select("#intro-start").on("click", () => enterPhase(2));
    d3.select("#intro-skip").on("click", () => enterPhase(2));
}
