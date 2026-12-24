// Small surprises. The styles are at the end of css/components/handmade.css.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const between = (min, max) => min + Math.random() * (max - min);

/* Poke Greeny three times */
const GREENY = '.hero-art img, .footer-mascot img';
const POKES = 3;
const POKE_TIME = 1500;      // ms from the first to the last poke
const MENACE_TIME = 4500;
const MENACE_TIME_CALM = 3000;
// Where the signs are around the picture: x and y of their middle, size (all as a share of its width or height), degrees
const SIGNS = [
    [-.06, .62, .20, -12], [.04, .30, .25, -6], [.17, .04, .17, 4], [.40, -.07, .14, -4], [.66, -.04, .17, 6],
    [.88, .16, .22, 8], [1.04, .46, .25, 12], [.96, .80, .18, 4], [.06, .90, .16, -8],
];

let pokes = [];
let menacing = false;

function menace(greeny) {
    menacing = true;
    const box = greeny.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const time = calm.matches ? MENACE_TIME_CALM : MENACE_TIME;

    const shade = document.createElement('div');
    shade.className = 'menace-shade';
    const signs = document.createElement('div');
    signs.className = 'menace';
    Object.assign(signs.style, { left: `${box.left + scrollX}px`, top: `${box.top + scrollY}px` }); // scrolls along
    signs.append(...SIGNS.map(([x, y, share, turn], i) => {
        const sign = document.createElement('i');
        const size = Math.min(110, Math.max(30, share * box.width));
        const left = Math.min(width - size - 6, Math.max(6, box.left + x * box.width - size / 2)) - box.left;
        sign.style.cssText = `left:${left}px;top:${y * box.height - size / 2}px;width:${size}px;--turn:${turn}deg;--wait:${(i * 0.13).toFixed(2)}s`;
        return sign;
    }));
    for (const el of [shade, signs]) {
        el.setAttribute('aria-hidden', 'true');
        el.style.setProperty('--time', `${time}ms`);
    }
    greeny.style.setProperty('--time', `${time}ms`);
    greeny.classList.add('is-menacing');
    document.body.append(shade, signs);

    setTimeout(() => {
        shade.remove();
        signs.remove();
        greeny.classList.remove('is-menacing');
        greeny.style.removeProperty('--time');
        pokes = [];
        menacing = false;
    }, time);
}

function poke(event) {
    const greeny = event.target.closest?.(GREENY);
    if (!greeny || menacing) return;
    const eye = greeny.parentElement.querySelector('.ghoul-eye');
    if (!calm.matches) for (const el of [greeny, eye]) el?.animate({ rotate: ['0deg', '-4deg', '3deg', '-1.5deg', '0deg'], scale: ['1', '.96 .94', '1.03', '1', '1'] }, 380);
    const now = performance.now();
    pokes = [...pokes.filter(time => now - time < POKE_TIME), now];
    if (pokes.length >= POKES) menace(greeny);
}

/* The soot on the footer turns to dust when the cursor touches it. A bit later a new one appears somewhere else. */
const TOUCH = 8;             // px around a ball
const AWAY = [2500, 5000];   // ms
const SPECKS = 11;
const FLOWER_CHANCE = 1 / 12; // the carrier holds a flower instead of coal
const CLEAR = 120;           // px between the cursor and a new ball
const gone = new WeakSet();
let cursor = null;           // where it was last, and when

const middle = soot => soot.offsetLeft + soot.offsetWidth / 2;
// The one that carries something has its arms out
const reach = soot => soot.offsetWidth * (soot.querySelector('b') ? .7 : .5);

function giveLoad(soot) {
    const load = soot.querySelector('b');
    if (load) load.className = Math.random() < FLOWER_CHANCE ? (Math.random() < .5 ? 'is-green' : 'is-purple') : '';
}

/** Dust, and whatever the ball was carrying, in a layer of their own because the ball itself disappears. */
function scatter(row, soot) {
    const size = soot.offsetWidth;
    const layer = document.createElement('div');
    layer.className = 'soot-dust';
    layer.style.cssText = `left:${middle(soot)}px;bottom:${size / 2 - 3}px`;
    row.append(layer);
    const flights = Array.from({ length: SPECKS }, (_, i) => {
        const speck = document.createElement('span');
        const width = size * between(.1, .34);
        const angle = (i + Math.random()) / SPECKS * Math.PI * 2;
        const x = Math.cos(angle) * size;
        const y = Math.sin(angle) * size;
        speck.style.cssText = `width:${width}px;margin:${-width / 2}px`;
        layer.append(speck);
        const at = (share, rise, scale) => `translate(${x * share}px, ${y * share - rise}px) scale(${scale})`;
        return speck.animate([
            { transform: at(.2, 0, 1), opacity: 1 },
            { transform: at(between(.6, .9), 4, 1), opacity: .85, offset: .35 },
            { transform: at(between(.9, 1.2), between(12, 26), .2), opacity: 0 },
        ], { duration: between(550, 850), easing: 'cubic-bezier(.1, .7, .4, 1)', fill: 'forwards' });
    });
    const load = soot.querySelector('b');
    if (load) {
        const falling = load.cloneNode();
        const width = load.offsetWidth;
        falling.style.cssText = `inset:auto;left:${-width / 2}px;top:${load.offsetTop - size / 2}px;width:${width}px`;
        layer.append(falling);
        flights.push(falling.animate([
            { transform: 'none', opacity: 1 },
            { transform: `translateY(${size}px) rotate(35deg)`, opacity: 1, offset: .6, easing: 'ease-out' },
            { transform: `translate(5px, ${size * .95}px) rotate(50deg)`, opacity: 0 },
        ], { duration: 650, easing: 'ease-in', fill: 'forwards' }));
    }
    Promise.allSettled(flights.map(flight => flight.finished)).then(() => layer.remove());
}

/** A free spot for the left side of the ball, or null. */
function freeSpot(row, soot) {
    const box = row.getBoundingClientRect();
    const own = reach(soot);
    const others = [...row.querySelectorAll('i')].filter(other => other !== soot && !gone.has(other) && other.offsetWidth);
    const cursorIsNear = cursor && cursor.y > box.top - CLEAR && cursor.y < box.bottom + CLEAR;
    for (let i = 0; i < 40; i++) {
        const x = between(own + 8, box.width - own - 8);
        if (cursorIsNear && Math.abs(cursor.x - box.left - x) < CLEAR) continue;
        if (others.every(other => Math.abs(middle(other) - x) > reach(other) + own + 4)) return x - soot.offsetWidth / 2;
    }
    return null;
}

function comeBack(soot, vanished) {
    const row = soot.parentElement;
    if (!row?.isConnected) return; // the footer was replaced
    const x = freeSpot(row, soot);
    if (x === null) return setTimeout(comeBack, 1000, soot, vanished);
    soot.style.setProperty('--x', `min(${(x / row.offsetWidth * 100).toFixed(2)}%, 100% - ${Math.ceil(soot.offsetWidth * 1.2) + 8}px)`);
    giveLoad(soot);
    gone.delete(soot);
    vanished.cancel();
    if (calm.matches) soot.animate({ opacity: [0, 1] }, 300);
    else soot.animate({ transform: ['scale(0)', 'scale(1.15, .9)', 'scale(.93, 1.08)', 'scale(1.03, .98)', 'none'] }, { duration: 620, easing: 'ease-out' });
}

function poof(row, soot) {
    gone.add(soot);
    if (!calm.matches) scatter(row, soot);
    const vanished = calm.matches
        ? soot.animate({ opacity: [1, 0] }, { duration: 300, fill: 'forwards' })
        : soot.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.22, 1.12)', opacity: 1, offset: .55 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: 150, fill: 'forwards' });
    setTimeout(comeBack, between(...AWAY), soot, vanished);
}

function touchSoot({ type, clientX: x, clientY: y, timeStamp }) {
    // The whole line since the last time counts, so that a fast swipe doesn't jump over a ball
    const from = type === 'pointermove' && cursor && timeStamp - cursor.time < 100 ? cursor : { x, y };
    cursor = { x, y, time: timeStamp };
    // Looked up every time, because the footer can be replaced (see injectHTML.js)
    const row = document.querySelector('.soot');
    const box = row?.getBoundingClientRect();
    if (!box || Math.max(y, from.y) < box.top - TOUCH || Math.min(y, from.y) > box.bottom + TOUCH) return;
    const [dx, dy] = [x - from.x, y - from.y];
    for (const soot of row.querySelectorAll('i')) {
        if (gone.has(soot) || !soot.offsetWidth) continue;
        const sootX = box.left + middle(soot);
        const sootY = box.top + soot.offsetTop + soot.offsetHeight / 2;
        const along = Math.min(1, Math.max(0, ((sootX - from.x) * dx + (sootY - from.y) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(from.x + along * dx - sootX, from.y + along * dy - sootY) < soot.offsetWidth / 2 + TOUCH) poof(row, soot);
    }
}

/** For every new footer */
export function initSoot() {
    document.querySelectorAll('.soot i').forEach(giveLoad);
}

export function initEasterEggs() {
    document.addEventListener('click', poke);
    let last = null;
    document.addEventListener('pointermove', event => {
        if (!last) requestAnimationFrame(() => { touchSoot(last); last = null; });
        last = event;
    }, { passive: true });
    document.addEventListener('pointerdown', touchSoot, { passive: true });
}
