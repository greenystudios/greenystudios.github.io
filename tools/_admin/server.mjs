// The website editor. Start it with "Open admin.cmd", or: node tools/_admin/server.mjs
// It runs on this computer only and saves to the project folder. Nothing goes online until you push.
//
// Other websites open in the browser could try to talk to this server. So it listens on 127.0.0.1, only answers
// requests for its own address, and only saves when the request has this page's origin and a custom header.
import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, contentFile, hash, load, readText, serialize } from './data-files.mjs';
import { validate } from './validate.mjs';

const HOST = '127.0.0.1';
const FIRST_PORT = 4173;
const MAX_REQUEST = 300e6;
const MAX_IMAGE = 50e6;
const BACKUPS = '.admin-backup';
const ADMIN = '/tools/_admin/';

const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.webm': 'video/webm',
    '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.zip': 'application/zip', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
    '.cs': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
};
// Blocks inline scripts in the editor, also those in the page texts it shows
const ADMIN_POLICY = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
    "img-src 'self' blob: data:", "media-src 'self'", 'frame-src https://www.youtube-nocookie.com', "object-src 'none'", "base-uri 'self'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

const UPLOAD = /^assets\/images\/([a-z0-9-]+)\/(screenshots\/(?:web\/)?)?([A-Za-z0-9][\w.-]*)\.(png|jpe?g|webp|gif)$/;

class Refused extends Error {
    constructor(status, message, details = {}) { super(message); Object.assign(this, { status, details }); }
}

/** The kind of image the bytes really are, whatever the file is called. */
function imageType(bytes) {
    const text = (from, to) => bytes.toString('latin1', from, to);
    if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
    if (text(0, 3) === '\xff\xd8\xff') return 'jpg';
    if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
    if (/^GIF8[79]a/.test(text(0, 6))) return 'gif';
    return null;
}

async function listImages(root, folder = 'assets/images') {
    const entries = await readdir(join(root, folder), { withFileTypes: true });
    const lists = await Promise.all(entries.map(entry => {
        const path = `${folder}/${entry.name}`;
        return entry.isDirectory() ? listImages(root, path) : [path];
    }));
    return lists.flat();
}

const run = (command, args, cwd) => new Promise(done => {
    execFile(command, args, { cwd, timeout: 120_000, windowsHide: true }, (error, stdout, stderr) => {
        done({ ok: !error, output: `${stdout}${stderr}`.trim() || error?.message || '' });
    });
});

async function readState(root) {
    const { sources, data } = await load(root);
    const content = {};
    const hashes = {};
    for (const [key, file] of Object.entries(FILES)) hashes[file] = hash(sources[key].raw);
    for (const key of data.projects.flatMap(({ slug }) => [slug, `nl/${slug}`])) {
        const file = contentFile(key);
        if (!existsSync(join(root, file))) continue;
        const { raw, text } = await readText(root, file);
        content[key] = text;
        hashes[file] = hash(raw);
    }
    return { data, content, hashes, images: await listImages(root) };
}

function readUploads(uploads, data, wanted) {
    const folders = new Set(['content', 'press', 'og', ...data.projects.map(p => p.slug)]);
    const files = new Map();
    for (const [path, base64] of Object.entries(uploads)) {
        const [, folder, , name, extension] = path.match(UPLOAD) ?? [];
        if (!folder || !folders.has(folder) || path.includes('..')) throw new Refused(400, `Images can't be saved as ${path}`);
        const isPreview = folder === 'og';
        if (isPreview && !(extension === 'jpg' && data.projects.some(p => p.slug === name))) throw new Refused(400, `Not a preview image of a project: ${path}`);
        if (!isPreview && !wanted.includes(path)) continue; // picked, but replaced by another one before saving
        const bytes = Buffer.from(String(base64), 'base64');
        if (bytes.length > MAX_IMAGE) throw new Refused(400, `${path} is larger than ${MAX_IMAGE / 1e6} MB`);
        if (imageType(bytes) !== extension.replace('jpeg', 'jpg')) throw new Refused(400, `${path} is not a real ${extension.toUpperCase()} image`);
        files.set(path, bytes);
    }
    return files;
}

async function save(root, { hashes, data, content = {}, uploads = {} }) {
    if (!hashes || !data || typeof content !== 'object' || typeof uploads !== 'object') throw new Refused(400, 'The request is incomplete');
    const { sources, data: before } = await load(root);
    const slugs = new Set(data.projects.map(p => p.slug));

    // 1. Nothing may have changed since the editor read the files
    const pages = {};
    for (const [key, html] of Object.entries(content)) {
        const slug = key.replace(/^nl\//, '');
        if (!slugs.has(slug) || !/^[a-z0-9-]+$/.test(slug) || typeof html !== 'string') throw new Refused(400, `Unknown page: ${key}`);
        const file = contentFile(key);
        pages[file] = { html, source: existsSync(join(root, file)) ? await readText(root, file) : null };
    }
    const changedElsewhere = [
        ...Object.entries(FILES).filter(([key, file]) => hashes[file] !== hash(sources[key].raw)).map(([, file]) => file),
        ...Object.entries(pages).filter(([file, { source }]) => hashes[file] !== (source ? hash(source.raw) : undefined)).map(([file]) => file),
    ];
    if (changedElsewhere.length) throw new Refused(409, 'These files were changed outside the editor, so nothing was saved.', { files: changedElsewhere });

    // 2. The data and the images have to be right
    for (const p of data.projects) p.dataTags = (p.tags ?? []).join(' ');
    const everything = JSON.stringify(data) + Object.values(content).join('\n');
    const files = readUploads(uploads, data, everything);
    const problems = validate(data, before, path => files.has(path) || existsSync(join(root, path)));
    if (problems.length) throw new Refused(422, 'Some things need fixing first. Nothing was saved.', { problems });
    for (const path of files.keys()) {
        if (!path.startsWith('assets/images/og/') && existsSync(join(root, path))) throw new Refused(409, `${path} already exists. Pick the image again.`);
    }

    // 3. Only what is different gets written, and the old version is kept
    const writes = new Map(files);
    const withEndings = (text, source) => source?.windows ? text.replaceAll('\n', '\r\n') : text;
    const texts = serialize(sources, data);
    for (const [key, file] of Object.entries(FILES)) if (texts[key] !== sources[key].text) writes.set(file, withEndings(texts[key], sources[key]));
    for (const [file, { html, source }] of Object.entries(pages)) {
        const text = html.replaceAll('\r\n', '\n');
        if (text !== source?.text) writes.set(file, withEndings(text, source));
    }

    // The zip tool packs the whole screenshots folder, so removed ones have to leave it
    const allPages = await Promise.all(before.projects.flatMap(p => [p.slug, `nl/${p.slug}`]).map(key => content[key] ?? readText(root, contentFile(key)).then(({ text }) => text, () => '')));
    const inUse = everything + allPages.join('\n');
    const removed = before.projects.flatMap(p => (p.screenshots ?? []).flatMap(s => [s.image, s.original])
        .filter(path => path?.startsWith(`assets/images/${p.slug}/screenshots/`) && !path.includes('..') && !inUse.includes(path) && existsSync(join(root, path))));

    const backup = `${BACKUPS}/${new Date().toISOString().slice(0, 23).replace('T', '_').replace(/[:.]/g, '-')}`;
    for (const file of [...writes.keys(), ...removed]) {
        if (!existsSync(join(root, file))) continue;
        await mkdir(dirname(join(root, backup, file)), { recursive: true });
        await copyFile(join(root, file), join(root, backup, file));
    }
    // Images go first, so a page never points to one that isn't there yet
    for (const [file, value] of writes) {
        await mkdir(dirname(join(root, file)), { recursive: true });
        const temporary = join(root, `${file}.tmp`);
        await writeFile(temporary, value);
        await rename(temporary, join(root, file));
    }
    for (const file of removed) {
        const target = join(root, backup, file);
        await rename(join(root, file), target);
    }

    // 4. Generated files
    const changed = [...writes.keys()];
    const builds = [];
    if (changed.length || removed.length) {
        builds.push({ name: 'Pages', ...await run(process.execPath, ['tools/build-pages.mjs'], root) });
        const packed = new Set(Object.values(data.kits).flatMap(kit => kit.assets.map(asset => asset.file)));
        if ([...changed, ...removed].some(file => file === FILES.kits || file.includes('/screenshots/') || packed.has(file))) {
            builds.push({ name: 'Press kit downloads', ...await run('python', ['tools/build_press_zips.py'], root) });
        }
    }
    const built = builds.flatMap(({ output }) => [...output.matchAll(/^(?:written|deleted) +(\S+)/gm)]
        .map(([, name]) => name.endsWith(':') ? data.kits[name.slice(0, -1)].zip : name));
    return { changed: [...new Set([...changed, ...built])], removed, builds, backup: existsSync(join(root, backup)) ? backup : null, state: await readState(root) };
}

async function readBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_REQUEST) throw new Refused(413, 'This is too much at once. Save with fewer images.');
        chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new Refused(400, 'The request is not valid JSON'); }
}

async function serveFile(root, path, response) {
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(root, `.${path}`);
    const hidden = path.split('/').some(part => part.startsWith('.'));
    if (hidden || /[\\:\0]/.test(path) || !file.startsWith(root + sep) || !(await stat(file).catch(() => null))?.isFile()) throw new Refused(404, 'Not found');
    response.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
    if (path.startsWith(ADMIN)) response.setHeader('Content-Security-Policy', ADMIN_POLICY);
    response.end(await readFile(file));
}

/** Missing pages look like they do online. Files and the editor's own requests keep the short answer. */
async function servedNotFound(root, request, response, error) {
    if (error.status !== 404 || request.method !== 'GET' || !request.headers.accept?.includes('text/html')) return false;
    if (request.url.startsWith(ADMIN) || request.url.startsWith('/__admin/')) return false;
    const page = await readFile(join(root, '404.html')).catch(() => null);
    if (!page) return false;
    response.writeHead(404, { 'Content-Type': TYPES['.html'] });
    response.end(page);
    return true;
}

export function createAdmin(folder) {
    const root = resolve(folder);
    let queue = Promise.resolve(); // one save at a time

    const server = createServer(async (request, response) => {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('X-Frame-Options', 'SAMEORIGIN');
        response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        const json = (status, value) => {
            response.writeHead(status, { 'Content-Type': TYPES['.json'] });
            response.end(JSON.stringify(value));
        };
        try {
            const address = `${HOST}:${server.address().port}`;
            if (request.headers.host !== address) throw new Refused(403, 'Wrong address');
            const path = decodeURIComponent(new URL(request.url, `http://${address}`).pathname);

            if (path.startsWith('/__admin/')) {
                if (request.headers['x-greeny-admin'] !== '1') throw new Refused(403, 'Only the editor can do this');
                if (path === '/__admin/state' && request.method === 'GET') return json(200, await readState(root));
                if (path === '/__admin/save' && request.method === 'POST') {
                    if (request.headers.origin !== `http://${address}`) throw new Refused(403, 'Only the editor can do this');
                    if (!request.headers['content-type']?.startsWith('application/json')) throw new Refused(415, 'Expected JSON');
                    const body = await readBody(request);
                    const result = queue.then(() => save(root, body));
                    queue = result.catch(() => {});
                    return json(200, await result);
                }
                throw new Refused(404, 'Not found');
            }
            if (request.method !== 'GET' && request.method !== 'HEAD') throw new Refused(405, 'Not possible');
            await serveFile(root, path, response);
        } catch (error) {
            if (await servedNotFound(root, request, response, error)) return;
            const known = error instanceof Refused || error instanceof URIError;
            if (!known) console.error(error);
            json(known ? error.status ?? 400 : 500, { error: error.message, ...error.details });
        }
    });
    return server;
}

function listen(server, port) {
    return new Promise((done, fail) => {
        server.once('error', fail);
        server.listen(port, HOST, () => { server.off('error', fail); done(server.address().port); });
    });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const server = createAdmin(fileURLToPath(new URL('../../', import.meta.url)));
    let port = FIRST_PORT;
    for (;;) {
        try { await listen(server, port); break; } catch (error) {
            if (error.code !== 'EADDRINUSE' || port >= FIRST_PORT + 20) throw error;
            port++;
        }
    }
    const url = `http://${HOST}:${port}${ADMIN}`;
    console.log(`\n  Greeny Studios editor: ${url}\n\n  Keep this window open while you edit. Close it to stop.\n`);
    if (!process.argv.includes('--no-open')) {
        const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
        spawn(command, args, { stdio: 'ignore', windowsHide: true }).on('error', () => {});
    }
}
