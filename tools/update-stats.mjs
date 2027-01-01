// Updates assets/data/stats.json with the current view and follower counts.
// Run it with: node tools/update-stats.mjs   (Node 18 or newer, no packages needed)
// GitHub runs it every week, see .github/workflows/update-stats.yml.
//
// These are public pages, not official APIs. When a source blocks us or changes its page,
// its last known number stays in place.
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../assets/data/stats.json', import.meta.url);
const TIMEOUT = 10_000;
const AT_ONCE = 4;

// Every Epic Youth ad Greeny made, also the ones that are not shown on the site.
const TIKTOK_IDS = [
    '7718890387611389206',
    '7696120811987422486',
    '7693917588535004419',
    '7678688060384578838',
    '7676101663949720854',
    '7659694431326571808',
    '7573699629447990561',
    '7530743911195610390',
    '7523192456142163222',
    '7523188571767999746',
    '7512504826597559584',
    '7261350277784030490',
    '7261348452758506779',
    '7258338782481599770',
];

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
    'Accept-Language': 'en',
};

async function get(url, headers = {}) {
    const response = await fetch(url, { headers: { ...HEADERS, ...headers }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
}

/** "94,766" -> 94766, "1.31K" -> 1310 */
function toNumber(text) {
    const [, digits, unit] = text.match(/^([\d.,]+)([KMB]?)$/i) ?? [];
    if (!digits) return NaN;
    return Math.round(Number(digits.replaceAll(',', '')) * ({ K: 1e3, M: 1e6, B: 1e9 }[unit.toUpperCase()] ?? 1));
}

function find(text, pattern) {
    const match = text.match(pattern);
    if (!match) throw new Error('number not found on the page');
    return toNumber(match[1]);
}

let youtubePage; // holds both the views and the subscribers, so it is only read once
const youtube = () => youtubePage ??= get('https://www.youtube.com/@GreenyGameDev/about', { Cookie: 'SOCS=CAI' });

// Where each number lives in stats.json, and how to read it
const sources = [
    { group: 'views', key: 'youtube', read: async () => find(await youtube(), /"viewCountText":"([\d.,]+[KMB]?) views?"/) },
    { group: 'followers', key: 'youtube', read: async () => find(await youtube(), /"subscriberCountText":"([\d.,]+[KMB]?) subscribers?"/) },
    { group: 'followers', key: 'instagram', read: async () => find(await get('https://www.instagram.com/greenygamedev/'), /property="og:description" content="([\d.,]+[KMB]?) Followers/) },
    { group: 'followers', key: 'discord', read: async () => JSON.parse(await get('https://discord.com/api/v10/invites/ePzPrk7P5m?with_counts=true')).approximate_member_count },
    ...TIKTOK_IDS.map(id => ({
        group: 'tiktok',
        key: id,
        read: async () => {
            const page = await get(`https://www.tiktok.com/@epicyouthnl/video/${id}`);
            // The page also lists other videos, so start reading at this one
            const start = page.indexOf(`"itemStruct":{"id":"${id}"`);
            if (start < 0) throw new Error('video not found on the page');
            return find(page.slice(start), /"playCount":"?(\d+)/);
        },
    })),
];

const stats = JSON.parse(await readFile(FILE, 'utf8'));
const before = JSON.stringify(stats);
const groups = { views: stats.views, followers: stats.followers, tiktok: stats.views.tiktok };
let failed = 0;

async function update({ group, key, read }) {
    const old = groups[group][key];
    try {
        const count = await read();
        if (!Number.isInteger(count) || count <= 0) throw new Error(`not a usable number: ${count}`);
        if (old && count < old / 2) throw new Error(`${count} is less than half of the last number`);
        groups[group][key] = count;
        console.log(`ok      ${group} ${key}: ${old ?? '-'} -> ${count}`);
    } catch (error) {
        failed++;
        console.warn(`KEPT    ${group} ${key}: ${old ?? '-'} (${error.message})`);
    }
}

const queue = [...sources];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) await update(queue.shift());
}));

console.log(`${sources.length - failed} of ${sources.length} numbers read.`);
if (failed === sources.length) {
    console.error('Every source failed, so nothing was updated.');
    process.exitCode = 1;
} else if (JSON.stringify(stats) !== before) {
    stats.updated = new Date().toISOString().slice(0, 10);
    await writeFile(FILE, JSON.stringify(stats, null, 2) + '\n');
}
