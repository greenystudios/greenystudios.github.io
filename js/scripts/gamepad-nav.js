// Browse the site with a controller.
//   D-pad / left stick  move the highlight      A  select
//   Right stick         scroll                  B  close what is open, or go back
//   LB / RB             previous / next main page, or image while one is enlarged
// The highlight is ordinary keyboard focus, so everything clickable works without extra code.

const SELECT = 0, BACK = 1, PREV_PAGE = 4, NEXT_PAGE = 5;
const DPAD = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const MOVE_ZONE = 0.5;
const SCROLL_ZONE = 0.25;
const SCROLL_SPEED = 1500;  // px per second
const PAN_SPEED = 45;       // wheel units per second, for enlarged images
const REPEAT_DELAY = 380;   // ms before a held direction repeats
const REPEAT_EVERY = 140;
const EDGE = 24;            // space kept between the highlight and the screen edge
const SLACK = 8;            // neighbours may overlap this much

// Pages that belong under one of the links in the menu
const PARENT_PAGE = { project: 'projects', post: 'index' };

const root = document.documentElement;
const held = new Map();     // pad index -> buttons that were down in the last frame
let running = false;
let lastFrame = 0;
let direction = null;
let nextRepeat = 0;
let scrolled = false;       // the page moved since the highlight was last placed
let opener = null;          // gets the highlight back when an image or menu closes

/* ---------- What can be highlighted ---------- */

const isMenuOpen = () => document.querySelector('.overlay')?.classList.contains('active');
const hamburger = () => document.querySelector('.hamburger-menu');

/** The thing covering the page, if any. While it is open only its own items count. */
function openLayer() {
    const languages = document.querySelector('.language-menu:not([hidden])');
    if (languages) return { type: 'language', el: languages };
    const dialog = document.querySelector('dialog[open]');
    if (dialog) return { type: 'dialog', el: dialog };
    const image = document.getElementById('image-overlay');
    if (image?.getClientRects().length) return { type: 'image', el: image };
    if (isMenuOpen()) return { type: 'menu', el: document.querySelector('.overlay') };
    return null;
}

const inNav = el => Boolean(el.closest('.site-nav'));
const topEdge = () => document.querySelector('.site-nav')?.getBoundingClientRect().bottom ?? 0;

function isOnScreen(el) {
    const box = el.getBoundingClientRect();
    return box.bottom > (inNav(el) ? 0 : topEdge()) && box.top < innerHeight;
}

/** Cards and logos outside their moving strip; a card may still be reached from the card beside it. */
function isCutOff(el, box, current) {
    const strip = el.closest('.carousel, .logos-window');
    if (!strip) return box.right <= 0 || box.left >= innerWidth;
    if (strip.matches('.carousel') && current && strip.contains(current)) return false;
    const edge = strip.getBoundingClientRect();
    const middle = (box.left + box.right) / 2;
    return middle < edge.left || middle > edge.right;
}

function candidates(layer, current) {
    const found = [...(layer?.el || document).querySelectorAll('a[href], button:not(:disabled), summary, img[onclick], #overlay-image')];
    if (layer?.type === 'menu') found.push(hamburger());
    return found.filter(el => {
        if (el.tagName === 'IMG') el.tabIndex = -1; // makes focus() work without adding a Tab stop
        else if (el.tabIndex < 0) return false;
        if (el.checkVisibility?.() === false) return false; // in a closed <details>
        const box = el.getBoundingClientRect();
        return box.width && box.height && !isCutOff(el, box, current);
    });
}

/* ---------- Moving ---------- */

/** Nearest box in a direction. Items straight ahead win over diagonal ones. */
function nearest(from, list, dir) {
    const vertical = dir === 'up' || dir === 'down';
    const forward = dir === 'down' || dir === 'right';
    const [start, end, sideStart, sideEnd] = vertical ? ['top', 'bottom', 'left', 'right'] : ['left', 'right', 'top', 'bottom'];

    let best = null;
    let bestScore = Infinity;
    for (const el of list) {
        const box = el.getBoundingClientRect();
        const ahead = forward ? box[start] - from[end] : from[start] - box[end];
        if (ahead < -SLACK) continue;
        const aside = Math.max(0, box[sideStart] - from[sideEnd], from[sideStart] - box[sideEnd]);
        if (!vertical && aside > innerHeight / 2) continue;
        const offCentre = Math.abs(box[sideStart] + box[sideEnd] - from[sideStart] - from[sideEnd]) / 2;
        const score = Math.max(0, ahead) + aside * (vertical ? 0.25 : 4) + offCentre * 0.05;
        if (score < bestScore) [best, bestScore] = [el, score];
    }
    return best;
}

function reveal(el) {
    if (inNav(el)) return;
    const strip = el.closest('.carousel:not(.is-panning)'); // the panning one moves itself, see project-card-anim.js
    const box = el.getBoundingClientRect();
    if (strip) {
        const edge = strip.getBoundingClientRect();
        strip.scrollBy({ left: (box.left + box.right - edge.left - edge.right) / 2 });
    }
    const top = topEdge() + EDGE;
    const bottom = innerHeight - EDGE;
    if (box.top < top || box.height > bottom - top) window.scrollBy({ top: box.top - top });
    else if (box.bottom > bottom) window.scrollBy({ top: box.bottom - bottom });
}

function highlight(el, layer) {
    el.focus({ preventScroll: true });
    scrolled = false;
    if (!layer) reveal(el);
}

/** The highlighted item, unless it was scrolled out of view. */
function currentItem(list) {
    const el = document.activeElement;
    return list.includes(el) && !(scrolled && !isOnScreen(el)) ? el : null;
}

function firstItem(list, layer) {
    if (layer) return list[0];
    const content = list.filter(el => !inNav(el));
    return content.find(isOnScreen) || null;
}

function move(dir) {
    const layer = openLayer();
    const active = document.activeElement;
    const list = candidates(layer, active);
    const current = currentItem(list);
    const vertical = dir === 'up' || dir === 'down';

    if (!current) {
        const first = firstItem(list, layer);
        if (first) return highlight(first, layer);
    }

    // With nothing on screen to start from, search from the edge of the screen
    const line = dir === 'up' ? innerHeight : topEdge();
    const from = current?.getBoundingClientRect() || { top: line, bottom: line, left: 0, right: innerWidth };
    const others = list.filter(el => el !== current);
    if (layer) {
        const next = nearest(from, others, dir);
        if (next) highlight(next, layer);
        return;
    }

    // The menu bar stays on screen, so it only takes part once there is no content left above
    const navFirst = current && inNav(current) && !vertical;
    let next = nearest(from, others.filter(el => inNav(el) === Boolean(navFirst)), dir);
    if (!next && dir === 'up' && !(current && inNav(current))) {
        next = nearest(from, others.filter(inNav), dir);
        if (next) window.scrollTo({ top: 0 });
    }
    if (next) highlight(next);
    else if (vertical) window.scrollBy({ top: innerHeight * (dir === 'up' ? -0.5 : 0.5) });
}

/* ---------- Buttons ---------- */

function clickCentre(el) {
    const box = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('click', {
        bubbles: true, cancelable: true,
        clientX: (box.left + box.right) / 2, clientY: (box.top + box.bottom) / 2,
    }));
}

function select() {
    const before = openLayer();
    const list = candidates(before, document.activeElement);
    const el = currentItem(list);
    if (!el) {
        const first = firstItem(list, before);
        if (first) highlight(first, before);
        return;
    }

    // Browsers may not count a controller button as a click and then block the new tab
    const target = el.getAttribute('target');
    const sameTab = target === '_blank' && !navigator.userActivation?.isActive;
    if (sameTab) el.removeAttribute('target');
    if (el.id === 'overlay-image') clickCentre(el);
    else el.click();
    if (sameTab) el.setAttribute('target', target);

    const after = openLayer();
    if (after && after.el !== before?.el && after.type !== 'dialog') { // a dialog handles focus itself
        opener = el;
        const first = after.type === 'image' ? document.getElementById('overlay-image') : after.el.querySelector('a');
        first.tabIndex = after.type === 'image' ? -1 : 0;
        highlight(first, after);
    } else if (before && !after) {
        restoreOpener();
    }
}

function restoreOpener() {
    opener?.focus({ preventScroll: true });
    opener = null;
}

const pageName = path => path.split('/').pop().replace(/\.html$/, '') || 'index';

function back() {
    const layer = openLayer();
    if (layer) {
        if (layer.type === 'dialog') return layer.el.close();
        if (layer.type === 'language') document.querySelector('.language-button').click();
        else if (layer.type === 'image') window.closeOverlay();
        else hamburger().click();
        return restoreOpener();
    }
    const fromHere = document.referrer && new URL(document.referrer).origin === location.origin;
    if (fromHere && history.length > 1) history.back();
    else if (pageName(location.pathname) !== 'index') location.href = 'index.html';
}

function switchPage(step) {
    const layer = openLayer();
    if (layer?.type === 'image') return window.stepOverlay(step);
    if (layer) return;
    const links = [...document.querySelectorAll('.desktop-nav a')];
    if (!links.length) return;
    const page = root.dataset.project ? 'project' : pageName(location.pathname);
    const at = links.findIndex(link => pageName(new URL(link.href).pathname) === (PARENT_PAGE[page] || page));
    const to = at < 0 ? 0 : (at + step + links.length) % links.length;
    location.href = links[to].href;
}

/* ---------- Reading the controller ---------- */

function connectedPads() {
    return [...navigator.getGamepads()].filter(pad => pad?.connected && pad.mapping === 'standard');
}

/** Nintendo prints A and B the other way round. */
function action(pad, button) {
    const nintendo = /057e|nintendo|joy-con/i.test(pad.id);
    return nintendo && button <= BACK ? 1 - button : button;
}

function readDirection(pad) {
    const pressed = Object.keys(DPAD).find(button => pad.buttons[button]?.pressed);
    if (pressed) return DPAD[pressed];
    const [x, y] = pad.axes;
    if (Math.max(Math.abs(x), Math.abs(y)) < MOVE_ZONE) return null;
    if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
    return y > 0 ? 'down' : 'up';
}

/** Dead zone plus a curve, so a small push scrolls slowly. */
function readScroll(value = 0) {
    const push = Math.max(0, Math.abs(value) - SCROLL_ZONE) / (1 - SCROLL_ZONE);
    return Math.sign(value) * push * push;
}

function scroll(x, y, seconds) {
    const layer = openLayer();
    if (!layer) {
        window.scrollBy({ top: y * SCROLL_SPEED * seconds, behavior: 'instant' });
        scrolled = true;
    } else if (layer.type === 'image') {
        layer.el.dispatchEvent(new WheelEvent('wheel', {
            cancelable: true, deltaX: x * PAN_SPEED * seconds, deltaY: y * PAN_SPEED * seconds,
        }));
    }
}

function press(button) {
    if (button === SELECT) select();
    else if (button === BACK) back();
    else if (button === PREV_PAGE) switchPage(-1);
    else if (button === NEXT_PAGE) switchPage(1);
}

function frame(now) {
    const pads = connectedPads();
    if (!pads.length) {
        running = false;
        held.clear();
        return;
    }
    requestAnimationFrame(frame);
    const seconds = Math.min(now - lastFrame, 50) / 1000;
    lastFrame = now;

    const pressed = [];
    let dir = null, x = 0, y = 0;
    for (const pad of pads) {
        const down = pad.buttons.map(button => button.pressed);
        // A pad seen for the first time may still hold the button that opened this page
        const before = held.get(pad.index) || down;
        down.forEach((isDown, i) => { if (isDown && !before[i]) pressed.push(action(pad, i)); });
        held.set(pad.index, down);
        dir ||= readDirection(pad);
        x ||= readScroll(pad.axes[2]);
        y ||= readScroll(pad.axes[3]);
    }

    // The controller may be playing a game in another window
    if (!document.hasFocus()) {
        direction = dir;
        nextRepeat = Infinity;
        return;
    }

    if (dir || x || y || pressed.length) root.classList.add('using-gamepad');
    if (x || y) scroll(x, y, seconds);
    if (dir !== direction) {
        direction = dir;
        nextRepeat = now + REPEAT_DELAY;
        if (dir) move(dir);
    } else if (dir && now >= nextRepeat) {
        nextRepeat = now + REPEAT_EVERY;
        move(dir);
    }
    pressed.forEach(press);
}

function start() {
    if (running) return;
    running = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
}

export function initGamepadNav() {
    if (!navigator.getGamepads) return;
    window.addEventListener('gamepadconnected', start);
    // Buttons can change while the page is away, e.g. B still held after going back
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        held.clear();
        start();
    });
    document.addEventListener('visibilitychange', () => held.clear());

    const otherInput = event => {
        if (!event.isTrusted) return;
        // Scrolling under a resting mouse also fires pointermove
        if (event.type === 'pointermove' && !event.movementX && !event.movementY) return;
        if (event.type === 'wheel') scrolled = true;
        root.classList.remove('using-gamepad');
    };
    ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(type =>
        window.addEventListener(type, otherInput, { passive: true }));
}
