import { posts as allPosts, epicYouthAds as allAds, logos as allLogos, formatDate } from './content-data.js';
import { locale, localize, t } from './i18n.js';

const [posts, epicYouthAds, logos] = localize([allPosts, allAds, allLogos]);

const SHOWN_POSTS = 4;
const SCROLL_FROM = 4;    // logos needed before the bar starts moving
const LOGOS_PER_LAP = 8;  // enough to fill the widest layout without a gap

export const PLAY = '<span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span>';

/* Player: one dialog for every video. The iframe only exists while it is open,
   so YouTube and TikTok load nothing before a click and sound always stops on close. */
let dialog = null;

function createDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'player';
    dialog.innerHTML = `<button type="button" class="player-close" aria-label="${t('Close video')}">&times;</button><div class="player-frame"></div>`;
    dialog.addEventListener('click', event => {
        if (event.target === dialog || event.target.closest('.player-close')) dialog.close();
    });
    dialog.addEventListener('close', () => {
        dialog.querySelector('.player-frame').replaceChildren();
        document.body.style.overflow = '';
    });
    document.body.append(dialog);
}

function openPlayer(link) {
    if (!dialog) createDialog();
    const { youtube, tiktok, title } = link.dataset;
    const iframe = document.createElement('iframe');
    iframe.title = title;
    iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    // Without a click or key press (controller only) browsers block autoplay with sound
    const mute = navigator.userActivation?.hasBeenActive === false ? '&mute=1' : '';
    iframe.src = youtube
        ? `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&rel=0${mute}`
        : `https://www.tiktok.com/player/v1/${tiktok}?autoplay=1&rel=0`;

    dialog.classList.toggle('player-tall', !youtube);
    dialog.setAttribute('aria-label', title);
    dialog.querySelector('.player-frame').replaceChildren(iframe);
    document.body.style.overflow = 'hidden'; // also keeps the mascot away, see mascot-peek.js
    dialog.showModal();
}

/** Any link with data-youtube or data-tiktok, on any page, opens in the player. */
export function initPlayer() {
    document.addEventListener('click', event => {
        const link = event.target.closest('a[data-youtube], a[data-tiktok]');
        // Ctrl, shift and middle click keep opening the platform itself
        if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openPlayer(link);
    });
}

function postHTML(post, index) {
    const video = post.type === 'video';
    const link = video
        ? `href="https://www.youtube.com/watch?v=${post.youtubeId}" target="_blank" rel="noopener noreferrer" data-youtube="${post.youtubeId}" data-title="${post.title}"`
        : `href="post.html?id=${post.slug}"`;
    return `
    <li class="post${index ? '' : ' post-large'}">
        <a class="post-link" data-tilt ${link}>
            <span class="post-image"><img src="${post.image}" width="960" height="540" alt="" loading="lazy">${video ? PLAY : ''}</span>
            <span class="post-text">
                <span class="post-meta"><span class="post-label${video ? '' : ' post-label-article'}">${t(video ? 'Video' : 'Article')}</span> <time datetime="${post.date}">${formatDate(post.date, locale)}</time></span>
                <span class="post-title">${post.title}</span>
                ${post.blurb ? `<span class="post-blurb">${post.blurb}</span>` : ''}
            </span>
        </a>
    </li>`;
}

const adHTML = ad => `
    <li>
        <a class="ad" data-tilt href="https://www.tiktok.com/@epicyouthnl/video/${ad.tiktokId}" target="_blank" rel="noopener noreferrer" data-tiktok="${ad.tiktokId}" data-title="${t('Epic Youth ad: {title}', { title: ad.title })}">
            <img src="${ad.image}" width="540" height="960" alt="" loading="lazy">${PLAY}
            <span class="ad-title">${ad.title}</span>
        </a>
    </li>`;

function logoHTML(logo, copy) {
    const image = `<img src="${logo.image}" alt="${logo.name}">`;
    const content = logo.url
        ? `<a href="${logo.url}" target="_blank" rel="noopener noreferrer"${copy ? ' tabindex="-1"' : ''}>${image}</a>`
        : image;
    return `<li${copy ? ' class="logo-copy" aria-hidden="true"' : ''}>${content}</li>`;
}

/** Fills a list, or hides the block around it when there is nothing to show. */
function fill(selector, items, html) {
    const list = document.querySelector(selector);
    if (!list) return null;
    if (items.length) list.innerHTML = html;
    else list.closest('[data-block]').hidden = true;
    return list;
}

function renderLogos() {
    const scrolling = logos.length >= SCROLL_FROM;
    // The strip holds two identical laps and moves by one, so the loop has no visible seam
    const total = scrolling ? 2 * logos.length * Math.ceil(LOGOS_PER_LAP / logos.length) : logos.length;
    const html = Array.from({ length: total }, (_, i) => logoHTML(logos[i % logos.length], i >= logos.length)).join('');
    const list = fill('.logos', logos, html);
    list?.classList.toggle('is-scrolling', scrolling);
    list?.style.setProperty('--lap', `${total * 2}s`);
}

/** 2711148 -> 2.7M (2,7M in Dutch), 94766 -> 94K, 136 -> 136. Rounds down, so it never claims too much. */
function compact(number) {
    const [size, unit] = number >= 1e6 ? [1e6, 'M'] : number >= 1e3 ? [1e3, 'K'] : [1, ''];
    const value = number / size;
    return (value < 10 ? Math.floor(value * 10) / 10 : Math.floor(value)).toLocaleString(locale) + unit;
}

async function renderStats() {
    const strips = document.querySelectorAll('[data-stats]');
    if (!strips.length) return;
    try {
        const response = await fetch('/assets/data/stats.json');
        if (!response.ok) throw new Error(`stats.json: ${response.status}`);
        const { views, followers } = await response.json();
        const epic = Object.values(views.tiktok).reduce((sum, count) => sum + count, 0);
        const numbers = {
            total: `${compact(views.youtube + epic)}+`,
            epic: compact(epic),
            channel: compact(views.youtube),
            youtube: compact(followers.youtube),
            instagram: compact(followers.instagram),
            discord: compact(followers.discord),
        };
        if (Object.values(numbers).some(text => text.includes('NaN'))) throw new Error('stats.json is incomplete');
        strips.forEach(strip => {
            strip.querySelectorAll('[data-stat]').forEach(el => { el.textContent = numbers[el.dataset.stat]; });
            strip.hidden = false;
        });
    } catch (error) {
        console.warn('Numbers are hidden:', error);
    }
}

export function initContentPanel() {
    if (!document.querySelector('.posts')) return;
    const latest = posts.slice(0, SHOWN_POSTS);
    fill('.posts', latest, latest.map(postHTML).join(''));
    fill('.ads', epicYouthAds, epicYouthAds.map(adHTML).join(''));
    renderLogos();
    renderStats();
}
