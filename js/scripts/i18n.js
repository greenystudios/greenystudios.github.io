// The language of the page: English at /, Dutch at /nl/. The Dutch pages are made by tools/build-pages.mjs.
//   Texts on the pages themselves    assets/i18n/nl.json
//   Texts in the scripts             strings-nl.js, used with t('English text')
//   Projects, press kit, videos      "nl" in projects-data.js, press-data.js, content-data.js and kits.json
//   Project texts and articles       assets/content/nl
// Without a Dutch text, the English one shows. Which language a visitor gets: language-redirect.js.
import { STRINGS } from './strings-nl.js';

export const lang = document.documentElement.lang === 'nl' ? 'nl' : 'en';
export const locale = lang === 'nl' ? 'nl-NL' : 'en-GB';

/** The text in the language of the page. t('{n} files', { n: 3 }) fills in the 3. */
export function t(text, values = {}) {
    const translated = (lang === 'nl' && STRINGS[text]) || text;
    return translated.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
}

/** Data in the language of the page. File paths start at the root, so they also work in /nl/. */
export function localize(value) {
    if (typeof value === 'string') return value.startsWith('assets/') ? `/${value}` : value;
    if (Array.isArray(value)) return value.map(localize);
    if (!value || typeof value !== 'object') return value;
    const { nl, ...fields } = value;
    return Object.fromEntries(Object.entries(lang === 'nl' ? { ...fields, ...nl } : fields).map(([key, item]) => [key, localize(item)]));
}

/** A text from assets/content, like "projects/my-game.html". */
export async function fetchContent(file) {
    const load = async folder => {
        const response = await fetch(`${folder}/${file}`);
        if (!response.ok) throw new Error(`${folder}/${file}: ${response.status}`);
        return (await response.text()).replace(/(src|href)="assets\//g, '$1="/assets/');
    };
    if (lang === 'nl') try { return await load('/assets/content/nl'); } catch { /* not translated yet */ }
    return load('/assets/content');
}
