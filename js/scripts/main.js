import { inject } from './injectHTML.js';
import { initNav } from './nav.js';
import { initThemeToggle } from './mode-toggle.js';
import { renderProjects } from './projects-renderer.js';
import { initProjectCards } from './project-card-anim.js';
import { initTilt } from './tilt.js';
import { initExpandables } from './expandable-section.js';
import { renderSpotlight } from './spotlight.js';
import { initContentPanel, initPlayer } from './content-panel.js';
import { initMascotPeek } from './mascot-peek.js';
import { initGamepadNav } from './gamepad-nav.js';
import { initSeasonalOverlay } from './seasonal-overlay.js';
import { initPlants } from './plants.js';
import { initEasterEggs, initSoot } from './easter-eggs.js';
import { prepareIntro, playIntro } from './intro.js';
import { initScrollEffects } from './scroll-effects.js';
import { initTeam } from './team.js';
import { initAchievements, initAchievementsButton } from './achievements.js';

function initTagFiltering() {
    const filters = document.querySelectorAll('.tags-container .tag');
    const cards = [...document.querySelectorAll('.project-card')];
    const matches = (card, tag) => tag === 'all' || card.dataset.tags.split(' ').includes(tag);

    // Filters without a visible project would only show an empty grid
    filters.forEach(button => {
        button.hidden = !cards.some(card => matches(card, button.dataset.tag));
    });

    filters.forEach(button => button.addEventListener('click', () => {
        filters.forEach(other => {
            other.classList.toggle('active', other === button);
            other.setAttribute('aria-pressed', other === button);
        });
        const filter = button.dataset.tag;
        cards.forEach(card => {
            card.hidden = !matches(card, filter);
        });
    }));
}

document.addEventListener('DOMContentLoaded', async () => {
    if (window.siteLanguage?.leaving) return; // on the way to the other language
    prepareIntro();
    try { sessionStorage.setItem('greeny_visited', '1'); } catch { /* storage is blocked: no intro either */ }
    initAchievements();
    initExpandables();
    renderSpotlight();
    renderProjects();
    initProjectCards();
    initTilt();
    initTagFiltering();
    initContentPanel();
    initScrollEffects();
    initPlayer();
    initGamepadNav();
    initSeasonalOverlay();
    initPlants();
    initEasterEggs();
    initTeam();

    await Promise.all([
        inject('nav-placeholder', 'nav.html', () => {
            initNav();
            playIntro(initThemeToggle());
        }),
        inject('footer-placeholder', 'footer.html', () => {
            initSoot();
            initAchievementsButton();
        }),
    ]);
    initMascotPeek();
});
