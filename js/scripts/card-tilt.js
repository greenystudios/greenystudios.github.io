// Tilts each project card toward the cursor and feeds the glass layer in css/components/card.css.
const MAX_TILT = 10;   // degrees
const EASE = 0.16;     // share of the remaining distance covered per 60 Hz frame
const REST = { rx: 0, ry: 0, mx: 0.5, my: 0.2, lit: 0 };

function attach(card) {
    const now = { ...REST };
    let goal = REST;
    let frame = 0;
    let last = 0;

    const step = time => {
        const k = 1 - (1 - EASE) ** Math.min((time - last) / 16.7, 4);
        last = time;
        let moving = false;
        for (const key in now) {
            now[key] += (goal[key] - now[key]) * k;
            if (Math.abs(goal[key] - now[key]) > 0.002) moving = true;
            else now[key] = goal[key];
            card.style.setProperty(`--${key}`, now[key].toFixed(4));
        }
        frame = moving ? requestAnimationFrame(step) : 0;
    };
    const aim = target => {
        goal = target;
        if (!frame) {
            last = performance.now();
            frame = requestAnimationFrame(step);
        }
    };

    card.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        if (e.buttons) return aim(REST); // dragging the carousel
        // Measured on the outer card, which never rotates, so the tilt cannot feed back into itself.
        const box = card.getBoundingClientRect();
        const mx = Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1);
        const my = Math.min(Math.max((e.clientY - box.top) / box.height, 0), 1);
        aim({ rx: (0.5 - my) * 2 * MAX_TILT, ry: (mx - 0.5) * 2 * MAX_TILT, mx, my, lit: 1 });
    });
    card.addEventListener('pointerleave', () => aim(REST));
}

export function initCardTilt() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelectorAll('.project-card').forEach(attach);
}
