// Reads and writes the site's data files. Only the data itself is replaced; comments and code around it stay.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { COLORS, GRAIN, PLANTS } from './style-data.mjs';

export const FILES = {
    projects: 'js/scripts/projects-data.js',
    press: 'js/scripts/press-data.js',
    content: 'js/scripts/content-data.js',
    kits: 'assets/press/kits.json',
    stats: 'tools/update-stats.mjs',
    style: 'css/base/variables.css',
    fonts: 'css/base/fonts.css',
};
/** The page text of a project. The Dutch one has "nl/" before its slug. */
export const contentFile = key => key.startsWith('nl/') ? `assets/content/nl/projects/${key.slice(3)}.html` : `assets/content/projects/${key}.html`;
export const hash = text => createHash('sha256').update(text).digest('hex');

// A new field gets the place it has in the other projects
const PROJECT_FIELDS = ['title', 'slug', 'hidden', 'banner', 'spotlightView', 'logo', 'featured', 'pressKit', 'tagline', 'playLabel',
    'videoLabel', 'gameplay', 'joinImage', 'features', 'screenshots', 'colors', 'blurb', 'genre', 'type', 'tags', 'dataTags', 'date', 'status', 'duration', 'engineLabel',
    'engine', 'language', 'teamSize', 'role', 'platform', 'youtubeId', 'githubLink', 'itchLink', 'gddLink', 'discordLink', 'techIcons', 'nl'];

const place = key => (PROJECT_FIELDS.indexOf(key) + 1) || PROJECT_FIELDS.length + 1;
const orderProject = project => Object.fromEntries(Object.entries(project).sort(([a], [b]) => place(a) - place(b)));

function quote(text, mark) {
    const json = JSON.stringify(text);
    return mark === '"' ? json : `'${json.slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'")}'`;
}

/** Writes a value as code. `spread(path, value)` tells which lists and objects get a line per item. */
function format(value, style, path = [], indent = '') {
    if (typeof value === 'string') return quote(value, style.mark);
    if (typeof value !== 'object' || value === null) return String(value);
    const isList = Array.isArray(value);
    const name = key => !style.quoteKeys && /^[A-Za-z_$][\w$]*$/.test(key) ? key : quote(key, style.mark);
    const wide = style.spread(path, value);
    const inner = wide ? indent + style.indent : indent;
    const items = isList
        ? value.map((item, i) => format(item, style, [...path, i], inner))
        : Object.entries(value).filter(([, item]) => item !== undefined).map(([key, item]) => `${name(key)}: ${format(item, style, [...path, key], inner)}`);
    const [open, close] = isList ? '[]' : '{}';
    if (!items.length) return open + close;
    if (wide) return `${open}\n${items.map(item => inner + item).join(',\n')}${style.trailingComma ? ',' : ''}\n${indent}${close}`;
    return isList ? `[${items.join(', ')}]` : `{ ${items.join(', ')} }`;
}

const projectStyle = { mark: '"', indent: '    ', spread: path => path.length < 2 || (path.length === 2 && ['features', 'screenshots', 'colors', 'nl'].includes(path[1])) };
const contentStyle = { mark: '"', indent: '    ', spread: path => path.length < 2 };
const studioStyle = { mark: "'", indent: '    ', trailingComma: true, spread: path => path.length < 2 || path[0] === 'nl' && path.length === 2 };
const gamesStyle = { mark: "'", indent: '    ', trailingComma: true, spread: (path, value) => path.length < 2 || path.length === 2 && (path[1] === 'nl' || path[1] === 'long' || value.length > 1) || path[1] === 'nl' && path.length === 3 };
const kitsStyle = { mark: '"', indent: '  ', quoteKeys: true, spread: path => path.length < 3 };

/** The part of the file between `NAME = ` and the `;` that ends it. */
function region(text, name) {
    const start = text.search(new RegExp(`^(export )?const ${name} = `, 'm'));
    if (start < 0) throw new Error(`"const ${name}" was not found. Was the file changed by hand?`);
    const from = text.indexOf(' = ', start) + 3;
    const close = { '[': '\n];', '{': '\n};' }[text[from]];
    const end = close ? text.indexOf(close, from) + close.length - 1 : text.indexOf(';\n', from);
    if (end < from) throw new Error(`The end of "const ${name}" was not found.`);
    return [from, end];
}

function replace(text, name, value, style) {
    const [from, end] = region(text, name);
    return text.slice(0, from) + format(value, style) + text.slice(end);
}

/** Loads a module from its text, together with the lists it doesn't export itself (those include hidden items). */
async function evaluate(text, names) {
    const source = `${text}\nexport { ${names.map(name => `${name} as __${name}`).join(', ')} };\n// ${Math.random()}`;
    const module = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    return names.map(name => JSON.parse(JSON.stringify(module[`__${name}`])));
}

/* The colours, grain and fonts of the site: only the values of these variables are read and written */
const MODE_START = { light: ':root {\n', dark: '\n.dark-mode {\n' };
const FONT_VARIABLES = { heading: '--font-heading', body: '--font-body', hand: '--font-hand' };

/** Where the value of a variable is in the first block of a mode. `pattern` matches the value. */
function variable(text, mode, name, pattern) {
    const start = text.indexOf(MODE_START[mode]);
    const end = text.indexOf('\n}', start + 1);
    const match = start < 0 ? null : text.slice(start, end).match(new RegExp(`(\\n *${name}: )(${pattern})`));
    if (!match) throw new Error(`"${name}" was not found in ${FILES.style}. Was the file changed by hand?`);
    const from = start + match.index + match[1].length;
    return { from, end: from + match[2].length, value: match[2] };
}

const styleParts = [
    ...COLORS.map(({ mode, key }) => ({ group: mode, key, mode, name: key, pattern: '#[0-9A-Fa-f]{6}(?![0-9A-Fa-f])' })),
    ...[...GRAIN, ...PLANTS].map(({ mode, key, unit }) => ({ group: mode, key, mode, name: key, pattern: `\\d+(?:\\.\\d+)?${unit}` })),
    ...Object.entries(FONT_VARIABLES).map(([key, name]) => ({ group: 'fonts', key, mode: 'light', name, pattern: "'[^'\\n]+", before: "'" })),
    { group: 'fonts', key: 'weight', mode: 'light', name: '--header-font-weight', pattern: '\\d+' },
];

function readStyle(text) {
    const style = { light: {}, dark: {}, fonts: {} };
    for (const part of styleParts) style[part.group][part.key] = variable(text, part.mode, part.name, part.pattern).value.slice(part.before?.length ?? 0);
    return style;
}

function writeStyle(text, style) {
    for (const part of styleParts) {
        const { from, end } = variable(text, part.mode, part.name, part.pattern);
        text = text.slice(0, from) + (part.before ?? '') + style[part.group][part.key] + text.slice(end);
    }
    return text;
}

/** The fonts in fonts.css: { name, uses, files, weights: [lightest, heaviest] } */
function readFonts(text) {
    const fonts = {};
    for (const [, uses, block] of text.matchAll(/\/\* Use: ([^*]+?) \*\/\n@font-face \{([^}]*)\}/g)) {
        const name = block.match(/font-family: '([^']+)'/)?.[1];
        const file = block.match(/url\('\.\.\/\.\.\/([^']+)'\)/)?.[1];
        const weights = block.match(/font-weight: ([\d ]+)/)?.[1].trim().split(' ').map(Number);
        if (!name || !file || !weights) throw new Error(`A font in ${FILES.fonts} is not complete: ${name ?? block}`);
        const font = fonts[name] ??= { name, uses: uses.split(', '), files: [], weights: [weights[0], weights.at(-1)] };
        font.files.push(file);
        font.weights = [Math.min(font.weights[0], weights[0]), Math.max(font.weights[1], weights.at(-1))];
    }
    return Object.values(fonts);
}

/** Text files are handled with \n and written back with the line endings they had. */
export async function readText(root, file) {
    const raw = await readFile(join(root, file), 'utf8');
    return { raw, text: raw.replaceAll('\r\n', '\n'), windows: raw.includes('\r\n') };
}

export async function load(root) {
    const entries = await Promise.all(Object.entries(FILES).map(async ([key, file]) => [key, await readText(root, file)]));
    const sources = Object.fromEntries(entries);
    const [projects] = await evaluate(sources.projects.text, ['projectsData']);
    const [email, studio, games] = await evaluate(sources.press.text, ['EMAIL', 'studio', 'games']);
    const [posts, ads, logos] = await evaluate(sources.content.text, ['postsData', 'epicYouthAdsData', 'logosData']);
    return { sources, data: { projects, email, studio, games, kits: JSON.parse(sources.kits.text), posts, ads, logos, style: readStyle(sources.style.text), fontList: readFonts(sources.fonts.text) } };
}

/** The new text of every data file, by key. */
export function serialize(sources, data) {
    const text = key => sources[key].text;
    let press = replace(text('press'), 'EMAIL', data.email, studioStyle);
    press = replace(press, 'studio', data.studio, studioStyle);
    press = replace(press, 'games', data.games, gamesStyle);
    let content = replace(text('content'), 'postsData', data.posts, contentStyle);
    content = replace(content, 'epicYouthAdsData', data.ads, contentStyle);
    content = replace(content, 'logosData', data.logos, contentStyle);

    const counted = new Set(text('stats').match(/TIKTOK_IDS = \[([^\]]*)\]/)?.[1].match(/\d+/g));
    const added = data.ads.map(ad => ad.tiktokId).filter(id => !counted.has(id));
    const stats = added.length
        ? text('stats').replace('TIKTOK_IDS = [\n', start => start + [...new Set(added)].map(id => `    '${id}',\n`).join(''))
        : text('stats');

    return {
        projects: replace(text('projects'), 'projectsData', data.projects.map(orderProject), projectStyle),
        press, content, stats,
        style: writeStyle(text('style'), data.style),
        fonts: text('fonts'), // the editor only reads this one
        kits: `${format(data.kits, kitsStyle)}\n`,
    };
}
