// What happens on a page while you scroll: paper settles on the desk, ink lines are drawn and the views count up.
// Only on pages with <body data-scroll-effects> and css/components/scroll-effects.css, which also has the parallax.
const PAPER = '.project-card, .post, .ads > li, .channel, .section-head, .work-text, .join-text, .epic-text, .cta, .split-text, .split > img, .member-text, .feature, .section > .wrap > h2';
const INK = '.hero h1 [class^="text-"], .logo-bar h2, .feature-icon';
const SETTLE_TIME = 550;   // ms
const STEP = 70;           // ms between papers that arrive together
const MAX_STEPS = 5;
const COUNT_TIME = 1200;   // ms
const LINE = '-10%';       // how far something has to be on screen, from the bottom

/** Lays one paper down. Not with transform: that belongs to tilt.js. */
function settle(el, order) {
    el.animate([
        { opacity: 0, translate: '0 24px', rotate: `${order % 2 ? 1 : -1}deg` },
        { opacity: 1, translate: '0 0', rotate: '0deg' },
    ], {
        duration: SETTLE_TIME,
        delay: Math.min(order, MAX_STEPS) * STEP,
        easing: 'cubic-bezier(.2, .7, .3, 1)',
        fill: 'backwards',
    });
}

/** "2.7M+" counts from 0.0M+ and ends as exactly the same text. Dutch has a comma: 2,7M+ */
function countUp(el) {
    const text = el.textContent;
    const [, number, unit] = text.match(/^(\d+(?:[.,]\d+)?)(.*)$/) ?? [];
    if (!number) return;
    const comma = number.includes(',');
    const goal = Number(number.replace(',', '.'));
    const decimals = number.split(/[.,]/)[1]?.length ?? 0;
    const start = performance.now();
    const step = now => {
        const part = Math.min(1, Math.max(0, now - start) / COUNT_TIME);
        const shown = (goal * (1 - (1 - part) ** 3)).toFixed(decimals);
        el.textContent = part < 1 ? (comma ? shown.replace('.', ',') : shown) + unit : text;
        if (part < 1) requestAnimationFrame(step);
    };
    step(start);
}

export function initScrollEffects() {
    if (!('scrollEffects' in document.body.dataset)) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // The large margin makes everything above the screen count as seen, also after a jump down the page
    const arrivals = new IntersectionObserver(entries => {
        let order = 0;
        for (const { target, isIntersecting, boundingClientRect: box } of entries) {
            if (!isIntersecting) continue;
            arrivals.unobserve(target);
            const isPaper = target.classList.contains('is-waiting');
            target.classList.remove('is-waiting', 'ink-waiting');
            // Something with the focus is visible already
            if (isPaper && box.bottom > 0 && !target.contains(document.activeElement)) settle(target, order++);
        }
    }, { rootMargin: `100000px 0px ${LINE} 0px` });

    // What is on screen from the start stays as it is. First measure everything, then change it.
    const below = selector => [...document.querySelectorAll(selector)].filter(el => el.getBoundingClientRect().top >= innerHeight);
    const [papers, lines] = [below(PAPER), below(INK)];
    papers.forEach(el => el.classList.add('is-waiting'));
    lines.forEach(el => el.classList.add('ink-waiting'));
    [...papers, ...lines].forEach(el => arrivals.observe(el));

    // Hidden until content-panel.js has filled it in, and only then it can be seen here
    const views = document.querySelector('.stats-views');
    if (!views) return;
    new IntersectionObserver((entries, observer) => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        countUp(views.querySelector('strong'));
    }).observe(views);
}
