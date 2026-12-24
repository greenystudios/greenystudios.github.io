// Makes a page for every visible project, a press page for every game with a press kit, and sitemap.xml.
// Run it with: node tools/build-pages.mjs   (Node 18 or newer, no packages needed)
// Run it again after changing projects-data.js, project.html or press.html.
//
// Social networks and some search engines read a page without running its scripts, so the title,
// description and preview image have to be in the HTML itself. Don't edit the generated pages.
import { access, readFile, readdir, unlink, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const SITE = 'https://greenystudios.github.io/';
const MARK = '<!-- Made by tools/build-pages.mjs, changes here get lost -->';
const PAGES = ['', 'about.html', 'projects.html', 'contact.html', 'press.html'];

const read = async file => (await readFile(new URL(file, ROOT), 'utf8')).replaceAll('\r\n', '\n');
const exists = file => access(new URL(file, ROOT)).then(() => true, () => false);
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

async function write(file, text) {
    const same = await exists(file) && await read(file) === text;
    if (!same) await writeFile(new URL(file, ROOT), text);
    console.log(`${same ? 'unchanged' : 'written  '} ${file}`);
}

/** Replaces exactly one piece of the template, so a changed template can't go wrong unnoticed. */
function swap(html, pattern, text) {
    if (html.match(new RegExp(pattern, 'g'))?.length !== 1) throw new Error(`Expected one match for ${pattern}`);
    return html.replace(pattern, () => text);
}

function page(template, { file, attribute, title, description, image }) {
    const [t, d] = [escape(title), escape(description)];
    let html = template;
    html = swap(html, /<html lang="en">/, `<html lang="en" ${attribute}>`);
    html = swap(html, /<title>.*<\/title>/, `<title>${t}</title>`);
    html = swap(html, /<meta name="description" content=".*">/, `<meta name="description" content="${d}">`);
    html = swap(html, /<meta property="og:title" content=".*">/, `<meta property="og:title" content="${t}">`);
    html = swap(html, /<meta property="og:description" content=".*">/, `<meta property="og:description" content="${d}">`);
    html = swap(html, /<meta property="og:image" content=".*">/, `<meta property="og:image" content="${SITE}${image}">`);
    html = html.replace(/ *<link rel="canonical".*\n/, '');
    html = swap(html, /<\/head>/, `    <meta property="og:url" content="${SITE}${file}">\n    <link rel="canonical" href="${SITE}${file}">\n</head>`);
    return swap(html, /<!DOCTYPE html>/, `<!DOCTYPE html>\n${MARK}`);
}

// projects-data.js is a browser module; loading it from its text works without a package.json
const source = await read('js/scripts/projects-data.js');
const { projects } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
const [projectTemplate, pressTemplate] = [await read('project.html'), await read('press.html')];
const urls = [...PAGES];

for (const p of projects) {
    const preview = `assets/images/og/${p.slug}.jpg`;
    const image = await exists(preview) ? preview : p.banner;
    const file = `${p.slug}.html`;
    // Apps are not games: their page stays plain, without the plant shadows
    const template = p.tags.includes('App') ? swap(projectTemplate, / data-plants="[^"]*"/, '') : projectTemplate;
    await write(file, page(template, {
        file, image, attribute: `data-project="${p.slug}"`,
        title: `${p.title} | Greeny Studios`, description: p.blurb,
    }));
    urls.push(file);

    if (!p.pressKit) continue;
    const press = `press-${p.slug}.html`;
    await write(press, page(pressTemplate, {
        file: press, image, attribute: `data-press="${p.slug}"`,
        title: `${p.title} press kit | Greeny Studios`,
        description: `Fact sheet, descriptions, artwork and downloads for ${p.title}.`,
    }));
    urls.push(press);
}

// Pages made earlier for a project that is hidden now, or that lost its press kit
for (const file of await readdir(ROOT)) {
    if (!file.endsWith('.html') || urls.includes(file) || !(await read(file)).startsWith(`<!DOCTYPE html>\n${MARK}`)) continue;
    await unlink(new URL(file, ROOT));
    console.log(`deleted   ${file}`);
}

await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${SITE}${url}</loc></url>`).join('\n')}
</urlset>
`);
