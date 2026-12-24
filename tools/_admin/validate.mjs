// Checks the data before it is written, and returns a list of problems in plain words.
import { COLORS, GRAIN, PLANTS, contrast, isColor, isGrain, readable, weightsOf } from './style-data.mjs';
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RESERVED = new Set(['index', 'about', 'projects', 'project', 'contact', 'press', 'post', 'nav', 'footer', '404', 'content', 'og', 'icons', 'brand', 'ink', 'mascot', 'team', 'flags', 'nl']);

const isDate = text => DATE.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);
const isWeb = text => /^https:\/\/[^\s"<>]+$/.test(text);

const SPOTLIGHT = '#120d17'; // the dark layer behind the spotlight's text: --night in css/base/variables.css

/** `exists(path)` tells if a file is there, or is about to be uploaded. `before` is the data as it was. */
export function validate(data, before, exists) {
    const problems = [];
    const say = (where, what) => problems.push(`${where}: ${what}`);
    const isFile = path => typeof path === 'string' && /^assets\/[^\\"'<>()]+$/.test(path) && !path.split('/').includes('..') && exists(path);

    const text = (where, value, { needed = false, attribute = false } = {}) => {
        if (value === undefined || value === '') return needed && say(where, 'is empty');
        if (typeof value !== 'string') return say(where, 'is not text');
        if (/[<>]/.test(value)) say(where, 'can\'t contain < or >');
        if (attribute && value.includes('"')) say(where, 'can\'t contain a straight double quote ("). Use \u201c and \u201d');
    };
    // Facts may hold links and bold or italic text
    const rich = (where, value) => {
        if (typeof value !== 'string') return say(where, 'is not text');
        const rest = value.replace(/<a href="(https:\/\/[^\s"<>]+|mailto:[^\s"<>]+|[\w/-]+\.html(#[\w-]+)?)">|<\/a>|<\/?(strong|em)>/g, '');
        if (/[<>]/.test(rest)) say(where, 'only links like <a href="https://...">text</a>, <strong> and <em> are possible');
    };
    /** The Dutch texts of an item: { field: [name, options for text()] }. A function checks a field that is not one text. */
    const dutch = (where, item, allowed) => {
        const nl = item?.nl;
        if (nl === undefined) return;
        if (typeof nl !== 'object' || nl === null || Array.isArray(nl)) return say(`${where} (Dutch)`, 'is not a list of texts');
        for (const [key, value] of Object.entries(nl)) {
            const rule = Object.hasOwn(allowed, key) && allowed[key];
            if (!rule) say(`${where} (Dutch)`, `"${key}" can't be translated`);
            else if (typeof rule === 'function') rule(value);
            else text(`${where} > ${rule[0]} (Dutch)`, value, rule[1]);
        }
    };
    const link = (where, value, needed) => {
        if (!value) return needed && say(where, 'is empty');
        if (!isWeb(value)) say(where, 'must be a full link that starts with https://');
    };
    const image = (where, value, needed) => {
        if (!value) return needed && say(where, 'has no image');
        if (!isFile(value)) say(where, `the file ${value} does not exist`);
    };
    const unique = (where, values) => {
        const twice = values.find((value, i) => values.indexOf(value) !== i);
        if (twice) say(where, `"${twice}" is there twice`);
    };

    const slugs = data.projects.map(p => p.slug);
    unique('Projects', slugs);
    for (const { slug, title } of before.projects) if (!slugs.includes(slug)) say(title, 'is missing. Projects can be hidden, but not deleted or given another address');
    if (data.projects.filter(p => p.featured && !p.hidden).length > 1) say('Projects', 'only one project can be the homepage spotlight');

    const oldSlugs = new Set(before.projects.map(p => p.slug));
    for (const p of data.projects) {
        const at = name => `${p.title || p.slug || 'New project'} > ${name}`;
        if (!SLUG.test(p.slug ?? '')) say(at('Address'), 'use only small letters, numbers and dashes');
        else if (!oldSlugs.has(p.slug) && (RESERVED.has(p.slug) || p.slug.startsWith('press-'))) say(at('Address'), 'this one is used by the site itself');
        text(at('Title'), p.title, { needed: true, attribute: true });
        text(at('Short description'), p.blurb, { needed: true });
        for (const [name, key] of [['Tagline', 'tagline'], ['itch.io button', 'playLabel'], ['Genre', 'genre'], ['Duration', 'duration'], ['Engine', 'engine'], ['Engine label', 'engineLabel'], ['Language', 'language'], ['Team size', 'teamSize'], ['Role', 'role'], ['Platform', 'platform']]) text(at(name), p[key]);
        text(at('Video button'), p.videoLabel, { attribute: true });
        dutch(p.title || p.slug, p, {
            title: ['Title', { attribute: true }], blurb: ['Short description'], tagline: ['Tagline'], playLabel: ['itch.io button'], videoLabel: ['Video button', { attribute: true }],
            genre: ['Genre'], duration: ['Duration'], engineLabel: ['Engine label'], role: ['Role'], platform: ['Platform'],
        });
        dutch(at('Discord box image'), p.joinImage, { alt: ['Description', { attribute: true }] });
        if (!isDate(p.date ?? '')) say(at('Date'), 'is not a date');
        if (!/^[A-Za-z][\w -]*$/.test(p.type ?? '')) say(at('Type'), 'is not chosen');
        text(at('Status'), p.status, { needed: true });
        if (p.youtubeId && !/^[\w-]{11}$/.test(p.youtubeId)) say(at('YouTube video'), 'is not a YouTube link or id');
        for (const [name, key] of [['itch.io link', 'itchLink'], ['GitHub link', 'githubLink'], ['Discord link', 'discordLink']]) link(at(name), p[key]);
        if (p.gddLink && !isWeb(p.gddLink) && !isFile(p.gddLink)) say(at('Design document'), 'must be a https:// link or a file in the assets folder');
        image(at('Banner'), p.banner, true);
        image(at('Logo'), p.logo);
        image(at('Discord box image'), p.joinImage?.image);
        if (p.gameplay) {
            if (!isFile(p.gameplay.video) || !/\.(mp4|webm)$/.test(p.gameplay.video)) say(at('Gameplay clip'), 'must be a .mp4 or .webm file in the assets folder');
            image(at('Gameplay clip poster'), p.gameplay.poster, true);
        }
        if (!Array.isArray(p.tags) || p.tags.some(tag => !/^[\w-]+$/.test(tag))) say(at('Tags'), 'can\'t contain spaces');
        for (const icon of p.techIcons ?? []) image(at('Tech icons'), `assets/images/icons/${icon}`);
        (p.features ?? []).forEach((f, i) => {
            text(at(`Key feature ${i + 1}`), f.title, { needed: true });
            text(at(`Key feature ${i + 1} text`), f.text, { needed: true });
            dutch(at(`Key feature ${i + 1}`), f, { title: ['Title'], text: ['Text'] });
        });
        (p.screenshots ?? []).forEach((s, i) => {
            image(at(`Screenshot ${i + 1}`), s.image, true);
            image(at(`Screenshot ${i + 1} original`), s.original);
            text(at(`Screenshot ${i + 1} description`), s.alt, { needed: true, attribute: true });
            dutch(at(`Screenshot ${i + 1}`), s, { alt: ['Description', { attribute: true }] });
        });
        (p.colors ?? []).forEach((color, i) => {
            const where = at(`Colour ${i + 1}`);
            text(`${where} name`, color.name, { needed: true, attribute: true });
            dutch(where, color, { name: ['Name', { attribute: true }] });
            if (!['button', 'text', undefined].includes(color.use)) say(where, 'has an unknown use on the homepage');
            if (!isColor(color.hex)) say(where, 'is not a colour code like #c21a1a');
            else if (color.use === 'text' && contrast(color.hex, SPOTLIGHT) < 4.5) say(where, 'is too dark for the small text on the homepage. Choose a lighter colour');
        });
        for (const [use, name] of [['button', 'main button'], ['text', 'small text']]) {
            if ((p.colors ?? []).filter(color => color.use === use).length > 1) say(at('Colours'), `only one colour can be used for the ${name} on the homepage`);
        }
        if (!p.pressKit) continue;
        if (!p.features?.length) say(at('Press kit'), 'needs at least one key feature (under Details)');
        const game = data.games[p.slug];
        if (!game || !data.kits[p.slug]) { say(at('Press kit'), 'has no texts'); continue; }
        if (p.youtubeId) image(at('Press kit video image'), game.videoImage, true);
    }

    const texts = (where, block) => {
        text(`${where} > Introduction`, block.intro, { needed: true });
        text(`${where} > Short description`, block.short, { needed: true });
        if (!block.long?.length) say(`${where} > Long description`, 'is empty');
        block.long?.forEach(paragraph => text(`${where} > Long description`, paragraph, { needed: true }));
    };
    const pairs = (where, list) => list?.forEach(([name, value]) => {
        text(where, name, { needed: true });
        rich(`${where} > ${name}`, value);
    });
    const dutchPress = (where, block, more) => dutch(where, block, {
        intro: ['Introduction'], short: ['Short description'], ...more,
        long: value => {
            if (!Array.isArray(value)) return say(`${where} > Long description (Dutch)`, 'is not a list of paragraphs');
            value.forEach(paragraph => text(`${where} > Long description (Dutch)`, paragraph, { needed: true }));
        },
    });
    const dutchPairs = where => value => {
        if (!Array.isArray(value) || !value.every(Array.isArray)) return say(`${where} (Dutch)`, 'is not a list of names and values');
        pairs(`${where} (Dutch)`, value);
    };
    dutchPress('Studio press kit', data.studio, { facts: dutchPairs('Studio press kit > Facts') });
    text('Studio press kit > Title', data.studio.title, { needed: true });
    texts('Studio press kit', data.studio);
    pairs('Studio press kit > Facts', data.studio.facts);
    data.studio.channels.forEach(([name, url]) => {
        text('Studio press kit > Channels', name, { needed: true });
        link(`Studio press kit > ${name}`, url, true);
    });
    if (!/^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/.test(data.email)) say('Studio press kit > Email', 'is not an email address');

    for (const [slug, game] of Object.entries(data.games)) {
        if (!slugs.includes(slug)) { say('Press kits', `"${slug}" is not a project`); continue; }
        const where = `Press kit ${slug}`;
        texts(where, game);
        text(`${where} > Release date`, game.releaseDate);
        text(`${where} > Price`, game.price);
        pairs(`${where} > Credits`, game.credits);
        dutchPress(where, game, { releaseDate: ['Release date'], price: ['Price'], credits: dutchPairs(`${where} > Credits`) });
    }
    for (const [slug, kit] of Object.entries(data.kits)) {
        if (slug !== 'studio' && !slugs.includes(slug)) { say('Press kits', `"${slug}" is not a project`); continue; }
        // The zip tool writes to this path, so it can only be a new file with this exact name
        if (kit.zip !== `assets/press/${slug === 'studio' ? 'greeny-studios' : slug}-press-kit.zip`) say(`Press kit ${slug}`, 'has an unexpected zip name');
        if (kit.screenshots !== undefined && kit.screenshots !== `assets/images/${slug}/screenshots`) say(`Press kit ${slug}`, 'has an unexpected screenshots folder');
        kit.assets.forEach((asset, i) => {
            const at = `Press kit ${slug} > Download ${i + 1}`;
            text(`${at} name`, asset.label, { needed: true });
            text(`${at} group`, asset.group, { needed: true });
            if (/[\\/:*?|]|^\.+$/.test(asset.group ?? '')) say(`${at} group`, 'can\'t contain \\ / : * ? |');
            image(at, asset.file, true);
            image(at, asset.preview);
            text(`${at} description`, asset.alt, { attribute: true });
            dutch(at, asset, { label: ['Name'], group: ['Group'], alt: ['Description', { attribute: true }] });
        });
    }

    data.posts.forEach((post, i) => {
        const at = `Homepage > ${post.title || `Video ${i + 1}`}`;
        text(at, post.title, { needed: true, attribute: true });
        text(`${at} text`, post.blurb);
        dutch(at, post, { title: ['Title', { attribute: true }], blurb: ['Text'] });
        if (!isDate(post.date ?? '')) say(at, 'has no valid date');
        if (post.type === 'video') {
            if (!/^[\w-]{11}$/.test(post.youtubeId ?? '')) say(at, 'needs a YouTube link or id');
        } else if (post.type !== 'article' || !SLUG.test(post.slug ?? '')) say(at, 'has an unknown type or address');
        image(at, post.image, post.type === 'video');
    });
    data.ads.forEach((ad, i) => {
        const at = `Homepage > Ad ${i + 1}`;
        text(at, ad.title, { needed: true, attribute: true });
        dutch(at, ad, { title: ['Title', { attribute: true }] });
        if (!/^\d{15,22}$/.test(ad.tiktokId ?? '')) say(at, 'needs a TikTok link or id');
        image(at, ad.image, true);
    });
    data.logos.forEach((logo, i) => {
        const at = `Homepage > Logo ${i + 1}`;
        text(at, logo.name, { needed: true, attribute: true });
        link(at, logo.url);
        image(at, logo.image, true);
    });
    const modes = { light: 'Light mode', dark: 'Dark mode' };
    const invalid = COLORS.filter(({ mode, key }) => !isColor(data.style?.[mode]?.[key]));
    for (const { mode, name } of invalid) say(`Colours > ${modes[mode]} > ${name}`, 'is not a colour code like #2C6B40');
    if (!invalid.length) for (const color of COLORS) {
        const { ratio, on } = readable(data.style, color);
        if (ratio < 4.5) say(`Colours > ${modes[color.mode]} > ${color.name}`, `is hard to read together with ${on} (${ratio.toFixed(1)}, it needs 4.5)`);
    }
    for (const plant of PLANTS) if (!isGrain(data.style?.[plant.mode]?.[plant.key], plant)) say(`Plant shadows > ${plant.name}`, `has to be from ${plant.min} to ${plant.max}${plant.unit}`);
    for (const grain of GRAIN) if (!isGrain(data.style?.[grain.mode]?.[grain.key], grain)) say(`Paper grain > ${grain.name}`, `has to be from ${grain.min} to ${grain.max}${grain.unit}`);
    // The list of fonts comes from fonts.css, so `before` is the one to trust
    for (const [key, use, name] of [['heading', 'headings', 'Headings'], ['body', 'body', 'Body'], ['hand', 'hand', 'Handwriting']]) {
        const font = before.fontList.find(item => item.name === data.style?.fonts?.[key]);
        if (!font?.uses.includes(use)) { say(`Fonts > ${name}`, 'is not a font from css/base/fonts.css for this use'); continue; }
        for (const file of font.files) if (!isFile(file)) say(`Fonts > ${name}`, `the file ${file} does not exist`);
        if (key === 'heading' && !weightsOf(font).includes(data.style.fonts.weight)) say('Fonts > Heading weight', `${font.name} doesn't have this one`);
    }
    return problems;
}
