// Makes a page for every visible project, a press page for every game with a press kit, the Dutch version of every
// page (in nl) and sitemap.xml.
// Run it with: node tools/build-pages.mjs   (Node 18 or newer, no packages needed)
// Run it again after changing projects-data.js, nl.json or any .html file in the main folder.
//
// The Dutch pages are the English ones with their texts replaced by those in assets/i18n/nl.json. It warns about texts
// that are not in there: those stay English until you add them. "all" is for texts on several pages, "same" for
// names and words that need no translation.
//
// Social networks and some search engines read a page without running its scripts, so the title,
// description and preview image have to be in the HTML itself. Don't edit the generated pages.
import { access, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { parse } from './_admin/html-edit.mjs';

const ROOT = new URL('../', import.meta.url);
const SITE = 'https://greenystudios.github.io/';
const MARK = '<!-- Made by tools/build-pages.mjs, changes here get lost -->';
const PAGES = ['', 'about.html', 'projects.html', 'contact.html', 'press.html'];
const TRANSLATED = ['index.html', 'about.html', 'projects.html', 'contact.html', 'post.html', 'project.html', 'press.html', 'nav.html', 'footer.html'];

const read = async file => (await readFile(new URL(file, ROOT), 'utf8')).replaceAll('\r\n', '\n');
const exists = file => access(new URL(file, ROOT)).then(() => true, () => false);
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

const written = new Set();
async function write(file, text) {
    written.add(file);
    const same = await exists(file) && await read(file) === text;
    if (!same) await writeFile(new URL(file, ROOT), text);
    console.log(`${same ? 'unchanged' : 'written  '} ${file}`);
}

/** Replaces exactly one piece of the template, so a changed template can't go wrong unnoticed. */
function swap(html, pattern, text) {
    if (html.match(new RegExp(pattern, 'g'))?.length !== 1) throw new Error(`Expected one match for ${pattern}`);
    return html.replace(pattern, () => text);
}

function page(template, { lang, file, attribute, title, description, image }) {
    const [t, d] = [escape(title), escape(description)];
    let html = template;
    html = swap(html, /<html lang="\w+">/, `<html lang="${lang}" ${attribute}>`);
    html = swap(html, /<title>.*<\/title>/, `<title>${t}</title>`);
    html = swap(html, /<meta name="description" content=".*">/, `<meta name="description" content="${d}">`);
    html = swap(html, /<meta property="og:title" content=".*">/, `<meta property="og:title" content="${t}">`);
    html = swap(html, /<meta property="og:description" content=".*">/, `<meta property="og:description" content="${d}">`);
    html = swap(html, /<meta property="og:image" content=".*">/, `<meta property="og:image" content="${SITE}${image}">`);
    html = html.replace(/ *<link rel="canonical".*\n/, '');
    html = swap(html, /<\/head>/, `    <meta property="og:url" content="${SITE}${file}">\n    <link rel="canonical" href="${SITE}${file}">\n</head>`);
    return mark(html);
}

const mark = html => html.includes(MARK) ? html : html.startsWith('<!DOCTYPE html>') ? html.replace('<!DOCTYPE html>', `<!DOCTYPE html>\n${MARK}`) : `${MARK}\n${html}`;

/* ---------- Dutch ---------- */

const dutch = JSON.parse(await read('assets/i18n/nl.json'));
const used = new Set();
const missing = [];
const INLINE = new Set(['a', 'b', 'br', 'code', 'em', 'i', 'mark', 's', 'small', 'span', 'strong', 'sub', 'sup', 'u']);
const SKIP = new Set(['script', 'style', 'svg']);
const hasLetters = text => /\p{L}/u.test(text.replace(/<!--[\s\S]*?-->|<[^>]*>|&\w+;/g, ''));

function translate(file, text) {
    const key = text.replace(/\s+/g, ' ').trim();
    if (!hasLetters(key)) return text;
    if (dutch.same.includes(key)) { used.add(`same > ${key}`); return text; }
    for (const group of [file, 'all']) {
        if (!dutch[group]?.[key]) continue;
        used.add(`${group} > ${key}`);
        return text.replace(/\S[\s\S]*\S|\S/, () => dutch[group][key]);
    }
    missing.push(`${file}: ${key}`);
    return text;
}

/** Texts are translated per sentence, so with the links and coloured words in it. Icons at the ends are left out. */
function toDutch(file, html) {
    const changes = [];
    const change = (start, end) => changes.push([start, end, translate(file, html.slice(start, end))]);
    const isInline = element => INLINE.has(element.tag) && element.children.every(isInline);

    function visit(element) {
        if (SKIP.has(element.tag)) return;
        for (const [, before, value] of html.slice(element.start, element.openEnd).matchAll(/(\s(?:alt|title|aria-label)=")([^"]*)"/g)) {
            const start = html.indexOf(before + value, element.start) + before.length;
            change(start, start + value.length);
        }
        if (element.tag === 'meta' && /^(description|og:title|og:description)$/.test(element.attributes.name ?? element.attributes.property)) {
            const start = html.indexOf('content="', element.start) + 9;
            change(start, start + element.attributes.content.length);
        }

        // The pieces between and in the children, without the ends that have no words
        const pieces = [];
        let at = element.openEnd;
        for (const child of element.children) {
            pieces.push({ start: at, end: child.start }, { start: child.start, end: child.end, child });
            at = child.end;
        }
        pieces.push({ start: at, end: element.closeStart });
        const words = piece => hasLetters(html.slice(piece.start, piece.end)) && !SKIP.has(piece.child?.tag);
        const from = pieces.findIndex(words);
        const to = pieces.map(words).lastIndexOf(true);
        const sentence = from >= 0 && pieces.some(piece => !piece.child && words(piece)) ? pieces.slice(from, to + 1) : [];
        if (sentence.length && sentence.every(({ child }) => !child || isInline(child))) change(sentence[0].start, sentence.at(-1).end);
        else sentence.length = 0;
        for (const { child } of pieces) if (child && !sentence.some(piece => piece.child === child)) visit(child);
    }

    parse(html).filter(element => !element.parent).forEach(visit);
    for (const [start, end, text] of changes.sort((a, b) => b[0] - a[0])) html = html.slice(0, start) + text + html.slice(end);
    if (!html.startsWith('<!DOCTYPE html>')) return html;
    html = swap(html, /<html lang="en">/, '<html lang="nl">');
    html = swap(html, /<\/title>/, '</title>\n    <meta property="og:locale" content="nl_NL">');
    return html.replace(/(href|src)="(css|assets)\//g, '$1="/$2/').replace(`<link rel="canonical" href="${SITE}`, `<link rel="canonical" href="${SITE}nl/`);
}

/* ---------- The pages ---------- */

// projects-data.js is a browser module; loading it from its text works without a package.json
const source = await read('js/scripts/projects-data.js');
const { projects } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
const templates = { en: {}, nl: {} };
await mkdir(new URL('nl/', ROOT), { recursive: true });
for (const file of TRANSLATED) {
    templates.en[file] = await read(file);
    templates.nl[file] = toDutch(file, templates.en[file]);
    await write(`nl/${file}`, mark(templates.nl[file]));
}
const urls = [...PAGES];

for (const p of projects) {
    const preview = `assets/images/og/${p.slug}.jpg`;
    const image = await exists(preview) ? preview : p.banner;
    const file = `${p.slug}.html`;
    const press = `press-${p.slug}.html`;
    urls.push(file);
    if (p.pressKit) urls.push(press);

    for (const lang of ['en', 'nl']) {
        const folder = lang === 'nl' ? 'nl/' : '';
        const { title, blurb } = lang === 'nl' ? { ...p, ...p.nl } : p;
        // Apps are not games: their page stays plain, without the plant shadows
        const template = p.tags.includes('App') ? swap(templates[lang]['project.html'], / data-plants="[^"]*"/, '') : templates[lang]['project.html'];
        await write(folder + file, page(template, {
            lang, file: folder + file, image, attribute: `data-project="${p.slug}"`,
            title: `${title} | Greeny Studios`, description: blurb,
        }));
        if (p.pressKit) await write(folder + press, page(templates[lang]['press.html'], {
            lang, file: folder + press, image, attribute: `data-press="${p.slug}"`,
            title: lang === 'nl' ? `Perskit van ${title} | Greeny Studios` : `${title} press kit | Greeny Studios`,
            description: lang === 'nl' ? `Feiten, beschrijvingen, beeldmateriaal en downloads van ${title}.` : `Fact sheet, descriptions, artwork and downloads for ${title}.`,
        }));
    }
}

// Pages made earlier for a project that is hidden now, or that lost its press kit
for (const file of [...await readdir(ROOT), ...(await readdir(new URL('nl/', ROOT))).map(name => `nl/${name}`)]) {
    if (!file.endsWith('.html') || written.has(file) || !/^(<!DOCTYPE html>\n)?$/.test((await read(file)).split(MARK)[0])) continue;
    await unlink(new URL(file, ROOT));
    console.log(`deleted   ${file}`);
}

const alternates = url => [['en', url], ['nl', `nl/${url}`], ['x-default', url]]
    .map(([lang, address]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}${address}"/>`).join('');
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.flatMap(url => [url, `nl/${url}`].map(address => `  <url><loc>${SITE}${address}</loc>${alternates(url)}</url>`)).join('\n')}
</urlset>
`);

for (const text of new Set(missing)) console.warn(`no Dutch  ${text}`);
for (const [group, texts] of Object.entries(dutch)) {
    for (const text of Array.isArray(texts) ? texts : Object.keys(texts)) if (!used.has(`${group} > ${text}`)) console.warn(`not used  ${group}: ${text}`);
}
