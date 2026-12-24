// Picks the language before the page shows. Not a module, because those run too late.
// A flag that was picked always wins. Without one, a visitor with a Dutch browser starts on the Dutch pages.
// Links on the site itself already go to the right language, so it only looks at the first page of a visit.
(() => {
    const { pathname } = location;
    const current = /^\/nl(\/|$)/.test(pathname) ? 'nl' : 'en';
    let choice = null;
    try { choice = localStorage.getItem('language'); } catch { /* storage is blocked */ }

    const fromHere = document.referrer && new URL(document.referrer).origin === location.origin;
    if (!choice && /^nl\b/i.test(navigator.language)) choice = 'nl';

    const site = window.siteLanguage = {
        current,
        leaving: false,    // main.js does nothing on a page that is about to be replaced
        /** This same page in the other language. */
        url: lang => (lang === 'nl' ? '/nl' : '') + (pathname.replace(/^\/nl(?=\/|$)/, '') || '/') + location.search + location.hash,
        remember(lang) {
            try { localStorage.setItem('language', lang); } catch { /* storage is blocked */ }
        },
    };
    if (!fromHere && (choice === 'nl' || choice === 'en') && choice !== current) {
        site.leaving = true;
        document.documentElement.style.visibility = 'hidden';
        location.replace(site.url(choice));
    }
})();
