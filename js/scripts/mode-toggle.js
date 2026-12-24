import { initLantern } from './lantern.js';

const CATCH_TIME = 200;    // ms from the click until the flame lights up the page
const LIGHT_TIME = 800;    // ms until the flame burns quietly
const OUT_TIME = 260;      // ms from the click until the flame is out
const SMOKE_TIME = 1700;   // ms until the smoke is gone
const NUDGE = 130;         // px per second

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let timers = [];

/**
 * The lantern on the menu: lit means dark mode. How it moves is in lantern.js, how it looks in
 * css/components/navigation.css. data-flame is out, lighting, lit or blowing.
 */
export function initThemeToggle() {
    const root = document.documentElement;
    const lamp = document.getElementById('theme-toggle');
    if (!lamp) return;
    const nudge = initLantern();

    timers.forEach(clearTimeout); // of an earlier menu, see injectHTML.js
    let dark = localStorage.getItem('theme') === 'dark';

    const showPage = () => {
        root.classList.toggle('dark-mode', dark);
        root.classList.toggle('lamp-lit', dark); // flickers once, see css/components/handmade.css
    };
    const showFlame = state => { lamp.dataset.flame = state; };
    const settle = () => showFlame(dark ? 'lit' : 'out');

    lamp.addEventListener('click', () => {
        dark = !dark;
        localStorage.setItem('theme', dark ? 'dark' : 'light');
        lamp.setAttribute('aria-pressed', dark);
        timers.forEach(clearTimeout);
        if (calm.matches) {
            showPage();
            settle();
            return;
        }
        nudge(dark ? -NUDGE : NUDGE);
        showFlame(dark ? 'lighting' : 'blowing');
        timers = [setTimeout(showPage, dark ? CATCH_TIME : OUT_TIME), setTimeout(settle, dark ? LIGHT_TIME : SMOKE_TIME)];
    });

    root.classList.toggle('dark-mode', dark);
    lamp.setAttribute('aria-pressed', dark);
    settle();
}
