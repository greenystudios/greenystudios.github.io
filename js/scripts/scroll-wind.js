// The air belongs to the page. When the page scrolls, it blows past everything that is fixed to the screen, like the
// lantern and the seasonal particles. They all ask this file how hard, so they move together.
const MAX_WIND = 3000;   // px per second
const EASE = 14;         // how fast the wind follows the scrolling, per second
const PAUSE = 250;       // ms without a question: the page was away, so what it scrolled meanwhile doesn't count

let wind = 0;
let lastTime = -Infinity;
let lastY = 0;

/** The vertical wind in px per second for this animation frame. Scrolling down makes it blow up (negative). */
export function scrollWind(now) {
    const passed = now - lastTime;
    if (passed <= 0) return wind; // already measured in this frame
    const moved = scrollY - lastY;
    lastTime = now;
    lastY = scrollY;
    if (passed > PAUSE) return wind = 0;

    const jumped = Math.abs(moved) > innerHeight; // like a link to another part of the page
    const target = jumped ? 0 : Math.max(-MAX_WIND, Math.min(MAX_WIND, -moved / passed * 1000));
    wind += (target - wind) * (1 - Math.exp(-EASE * passed / 1000));
    if (!target && Math.abs(wind) < 1) wind = 0;
    return wind;
}
