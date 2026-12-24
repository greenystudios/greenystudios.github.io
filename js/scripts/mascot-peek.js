// Greeny occasionally peeks in from a random spot, then hides again.
//   ?peek=debug  plays every clip from every side, back to back
//   ?peek=webp   same, using the Safari fallback files
//
// To add a clip: put NAME.webm and NAME.webp (transparent, square) in assets/mascot and list it here.
// "up" clips must rise from the bottom of the frame, "side" clips must enter from its right edge. He may not touch any
// other edge, or he looks cut off. tools/render_peeks.py renders them. Raise VERSION when a clip changes.
//
// He also looks over the top of elements with data-peek, or of the cards in them. Only use it on something with a
// visible box, there has to be something to hide behind.
const CLIPS = [
    { name: 'peek-wave', from: 'side', seconds: 2.63 },
    { name: 'peek-side', from: 'side', seconds: 2.8 },
    { name: 'peek-up', from: 'up', seconds: 3 },
    { name: 'peek-jump', from: 'up', seconds: 2 },
];
const VERSION = 2;             // in the file URLs, or browsers keep playing the old clip they stored
const FIRST_DELAY = [5, 10];   // seconds
const DELAY = [12, 30];
const DELAY_MOBILE = [25, 50];
const CARDS = '.card-tilt, .channel';
const SINK = 12;               // px he stands behind a card, so no gap shows when it tilts or lifts
const CORNER = 24;             // px to stay away from the rounded corners

const mode = new URLSearchParams(location.search).get('peek');
const debug = mode === 'debug' || mode === 'webp';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 768px)');

// WebKit (Safari, and every iOS browser) plays VP9 without its transparency.
const ua = navigator.userAgent;
const webkit = /iP(hone|ad|od)/.test(ua)
    || (/Safari\//.test(ua) && !/Chrom(e|ium)|Edg|Android/.test(ua));
const useWebp = webkit || mode === 'webp';

const between = (min, max) => min + Math.random() * (max - min);
const pick = list => list[Math.floor(Math.random() * list.length)];

let timer = 0;
let current = null;
let lastClip = null;
let debugStep = 0;

function clear() {
    if (!current) return;
    clearTimeout(current.timeout);
    if (current.url) URL.revokeObjectURL(current.url);
    current.el.remove();
    current = null;
}

function schedule(range) {
    clearTimeout(timer);
    if (calm.matches || document.hidden) return;
    timer = setTimeout(peek, (debug ? 0.3 : between(...range)) * 1000);
}
const next = () => schedule(small.matches ? DELAY_MOBILE : DELAY);

/** Boxes whose top edge is on screen, with room above it and wide enough to hide him: { host, box, sink }. */
function ledges(size) {
    return [...document.querySelectorAll('[data-peek]')].flatMap(host => {
        const cards = [...host.querySelectorAll(CARDS)];
        const boxes = (cards.length ? cards : [host])
            .filter(el => el.offsetParent && !el.closest('.is-waiting')) // not filtered out, and settled: see scroll-effects.js
            .map(el => ({ host, box: el.getBoundingClientRect(), sink: cards.length ? SINK : 0 }));
        return boxes.filter(({ box }) => box.top < boxes[0].box.top + 20); // the top row, there is no room between rows
    }).filter(({ box }) => box.top > size + 80 && box.top < innerHeight - 20 && box.width >= size + CORNER * 2);
}

/** Where a clip could appear: { host, css, rect, flip }. */
function placement(clip, size, side) {
    const width = document.documentElement.clientWidth;
    if (clip.from === 'side') {
        const top = between(100, Math.max(100, innerHeight - size - 20));
        const left = side === 'left' || (side !== 'right' && Math.random() < 0.5);
        const x = left ? 0 : width - size;
        return { css: { top: `${top}px`, [left ? 'left' : 'right']: 0 }, flip: left, rect: [x, top, size] };
    }
    const ledge = side === 'bottom' ? null : pick(ledges(size));
    if (ledge && (side === 'ledge' || Math.random() < 0.65)) {
        const { host, box, sink } = ledge;
        const origin = host.getBoundingClientRect();
        const x = box.left + between(CORNER, box.width - size - CORNER);
        const y = box.top - size;
        return { host, css: { left: `${x - origin.left}px`, top: `${y - origin.top + sink}px` }, rect: [x, y, size] };
    }
    if (side === 'ledge') return null;
    const x = between(16, Math.max(16, width - size - 16));
    return { css: { left: `${x}px`, bottom: 0 }, rect: [x, innerHeight - size, size] };
}

/** Never sit on top of something clickable. */
function blocked([x, y, size]) {
    return [...document.querySelectorAll('a, button, iframe, .bubble')].some(el => {
        const b = el.getBoundingClientRect();
        return b.width && b.left < x + size && b.right > x && b.top < y + size && b.bottom > y;
    });
}

function choose(size) {
    if (debug) {
        const runs = CLIPS.flatMap(c => (c.from === 'side' ? ['right', 'left'] : ['bottom', 'ledge']).map(s => [c, s]));
        const [clip, side] = runs[debugStep++ % runs.length];
        const spot = placement(clip, size, side);
        return spot && { clip, spot, side };
    }
    for (let i = 0; i < 16; i++) {
        const clip = pick(CLIPS.filter(c => c !== lastClip));
        const spot = placement(clip, size);
        if (!blocked(spot.rect)) return { clip, spot };
    }
    return null;
}

async function peek() {
    clear();
    if (document.body.style.overflow === 'hidden') return next(); // menu or image viewer is open
    const size = small.matches ? 130 : Math.round(between(190, 250));
    const choice = choose(size);
    if (!choice) return debug ? next() : schedule([4, 8]); // no free spot at this scroll position

    const { clip, spot, side } = choice;
    lastClip = clip;
    const el = document.createElement('div');
    el.className = `peek${spot.host ? '' : ' peek-fixed'}${spot.flip ? ' peek-flip' : ''}`;
    el.setAttribute('aria-hidden', 'true');
    el.dataset.clip = clip.name;
    if (side) el.dataset.side = side;
    el.style.setProperty('--peek-size', `${size}px`);
    Object.assign(el.style, spot.css);
    const run = current = { el };
    const finish = () => {
        if (current !== run) return;
        clear();
        next();
    };

    try {
        let media;
        if (useWebp) {
            // A fresh object URL restarts the animation; reusing the file URL would show its last frame.
            const file = await fetch(`/assets/mascot/${clip.name}.webp?v=${VERSION}`);
            if (!file.ok) throw new Error(`${clip.name}: ${file.status}`);
            run.url = URL.createObjectURL(await file.blob());
            media = new Image();
            media.alt = '';
            media.src = run.url;
        } else {
            media = document.createElement('video');
            media.muted = media.playsInline = true;
            media.disablePictureInPicture = true;
            media.src = `/assets/mascot/${clip.name}.webm?v=${VERSION}`;
            media.addEventListener('ended', finish);
        }
        if (current !== run) { // hidden while loading
            if (run.url) URL.revokeObjectURL(run.url);
            return;
        }
        el.append(media);
        if (spot.host) spot.host.prepend(el); // before the cards, so they cover his lower edge
        else document.body.append(el);
        if (!useWebp) await media.play();
        if (current === run) run.timeout = setTimeout(finish, (clip.seconds + (useWebp ? 0.1 : 1)) * 1000);
    } catch (err) {
        if (current === run) console.warn('Greeny could not peek:', err);
        finish();
    }
}

export function initMascotPeek() {
    const restart = () => {
        clearTimeout(timer);
        clear();
        schedule(FIRST_DELAY);
    };
    document.addEventListener('visibilitychange', restart);
    calm.addEventListener('change', restart);
    restart();
}
