// Easiest way to change this: the editor, tools/_admin/Open admin.cmd
//
// Everything in "Latest from us", "Made at Epic Youth" and "Worked with" on the homepage.
//
// Add a video:    copy a video block, change youtubeId, title and date, and save its thumbnail
//                 (https://i.ytimg.com/vi/ID/maxresdefault.jpg) in assets/images/content.
// Add an article: { type: "article", slug: "my-post", title, date, blurb, image }
//                 and write the text as plain HTML in assets/content/posts/my-post.html.
// Add an ad:      copy a block in epicYouthAds. Also add its id to tools/update-stats.mjs so its views count.
// Add a logo:     { name, image, url }. The bar starts scrolling by itself from four logos on.
//
// Dutch: add nl: { title: "..." } to an item, and write a Dutch article in assets/content/nl/posts.
//
// "hidden: true" leaves an item out of the site. The newest four posts are shown.
const postsData = [
    {
        type: "video",
        youtubeId: "uZD34yTLzQo",
        title: "I Made A Reverse Puzzle Game",
        date: "2026-05-03",
        image: "assets/images/content/yt-uZD34yTLzQo.jpg"
    },
    {
        type: "video",
        youtubeId: "kxXbZQvwwN4",
        title: "I Made A VR News Broadcasting Game",
        date: "2025-05-11",
        image: "assets/images/content/yt-kxXbZQvwwN4.jpg"
    },
    {
        type: "video",
        youtubeId: "_YRjZhuRAcs",
        title: "I Made A Reverse Horror Game",
        date: "2025-04-09",
        image: "assets/images/content/yt-_YRjZhuRAcs.jpg"
    },
    {
        type: "video",
        youtubeId: "695fFBSmzLY",
        title: "I Made A Mech Game In 2 Days",
        date: "2024-11-17",
        image: "assets/images/content/yt-695fFBSmzLY.jpg"
    }
];

const epicYouthAdsData = [
    {
        tiktokId: "7696120811987422486",
        title: "Minecraft community",
        image: "assets/images/content/tiktok-7696120811987422486.jpg",
        nl: { title: "Minecraft-community" }
    },
    {
        tiktokId: "7718890387611389206",
        title: "Fortnite duo tournament",
        image: "assets/images/content/tiktok-7718890387611389206.jpg",
        nl: { title: "Fortnite-duotoernooi" }
    },
    {
        tiktokId: "7573699629447990561",
        title: "Minecraft server",
        image: "assets/images/content/tiktok-7573699629447990561.jpg",
        nl: { title: "Minecraft-server" }
    }
];

const logosData = [
    {
        name: "Epic Youth",
        image: "assets/images/content/logo-epic-youth.png",
        url: "https://www.epicyouth.nl/"
    }
];

const visible = item => !item.hidden;

export const posts = postsData.filter(visible).sort((a, b) => b.date.localeCompare(a.date));
export const epicYouthAds = epicYouthAdsData.filter(visible);
export const logos = logosData.filter(visible);

export const formatDate = (date, locale = 'en-GB') =>
    new Date(`${date}T00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
