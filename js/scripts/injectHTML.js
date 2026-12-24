/**
 * Puts an HTML file in a placeholder and calls `ready` when it is there.
 * The copy from an earlier page in this tab is shown right away. If the file turns out to be different by now, it is
 * replaced and `ready` runs again for the new elements.
 */
export async function inject(placeholderId, file, ready = () => {}) {
    if (location.protocol === 'file:') {
        console.warn('inject: fetch skipped (file:// protocol)');
        return;
    }
    const slot = document.getElementById(placeholderId);
    if (!slot) return; // page doesn't need it

    const cacheKey = `html_cache_greeny5_${document.documentElement.lang}_${file}`;
    const cached = sessionStorage.getItem(cacheKey);
    const show = html => { slot.innerHTML = html; ready(); };
    if (cached) show(cached);

    const refresh = async () => {
        try {
            const response = await fetch(file, { cache: 'no-cache' }); // asks the server if it changed
            if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
            const html = await response.text();
            if (html === cached) return;
            sessionStorage.setItem(cacheKey, html);
            show(html);
        } catch (error) {
            console.error(`${file} →`, error);
        }
    };
    if (cached) refresh(); // nothing has to wait for this
    else await refresh();
}
