/* ==========================================================================
   titleLadder.js - turns the "dd" in the title "Unequal Ladders" into a ladder
   --------------------------------------------------------------------------
   The two d's stay real text in the title font (Fraunces), so they match the
   rest of the title exactly. Their tall stems are the ladder's rails; this
   script adds the rungs between them.

   To put the rungs exactly between the stems, whatever the font size, it
   draws "dd" in the same font on an off-screen canvas, finds where each stem
   starts and ends at the height of each rung (the italic stems slant, so this
   is done at the top and bottom of each rung), and draws each rung as a
   slanted bar that fills the gap and tucks slightly into both stems.
   The SVG is sized in em, so it scales with the title; it is redrawn when the
   window is resized (the title's font size depends on the window width).
   ========================================================================== */

function drawTitleLadder() {
    const svg = document.querySelector(".dd-rungs");
    if (!svg) return;
    const word = svg.closest("span[aria-hidden]");
    const cs = getComputedStyle(word);
    const size = parseFloat(cs.fontSize);
    if (!size) return;
    const font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;

    // Draw "dd" with the baseline at y = base, starting at x = pad
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.font = font;
    const m = ctx.measureText("dd");
    const pad = Math.ceil(size * 0.3);
    const ascent = Math.ceil(m.actualBoundingBoxAscent);
    const W = Math.ceil(m.width) + 2 * pad, H = ascent + 2 * pad;
    canvas.width = W; canvas.height = H;
    ctx.font = font;                       // resizing the canvas resets its state
    ctx.fillStyle = "#000";
    ctx.textBaseline = "alphabetic";
    const base = ascent + pad;
    ctx.fillText("dd", pad, base);
    const xHeight = ctx.measureText("x").actualBoundingBoxAscent;
    const pixels = ctx.getImageData(0, 0, W, H).data;

    // Inked runs along one pixel row: [[start, end], ...]
    const runs = y => {
        const out = [];
        let start = null;
        for (let x = 0; x < W; x++) {
            const ink = pixels[(y * W + x) * 4 + 3] > 128;
            if (ink && start === null) start = x;
            if (!ink && start !== null) { out.push([start, x]); start = null; }
        }
        if (start !== null) out.push([start, W]);
        return out;
    };
    // A row is usable for a rung when it crosses exactly the two stems: two
    // stem-thin runs of ink (Fraunces italic d's have a hooked top, and the
    // second d's bowl starts at the x-height; neither may be in a rung's way)
    const stemMax = size * 0.32;   // heavy fonts (Rubik 900) have stems around 0.24em
    const gap = y => {
        const r = runs(Math.round(y));
        if (r.length !== 2) return null;
        if (r[0][1] - r[0][0] > stemMax || r[1][1] - r[1][0] > stemMax) return null;
        return [r[0][1], r[1][0]];
    };

    // The tallest band of usable rows above the x-height
    const xh = base - xHeight;
    let bandBottom = null, bandTop = null;
    for (let y = Math.floor(xh) - 2; y > base - ascent; y--) {
        if (gap(y)) { if (bandBottom === null) bandBottom = y; bandTop = y; }
        else if (bandBottom !== null) break;
    }
    if (bandBottom === null) { svg.innerHTML = ""; return; }

    // Two rungs, evenly spaced in that band
    const span = bandBottom - bandTop;
    const thick = Math.max(2, Math.min(size * 0.05, span / 5));
    const tuck = size * 0.02;              // how far a rung reaches into each stem
    const centers = [bandBottom - span * 0.27, bandBottom - span * 0.73];   // bottom rung first

    // Coordinates relative to the anchor: x from the start of "dd", y from the baseline (up = negative)
    const toX = x => x - pad, toY = y => y - base;
    const polys = centers.map(c => {
        const y0 = c - thick / 2, y1 = c + thick / 2;
        const g0 = gap(Math.max(bandTop, y0)), g1 = gap(Math.min(bandBottom, y1));
        if (!g0 || !g1) return null;
        return [
            [toX(g0[0] - tuck), toY(y0)], [toX(g0[1] + tuck), toY(y0)],
            [toX(g1[1] + tuck), toY(y1)], [toX(g1[0] - tuck), toY(y1)]
        ];
    }).filter(Boolean);

    // SVG box: from the left of the padding to the right of "dd", from the stem tops to the baseline.
    // Sized in em so it follows the title's font size.
    const vx = -pad, vy = -(ascent + pad), vw = W, vh = ascent + pad;
    svg.setAttribute("viewBox", `${vx} ${vy} ${vw} ${vh}`);
    svg.style.width = (vw / size) + "em";
    svg.style.height = (vh / size) + "em";
    svg.style.left = (vx / size) + "em";
    svg.innerHTML = polys.map(p =>
        `<polygon class="dd-rung" points="${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}"/>`
    ).join("");
}

(function setupTitleLadder() {
    const word = document.querySelector(".title-slide .title span[aria-hidden]");
    if (!word) return;
    // Wait for the title font so the canvas measures the real glyphs
    const cs = getComputedStyle(word);
    const fontSpec = `${cs.fontStyle} ${cs.fontWeight} 100px ${cs.fontFamily}`;
    const run = () => drawTitleLadder();
    if (document.fonts && document.fonts.load) {
        document.fonts.load(fontSpec, "dd").then(run, run);
        document.fonts.ready.then(run);
    } else {
        run();
    }
    let timer;
    window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(run, 150); });
})();
