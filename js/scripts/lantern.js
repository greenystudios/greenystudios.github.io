// The lantern on its chain, hanging from the menu. This file only moves it, mode-toggle.js lights it.
// Sizes and place: css/components/navigation.css
//
// The chain is a row of points at fixed distances (Verlet integration). The last one is the weight of the lantern.
import { scrollWind } from './scroll-wind.js';
import { unlock } from './achievements.js';

const STEP = 1 / 120;          // seconds, the same on every screen
const PASSES = 16;             // more makes the chain stiffer
const GRAVITY = 2400;          // px per second²
const LINK_DRAG = 2.4;         // how much hold the air has, per second
const LANTERN_DRAG = 1.6;
const SIDEWAYS = 0.3;          // share of the scroll wind that blows sideways
const LINK_LENGTH = 11.5;      // px, about
const LANTERN_WEIGHT = 8;      // a link is 1
const MIDDLE = 0.55;           // where the weight is in the lantern, from the top
const MAX_THROW = 2200;        // px per second
const THROW_FROM = 500;        // px per second
const PULL_FROM = 0.4;         // share of the chain, pulled this far aside it swings without a throw
const DRAG_FROM = 6;           // px, less is a click
const BUMP_FROM = 500;         // px per second, slower cursors go for a click
const BUMP_PAUSE = 150;        // ms
const REST_SPEED = 3;          // px per second
const REST_TIME = 0.8;         // seconds, longer than the lantern stands still at the end of a swing

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let cleanUp = null;

/** Starts the physics and returns nudge(speed): a push sideways in px per second. */
export function initLantern() {
    cleanUp?.(); // the menu was replaced, see injectHTML.js
    const holder = document.querySelector('.lantern');
    const lamp = holder?.querySelector('button');
    const chain = holder?.querySelector('.lantern-chain');
    if (!lamp || !chain) return () => {};

    const listeners = new AbortController();
    const { signal } = listeners;
    let points, links, reach, width, height, bodyLength, sizes;
    let room = [0, 0];         // how far the lantern can go to the left and right
    let anchor = { x: 0, y: 0 };
    let grab = null;           // { id, startX, startY, x, y, offset }, offset is set once it is a drag
    let dragged = false;
    let cursor = null;
    let lastBump = 0;
    let frame = 0;
    let last = 0;
    let left = 0;              // time that is not simulated yet
    let still = 0;
    let time = 0;

    const body = () => points.at(-1);
    const push = (point, x, y) => { point.px -= x * STEP; point.py -= y * STEP; };

    function build() {
        const style = getComputedStyle(holder);
        const [w, h, length] = ['--lantern-width', '--lantern-height', '--chain-length'].map(name => parseFloat(style.getPropertyValue(name)));
        const box = holder.getBoundingClientRect();
        anchor = { x: box.left + box.width / 2, y: box.top };
        room = [8 + w / 2 - anchor.x, document.documentElement.clientWidth - 8 - w / 2 - anchor.x];
        if (sizes === `${w} ${h} ${length}`) return;

        sizes = `${w} ${h} ${length}`;
        [width, height, bodyLength] = [w, h, h * MIDDLE];
        const count = Math.max(3, Math.round(length / LINK_LENGTH));
        const link = length / count;
        reach = length + bodyLength;
        points = Array.from({ length: count + 2 }, (_, i) => {
            const y = i <= count ? i * link : reach;
            return { x: 0, y, px: 0, py: y, mass: i === 0 ? 0 : i <= count ? 1 : 1 / LANTERN_WEIGHT, rest: i <= count ? link : bodyLength };
        });
        // The links are turned a quarter each time, so every other one is seen from the side
        const half = link / 2 + 1.6;
        chain.innerHTML = Array.from({ length: count }, (_, i) => i % 2
            ? `<path d="M0 ${-half}V${half}"/>`
            : `<rect x="-3" y="${-half}" width="6" height="${half * 2}" rx="3"/>`).join('');
        links = [...chain.children];
    }

    function simulate(wind) {
        time += STEP;
        const side = -wind * SIDEWAYS * (0.75 + 0.5 * Math.sin(time * 5));
        for (const point of points) {
            if (!point.mass) continue;
            const drag = point === body() ? LANTERN_DRAG : LINK_DRAG;
            const vx = (point.x - point.px) / STEP;
            const vy = (point.y - point.py) / STEP;
            point.px = point.x;
            point.py = point.y;
            point.x += (vx + (side - vx) * drag * STEP) * STEP;
            point.y += (vy + (GRAVITY + (wind - vy) * drag) * STEP) * STEP;
        }
        if (grab?.offset) {
            // Follows the cursor as far as the chain allows
            const x = grab.x - anchor.x + grab.offset.x;
            const y = Math.max(bodyLength, grab.y - anchor.y + grab.offset.y);
            const far = Math.min(1, reach / Math.hypot(x, y));
            body().x += (x * far - body().x) * 0.3;
            body().y += (y * far - body().y) * 0.3;
        }
        const hook = points.at(-2);
        for (let pass = 0; pass < PASSES; pass++) {
            for (let i = 1; i < points.length; i++) {
                const [a, b] = [points[i - 1], points[i]];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const distance = Math.hypot(dx, dy) || 0.001;
                const fix = (distance - b.rest) / distance / (a.mass + b.mass);
                a.x += dx * fix * a.mass;
                a.y += dy * fix * a.mass;
                b.x -= dx * fix * b.mass;
                b.y -= dy * fix * b.mass;
            }
            // Never into the menu, off the screen or upside down
            for (const point of points) if (point.mass) point.y = Math.max(point.y, 2);
            body().x = clamp(body().x, ...room);
            body().y = Math.max(body().y, bodyLength);
            hook.y = Math.min(hook.y, body().y - bodyLength * 0.3);
        }
    }

    function render() {
        links.forEach((link, i) => {
            const [a, b] = [points[i], points[i + 1]];
            const turn = Math.atan2(a.x - b.x, b.y - a.y) * 180 / Math.PI;
            link.setAttribute('transform', `translate(${((a.x + b.x) / 2).toFixed(2)} ${((a.y + b.y) / 2).toFixed(2)}) rotate(${turn.toFixed(2)})`);
        });
        const hook = points.at(-2);
        const turn = Math.atan2(hook.x - body().x, body().y - hook.y);
        lamp.style.transform = `translate(${hook.x.toFixed(2)}px, ${hook.y.toFixed(2)}px) rotate(${turn.toFixed(4)}rad)`;
    }

    function tick(now) {
        const passed = Math.min((now - last) / 1000, 0.05); // no jumps after a pause
        last = now;
        left += passed;
        const wind = scrollWind(now);
        while (left >= STEP) {
            simulate(wind);
            left -= STEP;
        }
        render();
        const moving = grab || wind || points.some(p => Math.hypot(p.x - p.px, p.y - p.py) / STEP > REST_SPEED);
        still = moving ? 0 : still + passed;
        frame = still < REST_TIME ? requestAnimationFrame(tick) : 0;
    }

    function wake() {
        still = 0;
        if (frame || calm.matches || document.hidden) return;
        last = performance.now();
        left = 0;
        scrollWind(last); // measures from here
        frame = requestAnimationFrame(tick);
    }

    function sleep() {
        cancelAnimationFrame(frame);
        frame = 0;
    }

    /** Hangs straight down. */
    function reset() {
        sleep();
        grab = null;
        lamp.classList.remove('is-dragged');
        sizes = null;
        build();
        render();
    }

    function resize() {
        const before = sizes;
        build();
        if (sizes !== before) render();
        wake();
    }

    function nudge(speed) {
        if (calm.matches) return;
        push(body(), speed, 0);
        wake();
    }

    /** A fast cursor that goes over the lantern takes it along. */
    function bump(event) {
        const from = cursor;
        cursor = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        const passed = from ? cursor.time - from.time : 0;
        if (event.pointerType !== 'mouse' || event.buttons || calm.matches || passed <= 0 || passed > 100) return;
        const dx = cursor.x - from.x;
        const dy = cursor.y - from.y;
        const speed = Math.hypot(dx, dy) / passed * 1000;
        if (speed < BUMP_FROM || cursor.time - lastBump < BUMP_PAUSE) return;
        const x = anchor.x + body().x - from.x;
        const y = anchor.y + body().y - from.y;
        const along = clamp((x * dx + y * dy) / (dx * dx + dy * dy), 0, 1);
        if (Math.hypot(x - along * dx, y - along * dy) > width * 0.6) return;
        lastBump = cursor.time;
        const power = Math.min(speed * 0.2, 520) / Math.hypot(dx, dy);
        push(body(), dx * power, dy * power);
        wake();
    }

    lamp.addEventListener('pointerdown', event => {
        dragged = false;
        if (event.button || calm.matches || grab) return;
        lamp.setPointerCapture(event.pointerId); // also makes a click count when the lantern swings away from the cursor
        grab = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, offset: null };
        wake();
    }, { signal });
    lamp.addEventListener('pointermove', event => {
        if (event.pointerId !== grab?.id) return;
        [grab.x, grab.y] = [event.clientX, event.clientY];
        if (grab.offset || Math.hypot(grab.x - grab.startX, grab.y - grab.startY) < DRAG_FROM) return;
        dragged = true;
        grab.offset = { x: anchor.x + body().x - grab.x, y: anchor.y + body().y - grab.y };
        lamp.classList.add('is-dragged');
    }, { signal });
    const release = event => {
        if (event.pointerId !== grab?.id) return;
        const wasDrag = Boolean(grab.offset);
        grab = null;
        lamp.classList.remove('is-dragged');
        const speed = Math.hypot(body().x - body().px, body().y - body().py) / STEP;
        if (wasDrag && (speed > THROW_FROM || Math.abs(body().x) > reach * PULL_FROM)) unlock('let-it-swing');
        if (speed > MAX_THROW) {
            body().px = body().x - (body().x - body().px) * MAX_THROW / speed;
            body().py = body().y - (body().y - body().py) * MAX_THROW / speed;
        }
        wake();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) lamp.addEventListener(type, release, { signal });
    // Letting go is not a click. Those from a keyboard or controller have no detail and always count.
    lamp.addEventListener('click', event => {
        if (dragged && event.detail) event.stopImmediatePropagation();
        dragged = false;
    }, { capture: true, signal });

    document.addEventListener('pointermove', bump, { passive: true, signal });
    addEventListener('scroll', wake, { passive: true, signal });
    addEventListener('resize', resize, { signal });
    document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()), { signal });
    calm.addEventListener('change', reset, { signal });

    cleanUp = () => {
        sleep();
        listeners.abort();
    };
    reset();
    return nudge;
}
