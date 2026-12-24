import { fetchContent, localize, t } from './i18n.js';
import { textOn } from './colors.js';
import { projects as allProjects, projectColor, projectUrl, statusLabel } from './projects-data.js';
import { posts as allPosts } from './content-data.js';
import { PLAY } from './content-panel.js';
import { initExpandables } from './expandable-section.js';

const [projects, posts] = localize([allProjects, allPosts]);
const TYPE_LABELS = { GameJam: 'Jam', Personal: 'In-House' };

// Not every project has its own itch page; those link to the studio profile.
const itchLabel = p => p.playLabel || (/itch\.io\/.+/.test(p.itchLink) ? t('Play on itch.io') : t('Our itch.io page'));

/** Gives the page the colours from the game's press kit, see .project-colors in project-page.css. Without them it stays green. */
function applyColors(p) {
    const [accent, accentText] = [projectColor(p, 'button'), projectColor(p, 'text')];
    for (const part of document.querySelectorAll('.project-header, .project-layout')) {
        if (accentText) part.style.setProperty('--accent-text', accentText);
        if (!accent) continue;
        const onAccent = textOn(accent);
        part.classList.add('project-colors');
        part.style.setProperty('--accent', accent);
        part.style.setProperty('--on-accent', onAccent);
        part.style.setProperty('--icon-invert', onAccent === '#fff' ? 1 : 0);
    }
}

/** The way to the game itself. */
function demoHTML(p) {
    if (!p.itchLink) return '';
    return `<div class="demo-box">
            <div><h2>${t('Try {title} yourself', { title: p.title })}</h2><p>${t('On itch.io, for {platform}.', { platform: p.platform })}</p></div>
            <a href="${p.itchLink}" class="btn btn-accent" data-collect target="_blank" rel="noopener noreferrer">${itchLabel(p)} <span class="arrow" aria-hidden="true">→</span></a>
        </div>`;
}

const PLAY_ICON = '<path d="M8 5.5v13l11-6.5z"/>';
const PAUSE_ICON = '<path d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z"/>';

/** The looping clip. It has no sound, and only starts by itself when the visitor doesn't mind motion. */
function showGameplay(container, { video: src, poster }, title) {
    container.innerHTML = `
        <div class="gameplay">
            <video src="${src}" poster="${poster}" muted loop playsinline preload="metadata" aria-label="${t('Gameplay of {title}', { title })}"></video>
            <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
        </div>`;
    const video = container.querySelector('video');
    const button = container.querySelector('button');
    const update = () => {
        button.setAttribute('aria-label', t(video.paused ? 'Play gameplay' : 'Pause gameplay'));
        button.firstElementChild.innerHTML = video.paused ? PLAY_ICON : PAUSE_ICON;
    };
    const play = () => video.play().catch(() => { /* the browser saves power or data: the button is still there */ });
    video.muted = true;
    video.addEventListener('play', update);
    video.addEventListener('pause', update);
    button.addEventListener('click', () => { if (video.paused) play(); else video.pause(); });
    update();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
}

/** Key features, screenshots and an invitation. Projects without features skip all of it. */
function playerHTML(p) {
    if (!p.features?.length) return '';
    const shots = p.screenshots || [];
    return `
        <h2>${t('Key Features')}</h2>
        <ul class="key-features">${p.features.map(f => `<li><h3>${f.title}</h3><p>${f.text}</p></li>`).join('')}</ul>
        ${shots.length ? `<h2>${t('Screenshots')}</h2>
        <div class="shots">${shots.map(s => `<button type="button" data-tilt onclick="openOverlay(this.firstElementChild)"><img src="${s.image}" alt="${s.alt}" loading="lazy"></button>`).join('')}</div>` : ''}
        ${demoHTML(p)}
        ${p.discordLink ? `<div class="join-box">
            ${p.joinImage ? `<img class="join-art" src="${p.joinImage.image}" width="900" height="900" alt="${p.joinImage.alt}" loading="lazy">` : ''}
            <div><h2>${t('Help shape {title}', { title: p.title })}</h2><p>${t('Tell us what you think of it and follow the progress on Discord.')}</p></div>
            <a href="${p.discordLink}" class="btn btn-purple" data-collect target="_blank" rel="noopener noreferrer">${t('Join the Discord')}</a>
        </div>` : ''}`;
}

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Get the project ID from the URL
    // Pages made by tools/build-pages.mjs name their project; older links use project.html?id=
    const projectId = document.documentElement.dataset.project || new URLSearchParams(window.location.search).get('id');

    if (!projectId) {
        document.getElementById('dynamic-content-placeholder').innerHTML = `<p>${t('No project specified.')}</p>`;
        return;
    }

    // 2. Find the project data
    const project = projects.find(p => p.slug === projectId);

    if (!project) {
        document.getElementById('dynamic-content-placeholder').innerHTML = `<p>${t('Project not found.')}</p>`;
        return;
    }

    // An old address points search engines to the project's own page
    if (!document.querySelector('link[rel="canonical"]')) {
        const canonical = document.createElement('link');
        canonical.rel = 'canonical';
        canonical.href = new URL(projectUrl(project), location.href).href;
        document.head.append(canonical);
    }

    // 3. Populate Header
    document.title = `${project.title} | Greeny Studios`;
    applyColors(project);
    
    const header = document.getElementById('project-header');
    header.style.backgroundImage = `url('${project.banner}')`;

    document.getElementById('header-type').textContent = t(`${TYPE_LABELS[project.type] ?? project.type} Project`).toUpperCase();
    document.getElementById('header-title').textContent = project.title;
    document.getElementById('header-genre').textContent = project.tagline || project.genre || '';
    document.getElementById('header-blurb').textContent = project.blurb;

    // Header Tags
    const tagsRow = document.getElementById('header-tags-row');
    let tagsHtml = '';
    if (project.genre) tagsHtml += `<span class="header-tag"><img src="/assets/images/icons/type.svg" alt=""> ${project.genre}</span>`;
    if (project.teamSize) tagsHtml += `<span class="header-tag"><img src="/assets/images/icons/team.png" alt=""> ${t(project.teamSize > 1 ? '{n} Developers' : '{n} Developer', { n: project.teamSize })}</span>`;
    if (project.duration) tagsHtml += `<span class="header-tag"><img src="/assets/images/icons/duration.svg" alt=""> ${project.duration}</span>`;
    tagsRow.innerHTML = tagsHtml;

    // Header Buttons
    const buttonsContainer = document.getElementById('header-buttons');
    let buttonsHtml = '';
    if (project.itchLink) {
        buttonsHtml += `<a href="${project.itchLink}" target="_blank" rel="noopener noreferrer" class="btn-demo" data-collect>${itchLabel(project)} <img src="/assets/images/icons/arrow-right.png" alt=""></a>`;
    }
    if (project.githubLink) {
        buttonsHtml += `<a href="${project.githubLink}" target="_blank" rel="noopener noreferrer" class="btn-source" data-collect><img src="/assets/images/icons/github.png" alt=""> ${t('Source Code')}</a>`;
    }
    if (project.discordLink) {
        buttonsHtml += `<a href="${project.discordLink}" target="_blank" rel="noopener noreferrer" class="${project.itchLink ? 'btn-source' : 'btn-demo'}" data-collect>${t('Follow on Discord')} <img src="/assets/images/icons/arrow-right.png" alt=""></a>`;
    }
    if (project.gameplay && project.youtubeId) {
        buttonsHtml += `<a href="https://www.youtube.com/watch?v=${project.youtubeId}" target="_blank" rel="noopener noreferrer" class="btn-source" data-youtube="${project.youtubeId}" data-title="${project.title}">${project.videoLabel || t('Watch the video')}</a>`;
    }
    buttonsContainer.innerHTML = buttonsHtml;

    // Header Trailer
    const trailerContainer = document.getElementById('header-trailer-container');
    if (project.gameplay) {
        showGameplay(trailerContainer, project.gameplay, project.title);
    } else if (project.youtubeId) {
        // Opens in the video player, see content-panel.js
        const image = posts.find(post => post.youtubeId === project.youtubeId)?.image || project.banner;
        trailerContainer.innerHTML = `
            <a class="trailer-link" data-tilt href="https://www.youtube.com/watch?v=${project.youtubeId}" target="_blank" rel="noopener noreferrer" data-youtube="${project.youtubeId}" data-title="${project.title}">
                <img src="${image}" alt="${project.videoLabel || t('Watch the video')}">${PLAY}
            </a>`;
    }

    else {
        trailerContainer.remove();
    }

    // 4. Populate Sidebar
    const detailsList = document.getElementById('sidebar-details');
    detailsList.innerHTML = `
        <dt><img src="/assets/images/icons/status.svg" alt="" class="detail-icon">${t('STATUS')}:</dt>
        <dd>${t(statusLabel(project) || 'Unknown')}</dd>
        <dt><img src="/assets/images/icons/type.svg" alt="" class="detail-icon">${t('TYPE')}:</dt>
        <dd>${t(project.type === 'Personal' ? 'In-House' : project.type || 'Unknown')}</dd>
        <dt><img src="/assets/images/icons/duration.svg" alt="" class="detail-icon">${t('DURATION')}:</dt>
        <dd>${project.duration || t('Unknown')}</dd>
        <dt><img src="/assets/images/icons/tool.png" alt="" class="detail-icon">${(project.engineLabel || t('Engine')).toUpperCase()}:</dt>
        <dd>${project.engine || t('Unknown')}</dd>
        <dt><img src="/assets/images/icons/languages.svg" alt="" class="detail-icon">${t('LANGUAGE')}:</dt>
        <dd>${project.language || t('Unknown')}</dd>
        <dt><img src="/assets/images/icons/team.png" alt="" class="detail-icon">${t('TEAM SIZE')}:</dt>
        <dd>${project.teamSize || t('Unknown')}</dd>
        <dt><img src="/assets/images/icons/role.svg" alt="" class="detail-icon">${t('ROLE')}:</dt>
        <dd>${project.role || t('Unknown')}</dd>
        <dt><img src="/assets/images/icons/status.svg" alt="" class="detail-icon">${t('PLATFORM')}:</dt>
        <dd>${project.platform || t('Unknown')}</dd>
    `;

    const techStack = document.getElementById('sidebar-tech');
    if (project.techIcons && project.techIcons.length > 0) {
        techStack.innerHTML = project.techIcons.map(icon => {
            const imgClass = (icon === 'unity.svg' || icon === 'github.png') ? 'class="invert-icon"' : '';
            return `<div class="tech-icon-wrapper"><img src="/assets/images/icons/${icon}" ${imgClass} alt="Tech Icon"></div>`;
        }).join('');
    } else {
        techStack.innerHTML = '<p>-</p>';
    }

    const linksList = document.getElementById('sidebar-links');
    let sidebarLinksHtml = '';
    if (project.itchLink) sidebarLinksHtml += `<li><a href="${project.itchLink}" target="_blank" rel="noopener noreferrer"><img src="/assets/images/icons/itchio.png" alt=""> ${itchLabel(project)} <img src="/assets/images/icons/arrow-right.png" class="external-icon"></a></li>`;
    if (project.githubLink) sidebarLinksHtml += `<li><a href="${project.githubLink}" target="_blank" rel="noopener noreferrer"><img src="/assets/images/icons/github.png" alt=""> ${t('GitHub Repository')} <img src="/assets/images/icons/arrow-right.png" class="external-icon"></a></li>`;
    if (project.gddLink) sidebarLinksHtml += `<li><a href="${project.gddLink}" target="_blank" rel="noopener noreferrer"><img src="/assets/images/icons/file.png" alt=""> ${t('GDD Document')} <img src="/assets/images/icons/arrow-right.png" class="external-icon"></a></li>`;
    if (project.discordLink) sidebarLinksHtml += `<li><a href="${project.discordLink}" target="_blank" rel="noopener noreferrer"><img src="/assets/images/icons/Discord-Symbol-White.svg" alt=""> ${t('Follow on Discord')} <img src="/assets/images/icons/arrow-right.png" class="external-icon"></a></li>`;
    if (project.pressKit) sidebarLinksHtml += `<li><a href="press-${project.slug}.html"><img src="/assets/images/icons/folder.png" alt=""> ${t('Press Kit')} <img src="/assets/images/icons/arrow-right.png" class="external-icon" alt=""></a></li>`;
    linksList.innerHTML = sidebarLinksHtml;

    // 5. Fetch and inject dynamic content (About + Contributions)
    try {
        const html = await fetchContent(`projects/${project.slug}.html`);
        const content = document.getElementById('dynamic-content-placeholder');
        content.innerHTML = html;
        // What you do in the game comes before how it was made
        content.querySelector('.contributions')?.insertAdjacentHTML('beforebegin', playerHTML(project));
        
        // Re-initialize code snippets if highlight.js exists
        if (window.hljs) {
            document.querySelectorAll('pre code').forEach((block) => {
                hljs.highlightElement(block);
            });
        }
        
        // Re-initialize expandables (accordions)
        if (typeof initExpandables === 'function') {
            initExpandables();
        }
    } catch (error) {
        console.error(error);
        document.getElementById('dynamic-content-placeholder').innerHTML = `<p>${t('Detailed content coming soon.')}</p>`;
    }
});
