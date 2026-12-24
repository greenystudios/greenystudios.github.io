// The start of a visit: the lantern falls into the dark, catches fire and lights up the page.
// The script in the head of index.html decides if it plays, css/components/intro.css has the dark layer.
//   ?intro=on   always plays it, except for visitors who prefer reduced motion
const MENU_LIMIT = 2000;   // ms after the page went dark, a menu that comes later doesn't get an intro
const FALL_TIME = 450;     // ms
const CATCH_TIME = 200;    // ms from the sparks until there is light
const LIGHT_TIME = 1300;   // ms, the same as intro-light in the css
const SKIP_TIME = 200;     // ms, the same as the transition in the css
const SWING = 260;         // px per second
const SKIP_ON = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

const root = document.documentElement;
let listeners = null;
let timers = [];
let lantern = null;        // from initThemeToggle

function finish() {
    timers.forEach(clearTimeout);
    listeners.abort();
    delete root.dataset.intro;
}

function skip() {
    if (root.dataset.intro === 'skip') return;
    timers.forEach(clearTimeout);
    root.dataset.intro = 'skip';
    lantern?.rest();
    timers = [setTimeout(finish, SKIP_TIME)];
}

/** Before the menu is fetched: from here on the visitor can skip it, and a slow menu does too. */
export function prepareIntro() {
    if (!root.dataset.intro) return;
    listeners = new AbortController();
    for (const type of SKIP_ON) addEventListener(type, skip, { passive: true, capture: true, signal: listeners.signal });
    timers = [setTimeout(skip, Math.max(0, MENU_LIMIT - (performance.now() - window.introStart)))];
}

/** When the menu is there, with what initThemeToggle returned. */
export function playIntro(controls) {
    if (root.dataset.intro !== 'dark' || lantern || !controls) return;
    lantern = controls;
    timers.forEach(clearTimeout);
    document.querySelector('.lantern').animate([
        { translate: '0 -280px', easing: 'cubic-bezier(.5, 0, .9, .6)' },
        { translate: '0 0', offset: .72, easing: 'ease-out' },
        { translate: '0 -9px', offset: .86, easing: 'ease-in' },
        { translate: '0 0' },
    ], FALL_TIME);
    timers = [
        setTimeout(lantern.nudge, FALL_TIME * .72, SWING),
        setTimeout(lantern.light, FALL_TIME),
        setTimeout(() => { root.dataset.intro = 'light'; }, FALL_TIME + CATCH_TIME),
        setTimeout(() => { finish(); lantern.rest(); }, FALL_TIME + CATCH_TIME + LIGHT_TIME),
    ];
}
