// 3D tilt with a glass shine for any element with a data-tilt attribute, styled in css/components/tilt.css.
// It works for elements added later too. data-tilt="deep" is for elements with their own .glass and raised layers.
const MAX_TILT = 10;     // degrees, for elements up to FULL_SIZE pixels; larger ones turn less
const FULL_SIZE = 480;
const EASE = 0.16;       // share of the remaining distance covered per 60 Hz frame
const REST = { rx: 0, ry: 0, mx: 0.5, my: 0.2, lit: 0 };

const moving = new Map();   // element -> { now, goal }, only while it is not at rest
let pointer = null;         // newest pointer position that has not been handled yet
let active = null;
let frame = 0;
let last = 0;

/** Where the element would be without its tilt, so the tilt cannot feed back into itself. */
function flatBox(el) {
    const parent = el.offsetParent;
    if (!parent) return null; // removed or hidden
    const box = parent.getBoundingClientRect();
    return {
        left: box.left + parent.clientLeft + el.offsetLeft,
        top: box.top + parent.clientTop + el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
    };
}

const inside = (box, x, y) => x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;

function aim({ x, y, target, pressed }) {
    let el = target?.closest?.('[data-tilt]');
    // A tilted edge turns away from the cursor; without this it would flicker there
    if (!el && active && target?.contains?.(active)) el = active;
    const box = el && !pressed && flatBox(el);
    const next = box && inside(box, x, y) ? el : null;

    if (active && active !== next && moving.has(active)) moving.get(active).goal = REST;
    active = next;
    if (!next) return;

    if (!moving.has(next)) {
        moving.set(next, { now: { ...REST }, goal: REST });
        if (!next.querySelector('.glass')) {
            const glass = document.createElement('div');
            glass.className = 'glass';
            glass.setAttribute('aria-hidden', 'true');
            next.append(glass);
        }
        next.classList.add('is-tilting');
    }
    const mx = (x - box.left) / box.width;
    const my = (y - box.top) / box.height;
    const max = MAX_TILT * Math.min(1, FULL_SIZE / Math.max(box.width, box.height));
    moving.get(next).goal = { rx: (0.5 - my) * 2 * max, ry: (mx - 0.5) * 2 * max, mx, my, lit: 1 };
}

function step(time) {
    if (pointer) aim(pointer);
    pointer = null;

    const k = 1 - (1 - EASE) ** Math.min(Math.max(time - last, 0) / 16.7, 4);
    last = time;
    let busy = false;
    for (const [el, { now, goal }] of moving) {
        let settled = true;
        for (const key in now) {
            if (now[key] === goal[key]) continue;
            now[key] += (goal[key] - now[key]) * k;
            if (Math.abs(goal[key] - now[key]) > 0.002) settled = false;
            else now[key] = goal[key];
            el.style.setProperty(`--${key}`, now[key].toFixed(4));
        }
        if (!settled) busy = true;
        else if (goal === REST) {
            for (const key in now) el.style.removeProperty(`--${key}`);
            el.classList.remove('is-tilting');
            moving.delete(el);
        }
    }
    frame = busy ? requestAnimationFrame(step) : 0;
}

function follow(next) {
    pointer = next;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
}

export function initTilt() {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    document.documentElement.classList.add('tilt-on');

    document.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        if (!active && !e.target.closest?.('[data-tilt]')) return;
        follow({ x: e.clientX, y: e.clientY, target: e.target, pressed: e.buttons > 0 });
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => active && follow({ target: null }));
}
