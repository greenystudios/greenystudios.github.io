import { initLantern } from './lantern.js';
import { unlock } from './achievements.js';

const CATCH_TIME = 200;    // ms from the click until the flame lights up the page
const LIGHT_TIME = 800;    // ms until the flame burns quietly
const OUT_TIME = 260;      // ms from the click until the flame is out
const SMOKE_TIME = 1700;   // ms until the smoke is gone
const PAGE_TIME = 1200;    // ms from the click until the whole page has changed
const NUDGE = 130;         // px per second

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let timers = [];
let change = null;         // the view transition that is playing

/**
 * The lantern on the menu: lit means dark mode. How it moves is in lantern.js, how it looks in
 * css/components/navigation.css. data-flame is out, lighting, lit or blowing.
 * Returns what intro.js needs: a push, a flame that burns in light mode too, and back to what fits the theme.
 */
export function initThemeToggle() {
    const root = document.documentElement;
    const lamp = document.getElementById('theme-toggle');
    if (!lamp) return;
    const nudge = initLantern();

    timers.forEach(clearTimeout); // of an earlier menu, see injectHTML.js
    let dark = localStorage.getItem('theme') === 'dark';

    const setPage = () => root.classList.toggle('dark-mode', dark);
    /** The pool of light around the lantern shrinks or grows, see css/components/handmade.css. */
    const showPage = () => {
        if (root.classList.contains('dark-mode') === dark) return;
        if (!document.startViewTransition) return setPage();
        root.classList.remove('to-dark', 'to-light');
        if (!calm.matches) root.classList.add(dark ? 'to-dark' : 'to-light');
        const current = change = document.startViewTransition(setPage);
        // Until it is over, the browser gives every click to <html>. Pass on those on the lantern.
        const clicks = new AbortController();
        root.addEventListener('click', event => {
            const box = lamp.getBoundingClientRect();
            const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
            if (event.target === root && inside) lamp.click();
        }, { signal: clicks.signal });
        current.ready.catch(() => {}); // skipped, the page has changed anyway
        current.finished.finally(() => {
            clicks.abort();
            if (change !== current) return;
            change = null;
            root.classList.remove('to-dark', 'to-light');
        });
    };
    const showFlame = state => { lamp.dataset.flame = state; };
    const settle = () => showFlame(dark ? 'lit' : 'out');

    lamp.addEventListener('click', () => {
        dark = !dark;
        localStorage.setItem('theme', dark ? 'dark' : 'light');
        lamp.setAttribute('aria-pressed', dark);
        if (dark) unlock('night-shift', PAGE_TIME);
        timers.forEach(clearTimeout);
        change?.skipTransition();
        if (calm.matches) {
            showPage();
            settle();
            return;
        }
        nudge(dark ? -NUDGE : NUDGE);
        showFlame(dark ? 'lighting' : 'blowing');
        timers = [setTimeout(showPage, dark ? CATCH_TIME : OUT_TIME), setTimeout(settle, dark ? LIGHT_TIME : SMOKE_TIME)];
    });

    setPage();
    lamp.setAttribute('aria-pressed', dark);
    settle();

    return {
        nudge,
        light() {
            timers.forEach(clearTimeout);
            showFlame('lighting');
            timers = [setTimeout(showFlame, LIGHT_TIME, 'lit')];
        },
        rest() {
            timers.forEach(clearTimeout);
            if (dark || lamp.dataset.flame === 'out') return settle();
            showFlame('blowing');
            timers = [setTimeout(settle, SMOKE_TIME)];
        },
    };
}
