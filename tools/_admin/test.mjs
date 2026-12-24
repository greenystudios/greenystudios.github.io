// Checks the editor on a temporary copy of the site. Run it with: node tools/_admin/test.mjs
import assert from 'node:assert/strict';
import { cp, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, serialize } from './data-files.mjs';
import * as edit from './html-edit.mjs';
import { createAdmin } from './server.mjs';
import { validate } from './validate.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const root = await mkdtemp(join(tmpdir(), 'greeny-admin-'));
let server;
let failed = 0;
const test = async (name, work) => {
    try { await work(); console.log(`ok    ${name}`); } catch (error) { failed++; console.log(`FAIL  ${name}\n${error.stack}`); }
};
const read = file => readFile(join(root, file), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));

try {
    await cp(ROOT, root, { recursive: true, filter: path => !['.git', '.vs', 'videos', '.admin-backup'].includes(basename(path)) });
    server = createAdmin(root);
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    const { port } = server.address();
    const origin = `http://127.0.0.1:${port}`;

    // Not fetch, because that doesn't let us fake the Host header or send ../
    const request = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((done, fail) => {
        const outgoing = http.request({ host: '127.0.0.1', port, path, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, response => {
            const chunks = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('end', () => done({ status: response.statusCode, headers: response.headers, text: Buffer.concat(chunks).toString() }));
        });
        outgoing.on('error', fail);
        outgoing.end(body);
    });
    const good = { 'X-Greeny-Admin': '1', Origin: origin, 'Content-Type': 'application/json' };
    const getState = async () => JSON.parse((await request('/__admin/state', { headers: good })).text);
    const save = async (body, headers = good) => {
        const { status, text } = await request('/__admin/save', { method: 'POST', headers, body: JSON.stringify(body) });
        return { status, ...JSON.parse(text) };
    };

    await test('data files stay the same when nothing changes', async () => {
        const { sources, data } = await load(root);
        const texts = serialize(sources, data);
        for (const key of Object.keys(texts)) assert.equal(texts[key], sources[key].text, key);
        assert.ok(data.projects.some(p => p.hidden));
        assert.deepEqual(validate(data, data, path => existsSync(join(root, path))), []);
    });

    await test('special characters survive', async () => {
        const { sources, data } = await load(root);
        data.studio.intro = data.projects[0].blurb = data.games['project-parasite'].short = 'It\'s "a" \\ back\\\\slash \\" $& ]; \u00e9\u{1F41B}\u2028';
        const texts = serialize(sources, data);
        for (const key of ['projects', 'press']) await writeFile(join(root, sources[key].file ?? { projects: 'js/scripts/projects-data.js', press: 'js/scripts/press-data.js' }[key]), texts[key]);
        assert.deepEqual((await load(root)).data, data);
        for (const [key, file] of [['projects', 'js/scripts/projects-data.js'], ['press', 'js/scripts/press-data.js']]) await writeFile(join(root, file), sources[key].raw);
    });

    await test('page edits change only their own piece', async () => {
        const files = await readdir(join(root, 'assets/content/projects'));
        assert.equal(files.length, 9);
        for (const file of files) {
            const html = (await read(`assets/content/projects/${file}`)).replaceAll('\r\n', '\n');
            const all = edit.parse(html);
            const kinds = kind => all.filter(element => edit.kindOf(html, element) === kind);
            for (const element of kinds('text')) {
                const next = edit.setText(html, element.id, 'CHANGED');
                assert.equal(next.slice(0, element.openEnd), html.slice(0, element.openEnd), file);
                assert.ok(next.endsWith(html.slice(element.closeStart)), file);
                assert.equal(edit.setText(html, element.id, html.slice(element.openEnd, element.closeStart)), html, file);
            }
            for (const element of kinds('title')) {
                const next = edit.setTitle(html, element.id, 'A & B');
                assert.equal(edit.getTitle(next, element.id), 'A & B');
                assert.equal(edit.parse(next).length, all.length, file);
            }
            for (const element of kinds('image')) {
                const next = edit.setAttribute(html, element.id, 'src', 'assets/x.webp');
                assert.equal(edit.parse(next)[element.id].attributes.src, 'assets/x.webp');
                assert.equal(next.length - html.length, 'assets/x.webp'.length - element.attributes.src.length, file);
            }
            for (const element of all.filter(item => edit.kindOf(html, item))) {
                const down = edit.moveBlock(html, element.id, 1);
                if (down) assert.equal(edit.moveBlock(down.html, down.id, -1).html, html, `${file}: move there and back`);
                if (!edit.blockOf(html, element.id)) continue;
                const added = edit.insertAfter(html, element.id, edit.paragraphHTML);
                assert.equal(edit.parse(added.html)[added.id].tag, 'p');
                assert.equal(edit.removeBlock(added.html, added.id), html, `${file}: add and delete`);
            }
            const section = edit.insertSection(html);
            assert.equal(edit.parse(section.html)[section.id].attributes.class, 'expandable-container');
            assert.equal(edit.removeBlock(section.html, section.id), html, `${file}: add and delete a section`);
        }
    });

    await test('strangers are refused', async () => {
        const state = await getState();
        const body = { hashes: state.hashes, data: state.data };
        assert.equal((await request('/__admin/state', { headers: { ...good, Host: `evil.example:${port}` } })).status, 403);
        assert.equal((await request('/index.html', { headers: { Host: 'evil.example' } })).status, 403);
        assert.equal((await request('/__admin/state')).status, 403);
        assert.equal((await save(body, { ...good, Origin: 'https://evil.example' })).status, 403);
        assert.equal((await save(body, { ...good, Origin: 'null' })).status, 403);
        assert.equal((await save(body, { 'Content-Type': 'application/json', Origin: origin })).status, 403);
        assert.equal((await save(body, { ...good, 'Content-Type': 'text/plain' })).status, 415);
        assert.equal((await request('/__admin/save', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).status, 403);
        assert.equal((await request('/index.html')).headers['access-control-allow-origin'], undefined);
    });

    await test('files outside the site stay private', async () => {
        for (const path of ['/.gitignore', '/.git/config', '/%2e%2e/secret', '/..%2f..%2fsecret', '/assets/..%5c..%5csecret', '/C:%5cWindows%5cwin.ini', '/%2egitignore', '/%', '/tools']) {
            assert.ok([400, 404].includes((await request(path)).status), path);
        }
        assert.equal((await request('/')).status, 200);
        assert.equal((await request('/tools/_admin/')).status, 200);
    });

    const png = await readFile(join(root, 'assets/images/project-parasite/cover.png'), 'base64');

    await test('bad uploads are refused', async () => {
        const { hashes, data } = await getState();
        const paths = ['../x.png', 'assets/images/../../x.png', 'js/scripts/x.png', 'assets/images/content/x.svg', 'assets/images/content/x.html', 'assets/images/icons/x.png', 'assets/images/og/unknown.jpg', 'assets/images/content/.x.png'];
        for (const path of paths) {
            data.logos[0].image = path;
            assert.equal((await save({ hashes, data, uploads: { [path]: png } })).status, 400, path);
        }
        const fake = 'assets/images/content/fake.png';
        data.logos[0].image = fake;
        assert.equal((await save({ hashes, data, uploads: { [fake]: Buffer.from('<script>').toString('base64') } })).status, 400);
        const other = 'assets/images/content/fake.jpg';
        data.logos[0].image = other;
        assert.equal((await save({ hashes, data, uploads: { [other]: png } })).status, 400);
        const exists = 'assets/images/project-parasite/cover.png';
        data.logos[0].image = exists;
        assert.equal((await save({ hashes, data, uploads: { [exists]: png } })).status, 409);
    });

    await test('mistakes are explained and nothing is saved', async () => {
        const { hashes, data } = await getState();
        const before = await read('js/scripts/projects-data.js');
        const wrong = [
            d => { d.projects[0].title = ''; },
            d => { d.projects[0].title = 'a "b"'; },
            d => { d.projects[0].blurb = '<img src=x onerror=alert(1)>'; },
            d => { d.projects[0].slug = d.projects[1].slug; },
            d => { d.projects[0].slug = '../x'; },
            d => { d.projects[0].discordLink = 'javascript:alert(1)'; },
            d => { d.projects[0].banner = 'assets/nope.webp'; },
            d => { d.projects[0].pressKit = true; },
            d => { d.projects.pop(); },
            d => { d.kits.studio.zip = 'index.html'; },
            d => { d.kits.studio.assets[0].file = 'assets/../.gitignore'; },
            d => { d.kits.studio.assets[0].group = '../x'; },
            d => { d.studio.facts[0][1] = '<a href="https://x.y" onclick="x">x</a>'; },
            d => { d.ads[0].tiktokId = 'x'; },
            d => { d.projects[0].colors = [{ name: 'Red', hex: 'red' }]; },
            d => { d.projects[0].colors = [{ name: '', hex: '#c21a1a' }]; },
            d => { d.projects[0].colors = [{ name: 'Red', hex: '#c21a1a', use: 'button' }, { name: 'Blue', hex: '#1a1ac2', use: 'button' }]; },
            d => { d.projects[0].colors = [{ name: 'Black', hex: '#111111', use: 'text' }]; },
        ];
        for (const work of wrong) {
            const changed = clone(data);
            work(changed);
            const result = await save({ hashes, data: changed });
            assert.equal(result.status, 422, String(work));
            assert.ok(result.problems.length);
        }
        assert.equal(await read('js/scripts/projects-data.js'), before);
    });

    await test('saving without changes writes nothing', async () => {
        const { hashes, data, content } = await getState();
        const result = await save({ hashes, data, content });
        assert.equal(result.status, 200);
        assert.deepEqual([result.changed, result.removed, result.backup], [[], [], null]);
    });

    await test('texts and images are saved, with a backup', async () => {
        const { hashes, data, content } = await getState();
        const p = data.projects.find(project => project.slug === 'project-parasite');
        const file = 'assets/content/projects/project-parasite.html';
        const old = await read(file);
        const image = 'assets/images/project-parasite/new-cover.png';
        p.blurb = 'A new blurb.';
        p.banner = image;
        data.ads.push({ tiktokId: '7000000000000000001', title: 'New ad', image });
        const paragraph = edit.parse(content[p.slug]).find(element => element.tag === 'p');
        const html = edit.setText(content[p.slug], paragraph.id, 'New text');
        const result = await save({ hashes, data, content: { [p.slug]: html }, uploads: { [image]: png, 'assets/images/content/unused.png': png } });
        assert.equal(result.status, 200, JSON.stringify(result));
        assert.ok(result.builds.every(build => build.ok), JSON.stringify(result.builds));
        assert.ok((await read('project-parasite.html')).includes('content="A new blurb."'));
        assert.ok((await read('tools/update-stats.mjs')).includes("'7000000000000000001'"));
        assert.ok(existsSync(join(root, image)) && !existsSync(join(root, 'assets/images/content/unused.png')));
        assert.equal(await read(`${result.backup}/${file}`), old);
        const text = await read(file);
        assert.ok(text.includes('New text') && !/[^\r]\n/.test(text) === !/[^\r]\n/.test(old), 'line endings');

        assert.equal((await save({ hashes, data })).status, 409, 'an old copy can\'t overwrite newer files');
    });

    await test('removed screenshots leave the zip', async () => {
        const { hashes, data } = await getState();
        const p = data.projects.find(project => project.slug === 'project-parasite');
        const zip = (await stat(join(root, data.kits[p.slug].zip))).size;
        const [{ original, image }] = p.screenshots.splice(0, 1);
        const result = await save({ hashes, data });
        assert.equal(result.status, 200, JSON.stringify(result));
        assert.deepEqual(result.removed.sort(), [original, image].sort());
        assert.ok(!existsSync(join(root, original)) && existsSync(join(root, result.backup, original)));
        assert.ok((await stat(join(root, data.kits[p.slug].zip))).size < zip);
        assert.ok(result.changed.includes(data.kits[p.slug].zip));
    });

    await test('a new project gets its page, and hiding deletes it', async () => {
        const { hashes, data } = await getState();
        const p = { ...clone(data.projects[0]), title: 'Test Game', slug: 'test-game', pressKit: true, features: [{ title: 'A', text: 'B' }], date: '2026-02-03' };
        data.projects.push(p);
        data.games['test-game'] = { intro: 'a', short: 'b', long: ['c'], releaseDate: '', price: '', credits: [['x', 'y']] };
        data.kits['test-game'] = { zip: 'assets/press/test-game-press-kit.zip', screenshots: 'assets/images/test-game/screenshots', assets: [] };
        const first = await save({ hashes, data, content: { 'test-game': edit.newPageHTML('Test Game') } });
        assert.equal(first.status, 200, JSON.stringify(first));
        for (const file of ['test-game.html', 'press-test-game.html', 'assets/content/projects/test-game.html', 'assets/press/test-game-press-kit.zip']) assert.ok(existsSync(join(root, file)), file);

        const next = first.state;
        next.data.projects.find(project => project.slug === 'test-game').hidden = true;
        const second = await save({ hashes: next.hashes, data: next.data });
        assert.equal(second.status, 200, JSON.stringify(second));
        for (const file of ['test-game.html', 'press-test-game.html']) assert.ok(!existsSync(join(root, file)), file);
        assert.ok(!(await read('sitemap.xml')).includes('test-game'));
        for (const file of ['project.html', 'press.html', 'index.html', '404.html', 'project-parasite.html']) assert.ok(existsSync(join(root, file)), file);
    });
} finally {
    server?.close();
    await rm(root, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : '\nAll good');
process.exitCode = failed ? 1 : 0;
