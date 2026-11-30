/* ==========================================================================
   theme.js - light / dark mode
   --------------------------------------------------------------------------
   Loaded in <head> so the right colors apply before the page draws.
   The theme starts from the reader's device setting (prefers-color-scheme)
   and remembers their own choice in this browser (localStorage).
   The toggle button lives in the top bar (js/phases.js). Switching fires a
   "themechange" event; main.js redraws what has theme-dependent colors in
   JavaScript (the county map's color scale).
   ========================================================================== */

const THEME_KEY = "unequal-ladders-theme";

function storedTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; }
}

function currentTheme() {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function setTheme(theme, remember = true) {
    document.documentElement.dataset.theme = theme;
    if (remember) { try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* private mode: ignore */ } }
    document.dispatchEvent(new CustomEvent("themechange", { detail: theme }));
}

function toggleTheme() {
    setTheme(currentTheme() === "light" ? "dark" : "light");
}

// Start: the reader's saved choice, otherwise the device setting
(function initTheme() {
    const saved = storedTheme();
    const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    document.documentElement.dataset.theme = saved || (prefersLight ? "light" : "dark");
    // Follow the device setting while the reader hasn't picked one themselves
    if (!saved && window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", e => {
            if (!storedTheme()) setTheme(e.matches ? "light" : "dark", false);
        });
    }
})();
