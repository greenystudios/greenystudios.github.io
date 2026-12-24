import { initLanguageMenu } from './language-menu.js';

/**
 * Initializes the hamburger menu functionality.
 */
export function initNav() {
    const hamburger = document.querySelector('.hamburger-menu');
    const overlay = document.querySelector('.overlay');

    if (hamburger && overlay) {
        hamburger.addEventListener('click', () => {
            overlay.classList.toggle('active');
            hamburger.classList.toggle('open');
            hamburger.setAttribute('aria-expanded', overlay.classList.contains('active'));

            // Optional: Prevent scrolling when menu is open
            document.body.style.overflow = overlay.classList.contains('active') ? 'hidden' : '';
        });

        // Close menu when a link is clicked
        const navLinks = overlay.querySelectorAll('a');
        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                overlay.classList.remove('active');
                hamburger.classList.remove('open');
                hamburger.setAttribute('aria-expanded', 'false');
                document.body.style.overflow = '';
            });
        });
    } else {
        console.warn('Navigation elements not found!');
    }

    // Set active class on the current page link
    const currentPathEnd = window.location.pathname.split('/').pop() || 'index.html';

    const allNavLinks = document.querySelectorAll('.desktop-nav a, .overlay a');
    allNavLinks.forEach(link => {
        const linkPath = new URL(link.href, window.location.origin).pathname;
        const linkPathEnd = linkPath.split('/').pop() || 'index.html';
        
        if (currentPathEnd === linkPathEnd) {
            link.classList.add('active');
            link.setAttribute('aria-current', 'page');
        }
    });

    initLanguageMenu();
}
