// The small game behind the vent on the 404 page: Project Parasite in three rooms of white shapes on black.
//   1. Infect            the exit is too high for a parasite, not for a person
//   2. The right body    only the guard has a keycard, and only a parasite fits through the vent
//   3. Out of sight      a camera sweeps the corridor, the two alcoves are safe
// Nothing of it loads before a visitor opens it, see 404.html. Styles: css/components/parasite-game.css
import { unlock } from './achievements.js';
import { textOn } from './colors.js';
import { localize, t } from './i18n.js';
import { featuredProject, projectColor } from './projects-data.js';

/* ---------- The rooms ---------- */

// Everything is in units: a room is 320 x 180, whatever the size of the screen
const [WIDTH, HEIGHT] = [320, 180];
const CEILING = 26;
const FLOOR = 150;

// start: where you come in, exit: the middle of the doorway
// ledge: { from, height }, a floor that only people can step onto
// wall:  { from, to }, with a vent at the bottom that only a parasite fits through
// door:  { from, to }, opens for a guard
// hosts: { type, x, range }, range is where they walk
// camera: { x, range, time }, range is where the middle of the light goes, time is there and back in seconds
// alcoves: the middle of each hiding place
const ROOMS = [
    { start: 28, exit: 292, ledge: { from: 226, height: 28 }, hosts: [{ type: 'scientist', x: 150, range: [96, 196] }], hint: ['Arrow keys to move. Space to leap onto someone.', 'Hold to move. Tap someone to leap.'] },
    { start: 28, exit: 300, wall: { from: 112, to: 128 }, door: { from: 262, to: 274 }, hosts: [{ type: 'guard', x: 215, range: [172, 236] }], hint: ['Space also lets go.', 'Tap yourself to let go.'] },
    { start: 20, exit: 302, camera: { x: 162, range: [78, 246], time: 8 }, alcoves: [110, 200], hosts: [], hint: ['Stay out of the light.', 'Stay out of the light.'] },
];

const WORM = { speed: 66, half: 9, height: 7 };
const BODY = { speed: 54, half: 9, height: 50 };
const STROLL = 20;          // speed of a host that isn't yours
const REACH = 58;           // how far you can leap
const LEAP_TIME = 0.38;     // seconds
const LIGHT = 24;           // half the width of the camera's light on the floor
const ALCOVE = { half: 17, height: 62 };
const SEEN_TIME = 0.9;
const FLOOD_TIME = 0.9;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/* ---------- State ---------- */

let dialog, canvas, ctx, layer, ink;    // ink draws on layer, see stamp()
let game = null;                        // null while it is closed
const keys = new Set();

function enterRoom(index, type) {
    const room = ROOMS[index];
    const hosts = room.hosts.map(host => ({ ...host, y: FLOOR, dir: 1, step: 0, down: 0 }));
    // You arrive in the body you left the last room with
    const you = { x: room.start, y: FLOOR, dir: 1, step: 0, host: null, leap: null };
    if (type) {
        you.host = { type, x: room.start, y: FLOOR, dir: 1, step: 0, down: 0 };
        hosts.push(you.host);
    }
    game = { index, room, type, hosts, you, time: 0, phase: 'play', phaseTime: 0, opened: 0, pointer: null, target: null, frame: game?.frame, last: game?.last };
    say(t(room.hint[touch.matches ? 1 : 0]));
}

function say(text) {
    dialog.querySelector('.parasite-hint').textContent = text;
}

function setPhase(phase) {
    game.phase = phase;
    game.phaseTime = 0;
}

/* ---------- Rules ---------- */

const floorAt = x => game.room.ledge && x > game.room.ledge.from ? FLOOR - game.room.ledge.height : FLOOR;

/** What stops you between two places. A person is stopped by the wall, a parasite by the ledge, both by the door. */
function blocks(isWorm) {
    const { wall, door, ledge } = game.room;
    const list = [];
    if (wall && !isWorm) list.push(wall);
    if (door && game.opened < 0.6) list.push(door);
    if (ledge && isWorm && game.you.y > FLOOR - ledge.height + 1) list.push({ from: ledge.from, to: WIDTH });
    return list;
}

function walk(body, dir, seconds, { speed, half }, solid) {
    let x = clamp(body.x + dir * speed * seconds, half, WIDTH - half);
    for (const { from, to } of solid) {
        if (dir > 0 && body.x + half <= from + 0.01) x = Math.min(x, from - half);
        if (dir < 0 && body.x - half >= to - 0.01) x = Math.max(x, to + half);
    }
    body.step += Math.abs(x - body.x);
    body.x = x;
    if (dir) body.dir = Math.sign(dir);
}

/** The nearest host you can leap onto. Walls and closed doors are in the way. */
function hostInReach() {
    const { you, hosts, room } = game;
    const solid = [room.wall, game.opened < 0.6 && room.door].filter(Boolean);
    return hosts
        .filter(host => Math.abs(host.x - you.x) <= REACH && !solid.some(({ from, to }) => Math.min(host.x, you.x) < from && Math.max(host.x, you.x) > to))
        .sort((a, b) => Math.abs(a.x - you.x) - Math.abs(b.x - you.x))[0];
}

/** Leaps onto a host, or lets go of the one you have. */
function act() {
    if (game?.phase !== 'play' || game.you.leap) return;
    const { you } = game;
    game.target = null;
    if (you.host) {
        const { x, y, dir } = you.host;
        Object.assign(you, { x, y, dir, host: null });
        return;
    }
    const host = hostInReach();
    if (host) you.dir = Math.sign(host.x - you.x) || you.dir;
    you.leap = { host, time: 0, x: you.x, y: you.y };
}

function moveLeap(seconds) {
    const { you } = game;
    const { leap } = you;
    leap.time += seconds;
    const part = Math.min(leap.time / LEAP_TIME, 1);
    const to = leap.host ? { x: leap.host.x, y: leap.host.y - 34 } : { x: leap.x, y: leap.y };
    you.x = leap.x + (to.x - leap.x) * part;
    you.y = leap.y + (to.y - leap.y) * part - Math.sin(part * Math.PI) * (leap.host ? 20 : 12);
    if (part < 1) return;
    you.leap = null;
    if (leap.host) you.host = leap.host;
    else you.y = leap.y;
}

function direction() {
    const { you, pointer, target } = game;
    const has = (...names) => names.some(name => keys.has(name));
    const dir = has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA');
    if (dir) {
        game.target = null;
        return dir;
    }
    const goal = target ? target.x : pointer;
    const distance = goal === null ? 0 : goal - (you.host ?? you).x;
    return Math.abs(distance) > 4 ? Math.sign(distance) : 0;
}

/** Where the light is. It slows down at both ends, like a real one. */
function lightAt(time) {
    const { range: [from, to], time: lap } = game.room.camera;
    return (from + to) / 2 - Math.cos(time / lap * 2 * Math.PI) * (to - from) / 2;
}

function isSeen() {
    const { room, you } = game;
    if (!room.camera) return false;
    const body = you.host ?? you;
    if (room.alcoves.some(x => Math.abs(body.x - x) < ALCOVE.half - 4)) return false;
    // The light is a triangle, so higher up it is narrower and closer to the camera
    return (you.host ? [4, 26, 44] : [4]).some(up => {
        const part = (body.y - up - CEILING) / (FLOOR - CEILING);
        const middle = room.camera.x + (lightAt(game.time) - room.camera.x) * part;
        return Math.abs(body.x - middle) < LIGHT * part + 2;
    });
}

function update(seconds) {
    game.phaseTime += seconds;
    if (game.phase === 'seen') {
        if (game.phaseTime > SEEN_TIME) enterRoom(game.index, game.type);
        return;
    }
    if (game.phase === 'flood') {
        if (game.phaseTime > FLOOD_TIME || calm.matches) finish();
        return;
    }
    if (game.phase !== 'play') return;

    const { room, you, hosts } = game;
    game.time += seconds;

    for (const host of hosts) {
        const yours = host === you.host;
        // Without you, a body you have used stays down until you come back
        if (yours) host.used = true;
        host.down = clamp(host.down + (host.used && !yours ? 4 : -4) * seconds, 0, 1);
        if (yours || host.used || you.leap?.host === host) continue;
        if (host.x >= host.range[1]) host.dir = -1;
        if (host.x <= host.range[0]) host.dir = 1;
        host.x += host.dir * STROLL * seconds;
        host.step += STROLL * seconds;
    }

    if (you.leap) moveLeap(seconds);
    else {
        const dir = direction();
        const body = you.host ?? you;
        if (dir) walk(body, dir, seconds, you.host ? BODY : WORM, blocks(!you.host));
        const floor = floorAt(body.x + (you.host ? 5 : 0));
        body.y = body.y > floor ? Math.max(floor, body.y - 130 * seconds) : Math.min(floor, body.y + 170 * seconds);
        if (game.target && hostInReach() === game.target) act();
    }

    const { door } = room;
    if (door && (game.opened > 0 || (you.host?.type === 'guard' && door.from - you.host.x < 22))) game.opened = Math.min(1, game.opened + seconds * 2.5);

    if (isSeen()) {
        setPhase('seen');
        return say(t('Seen!'));
    }
    if (!you.leap && (you.host ?? you).x >= room.exit) {
        if (game.index < ROOMS.length - 1) enterRoom(game.index + 1, you.host?.type);
        else setPhase('flood');
    }
}

function finish() {
    setPhase('done');
    say('');
    const end = dialog.querySelector('.parasite-end');
    end.hidden = false;
    end.querySelector('a, button').focus();
    unlock('patient-zero', 1200);
}

function restart() {
    dialog.querySelector('.parasite-end').hidden = true;
    keys.clear();
    enterRoom(0);
    canvas.focus();
}

/* ---------- Drawing ---------- */

/** Draws a figure so that it is white on black and black on white, also when it is half in the light. */
function stamp(draw) {
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, layer.width, layer.height);
    ink.setTransform(ctx.getTransform());
    ink.fillStyle = ink.strokeStyle = '#fff';
    ink.lineCap = ink.lineJoin = 'round';
    ink.globalCompositeOperation = 'source-over';
    draw();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'difference';
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
}

/** Everything drawn in here becomes a hole in the figure. */
function cut(draw) {
    ink.globalCompositeOperation = 'destination-out';
    draw();
    ink.globalCompositeOperation = 'source-over';
}

function shape(...points) {
    ink.beginPath();
    points.forEach(([x, y]) => ink.lineTo(x, y));
    ink.closePath();
    ink.fill();
}

function dot(x, y, radius) {
    ink.beginPath();
    ink.arc(x, y, radius, 0, 2 * Math.PI);
    ink.fill();
}

function line(width, ...points) {
    ink.lineWidth = width;
    ink.beginPath();
    points.forEach(([x, y]) => ink.lineTo(x, y));
    ink.stroke();
}

/** A row of dots that gets thinner towards the tail. place(part) gives the middle for 0 (head) to 1 (tail). */
function worm(place, thick) {
    for (let i = 0; i <= 14; i++) dot(...place(i / 14), thick * (1 - i / 14 * 0.72));
}

function drawWorm({ x, y, dir, step, leap }) {
    stamp(() => {
        ink.translate(x, y);
        ink.scale(dir, 1);
        if (leap) ink.rotate(-0.5 + leap.time / LEAP_TIME);
        const crawl = step / 5 + game.time * 2;
        worm(part => [9 - part * 21, -3.4 - Math.max(0, Math.sin(part * 7 + crawl)) * 3.6 * Math.sin(part * Math.PI) - part * part * 3], 3.4);
        // The hooks of a hookworm
        line(1.3, [10, -5], [14, -6.5], [14.5, -4.5]);
        line(1.3, [10, -2.5], [13.5, -1.2], [14.8, -2.6]);
        cut(() => dot(9.4, -4.2, 1));
    });
}

function drawHost(host) {
    const { type, x, y, dir, step, down } = host;
    const yours = game.you.host === host;
    stamp(() => {
        ink.translate(x, y);
        ink.scale(dir, 1);
        if (down) { // lies on its back
            ink.translate(-down * 18, -down * 10);
            ink.rotate(-down * Math.PI / 2);
        }
        const swing = Math.sin(step / 5.5) * 5;
        const guard = type === 'guard';
        line(guard ? 5.4 : 3.6, [guard ? -2 : -1, -20], [-1 + swing, -2.6]);
        line(guard ? 5.4 : 3.6, [guard ? 2 : 1, -20], [1 - swing, -2.6]);
        if (guard) { // wide, with a cap and a keycard
            shape([-9, -38], [9, -38], [7, -18], [-7, -18]);
            line(4.4, [7, -35], [8 - swing * 0.6, -21]);
            dot(1, -43, 5.6);
            shape([-5.4, -45], [-4.6, -51], [6, -51], [6.6, -46.6], [11.5, -45.4], [11, -44]);
            cut(() => {
                ink.fillRect(-9, -23, 18, 1.4);
                ink.fillRect(-2, -34, 7, 5);
                line(1, [-5, -45], [7, -45]);
            });
            ink.fillRect(-0.6, -32.6, 4.2, 1);
        } else { // thin, in a wide lab coat
            shape([-4.5, -38], [4.5, -38], [9.5, -11], [-9.5, -11]);
            line(3.2, [3, -35], [6 - swing * 0.5, -23]);
            dot(1, -43.5, 5);
            shape([-4.5, -44], [-5, -50], [1, -50.5], [5, -49], [2, -46]);
            cut(() => {
                line(0.9, [0, -26], [0.6, -11]);
                line(1, [1.5, -43.5], [7, -43.5]);
            });
        }
        if (yours) { // the parasite, on the back of the head
            const wave = game.time * 7;
            worm(part => [-4 - part * 13, -40 - part * 9 + Math.sin(part * 5 - wave) * 3.4 * part], 3);
            cut(() => dot(4, -43.5, 1.7));
        }
    });
}

function drawRoom() {
    const { room } = game;
    const box = (x, y, width, height, color = '#fff') => { ctx.fillStyle = color; ctx.fillRect(x, y, width, height); };
    box(0, 0, WIDTH, HEIGHT, '#000');

    if (room.camera) {
        const { x } = room.camera;
        const at = lightAt(game.time);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(x, CEILING + 3);
        ctx.lineTo(at - LIGHT, FLOOR);
        ctx.lineTo(at + LIGHT, FLOOR);
        ctx.fill();
        for (const middle of room.alcoves) {
            const [left, top] = [middle - ALCOVE.half, FLOOR - ALCOVE.height];
            box(left - 2, top - 2, ALCOVE.half * 2 + 4, ALCOVE.height + 2);
            box(left, top, ALCOVE.half * 2, ALCOVE.height, '#000');
        }
        ctx.save();
        ctx.translate(x, CEILING + 3);
        ctx.rotate(-Math.atan2(at - x, FLOOR - CEILING));
        box(-6, -4, 12, 11);
        box(-3, 7, 6, 3);
        box(-1.5, 3, 3, 3, '#000');
        ctx.restore();
    }

    // The way out is a doorway full of light
    const floor = floorAt(room.exit);
    box(room.exit - 4, floor - 60, WIDTH - room.exit + 4, 61);

    box(0, 0, WIDTH, CEILING);
    box(0, FLOOR, WIDTH, HEIGHT - FLOOR);
    if (room.ledge) box(room.ledge.from, FLOOR - room.ledge.height, WIDTH, room.ledge.height + 1);
    if (room.wall) {
        const { from, to } = room.wall;
        box(from, CEILING - 1, to - from, FLOOR - CEILING + 1);
        box(from, FLOOR - 13, to - from, 13, '#000');
        for (let x = from + 1; x < to; x += 5) box(x, FLOOR - 13, 1.2, 4);
    }
    if (room.door) {
        const { from, to } = room.door;
        const height = (FLOOR - CEILING) * (1 - game.opened);
        box(from, CEILING - 1, to - from, height + (game.opened ? 1 : 2));
        // The same card as on the guard
        if (!game.opened) {
            box(from + 2.5, FLOOR - 38, 7, 5, '#000');
            box(from + 3.9, FLOOR - 36.6, 4.2, 1);
        }
    }
}

function draw() {
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawRoom();
    for (const host of game.hosts) if (host !== game.you.host) drawHost(host);
    if (game.you.host) drawHost(game.you.host);
    else drawWorm(game.you);

    if (game.phase === 'flood' || game.phase === 'done') {
        const part = game.phase === 'done' ? 1 : game.phaseTime / FLOOD_TIME;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(game.room.exit, FLOOR - 30, part * part * 360, 0, 2 * Math.PI);
        ctx.fill();
    }
}

function frame(now) {
    if (!game) return;
    game.frame = requestAnimationFrame(frame); // stands still in a hidden tab
    const seconds = Math.min((now - (game.last ?? now)) / 1000, 0.05);
    game.last = now;
    if (game.phase !== 'done') update(seconds);
    draw();
}

/* ---------- Controls ---------- */

function pointerDown(event) {
    if (event.button || game?.phase !== 'play') return;
    const box = canvas.getBoundingClientRect();
    const at = { x: (event.clientX - box.left) / box.width * WIDTH, y: (event.clientY - box.top) / box.height * HEIGHT };
    const isOn = (body, half, height) => Math.abs(at.x - body.x) < half && at.y < body.y + 12 && at.y > body.y - height;
    const { you, hosts } = game;
    game.target = null;
    if (you.host && isOn(you.host, 15, 62)) return act();
    const host = !you.host && hosts.find(body => isOn(body, 18, 62));
    if (host) {
        game.target = host; // you walk there first when it is too far
        return;
    }
    canvas.setPointerCapture(event.pointerId);
    game.pointer = at.x;
}

function pointerMove(event) {
    if (!game || game.pointer === null) return;
    const box = canvas.getBoundingClientRect();
    game.pointer = (event.clientX - box.left) / box.width * WIDTH;
}

function keyDown(event) {
    if (!game || event.ctrlKey || event.metaKey || event.altKey) return;
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) {
        event.preventDefault();
        keys.add(event.code);
    } else if (event.code === 'Space' && !event.target.closest('a, button')) {
        event.preventDefault();
        if (!event.repeat) act();
    }
}

/* ---------- The window ---------- */

function resize() {
    const width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2));
    if (!width || canvas.width === width) return;
    canvas.width = layer.width = width;
    canvas.height = layer.height = Math.round(width * HEIGHT / WIDTH);
    if (game) draw();
}

async function create() {
    await new Promise((resolve, reject) => {
        const styles = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/css/components/parasite-game.css', onload: resolve, onerror: reject });
        document.head.append(styles);
    });
    const p = featuredProject && localize(featuredProject);
    const accent = p && projectColor(p, 'button');
    dialog = document.createElement('dialog');
    dialog.className = 'parasite-game';
    dialog.setAttribute('aria-label', t('Escape from the lab, a small game'));
    if (accent) {
        dialog.style.setProperty('--accent', accent);
        dialog.style.setProperty('--on-accent', textOn(accent));
    }
    dialog.innerHTML = `
        <button type="button" class="parasite-close" aria-label="${t('Close game')}">&times;</button>
        <div class="parasite-screen">
            <canvas tabindex="0" role="img" aria-label="${t('Escape from the lab, a small game')}"></canvas>
            <div class="parasite-end" hidden>
                <h2>${t('You got out.')}</h2>
                ${p?.logo ? `<img src="${p.logo}" alt="${p.title}">` : ''}
                <p>${t('Now try it in 3D.')}</p>
                <div class="parasite-buttons">
                    ${p?.itchLink ? `<a href="${p.itchLink}" class="btn parasite-play" target="_blank" rel="noopener noreferrer">${p.playLabel || t('Play on itch.io')} <span class="arrow" aria-hidden="true">→</span></a>` : ''}
                    <button type="button" class="btn parasite-again">${t('Play again')}</button>
                </div>
            </div>
        </div>
        <p class="parasite-hint" role="status"></p>`;
    document.body.append(dialog);

    canvas = dialog.querySelector('canvas');
    ctx = canvas.getContext('2d');
    layer = document.createElement('canvas');
    ink = layer.getContext('2d');

    const release = () => { if (game) game.pointer = null; };
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    dialog.addEventListener('keydown', keyDown);
    addEventListener('keyup', event => keys.delete(event.code));
    addEventListener('blur', () => { keys.clear(); release(); });
    new ResizeObserver(resize).observe(canvas);
    dialog.querySelector('.parasite-close').addEventListener('click', () => dialog.close());
    dialog.querySelector('.parasite-again').addEventListener('click', restart);
    dialog.addEventListener('close', () => {
        cancelAnimationFrame(game?.frame);
        game = null;
        document.body.style.overflow = '';
    });
}

let creating = null;

export async function openGame() {
    creating ??= create().catch(error => { creating = null; throw error; });
    await creating;
    if (dialog.open) return;
    document.body.style.overflow = 'hidden'; // also keeps the mascot away, see mascot-peek.js
    dialog.showModal();
    restart();
    resize();
    game.frame = requestAnimationFrame(frame);
}
