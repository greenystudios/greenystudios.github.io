import { scrollWind } from './scroll-wind.js';
import { createPiles } from './seasonal-pile.js';

// Festive particles over the page around major holidays, like snow at Christmas.
//   ?season=christmas  shows a season outside its dates (any key from SEASONS)
//   ?season=off        shows nothing
//
// Dates use the visitor's own clock and include both the first and the last day.
// To add a season: give it a key, a "when" and one or more kinds of particle.
// "pile" is what collects on the elements with data-collect, see seasonal-pile.js. Visitors who
// prefer reduced motion never see any of this.
const SEASONS = {
    newyear: {
        when: day => day >= 1231 || day <= 101,
        fireworks: ['#E8B93A', '#E0567F', '#8B6BE0', '#4FAE66', '#3F9BD8'],
        particles: [{ share: 0.6, draw: confetti, size: [4, 7], speed: [35, 70], sway: 22, spin: 1.5, colors: ['#E8B93A', '#8B6BE0', '#7FC08A', '#E0567F'] }],
        pile: { shapes: [{ share: 1, draw: confetti, size: [3.5, 5], flat: true, colors: ['#E8B93A', '#8B6BE0', '#7FC08A', '#E0567F'] }] },
    },
    valentine: {
        when: day => day >= 212 && day <= 214,
        particles: [{ share: 0.6, draw: heart, size: [7, 15], speed: [-55, -25], sway: 20, tilt: 0.25, colors: ['#E0567F', '#EE8FAB', '#C93A5E', '#B48CE8'] }],
        pile: { shapes: [{ share: 1, draw: heart, size: [4.5, 6.5], colors: ['#E0567F', '#EE8FAB', '#C93A5E', '#B48CE8'] }] },
    },
    easter: {
        when: (day, year) => day >= easterDay(year, -2) && day <= easterDay(year, 1),
        particles: [
            { share: 0.6, draw: petal, size: [5, 9], speed: [22, 45], sway: 38, spin: 0.8, colors: ['#F0A3BC', '#F5BFD0', '#E58FAE'] },
            { share: 0.12, draw: egg, size: [9, 13], speed: [28, 42], sway: 14, tilt: 0.35, colors: ['#7FC08A', '#9C7BE8', '#F0B94A', '#5FB3DE'] },
        ],
        pile: { shapes: [
            { share: 0.85, draw: petal, size: [4, 6], flat: true, colors: ['#F0A3BC', '#F5BFD0', '#E58FAE'] },
            { share: 0.15, draw: egg, size: [5.5, 7], colors: ['#7FC08A', '#9C7BE8', '#F0B94A', '#5FB3DE'] },
        ] },
    },
    kingsday: {
        when: (day, year) => day === (new Date(year, 3, 27).getDay() === 0 ? 426 : 427),
        particles: [{ share: 1, draw: confetti, size: [4, 8], speed: [35, 75], sway: 24, spin: 1.6, colors: ['#FF7A00', '#FF7A00', '#FF9A3C', '#FF9A3C', '#D32F3F', '#DCE6F2', '#2F5FB3'] }],
        pile: { shapes: [{ share: 1, draw: confetti, size: [3.5, 5], flat: true, colors: ['#FF7A00', '#FF9A3C', '#D32F3F', '#DCE6F2', '#2F5FB3'] }] },
    },
    halloween: {
        when: day => day >= 1025 && day <= 1031,
        particles: [
            { share: 0.18, draw: bat, size: [11, 20], speed: [-12, 12], drift: [45, 90], sway: 12, colors: ['#7B57CF', '#6B46C1', '#8E6BDD'] },
            { share: 0.45, draw: leaf, size: [6, 11], speed: [28, 55], sway: 40, spin: 0.9, colors: ['#E07B26', '#C4541D', '#D9A032'] },
        ],
        pile: { shapes: [{ share: 1, draw: leaf, size: [5, 7], flat: true, colors: ['#E07B26', '#C4541D', '#D9A032'] }] },
    },
    sinterklaas: {
        when: day => day >= 1201 && day <= 1205,
        particles: [{ share: 0.65, draw: pepernoot, size: [5, 9], speed: [50, 95], sway: 8, spin: 1.2, colors: ['#A8672F', '#B97A3E', '#95572A'] }],
        pile: { shapes: [{ share: 1, draw: pepernoot, size: [4, 5.5], colors: ['#A8672F', '#B97A3E', '#95572A'] }] },
    },
    christmas: {
        when: day => day >= 1206 && day <= 1230,
        particles: [ // far, middle and near
            { share: 0.7, draw: snow, size: [1.2, 2], speed: [18, 30], sway: 10, alpha: 0.6 },
            { share: 0.4, draw: snow, size: [2, 3.2], speed: [30, 48], sway: 18, alpha: 0.8 },
            { share: 0.15, draw: snow, size: [3.5, 5], speed: [48, 68], sway: 26, alpha: 0.85 },
        ],
        pile: { snow: true },
    },
};
const COUNT = 60; // particles for a share of 1
const COUNT_MOBILE = 25;
const FIREWORK_DELAY = [1.8, 4.5]; // seconds
// Scrolling blows the particles along, see scroll-wind.js
const CARRY = [0.1, 0.4];  // share of the wind that the smallest and the largest particles take over
const CARRY_SPARKS = 0.25;
const CATCH = 7;           // how fast they take it over, per second
const SETTLE = 1.8;        // and how fast they lose it again

const TURN = Math.PI * 2;
const between = (min, max) => min + Math.random() * (max - min);
const pick = list => list[Math.floor(Math.random() * list.length)];

/** A date as month and day in one number: December 6 is 1206. */
const dayNumber = date => (date.getMonth() + 1) * 100 + date.getDate();

/** Easter Sunday (Gregorian calendar), moved by a number of days. */
function easterDay(year, offset) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100;
    const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
    const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
    return dayNumber(new Date(year, Math.floor(f / 31) - 1, (f % 31) + 1 + offset));
}

/** The key of the season on this date, or null. */
export function activeSeason(date) {
    return Object.keys(SEASONS).find(key => SEASONS[key].when(dayNumber(date), date.getFullYear())) ?? null;
}

// Every shape is drawn around 0,0 with the fill colour already set
function snow(ctx, p) {
    ctx.beginPath();
    ctx.arc(0, 0, p.size, 0, TURN);
    ctx.fill();
}

function confetti(ctx, p, time) {
    ctx.scale(1, Math.cos(time * 2.5 + p.phase)); // turns over while it falls
    ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
}

function heart(ctx, { size: s }) {
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.bezierCurveTo(-s * 1.7, -s * 0.1, -s * 0.8, -s * 1.3, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.8, -s * 1.3, s * 1.7, -s * 0.1, 0, s);
    ctx.fill();
}

function petal(ctx, { size: s }) {
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.quadraticCurveTo(-s * 1.1, -s * 0.3, -s * 0.25, -s);
    ctx.lineTo(0, -s * 0.7);
    ctx.lineTo(s * 0.25, -s);
    ctx.quadraticCurveTo(s * 1.1, -s * 0.3, 0, s);
    ctx.fill();
}

function egg(ctx, { size: s }) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.2);
    ctx.bezierCurveTo(s * 0.75, -s * 1.2, s * 1.4, s, 0, s);
    ctx.bezierCurveTo(-s * 1.4, s, -s * 0.75, -s * 1.2, 0, -s * 1.2);
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, .8)';
    ctx.lineWidth = s * 0.2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) ctx.lineTo((i / 4 - 1) * s, (i % 2 ? -0.3 : 0.05) * s);
    ctx.moveTo(-s, s * 0.45);
    ctx.lineTo(s, s * 0.45);
    ctx.stroke();
}

function leaf(ctx, { size: s }) {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.95, 0, 0, s);
    ctx.quadraticCurveTo(-s * 0.95, 0, 0, -s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 30, 10, .45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.6);
    ctx.lineTo(0, s * 1.35);
    ctx.stroke();
}

function bat(ctx, p, time) {
    const s = p.size;
    const flap = Math.sin(time * 9 + p.phase) * s * 0.45;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.2, s * 0.38, 0, 0, TURN);
    ctx.fill();
    for (const side of [-1, 1]) {
        ctx.beginPath(); // ear
        ctx.moveTo(0, -s * 0.3);
        ctx.lineTo(side * s * 0.17, -s * 0.6);
        ctx.lineTo(side * s * 0.19, -s * 0.1);
        ctx.fill();
        ctx.beginPath(); // wing
        ctx.moveTo(0, -s * 0.15);
        ctx.quadraticCurveTo(side * s * 0.6, -s * 0.5 - flap, side * s * 1.3, -s * 0.1 - flap);
        ctx.quadraticCurveTo(side * s * 0.95, -flap * 0.6, side * s * 0.85, s * 0.3 - flap * 0.6);
        ctx.quadraticCurveTo(side * s * 0.6, s * 0.02, side * s * 0.42, s * 0.3);
        ctx.quadraticCurveTo(side * s * 0.2, s * 0.1, 0, s * 0.25);
        ctx.fill();
    }
}

function pepernoot(ctx, { size: s }) {
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.85, 0, 0, TURN);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 225, 180, .35)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.25, -s * 0.25, s * 0.45, s * 0.3, -0.6, 0, TURN);
    ctx.fill();
    ctx.fillStyle = 'rgba(70, 35, 10, .45)';
    for (const [x, y] of [[0.4, 0.1], [-0.1, 0.4], [0.1, -0.1]]) {
        ctx.beginPath();
        ctx.arc(x * s, y * s, s * 0.11, 0, TURN);
        ctx.fill();
    }
}

/** Tells per place whether the page is dark there. While the theme changes, a pool of light around the lantern is
 *  still or already light, see css/components/handmade.css. */
function darkness() {
    const root = document.documentElement;
    const dark = root.classList.contains('dark-mode');
    const lamp = document.getElementById('theme-toggle');
    if (!lamp || !root.classList.contains(dark ? 'to-dark' : 'to-light')) return () => dark;
    const pool = parseFloat(getComputedStyle(root, `::view-transition-${dark ? 'old' : 'new'}(root)`).getPropertyValue('--pool'));
    if (Number.isNaN(pool)) return () => dark;
    const box = lamp.getBoundingClientRect();
    const [lampX, lampY] = [box.left + box.width / 2, box.top + box.height / 2];
    return (x, y) => Math.hypot(x - lampX, y - lampY) > pool * 0.75; // the middle of its soft edge
}

/** Runs one season until the returned function is called. */
function start(season) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.className = 'seasonal-overlay';
    // Above the page, below Greeny (80), the menu (90), the nav (100) and the image viewer (1000)
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:70';
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    document.body.append(canvas);

    const largest = Math.max(...season.particles.map(kind => kind.size[1]));
    const piles = createPiles(season.pile);
    let width, height, ratio, particles, small;
    let sparks = [];
    let nextFirework = 0.8;
    let time = 0;
    let last = 0;
    let frame = 0;

    function create(kind) {
        const size = between(...kind.size);
        return {
            kind,
            x: Math.random() * width,
            y: Math.random() * height,
            size,
            carry: CARRY[0] + (CARRY[1] - CARRY[0]) * size / largest, // the large ones are close by
            gust: 0,
            veer: between(-0.45, 0.45),
            vx: kind.drift ? between(...kind.drift) * pick([-1, 1]) : between(-6, 6),
            vy: between(...kind.speed),
            phase: Math.random() * TURN,
            pace: between(0.5, 1.1),
            spin: kind.spin ? between(0.5, 1) * kind.spin * pick([-1, 1]) : 0,
            color: kind.colors && pick(kind.colors),
        };
    }

    function resize() {
        const before = [width, height];
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        ratio = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const nowSmall = matchMedia('(max-width: 768px)').matches;
        if (!particles || small !== nowSmall) {
            small = nowSmall;
            const count = small ? COUNT_MOBILE : COUNT;
            particles = season.particles.flatMap(kind =>
                Array.from({ length: Math.max(1, Math.round(count * kind.share)) }, () => create(kind)));
        } else { // phones resize while scrolling, so keep what is on screen
            for (const p of particles) {
                p.x *= width / (before[0] || width);
                p.y *= height / (before[1] || height);
            }
        }
    }

    /** Where a particle is drawn, with its swing from side to side. */
    const swayed = p => p.x + Math.sin(time * p.pace + p.phase) * p.kind.sway;

    function move(p, step, wind) {
        const edge = p.size * 2 + p.kind.sway;
        const goal = wind * p.carry;
        p.gust += (goal - p.gust) * (1 - Math.exp(-(Math.abs(goal) > Math.abs(p.gust) ? CATCH : SETTLE) * step));
        const vy = p.vy + p.gust;
        p.x += (p.vx + p.gust * p.veer * Math.cos(time * 2 + p.phase)) * step;
        const before = p.y;
        p.y += vy * step;
        const landed = vy > 0 && piles.land(p.kind, swayed(p), before, p.y, p.color);
        if (landed || p.y > height + edge || p.y < -edge) {
            p.y = vy > 0 ? -edge : height + edge;
            p.x = Math.random() * width;
        }
        if (p.x > width + edge) p.x = -edge;
        else if (p.x < -edge) p.x = width + edge;
    }

    function draw(p, isDarkAt) {
        const { kind } = p;
        const swing = Math.sin(time * p.pace + p.phase);
        ctx.save();
        const x = swayed(p);
        ctx.translate(x, p.y);
        ctx.rotate(kind.tilt ? swing * kind.tilt : kind.spin ? p.phase + time * p.spin : 0);
        ctx.globalAlpha = kind.alpha ?? 0.8;
        ctx.fillStyle = p.color ?? (isDarkAt(x, p.y) ? '#FFFFFF' : '#A3BDD6'); // white snow is invisible on a light page
        kind.draw(ctx, p, time);
        ctx.restore();
    }

    function fireworks(step, wind) {
        nextFirework -= step;
        if (nextFirework <= 0) {
            nextFirework = between(...FIREWORK_DELAY);
            const [x, y] = [between(0.1, 0.9) * width, between(0.15, 0.5) * height];
            const color = pick(season.fireworks);
            const amount = small ? 20 : 32;
            const power = small ? 80 : 125;
            for (let i = 0; i < amount; i++) {
                const angle = i / amount * TURN;
                const speed = power * between(0.6, 1);
                sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: between(1.1, 1.7), color });
            }
        }
        sparks = sparks.filter(s => (s.age += step) < s.life);
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.5;
        for (const s of sparks) {
            const drag = Math.exp(-1.6 * step);
            s.vx *= drag;
            s.vy = s.vy * drag + 40 * step;
            s.x += s.vx * step;
            s.y += (s.vy + wind * CARRY_SPARKS) * step;
            ctx.globalAlpha = 0.85 * (1 - s.age / s.life);
            ctx.strokeStyle = s.color;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.vx * 0.09, s.y - s.vy * 0.09);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    function tick(now) {
        const step = Math.min((now - (last || now)) / 1000, 0.05); // no jumps after a pause
        last = now;
        time += step;
        const wind = scrollWind(now);
        const dark = document.documentElement.classList.contains('dark-mode');
        const isDarkAt = darkness();
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        piles.update(step, dark);
        for (const p of particles) {
            move(p, step, wind);
            draw(p, isDarkAt);
        }
        piles.draw(ctx, isDarkAt);
        if (season.fireworks) fireworks(step, wind);
        frame = requestAnimationFrame(tick);
    }

    function visibility() {
        cancelAnimationFrame(frame);
        last = 0;
        if (!document.hidden) frame = requestAnimationFrame(tick);
    }

    resize();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    visibility();

    return () => {
        cancelAnimationFrame(frame);
        removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', visibility);
        piles.stop();
        canvas.remove();
    };
}

export function initSeasonalOverlay() {
    const forced = new URLSearchParams(location.search).get('season');
    if (forced === 'off') return;
    const key = Object.hasOwn(SEASONS, forced ?? '') ? forced : activeSeason(new Date());
    if (!key) return;

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let stop = null;
    const update = () => {
        stop?.();
        stop = calm.matches ? null : start(SEASONS[key]);
    };
    calm.addEventListener('change', update);
    update();
}
