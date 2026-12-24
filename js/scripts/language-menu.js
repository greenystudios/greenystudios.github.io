// The flag in the menu, above the lantern: opens a list with both languages.
// The addresses and the saved choice come from language-redirect.js. Styles: css/components/navigation.css
import { lang, t } from './i18n.js';

const NAMES = { nl: 'Nederlands', en: 'English' };
const US_ZONES = /^(US\/|America\/(New_York|Detroit|Kentucky\/|Louisville|Indiana(polis|\/)|Chicago|Menominee|North_Dakota\/|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak)|Pacific\/Honolulu)/;

/** The English is British, but most visitors are American: with a clock on US time you see that flag. */
const isAmerican = () => US_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
const flag = language => `/assets/images/flags/${language === 'nl' ? 'nl' : isAmerican() ? 'us' : 'gb'}.webp`;

let listeners = null;

export function initLanguageMenu() {
    listeners?.abort(); // of an earlier menu, see injectHTML.js
    const holder = document.querySelector('.language');
    const site = window.siteLanguage;
    if (!holder || !site) return;
    listeners = new AbortController();
    const { signal } = listeners;
    const button = holder.querySelector('.language-button');
    const menu = holder.querySelector('.language-menu');
    const links = [...menu.querySelectorAll('a')];

    button.setAttribute('aria-label', `${t('Language')}: ${NAMES[lang]}`);
    button.querySelector('img').src = flag(lang);

    const show = open => {
        menu.hidden = !open;
        button.setAttribute('aria-expanded', open);
    };
    // The address can change while you are on the page, think of #contact
    const updateLinks = () => links.forEach(link => { link.href = site.url(link.hreflang); });

    for (const link of links) {
        link.querySelector('img').src = flag(link.hreflang);
        if (link.hreflang === lang) link.setAttribute('aria-current', 'true');
        link.addEventListener('click', event => {
            updateLinks();
            site.remember(link.hreflang);
            if (link.hreflang !== lang) return;
            event.preventDefault();
            show(false);
            button.focus();
        });
    }
    updateLinks();

    button.addEventListener('click', () => {
        updateLinks();
        show(menu.hidden);
    });
    document.addEventListener('click', event => { if (!holder.contains(event.target)) show(false); }, { signal });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || menu.hidden) return;
        show(false);
        button.focus();
    }, { signal });
    holder.addEventListener('focusout', event => { if (event.relatedTarget && !holder.contains(event.relatedTarget)) show(false); });
}
