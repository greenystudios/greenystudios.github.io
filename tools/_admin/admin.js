import { editPage } from './page-editor.js';
import { newPageHTML } from './html-edit.mjs';
import { COLORS, GRAIN, ORIGINAL, PLANTS, readable, weightsOf } from './style-data.mjs';

const TYPES = { Personal: 'In-House', GameJam: 'Game jam', University: 'University', Client: 'Client' };
const STATUSES = { Ongoing: 'In development', Completed: 'Completed' };
const MAX_WIDTH = 1600;

let saved;          // what is on disk: { data, content, hashes, images }
let data;           // the same data, with your changes
let content;        // page texts by slug
let uploads = {};   // new images that are not saved yet: { path: { blob, url } }
let view = { name: 'project', slug: '', tab: 'details', language: 'en' };
let busy = false;

const $ = id => document.getElementById(id);
const copy = value => JSON.parse(JSON.stringify(value));

/** Makes an element. Properties that start with "on" are listeners. */
export function h(tag, properties = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(properties)) {
        if (value === undefined || value === null || value === false) continue;
        if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
        else if (name === 'value' || name === 'checked') element[name] = value;
        else element.setAttribute(name, value === true ? '' : value);
    }
    element.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false));
    return element;
}
export const button = (label, onclick, properties = {}) => h('button', { type: 'button', class: 'btn btn-plain', onclick, ...properties }, label);
export const imageUrl = path => uploads[path]?.url ?? `/${path}`;

/* ---------- state ---------- */

const changedPages = () => Object.keys(content).filter(slug => content[slug] !== saved.content[slug]);
const isChanged = () => Boolean(saved) && (JSON.stringify(data) !== JSON.stringify(saved.data) || changedPages().length > 0 || Object.keys(uploads).some(path => path.startsWith('assets/images/og/')));

function touch() {
    const changed = isChanged();
    $('save').disabled = busy || !changed;
    $('status').textContent = busy ? 'Saving…' : changed ? 'You have unsaved changes' : 'Everything is saved';
}

function useState(state) {
    saved = state;
    data = copy(state.data);
    content = { ...state.content };
    Object.values(uploads).forEach(({ url }) => URL.revokeObjectURL(url));
    uploads = {};
}

async function api(path, body) {
    const response = await fetch(`/__admin/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'X-Greeny-Admin': '1', ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error), result);
    return result;
}

const toBase64 = blob => new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
});

function show(title, ...body) {
    const dialog = $('dialog');
    dialog.replaceChildren(h('h2', {}, title), ...body.flat().filter(Boolean));
    if (!body.flat().some(part => part?.classList?.contains('button-row'))) dialog.append(h('div', { class: 'button-row' }, button('Close', () => dialog.close(), { class: 'btn btn-green' })));
    if (!dialog.open) dialog.showModal();
}
const listOf = items => h('ul', {}, items.map(item => h('li', {}, item)));

async function save() {
    if (busy || !isChanged()) return;
    busy = true;
    touch();
    document.body.inert = true; // changes made during a save would get lost
    let report;
    try {
        const files = Object.fromEntries(await Promise.all(Object.entries(uploads).map(async ([path, { blob }]) => [path, await toBase64(blob)])));
        const pages = Object.fromEntries(changedPages().map(slug => [slug, content[slug]]));
        const result = await api('save', { hashes: saved.hashes, data, content: pages, uploads: files });
        useState(result.state);
        // The editor itself uses the site's colours too
        if (result.changed.includes('css/base/variables.css')) document.querySelector('link[href*="variables.css"]').href = `/css/base/variables.css?${Date.now()}`;
        const failed = result.builds.filter(build => !build.ok);
        report = () => show(failed.length ? 'Saved, but a build step failed' : 'Saved',
            failed.map(build => [h('p', {}, `${build.name} could not be updated. Your changes are saved, but fix this before you publish:`), h('pre', {}, build.output)]).flat(),
            h('p', {}, 'These files changed. Commit and push them with git to put them online.'),
            listOf([...result.changed, ...result.removed.map(file => `${file} (removed)`)]),
            result.backup && h('p', { class: 'hint' }, `The previous versions are in ${result.backup}.`));
    } catch (error) {
        report = () => show(error.message || 'Saving failed',
            error.problems && listOf(error.problems),
            error.files && [listOf(error.files), h('p', {}, 'Loading them again shows the newest version, but drops what you changed here. Copy the texts you want to keep first.'),
                h('div', { class: 'button-row' }, button('Keep editing', () => $('dialog').close()), button('Load again and drop my changes', async () => { $('dialog').close(); useState(await api('state')); render(); }))],
            error instanceof TypeError && h('p', {}, 'The editor can\'t be reached. Is its window still open? Start it again and leave this page as it is, then save again.'));
    }
    document.body.inert = false;
    busy = false;
    render();
    report();
}

/* ---------- images ---------- */

const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const simple = name => name.normalize('NFKD').replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'image';

function freePath(folder, name, extension) {
    // Windows sees Logo.png and logo.png as the same file
    const taken = new Set([...saved.images, ...Object.keys(uploads)].map(path => path.toLowerCase()));
    for (let i = 1; ; i++) {
        const path = `${folder}/${name}${i > 1 ? `-${i}` : ''}.${extension}`;
        if (!taken.has(path.toLowerCase())) return path;
    }
}

function stage(path, blob) {
    if (uploads[path]) URL.revokeObjectURL(uploads[path].url);
    uploads[path] = { blob, url: URL.createObjectURL(blob) };
    return path;
}

function check(file) {
    if (!EXTENSIONS[file?.type]) throw new Error('Choose a PNG, JPG, WebP or GIF image.');
    if (file.size > 50e6) throw new Error('This image is larger than 50 MB.');
}

const toBlob = (canvas, type, quality) => new Promise((done, fail) => canvas.toBlob(blob => blob?.type === type ? done(blob) : fail(new Error('Your browser can\'t make this image. Use Chrome or Edge.')), type, quality));

async function draw(file, size) {
    const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This image can\'t be read.'); });
    const { width, height, x = 0, y = 0, drawWidth = width, drawHeight = height } = size(bitmap);
    const canvas = h('canvas', { width, height });
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, x, y, drawWidth, drawHeight);
    return canvas;
}

/** Makes a light version for the site. GIFs stay as they are, because they may move. */
export async function addImage(file, folder, name = simple(file.name)) {
    check(file);
    if (file.type === 'image/gif') return stage(freePath(folder, name, 'gif'), file);
    const canvas = await draw(file, ({ width, height }) => {
        const scale = Math.min(1, MAX_WIDTH / width);
        return { width: Math.round(width * scale), height: Math.round(height * scale) };
    });
    return stage(freePath(folder, name, 'webp'), await toBlob(canvas, 'image/webp', .88));
}

function addOriginal(file, folder, name = simple(file.name)) {
    check(file);
    return stage(freePath(folder, name, EXTENSIONS[file.type]), file);
}

/** The image social networks show: always 1200x630, cut to fit. */
async function addPreview(file, slug) {
    check(file);
    const canvas = await draw(file, ({ width, height }) => {
        const scale = Math.max(1200 / width, 630 / height);
        return { width: 1200, height: 630, drawWidth: width * scale, drawHeight: height * scale, x: (1200 - width * scale) / 2, y: (630 - height * scale) / 2 };
    });
    return stage(`assets/images/og/${slug}.jpg`, await toBlob(canvas, 'image/jpeg', .88));
}

export function pickImage(use) {
    const input = h('input', { type: 'file', accept: Object.keys(EXTENSIONS).join() });
    input.addEventListener('change', () => input.files[0] && use(input.files[0]));
    input.click();
}

export async function attempt(work) {
    try { await work(); } catch (error) { show(error.message); }
}

function imageField(label, { get, add, clear, hint }) {
    const box = h('div', { class: 'image' });
    const use = file => attempt(async () => { await add(file); draw(); touch(); });
    const draw = () => {
        const path = get();
        box.replaceChildren(
            path ? h('img', { src: imageUrl(path), alt: '' }) : '',
            h('div', {},
                h('div', { class: 'path' }, path || 'No image yet'),
                h('div', { class: 'buttons' },
                    button(path ? 'Replace' : 'Choose image', () => pickImage(use), { 'aria-label': `${path ? 'Replace' : 'Choose'} image: ${label}` }),
                    path && clear && button('Remove', () => { clear(); draw(); touch(); }, { 'aria-label': `Remove image: ${label}` }))));
    };
    box.addEventListener('dragover', event => { event.preventDefault(); box.classList.add('over'); });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', event => {
        event.preventDefault();
        box.classList.remove('over');
        if (event.dataTransfer.files[0]) use(event.dataTransfer.files[0]);
    });
    draw();
    return h('div', { class: 'field wide' }, h('span', { class: 'label' }, label), box, hint && h('p', { class: 'hint' }, hint));
}

/* ---------- form parts ---------- */

let fieldCount = 0;
/** optional: an empty field is left out of the file. parse: turns what you type into what is saved. */
function field(object, key, label, { long, wide = long, hint, optional, type = 'text', placeholder, choices, parse = value => value, changed } = {}) {
    const id = `field-${++fieldCount}`;
    const update = event => {
        const value = parse(event.target.value);
        if (optional && !value) delete object[key];
        else object[key] = value;
        changed?.(value);
        touch();
    };
    const value = object[key] ?? '';
    let input;
    if (choices) {
        const all = { ...choices, ...(value && !(value in choices) && { [value]: value }) };
        input = h('select', { id, onchange: update }, Object.entries(all).map(([name, text]) => h('option', { value: name }, text)));
        input.value = value;
    } else {
        input = h(long ? 'textarea' : 'input', { id, type: long ? null : type, value, lang: placeholder && 'nl', placeholder: placeholder?.(), oninput: update });
        if (placeholder) input.addEventListener('focus', () => { input.placeholder = placeholder(); });
        // Show the id that was found in a pasted link
        input.addEventListener('change', () => { input.value = object[key] ?? ''; });
    }
    return h('div', { class: `field${wide ? ' wide' : ''}` }, h('label', { for: id }, label), input, hint && h('p', { class: 'hint' }, hint));
}

/** Dutch texts are in object.nl. Empty ones are left out, then the site shows the English text. */
function setDutch(object, key, value) {
    const { [key]: old, ...rest } = object.nl ?? {};
    const nl = value?.length ? { ...object.nl, [key]: value } : rest;
    if (Object.keys(nl).length) object.nl = nl; else delete object.nl;
}

const dutch = (object, key, label, { long, wide } = {}) => field({ [key]: object.nl?.[key] }, key, `${label} (Dutch)`, {
    long, wide, placeholder: () => object[key] ?? '', changed: text => setDutch(object, key, text),
});
/** A field with the Dutch one next to it. */
const both = (object, key, label, options) => [field(object, key, label, options), dutch(object, key, label, options)];

function slider(object, { key, name, hint, min, max, step, unit }, changed) {
    const id = `field-${++fieldCount}`;
    const shown = h('output', { for: id }, object[key]);
    const update = event => {
        object[key] = shown.textContent = `${event.target.value}${unit}`;
        changed();
        touch();
    };
    // The value comes last: the browser rounds it to the limits it knows at that moment
    const input = h('input', { id, type: 'range', min, max, step, oninput: update, value: parseFloat(object[key]) });
    return h('div', { class: 'field' }, h('div', { class: 'slider-label' }, h('label', { for: id }, name), shown), input, hint && h('p', { class: 'hint' }, hint));
}

const checkbox = (label, checked, onchange) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, onchange: event => { onchange(event.target.checked); touch(); } }), label);
const group = (title, hint, ...children) => h('section', { class: 'group' }, h('h2', {}, title), hint && h('p', { class: 'hint' }, hint), ...children);
const fields = (...children) => h('div', { class: 'fields' }, ...children);

/** A list you can add to, reorder and remove from. */
function list(items, name, draw, add) {
    const box = h('ul', { class: 'list' });
    const redraw = () => box.replaceChildren(...items.map((item, i) => h('li', { class: 'item' },
        fields(draw(item, i)),
        h('div', { class: 'tools' },
            button('↑', () => { items.splice(i - 1, 0, ...items.splice(i, 1)); redraw(); touch(); }, { class: '', disabled: i === 0, 'aria-label': `Move ${name} ${i + 1} up` }),
            button('↓', () => { items.splice(i + 1, 0, ...items.splice(i, 1)); redraw(); touch(); }, { class: '', disabled: i === items.length - 1, 'aria-label': `Move ${name} ${i + 1} down` }),
            button('×', () => { items.splice(i, 1); redraw(); touch(); }, { class: '', title: 'Remove', 'aria-label': `Remove ${name} ${i + 1}` })))));
    redraw();
    return h('div', {}, box, button(`Add ${name}`, () => attempt(async () => { await add(redraw); redraw(); touch(); })));
}

const pairList = (items, name, first, second, hint) => [hint && h('p', { class: 'hint' }, hint),
    list(items, name, pair => [field(pair, 0, first), field(pair, 1, second)], () => { items.push(['', '']); })];

/** The Dutch version of such a list. It is a list of its own, so it can also have other facts. */
function dutchPairs(object, key, name, first, second) {
    const items = object.nl?.[key];
    const title = h('h3', {}, 'In Dutch');
    if (!items) return [title, h('p', { class: 'hint' }, 'The Dutch page shows the English list now.'), button('Translate this list', () => { setDutch(object, key, copy(object[key])); render(); })];
    const [part] = pairList(items, name, first, second).filter(Boolean);
    return [title, part, button('Use the English list', () => { setDutch(object, key, null); render(); })];
}

function paragraphs(object, key, label) {
    const split = text => text.split(/\n\s*\n/).map(part => part.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    const join = list => (list ?? []).join('\n\n');
    const hint = 'Leave an empty line between paragraphs.';
    return [
        field({ text: join(object[key]) }, 'text', label, { long: true, hint, changed: text => { object[key] = split(text); } }),
        field({ text: join(object.nl?.[key]) }, 'text', `${label} (Dutch)`, { long: true, hint, placeholder: () => join(object[key]), changed: text => setDutch(object, key, split(text)) }),
    ];
}

function chips(label, all, selected, { icon } = {}) {
    const box = h('div', { class: 'chips' });
    for (const name of all) {
        const chip = h('button', { type: 'button', 'aria-pressed': String(selected.includes(name)) }, icon && h('img', { src: `/assets/images/icons/${name}`, alt: '' }), icon ? name.replace(/\.\w+$/, '') : name);
        chip.addEventListener('click', () => {
            const index = selected.indexOf(name);
            if (index < 0) selected.push(name); else selected.splice(index, 1);
            chip.setAttribute('aria-pressed', String(index < 0));
            touch();
        });
        box.append(chip);
    }
    return h('div', { class: 'field wide' }, h('span', { class: 'label' }, label), box);
}

const youtubeId = text => text.trim().match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/)?.[1] ?? text.trim();
const tiktokId = text => text.match(/\/video\/(\d+)/)?.[1] ?? text.trim();
const setFlag = (object, key, on) => { if (on) object[key] = true; else delete object[key]; };

/* ---------- screens ---------- */

/** An empty list is left out of the file. */
const attach = (p, key, items) => { if (items.length) p[key] = items; else delete p[key]; };

/** A list of a project that is only in the file when it has items. */
function watched(p, key, items, name, draw, add) {
    const part = list(items, name, draw, add);
    part.addEventListener('click', () => { attach(p, key, items); touch(); });
    return part;
}

function detailsTab(p) {
    const folder = `assets/images/${p.slug}`;
    const image = (label, key, options = {}) => imageField(label, { get: () => p[key], add: async file => { p[key] = await addImage(file, folder); }, ...options });
    const preview = `assets/images/og/${p.slug}.jpg`;
    const features = p.features ?? [];
    const shots = p.screenshots ?? [];
    const allTags = [...new Set(['2D', '3D', 'VR', 'App', 'Unity', 'GameMaker', 'Programmer', 'Artist', 'GameDesigner', ...data.projects.flatMap(project => project.tags)])];
    const usedIcons = data.projects.flatMap(project => project.techIcons ?? []);
    const icons = [...new Set([...usedIcons, 'unity.svg', 'c-sharp.png', 'blender.png', 'photoshop.png', 'illustrator.png', 'indesign.svg', 'substance-painter.svg', 'davinci-resolve.png', 'figma.png', 'git.svg', 'github.png', 'html.svg', 'gamemaker.png', 'artstation.svg'])];
    p.techIcons ??= [];

    return [
        group('Visibility', 'A hidden project is not on the site, but its texts and images can still be found in your public GitHub project.',
            fields(checkbox('Show on the site', !p.hidden, on => { setFlag(p, 'hidden', !on); renderMenu(); }),
                checkbox('Homepage spotlight', p.featured, on => {
                    if (on) data.projects.forEach(project => delete project.featured);
                    setFlag(p, 'featured', on);
                }))),
        group('Main texts', null, fields(
            field(p, 'title', 'Title', { changed: renderMenu }),
            both(p, 'tagline', 'Tagline', { optional: true, hint: 'Short line under the title.' }),
            both(p, 'blurb', 'Short description', { long: true, hint: 'On the project cards, the page header and in search results.' }))),
        group('Images', 'You can also drop an image on these.', fields(
            image('Banner', 'banner'),
            image('Logo', 'logo', { clear: () => delete p.logo, hint: 'Shown instead of the title in the homepage spotlight.' }),
            imageField('Social media preview', {
                get: () => uploads[preview] || saved.images.includes(preview) ? preview : '',
                add: file => addPreview(file, p.slug),
                hint: 'Shown when someone shares the page. Cut to 1200 x 630. Without one, the banner is used.',
            }))),
        group('Key features', 'Shown on the project page and in the press kit.',
            watched(p, 'features', features, 'feature', f => [both(f, 'title', 'Title'), both(f, 'text', 'Text', { long: true })], () => { features.push({ title: '', text: '' }); })),
        group('Screenshots', 'The full image goes in the press kit, a lighter copy on the site. These show on the project page when there are key features.',
            watched(p, 'screenshots', shots, 'screenshot', s => [
                imageField('Image', { get: () => s.image, add: file => useScreenshot(p, s, file) }),
                both(s, 'alt', 'Description', { wide: true, hint: 'What you see in the image.' }),
            ], redraw => { pickImage(file => attempt(async () => { const shot = {}; await useScreenshot(p, shot, file); shots.push(shot); attach(p, 'screenshots', shots); redraw(); touch(); })); })),
        group('Facts', null, fields(
            field(p, 'type', 'Type', { choices: TYPES }), field(p, 'status', 'Status', { choices: STATUSES }),
            field(p, 'date', 'Date', { type: 'date', hint: 'Only used to sort: newest first.' }), both(p, 'duration', 'Duration'),
            both(p, 'genre', 'Genre'), both(p, 'platform', 'Platform'), field(p, 'engine', 'Engine'),
            both(p, 'engineLabel', 'Label for engine', { optional: true, hint: 'For example Framework. Empty shows Engine.' }),
            field(p, 'language', 'Language'), field(p, 'teamSize', 'Team size'), both(p, 'role', 'Role'),
            chips('Tags', allTags, p.tags), chips('Tech stack', icons, p.techIcons, { icon: true }))),
        group('Links', null, fields(
            field(p, 'youtubeId', 'YouTube video', { parse: youtubeId, hint: 'Paste the link of the video.' }), both(p, 'videoLabel', 'Text on the video button', { optional: true }),
            field(p, 'itchLink', 'itch.io'), both(p, 'playLabel', 'Text on the itch.io button', { optional: true }),
            field(p, 'githubLink', 'GitHub'), field(p, 'discordLink', 'Discord', { optional: true }),
            field(p, 'gddLink', 'Design document (GDD)', { wide: true, hint: 'A link, or the path of a file in assets.' }))),
    ];
}

async function useScreenshot(p, shot, file) {
    const folder = `assets/images/${p.slug}/screenshots`;
    const image = await addImage(file, `${folder}/web`);
    shot.image = image;
    shot.original = addOriginal(file, folder);
    // Keeps the order the other screenshots in the file have
    const { alt = '', nl } = shot;
    delete shot.alt;
    delete shot.nl;
    Object.assign(shot, { alt, ...(nl && { nl }) });
}

const downloads = (assets, folder) => group('Downloads', 'Files people can download, also packed in the "Download all" zip. The original file is used.',
    list(assets, 'download', asset => [
        imageField('File', { get: () => asset.file, add: file => { asset.file = addOriginal(file, folder); } }),
        both(asset, 'label', 'Name'), both(asset, 'group', 'Group', { hint: 'For example Logos.' }),
        checkbox('Show on a dark background', asset.dark, on => setFlag(asset, 'dark', on)),
    ], redraw => { pickImage(file => attempt(async () => { assets.push({ group: assets.at(-1)?.group ?? 'Artwork', label: '', file: addOriginal(file, folder) }); redraw(); touch(); })); }));

const pressTexts = block => group('Texts', null, fields(
    both(block, 'intro', 'Introduction', { long: true, hint: 'Under the title.' }),
    both(block, 'short', 'Short description', { long: true }),
    paragraphs(block, 'long', 'Long description')));

const LINK_HINT = 'The second box can hold a link: <a href="https://...">text</a>';

function pressTab(p) {
    const toggle = group('Press kit', p.features?.length ? 'Makes a press page for this game and a zip with its downloads.' : 'Add at least one key feature under Details first, the press page shows those.',
        checkbox('This project has a press kit', p.pressKit, on => {
            setFlag(p, 'pressKit', on);
            if (on) {
                data.games[p.slug] ??= { intro: `Everything you need to write or make a video about ${p.title}.`, short: p.blurb, long: [p.blurb], releaseDate: 'To be announced', price: 'To be announced', credits: [['Greeny', p.role]] };
                data.kits[p.slug] ??= { zip: `assets/press/${p.slug}-press-kit.zip`, screenshots: `assets/images/${p.slug}/screenshots`, assets: [] };
            }
            render();
        }));
    if (!p.pressKit) return [toggle];
    const game = data.games[p.slug];
    game.credits ??= [];
    const colors = p.colors ?? [];
    return [toggle, pressTexts(game),
        group('Facts', 'Genre, platform, status and features come from Details.', fields(
            both(game, 'releaseDate', 'Release date'), both(game, 'price', 'Price'),
            p.youtubeId && imageField('Video image', { get: () => game.videoImage, add: async file => { game.videoImage = await addImage(file, `assets/images/${p.slug}`); }, hint: 'The picture of the video before it plays.' }))),
        group('Credits', null, ...pairList(game.credits, 'credit', 'Name', 'Did what'), ...dutchPairs(game, 'credits', 'Dutch credit', 'Name', 'Did what')),
        group('Colours', 'The colours of the game, for the press page. Its project page and the homepage spotlight can use them too; without them those are green.',
            watched(p, 'colors', colors, 'colour', color => [
                both(color, 'name', 'Name'), field(color, 'hex', 'Colour', { type: 'color' }),
                field(color, 'use', 'Use on project page and homepage', { optional: true, choices: { '': 'Nowhere', button: 'Accent and buttons', text: 'Small text' } }),
            ], () => { colors.push({ name: '', hex: '#808080' }); })),
        downloads(data.kits[p.slug].assets, `assets/images/${p.slug}`)];
}

function projectScreen(p) {
    const tabs = { details: 'Details', text: 'Page text', press: 'Press kit' };
    const body = h('div');
    const isOnline = saved.data.projects.some(project => project.slug === p.slug && !project.hidden);
    const hasPress = saved.data.projects.some(project => project.slug === p.slug && project.pressKit);
    const isDutch = view.tab === 'text' && view.language === 'nl';
    const target = (isDutch ? 'nl/' : '') + (view.tab === 'press' && hasPress ? `press-${p.slug}.html` : `${p.slug}.html`);
    if (view.tab === 'text') {
        const key = isDutch ? `nl/${p.slug}` : p.slug;
        const english = content[p.slug] ?? newPageHTML(p.title);
        body.append(h('div', { class: 'chips languages', role: 'group', 'aria-label': 'Language' }, Object.entries({ en: 'English', nl: 'Nederlands' }).map(([language, label]) =>
            h('button', { type: 'button', 'aria-pressed': String(view.language === language), onclick: () => go({ ...view, language }) }, label))));
        if (isDutch && content[key] === undefined) {
            body.append(h('p', {}, 'There is no Dutch text yet, so the Dutch page shows the English one.'),
                button('Start with a copy of the English text', () => { content[key] = english; render(); }, { class: 'btn btn-green' }));
        } else editPage(body, {
            html: content[key] ?? english,
            folder: `assets/images/${p.slug}`,
            change: html => { content[key] = html; touch(); },
        });
    } else body.append(...(view.tab === 'press' ? pressTab(p) : detailsTab(p)));
    return [
        h('div', { class: 'head' }, h('h1', {}, p.title || 'New project'),
            isOnline ? h('a', { class: 'btn btn-plain', href: `/${target}`, target: '_blank' }, 'View saved page') : h('span', { class: 'hint' }, 'Hidden projects have no page to view')),
        h('div', { class: 'tabs', role: 'tablist' }, Object.entries(tabs).map(([tab, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(view.tab === tab), onclick: () => go({ ...view, tab }) }, label))),
        body,
    ];
}

const studioScreen = () => [
    h('div', { class: 'head' }, h('h1', {}, 'Studio press kit'), h('a', { class: 'btn btn-plain', href: '/press.html', target: '_blank' }, 'View saved page')),
    pressTexts(data.studio),
    group('Facts', null, ...pairList(data.studio.facts, 'fact', 'Name', 'Value', LINK_HINT), ...dutchPairs(data.studio, 'facts', 'Dutch fact', 'Name', 'Value')),
    group('Channels', null, ...pairList(data.studio.channels, 'channel', 'Name', 'Link')),
    downloads(data.kits.studio.assets, 'assets/images/press'),
    group('Contact', 'Used on the press pages. The contact page has its own.', fields(field(data, 'email', 'Email'))),
];

function homeScreen() {
    const image = (item, hint) => imageField('Image', { get: () => item.image, add: async file => { item.image = await addImage(file, 'assets/images/content'); }, hint });
    const shown = item => checkbox('Show on the site', !item.hidden, on => setFlag(item, 'hidden', !on));
    const today = new Date().toLocaleDateString('sv');
    return [
        h('div', { class: 'head' }, h('h1', {}, 'Homepage'), h('a', { class: 'btn btn-plain', href: '/index.html#latest', target: '_blank' }, 'View saved page')),
        group('Latest from us', 'The site sorts these by date and shows the newest four.', list(data.posts, 'video', post => [
            both(post, 'title', 'Title'), field(post, 'date', 'Date', { type: 'date' }),
            post.type === 'video' ? field(post, 'youtubeId', 'YouTube video', { parse: youtubeId, hint: 'Paste the link of the video.' }) : both(post, 'blurb', 'Text', { optional: true }),
            image(post, post.type === 'video' && 'The thumbnail of the video.'), shown(post),
        ], () => { data.posts.unshift({ type: 'video', youtubeId: '', title: '', date: today, image: '' }); })),
        group('Made at Epic Youth', 'The views of new ads start counting after the next weekly update.', list(data.ads, 'ad', ad => [
            both(ad, 'title', 'Title'), field(ad, 'tiktokId', 'TikTok video', { parse: tiktokId, hint: 'Paste the full link of the video.' }), image(ad, 'Upright, like 540 x 960.'), shown(ad),
        ], () => { data.ads.push({ tiktokId: '', title: '', image: '' }); })),
        group('Worked with', null, list(data.logos, 'logo', logo => [
            field(logo, 'name', 'Name'), field(logo, 'url', 'Website', { optional: true }), image(logo), shown(logo),
        ], () => { data.logos.push({ name: '', image: '', url: '' }); })),
    ];
}

/** Small examples of the site in both modes, with the colours, fonts and grain that are chosen now. */
function styleSamples() {
    const samples = ['light', 'dark'].map(mode => [mode, h('div', { class: `style-sample${mode === 'dark' ? ' dark-mode' : ''}` },
        h('p', { class: 'sample-bubble' }, 'Hey there!'),
        h('h3', {}, 'We create ', h('span', { class: 'sample-green' }, 'games'), ' and ', h('span', { class: 'sample-purple' }, 'content')),
        h('p', {}, 'Normal text on the page. ', h('span', { class: 'sample-muted' }, 'And softer text next to it.')),
        h('div', { class: 'sample-band' }, h('div', { class: 'sample-card' }, h('span', { class: 'sample-tag' }, 'Video'), h('strong', {}, 'A card on a band'), h('span', { class: 'sample-muted' }, 'With some softer text'))),
        h('div', { class: 'button-row' }, h('span', { class: 'btn btn-green' }, 'Green'), h('span', { class: 'btn btn-purple' }, 'Purple'), h('span', { class: 'btn btn-plain' }, 'Plain')),
        h('div', { class: 'sample-ink' }, 'Footer and closing banner'))]);
    const update = () => {
        const { light, dark, fonts } = data.style;
        for (const [mode, sample] of samples) {
            for (const [key, value] of Object.entries({ ...light, ...(mode === 'dark' && dark) })) sample.style.setProperty(key, value);
            for (const key of ['heading', 'body', 'hand']) sample.style.setProperty(`--font-${key}`, `'${fonts[key]}'`);
            sample.style.setProperty('--header-font-weight', fonts.weight);
        }
    };
    update();
    return { element: h('div', { class: 'samples' }, samples.map(([, sample]) => sample)), update };
}

function styleScreen() {
    const { style, fontList } = data;
    const samples = styleSamples();
    const notes = [];
    const refresh = () => { samples.update(); notes.forEach(note => note()); };
    const colorField = color => {
        const note = h('p', { class: 'hint', role: 'status' });
        const part = field(style[color.mode], color.key, color.name, { type: 'color', parse: value => value.toUpperCase(), hint: color.hint, changed: refresh });
        const check = () => {
            const { ratio, on } = readable(style, color);
            const text = ratio === Infinity ? '' : ratio < 4.5 ? `Too hard to read with ${on}: ${ratio.toFixed(1)}, it needs 4.5` : `Easy to read (${ratio.toFixed(1)})`;
            if (note.textContent !== text) note.textContent = text;
            note.classList.toggle('bad', ratio < 4.5);
        };
        notes.push(check);
        check();
        part.append(note);
        return part;
    };
    const colors = (mode, shared) => fields(COLORS.filter(color => color.mode === mode && Boolean(color.shared) === shared).map(colorField));
    const fontField = (key, use, label, hint) => field(style.fonts, key, label, {
        hint, choices: Object.fromEntries(fontList.filter(font => font.uses.includes(use)).map(({ name }) => [name, name])),
        changed: () => {
            if (key !== 'heading') return refresh();
            const weights = weightsOf(fontList.find(font => font.name === style.fonts.heading));
            if (!weights.includes(style.fonts.weight)) style.fonts.weight = weights.at(-1);
            render(); // the weights to choose from are different now
        },
    });
    const names = { 400: 'Normal', 500: 'Medium', 600: 'Semi-bold', 700: 'Bold' };
    const weights = weightsOf(fontList.find(font => font.name === style.fonts.heading));
    return [
        h('div', { class: 'head' }, h('h1', {}, 'Colours, fonts and grain'), h('div', { class: 'button-row' },
            button('Back to the original style', () => { data.style = copy(ORIGINAL); render(); }),
            h('a', { class: 'btn btn-plain', href: '/index.html', target: '_blank' }, 'View saved page'))),
        samples.element,
        group('Fonts', 'To add a font to these lists, see css/base/fonts.css.', fields(
            fontField('heading', 'headings', 'Headings'),
            field(style.fonts, 'weight', 'Heading weight', { choices: Object.fromEntries(weights.map(weight => [weight, names[weight] ?? weight])), changed: refresh }),
            fontField('body', 'body', 'Body', 'Texts, buttons and the menu.'),
            fontField('hand', 'hand', 'Handwriting', 'Speech bubbles and small labels.'))),
        group('Paper grain', 'The fine speckles over the whole page. The examples above show them too.', fields(GRAIN.map(grain => slider(style[grain.mode], grain, refresh)))),
        group('Plant shadows', 'The plants at the edges of most pages. The examples above don\'t show them, so save and look at the site.', fields(PLANTS.map(plant => slider(style[plant.mode], plant, refresh)))),
        group('Light mode', 'Lines, tags and shadows are calculated from these.', colors('light', false)),
        group('Dark mode', null, colors('dark', false)),
        group('In both modes', 'The colours of a game are under its own Press kit tab.', colors('light', true)),
    ];
}

function newProject() {
    const draft = { title: '', slug: '' };
    const error = h('p', { role: 'alert' });
    const slug = field(draft, 'slug', 'Address', { hint: 'The page becomes ADDRESS.html. This can\'t be changed after saving.' });
    const title = field(draft, 'title', 'Title', { changed: text => { draft.slug = text ? simple(text) : ''; slug.querySelector('input').value = draft.slug; } });
    const create = () => {
        const problem = !draft.title.trim() ? 'Give it a title.' : !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(draft.slug) ? 'Use only small letters, numbers and dashes in the address.' : data.projects.some(p => p.slug === draft.slug) ? 'Another project has this address.' : '';
        error.textContent = problem;
        if (problem) return;
        data.projects.push({
            title: draft.title.trim(), slug: draft.slug, hidden: true, banner: '', blurb: '', genre: '', type: 'Personal', tags: [], dataTags: '',
            date: new Date().toLocaleDateString('sv'), status: 'Ongoing', duration: '', engine: '', language: '', teamSize: '1', role: '', platform: 'PC (Windows)',
            youtubeId: '', githubLink: '', itchLink: '', gddLink: '', techIcons: [],
        });
        content[draft.slug] = newPageHTML(draft.title.trim());
        $('dialog').close();
        go({ name: 'project', slug: draft.slug, tab: 'details', language: 'en' });
    };
    show('New project', fields(title, slug), h('p', { class: 'hint' }, 'It starts hidden, so you can finish it first. It needs a short description and a banner before you can save.'), error,
        h('div', { class: 'button-row' }, button('Cancel', () => $('dialog').close()), button('Create', create, { class: 'btn btn-green' })));
}

/* ---------- navigation ---------- */

function go(next) {
    document.activeElement?.blur(); // a text that is being typed counts too
    view = next;
    render();
    $('main').scrollTop = 0;
}

function renderMenu() {
    const item = (label, target, badge) => h('button', { type: 'button', 'aria-current': target.name === view.name && target.slug === view.slug ? 'page' : null, onclick: () => go(target) }, label, badge && h('span', { class: 'badge' }, badge));
    $('menu').replaceChildren(
        item('Homepage', { name: 'home' }), item('Studio press kit', { name: 'studio' }), item('Colours, fonts and grain', { name: 'style' }),
        h('h2', {}, 'Projects'),
        ...[...data.projects].sort((a, b) => Boolean(a.hidden) - Boolean(b.hidden) || b.date.localeCompare(a.date))
            .map(p => item(p.title || p.slug, { name: 'project', slug: p.slug, tab: view.name === 'project' ? view.tab : 'details', language: view.language }, p.hidden ? 'Hidden' : '')),
        button('New project', newProject));
}

function render() {
    const project = data.projects.find(p => p.slug === view.slug) ?? data.projects.find(p => !p.hidden) ?? data.projects[0];
    if (view.name === 'project') view.slug = project.slug;
    renderMenu();
    $('main').replaceChildren(...(view.name === 'home' ? homeScreen() : view.name === 'studio' ? studioScreen() : view.name === 'style' ? styleScreen() : projectScreen(project)));
    touch();
}

$('save').addEventListener('click', () => { document.activeElement?.blur(); save(); });
document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 's' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); document.activeElement?.blur(); save(); }
});
window.addEventListener('beforeunload', event => { if (isChanged()) event.preventDefault(); });
// An image dropped next to a box should not replace the whole editor
for (const name of ['dragover', 'drop']) window.addEventListener(name, event => event.preventDefault());

export const saveNow = () => save();

try {
    useState(await api('state'));
    render();
} catch (error) {
    $('main').replaceChildren(h('h1', {}, 'The editor could not load'), h('p', {}, error.message));
}
