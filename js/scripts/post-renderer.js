import { posts as allPosts, formatDate } from './content-data.js';
import { fetchContent, locale, localize, t } from './i18n.js';

const posts = localize(allPosts);

document.addEventListener('DOMContentLoaded', async () => {
    const id = new URLSearchParams(location.search).get('id');
    const post = posts.find(p => p.type === 'article' && p.slug === id);
    const title = document.getElementById('post-title');
    const content = document.getElementById('post-content');

    if (!post) {
        document.title = `${t('Article not found')} | Greeny Studios`;
        title.textContent = t('Article not found');
        content.innerHTML = `<p>${t('This article does not exist, or it has moved. The newest ones are on the <a href="index.html#latest">homepage</a>.')}</p>`;
        return;
    }

    document.title = `${post.title} | Greeny Studios`;
    if (post.blurb) document.querySelector('meta[name="description"]').content = post.blurb;
    title.textContent = post.title;
    const date = document.getElementById('post-date');
    date.dateTime = post.date;
    date.textContent = formatDate(post.date, locale);
    if (post.image) {
        const image = document.getElementById('post-image');
        image.src = post.image;
        image.hidden = false;
    }

    try {
        content.innerHTML = await fetchContent(`posts/${post.slug}.html`);
    } catch (error) {
        console.error(error);
        content.innerHTML = `<p>${t('This article could not be loaded. Please try again later.')}</p>`;
    }
});
