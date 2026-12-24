// The team on the About page: photos on a string. A click turns one around, and it swings on its clip.
// Styles: css/components/team.css
import { unlock } from './achievements.js';

const FLIP_TIME = 800;     // ms, the same as the transition in the css
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const swings = new WeakMap();   // .hang -> its running swing

/** Swings out and slowly comes to rest. Not with rotate: that is the wind in the css. */
function swing(hang, degrees, duration) {
    if (calm.matches) return;
    swings.get(hang)?.cancel();
    const angles = [0, 1, -.7, .45, -.25, .1, 0];
    swings.set(hang, hang.animate(
        angles.map(share => ({ transform: `rotate(${share * degrees}deg)`, easing: 'ease-in-out' })),
        { duration },
    ));
}

function flip(photo) {
    const flipped = photo.classList.toggle('is-flipped');
    photo.setAttribute('aria-pressed', flipped);
    photo.querySelectorAll('.photo-side').forEach(side => {
        side.setAttribute('aria-hidden', side.classList.contains('is-back') !== flipped);
    });
    if (!calm.matches) photo.animate({ scale: [1, 1.07, 1] }, { duration: FLIP_TIME, easing: 'ease-in-out' });
    swing(photo.closest('.hang'), flipped ? 7 : -7, 2600);
    if (flipped) unlock('face-reveal', FLIP_TIME);
}

export function initTeam() {
    document.querySelectorAll('.team .hang').forEach(hang => {
        hang.querySelector('button.photo')?.addEventListener('click', event => flip(event.currentTarget));
        hang.addEventListener('pointerenter', event => {
            if (event.pointerType !== 'touch' && swings.get(hang)?.playState !== 'running') swing(hang, 2.5, 1800);
        });
    });
}
