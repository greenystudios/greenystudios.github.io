// Achievements: a pop-up when a visitor unlocks one, and a list that opens from the footer.
//   ?achievements=reset  forgets everything, for testing
//
// To add one: put it in the list below and call unlock('its-id') where it happens.
// The hint shows while it is locked, the text once it is unlocked. The icon is drawn in lines on a 24 x 24 grid.
// "needsMotion" is for what doesn't exist for visitors who prefer reduced motion: they don't see it in the list.
// The Dutch hint and text go in strings-nl.js, titles stay English.
// Progress is only saved in the visitor's own browser. Styles: css/components/achievements.css
import { locale, t } from './i18n.js';
import { projects } from './projects-data.js';

const ACHIEVEMENTS = [
    { id: 'grand-tour', title: 'Grand Tour', hint: 'See the whole studio.', text: 'Visited Home, About, Our Work and Contact', icon: '<path d="M9 5 3.5 7.5v12L9 17l6 2.5 5.5-2.5V5L15 7.5z"/><path d="M9 5v12M15 7.5v12"/>' },
    { id: 'behind-the-scenes', title: 'Behind the Scenes', hint: 'Every game has a story.', text: 'Opened a project page', icon: '<path d="M12 6.5C9.5 5 6.5 4.8 3.5 5.5v13c3-.7 6-.5 8.5 1 2.5-1.5 5.5-1.7 8.5-1v-13c-3-.7-6-.5-8.5 1zM12 6.5v13"/>' },
    { id: 'face-reveal', title: 'Face Reveal', hint: "There's a person behind the logo.", text: 'Met the human behind Greeny', icon: '<path d="M5 3.5h14v17H5zM5 16.5h14"/><circle cx="12" cy="8.5" r="2.3"/><path d="M8 16.5c0-2.5 1.6-4 4-4s4 1.5 4 4"/>' },
    { id: 'popcorn-time', title: 'Popcorn Time', hint: 'Lights, camera…', text: 'Played a video', icon: '<path d="M5.5 10h13L17 20.5H7zM10 10l.5 10.5M14 10l-.5 10.5"/><path d="M5.5 10a2.6 2.6 0 0 1 2.5-4 4 4 0 0 1 7.5-.5 2.7 2.7 0 0 1 3 4.5"/>' },
    { id: 'press-start', title: 'Press Start', hint: 'We make games, you know.', text: 'Went to our games on itch.io', icon: '<path d="M7.5 7h9a5 5 0 0 1 4.8 4.2l.7 4.3a2.5 2.5 0 0 1-4.5 1.8L16 15H8l-1.5 2.3A2.5 2.5 0 0 1 2 15.5l.7-4.3A5 5 0 0 1 7.5 7z"/><path d="M8 9.5v3M6.5 11h3M15 11h.01M17.5 11h.01"/>' },
    { id: 'join-the-party', title: 'Join the Party', hint: "It's more fun together.", text: 'Went to our Discord', icon: '<path d="M4 5h11v8H9l-3 3v-3H4z"/><path d="M18 9h2.5v8H18v3l-3-3h-4"/>' },
    { id: 'night-shift', title: 'Night Shift', hint: "It's a bit bright in here.", text: 'Lit the lantern', icon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/><path d="M16.5 4v4M14.5 6h4"/>' },
    { id: 'let-it-swing', title: 'Let It Swing', hint: 'That chain looks sturdy.', text: 'Threw the lantern around', needsMotion: true, icon: '<path d="M6 3.5 13 13M11.5 14l3.5-2.5 4 5.5-3.5 2.5z"/><path d="M4 12.5c.5 3 2 5.5 4.5 7.5M15 4c2.5.8 4.5 2.3 5.5 4.5"/>' },
    { id: 'spring-cleaning', title: 'Spring Cleaning', hint: 'Something is living on the footer.', text: 'Turned 10 balls of soot to dust', icon: '<path d="M19.5 3.5 12 12M9.5 10.5l5 4.5c-1.5 3-4.5 5-9.5 5.5 1-1 1.5-2 1.5-3-1 .5-2 .7-3 .5 2.5-1.5 4-4.5 6-7.5z"/><path d="M19 17h.01M17 20.5h.01M21 21h.01"/>' },
    { id: 'gotcha', title: 'Gotcha!', hint: "He thinks you don't see him.", text: 'Clicked Greeny while he was peeking', needsMotion: true, icon: '<path d="M2.5 12c2.5-4 5.7-6 9.5-6s7 2 9.5 6c-2.5 4-5.7 6-9.5 6s-7-2-9.5-6z"/><circle cx="12" cy="12" r="3"/>' },
    { id: 'menacing', title: 'Menacing', hint: "Greeny doesn't like being poked.", text: 'Poked Greeny until he had enough', icon: '<circle cx="12" cy="13" r="7.5"/><path d="m7.5 10 3 1.5M16.5 10l-3 1.5M9 17c2-1.5 4-1.5 6 0M9 13.5h.01M15 13.5h.01M6 7 5 3.5 9 6M18 7l1-3.5L15 6"/>' },
    { id: 'a-generous-offer', title: 'A Generous Offer', hint: 'Someone has a gift. Wait for it.', text: 'Let him show you his gold', icon: '<ellipse cx="9.5" cy="8" rx="5.5" ry="2.5"/><path d="M4 8v4c0 1.4 2.5 2.5 5.5 2.5M4 12v4c0 1.4 2.5 2.5 5.5 2.5M15 8v2"/><ellipse cx="15" cy="13" rx="5.5" ry="2.5"/><path d="M9.5 13v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4"/>' },
    { id: 'patient-zero', title: 'Patient Zero', hint: 'Nothing here? Look closer.', text: 'Escaped from the lab', icon: '<path d="M4 18.5c3 1.5 5-1 5-3.5s1.5-4.5 4-4.5 4-1.5 4-3.5a2.5 2.5 0 0 1 4 1.5"/><path d="M4 18.5 2.5 16M8.8 14l2.2 1.5M13 10.5l1 2.3"/>' },
    { id: 'space-cowboy', title: 'Space Cowboy', hint: 'Go where there is nothing.', text: "Found the page that doesn't exist", icon: '<circle cx="12" cy="12" r="5.5"/><path d="M7 14.5c-3 2-4.8 3.6-4.3 4.5.8 1.3 5.7-.5 11-3.6s9-6.8 8.2-8.1c-.5-.9-2.8-.4-6 1"/>' },
];
const TOUR = ['index', 'about', 'projects', 'contact'];
const SOOT = 10;
const KEY = 'greeny_achievements';
const POP_DELAY = 400;     // ms, a link that opens a new tab has done so by then
const POP_TIME = 5500;     // ms
const SEEN_TIME = 2000;    // ms, a pop-up that was cut off before this comes back
const LEAVE_TIME = 300;    // ms, the same as the transition in the css
const OFFER_TIME = 2000;   // ms until the gold of .cta is visible, see handmade.css

const TROPHY = '<path d="M7.5 4h9v6a4.5 4.5 0 0 1-9 0zM7.5 5.5H4c0 3.5 1 5.5 4 6M16.5 5.5H20c0 3.5-1 5.5-4 6M12 14.5V18M8 20h8M9.5 18h5"/>';
const svg = icon => `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- What is saved ---------- */

// unlocked: id -> time, pending: ids whose pop-up still has to show
let state = { unlocked: {}, pending: [], pages: [], soot: 0 };

/** Other tabs can change it too, so this runs before every use. Without storage it lasts as long as the page. */
function read() {
    try {
        state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) };
    } catch { /* storage is blocked or damaged */ }
}

function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is blocked */ }
}

const isUnlocked = ({ id }) => Boolean(state.unlocked[id]);
const available = () => ACHIEVEMENTS.filter(item => !item.needsMotion || !calm.matches || isUnlocked(item));

export function unlock(id, delay = POP_DELAY) {
    read();
    if (state.unlocked[id]) return;
    state.unlocked[id] = Date.now();
    state.pending.push(id);
    save();
    update();
    setTimeout(showNext, delay);
}

/** One ball of soot turned to dust. */
export function countSoot() {
    read();
    if (state.unlocked['spring-cleaning']) return;
    state.soot++;
    save();
    if (state.soot >= SOOT) unlock('spring-cleaning');
}

/* ---------- Pop-up ---------- */

let pop = null;            // { el, timers, seen }
let status = null;         // reads the pop-up out loud

function removePop() {
    pop?.timers.forEach(clearTimeout);
    pop?.el.remove();
    pop = null;
}

/** Above everything, also above an open dialog. Inside it, because the rest of the page can't be clicked then. */
function place(el) {
    const dialog = document.querySelector('dialog[open]');
    (dialog ?? document.body).append(el);
    el.showPopover?.();
    dialog?.addEventListener('close', () => { if (pop?.el === el) place(el); }, { once: true });
}

function showNext() {
    if (pop || document.hidden) return;
    if (document.documentElement.dataset.intro) return void setTimeout(showNext, 500);
    read();
    const item = ACHIEVEMENTS.find(({ id }) => id === state.pending[0]);
    if (!item) return;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'achievement-pop';
    el.popover = 'manual';
    el.innerHTML = `<span class="achievement-icon">${svg(item.icon)}</span>
        <span><span class="achievement-label">${t('Achievement unlocked')}</span><strong>${item.title}</strong><span class="achievement-text">${t(item.text)}</span></span>`;
    el.addEventListener('click', () => {
        markSeen();
        removePop();
        document.querySelector('dialog[open]')?.close();
        openList();
    });

    const markSeen = () => {
        read();
        state.pending = state.pending.filter(id => id !== item.id);
        save();
        if (pop) pop.seen = true;
    };
    const leave = () => {
        if (el.matches(':hover, :focus-visible')) return void pop.timers.push(setTimeout(leave, 1000));
        el.classList.add('is-leaving');
        pop.timers.push(setTimeout(() => { removePop(); showNext(); }, LEAVE_TIME));
    };
    pop = { el, seen: false, timers: [setTimeout(markSeen, SEEN_TIME), setTimeout(leave, POP_TIME)] };
    place(el);
    status.textContent = `${t('Achievement unlocked')}: ${item.title}. ${t(item.text)}.`;
}

/* ---------- List ---------- */

let dialog = null;

function itemHTML(item) {
    const time = state.unlocked[item.id];
    const date = time && new Date(time).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
    return `
    <li class="${time ? 'is-unlocked' : 'is-locked'}">
        <span class="achievement-icon">${svg(item.icon)}</span>
        <div><h3>${item.title}</h3><p>${t(time ? item.text : item.hint)}</p></div>
        <span class="achievement-date">${date || t('Locked')}</span>
    </li>`;
}

/** The numbers in the footer, and the list if it is there. */
function update() {
    const items = available();
    const done = items.filter(isUnlocked).sort((a, b) => state.unlocked[b.id] - state.unlocked[a.id]);
    document.querySelectorAll('[data-achievements-count]').forEach(el => { el.textContent = `${done.length}/${items.length}`; });
    if (!dialog) return;
    dialog.querySelector('.achievements-count').textContent = t('{done} of {all} unlocked', { done: done.length, all: items.length });
    dialog.querySelector('.achievements-bar').style.setProperty('--done', done.length / items.length);
    dialog.querySelector('ul').innerHTML = [...done, ...items.filter(item => !isUnlocked(item))].map(itemHTML).join('');
}

function openList() {
    if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.className = 'achievements';
        dialog.setAttribute('aria-labelledby', 'achievements-title');
        dialog.innerHTML = `
            <div class="achievements-panel">
                <header>
                    <h2 id="achievements-title">Achievements</h2>
                    <button type="button" class="achievements-close" aria-label="${t('Close achievements')}">&times;</button>
                    <p class="achievements-count"></p>
                    <div class="achievements-bar" aria-hidden="true"></div>
                </header>
                <ul tabindex="0" aria-label="${t('All achievements')}"></ul>
            </div>`;
        dialog.addEventListener('click', event => {
            if (event.target === dialog || event.target.closest('.achievements-close')) dialog.close();
        });
        document.body.append(dialog);
    }
    read();
    update();
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('ul').scrollTop = 0;
}

/** For every new footer */
export function initAchievementsButton() {
    const button = document.querySelector('.achievements-button');
    if (!button) return;
    button.querySelector('svg').innerHTML = TROPHY;
    button.addEventListener('click', openList);
    update();
}

/* ---------- What unlocks them, except for the calls from other scripts ---------- */

function checkPage() {
    if (document.querySelector('.lost')) return unlock('space-cowboy');

    const slug = document.documentElement.dataset.project
        || (document.getElementById('project-header') && new URLSearchParams(location.search).get('id'));
    if (projects.some(project => project.slug === slug)) unlock('behind-the-scenes');

    const page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
    if (!TOUR.includes(page) || state.pages.includes(page)) return;
    state.pages.push(page);
    save();
    if (TOUR.every(name => state.pages.includes(name))) unlock('grand-tour');
}

function checkClick(event) {
    if (event.button > 1) return;
    const { clientX: x, clientY: y } = event;
    // He lets clicks through, so look at the place. A keyboard click has no place.
    const peek = event.detail && document.querySelector('.peek')?.getBoundingClientRect();
    if (peek && x > peek.left && x < peek.right && y > peek.top && y < peek.bottom) unlock('gotcha');

    const link = event.target.closest?.('a[href]');
    if (!link) return;
    if (link.matches('[data-youtube], [data-tiktok]')) unlock('popcorn-time');
    if (/(^|\.)itch\.io$/.test(link.hostname)) unlock('press-start');
    if (/(^|\.)discord\.(gg|com)$/.test(link.hostname)) unlock('join-the-party');
}

function watchOffer(cta) {
    let timer = 0;
    const wait = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { if (cta.matches(':hover, :focus-within')) unlock('a-generous-offer'); }, OFFER_TIME);
    };
    cta.addEventListener('mouseenter', wait);
    cta.addEventListener('focusin', wait);
}

export function initAchievements() {
    if (new URLSearchParams(location.search).get('achievements') === 'reset') {
        try { localStorage.removeItem(KEY); } catch { /* storage is blocked */ }
    }
    read();
    status = document.createElement('div');
    status.className = 'achievement-status';
    status.setAttribute('role', 'status');
    document.body.append(status);

    document.addEventListener('click', checkClick);
    document.addEventListener('auxclick', checkClick);
    document.querySelectorAll('.cta').forEach(watchOffer);
    addEventListener('storage', event => {
        if (event.key !== KEY) return;
        read();
        update();
    });
    calm.addEventListener('change', update);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return void setTimeout(showNext, POP_DELAY);
        if (pop && !pop.seen) removePop(); // it comes back with the visitor
    });
    checkPage();
    setTimeout(showNext, POP_DELAY); // what the last page didn't get to show
}
