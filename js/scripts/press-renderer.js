import { localize, t } from './i18n.js';
import { projects as allProjects, projectUrl, statusLabel } from './projects-data.js';
import { EMAIL, studio as studioTexts, games as gameTexts } from './press-data.js';

const [projects, studio, games] = localize([allProjects, studioTexts, gameTexts]);

const external = 'target="_blank" rel="noopener noreferrer"';

const section = (id, title, html) => `<section class="press-section" id="${id}"><h2>${title}</h2>${html}</section>`;

const factsHTML = facts => `<dl class="press-facts">${facts.filter(([, value]) => value).map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

const copyHTML = (title, paragraphs) => `
    <div class="press-copy">
        <div class="press-copy-head"><h3>${title}</h3><button type="button" class="btn btn-plain" data-copy aria-label="${t('Copy')}: ${title}">${t('Copy')}</button></div>
        <div data-text>${paragraphs.map(text => `<p>${text}</p>`).join('')}</div>
    </div>`;

const assetHTML = ({ label, file, preview = file, dark, alt = '' }) => `
    <li>
        <a class="press-asset${dark ? ' press-asset-dark' : ''}" data-tilt href="${file}" download>
            <span class="press-asset-image"><img src="${preview}" alt="${alt}" loading="lazy"></span>
            <span class="press-asset-label">${label}<span>${t('Download {type}', { type: file.split('.').pop().toUpperCase() })}</span></span>
        </a>
    </li>`;

function assetsHTML(assets) {
    const groups = [...new Set(assets.map(asset => asset.group))];
    return groups.map(group => `<h3>${group}</h3><ul class="press-assets">${assets.filter(a => a.group === group).map(assetHTML).join('')}</ul>`).join('');
}

const colorsHTML = colors => `<ul class="press-colors">${colors.map(({ name, hex }) => `
    <li>
        <button type="button" class="press-color" data-copy="${hex}" aria-label="${t('Copy')}: ${name}, ${hex}">
            <span class="press-color-swatch" style="background: ${hex}"></span>
            <span class="press-asset-label">${name}<span data-label>${hex}</span></span>
        </button>
    </li>`).join('')}</ul>`;

const contactHTML = `<p>${t("Questions, or need something that isn't here? Email us at {email}.", { email: `<a href="mailto:${EMAIL}">${EMAIL}</a>` })}</p>`;

function studioPage(kit) {
    const kits = projects.filter(p => p.pressKit);
    return {
        title: studio.title,
        intro: studio.intro,
        sections: [
            ['facts', t('Fact sheet'), factsHTML(studio.facts)],
            ['description', t('Description'), copyHTML(t('Short'), [studio.short]) + copyHTML(t('Long'), studio.long)],
            ['games', t('Games'), `<ul class="press-kits">${kits.map(p => `<li><a href="press-${p.slug}.html" data-tilt><img src="${p.banner}" width="1280" height="717" alt="" loading="lazy"><span><strong>${p.title}</strong>${p.genre} · ${t(statusLabel(p))}</span></a></li>`).join('')}</ul>`],
            ['assets', t('Logos and artwork'), assetsHTML(kit.assets)],
            ['channels', t('Channels'), `<ul class="press-links">${studio.channels.map(([name, url]) => `<li><a href="${url}" ${external}>${name}</a></li>`).join('')}</ul>`],
            ['contact', t('Contact'), contactHTML],
        ],
    };
}

function gamePage(kit, slug) {
    const p = projects.find(project => project.slug === slug);
    const text = games[slug];
    const shots = (p.screenshots || []).map(s => ({ group: t('Screenshots'), label: s.alt, file: s.original || s.image, preview: s.image }));
    return {
        title: p.title,
        intro: text.intro,
        sections: [
            ['facts', t('Fact sheet'), factsHTML([
                [t('Developer'), '<a href="press.html">Greeny Studios</a>'],
                [t('Status'), t(statusLabel(p))],
                [t('Genre'), p.genre],
                [t('Platform'), p.platform],
                [t('Release date'), text.releaseDate],
                [t('Price'), text.price],
                [t('Demo'), p.itchLink && `<a href="${p.itchLink}" ${external}>${t('Play it on itch.io')}</a>`],
                [t('Engine'), p.engine],
                [t('Website'), `<a href="${projectUrl(p)}">${t('Game page')}</a>`],
            ])],
            ['description', t('Description'), copyHTML(t('Short'), [text.short]) + copyHTML(t('Long'), text.long)],
            ['features', t('Key features'), `<ul class="press-features">${p.features.map(f => `<li><strong>${f.title}.</strong> ${f.text}</li>`).join('')}</ul>`],
            p.youtubeId && ['video', t('Video'), `<a class="press-video" data-tilt href="https://www.youtube.com/watch?v=${p.youtubeId}" ${external} data-youtube="${p.youtubeId}" data-title="${p.title}"><img src="${text.videoImage}" width="960" height="540" alt="${p.videoLabel || t('Watch the video')}" loading="lazy"><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span></a>`],
            ['assets', t(shots.length ? 'Screenshots and artwork' : 'Artwork'), assetsHTML([...shots, ...kit.assets])],
            p.colors?.length && ['colours', t('Colours'), `<p>${t('Click a colour to copy its code.')}</p>${colorsHTML(p.colors)}`],
            ['credits', t('Credits'), factsHTML(text.credits)],
            ['contact', t('Contact'), contactHTML],
        ].filter(Boolean),
    };
}

/** Copies the text or colour code, or selects it when the browser does not allow copying. */
async function copy(button) {
    const code = button.dataset.copy;
    const label = button.querySelector('[data-label]') ?? button;
    const text = code ? label : button.closest('.press-copy').querySelector('[data-text]');
    let result = t('Copied');
    try {
        await navigator.clipboard.writeText(code || [...text.children].map(p => p.textContent).join('\n\n'));
    } catch {
        label.textContent = code || t('Copy');
        getSelection().selectAllChildren(text);
        result = t('Selected');
    }
    document.getElementById('press-status').textContent = result;
    if (code && result === t('Selected')) return; // the code itself is selected, so it has to stay
    label.textContent = result;
    setTimeout(() => { label.textContent = code || t('Copy'); }, 2000);
}

async function render() {
    const root = document.getElementById('press');
    const slug = document.documentElement.dataset.press;
    try {
        const response = await fetch('/assets/press/kits.json');
        if (!response.ok) throw new Error(`kits.json: ${response.status}`);
        const kit = localize(await response.json())[slug || 'studio'];
        const page = slug ? gamePage(kit, slug) : studioPage(kit);
        root.innerHTML = `
            <header class="page-head press-head">
                <p class="press-label">${slug ? `<a href="press.html">${t('Greeny Studios press kit')}</a>` : t('Press kit')}</p>
                <h1>${page.title}</h1>
                <p class="lead">${page.intro}</p>
                <a href="${kit.zip}" class="btn btn-green" download>${t('Download all (.zip)')}</a>
            </header>
            <div class="press-layout">
                <nav class="press-nav" aria-label="${t('On this page')}"><ul>${page.sections.map(([id, title]) => `<li><a href="#${id}">${title}</a></li>`).join('')}</ul></nav>
                <div>${page.sections.map(args => section(...args)).join('')}</div>
            </div>
            <p id="press-status" class="press-status" role="status"></p>`;
        root.addEventListener('click', event => {
            const button = event.target.closest('[data-copy]');
            if (button) copy(button);
        });
        if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    } catch (error) {
        console.error(error);
        root.innerHTML = `<header class="page-head"><h1>${t('Press kit')}</h1><p class="lead">${t("The press kit could not be loaded. Email us at {email} and we'll send you what you need.", { email: `<a href="mailto:${EMAIL}">${EMAIL}</a>` })}</p></header>`;
    }
}

render();
