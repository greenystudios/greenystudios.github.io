/** The lantern in the menu: lit means dark mode. */
export function initThemeToggle() {
    const root = document.documentElement;
    const lamp = document.getElementById('theme-toggle');
    if (!lamp) return;
    const update = () => lamp.setAttribute('aria-pressed', root.classList.contains('dark-mode'));
    lamp.addEventListener('click', () => {
        const dark = root.classList.toggle('dark-mode');
        root.classList.toggle('lamp-lit', dark); // flickers once, see css/components/handmade.css
        localStorage.setItem('theme', dark ? 'dark' : 'light');
        update();
    });
    update();
}
