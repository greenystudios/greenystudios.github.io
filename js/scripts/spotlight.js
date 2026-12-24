import { localize, t } from './i18n.js';
import { featuredProject, projectUrl, statusLabel } from './projects-data.js';

/** White or dark text, whichever is easier to read on this colour (#rrggbb). */
function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
        const value = parseInt(hex.slice(i, i + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#0B1016' : '#fff';
}

/** The big game banner at the top of the homepage. */
export function renderSpotlight() {
    const section = document.querySelector('.spotlight');
    if (!section) return;
    if (!featuredProject) return section.remove();
    const p = localize(featuredProject);

    section.style.backgroundImage = `url('${p.banner}')`;
    if (p.spotlightView) {
        section.style.setProperty('--position', p.spotlightView.position);
        section.style.setProperty('--size', p.spotlightView.size);
    }
    // Without colours of its own, the game gets the green from style.css
    const colorFor = use => p.colors?.find(color => color.use === use)?.hex;
    const [accent, accentText] = [colorFor('button'), colorFor('text')];
    if (accent) {
        section.style.setProperty('--accent', accent);
        section.style.setProperty('--on-accent', textOn(accent));
    }
    if (accentText) section.style.setProperty('--accent-text', accentText);
    const facts = [t(statusLabel(p)), p.genre, p.platform].filter(Boolean).join(' · ');
    section.innerHTML = `
        <div class="wrap">
            <p class="spotlight-facts">${facts}</p>
            <h2>${p.logo ? `<img src="${p.logo}" alt="${p.title}">` : p.title}</h2>
            ${p.tagline ? `<p class="spotlight-tagline">${p.tagline}</p>` : ''}
            <p class="spotlight-blurb">${p.blurb}</p>
            <div class="button-row">
                ${p.itchLink ? `<a href="${p.itchLink}" class="btn btn-accent" data-collect target="_blank" rel="noopener noreferrer">${p.playLabel || t('Play on itch.io')} <span class="arrow" aria-hidden="true">→</span></a>` : ''}
                ${p.youtubeId ? `<a href="https://www.youtube.com/watch?v=${p.youtubeId}" class="btn btn-plain" target="_blank" rel="noopener noreferrer" data-youtube="${p.youtubeId}" data-title="${p.title}">${p.videoLabel || t('Watch the video')}</a>` : ''}
                <a href="${projectUrl(p)}" class="btn btn-plain">${t('About the game')}</a>
            </div>
        </div>`;
}
