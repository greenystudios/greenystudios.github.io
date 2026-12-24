// The "Page text" tab: shows a project's text in the site's own style and lets you change it in place.
// Every change is made in the HTML text itself (see html-edit.mjs), the page shown is only a view of it.
import { addImage, attempt, button, h, imageUrl, pickImage, saveNow } from './admin.js';
import * as edit from './html-edit.mjs';

const STYLES = ['https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap', '/css/base/variables.css', '/css/base/global.css', '/css/components/buttons.css', '/css/pages/project-page.css', '/css/style.css', '/tools/_admin/page.css'];
const KEEP = new Set(['A', 'B', 'BR', 'CODE', 'EM', 'I', 'MARK', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'U']);
const RENAME = { B: 'strong', I: 'em' };

/** The text as clean HTML: the browser's own additions are taken out again. */
function cleanHTML(element) {
    const clone = element.cloneNode(true);
    for (const child of [...clone.querySelectorAll('*')].reverse()) {
        for (const { name } of [...child.attributes]) if (name.startsWith('data-') || name === 'style' || name.startsWith('on') || name === 'contenteditable') child.removeAttribute(name);
        if (child.classList.contains('is-selected')) child.classList.remove('is-selected');
        if (child.getAttribute('class') === '') child.removeAttribute('class');
        if (!KEEP.has(child.tagName) || (child.tagName === 'SPAN' && !child.attributes.length)) child.replaceWith(...child.childNodes);
        else if (RENAME[child.tagName]) {
            const other = clone.ownerDocument.createElement(RENAME[child.tagName]);
            other.append(...child.childNodes);
            child.replaceWith(other);
        }
    }
    return clone.innerHTML.replaceAll('&nbsp;', ' ').replace(/(<br>\s*)+$/, '');
}

export function editPage(root, { html, folder, change }) {
    let source = html;
    let selected = null;    // { id, kind, element }
    let focused = null;     // { id, element, before }: the text you are typing in
    let range = null;
    let asCode = false;
    const history = [];

    const bar = h('div', { class: 'bar' });
    const frame = h('iframe', { class: 'page', title: 'Page text' });
    const code = h('textarea', { class: 'code', 'aria-label': 'HTML', spellcheck: 'false' });
    const hint = h('p', { class: 'hint' }, 'Click a text to change it, or an image or section title for more options. Enter starts a new paragraph.');
    root.append(hint, bar, frame, code);

    const set = next => {
        if (next === source) return false;
        history.push(source);
        source = next;
        change(source);
        return true;
    };

    /** Puts typed text in the source. The page keeps its elements, so your next click still lands. */
    function commit() {
        if (!focused) return;
        const { id, element, before } = focused;
        focused = null;
        element.contentEditable = 'false';
        const text = cleanHTML(element);
        if (text === before) return;
        set(edit.setText(source, id, text));
        element.innerHTML = text;
        if (!connect()) draw();
    }

    /** Counts as changed right away; the undo step comes when you leave the text. */
    function typed() {
        fit();
        if (!focused) return;
        const text = cleanHTML(focused.element);
        change(text === focused.before ? source : edit.setText(source, focused.id, text));
    }

    /** Matches the elements on the page with those in the source, by order. */
    function connect() {
        const page = frame.contentDocument.body;
        const inSource = edit.parse(source);
        const onPage = [...page.querySelectorAll('*')];
        const same = onPage.length === inSource.length && onPage.every((element, i) => element.localName === inSource[i].tag);
        if (!same) return false;
        onPage.forEach((element, i) => {
            element.dataset.id = i;
            const kind = edit.kindOf(source, inSource[i]);
            if (kind) element.dataset.kind = kind; else delete element.dataset.kind;
        });
        if (selected?.element.isConnected) selected.id = Number(selected.element.dataset.id);
        return true;
    }

    const fit = () => {
        const page = frame.contentDocument?.body;
        if (page) frame.style.height = `${page.offsetHeight + 4}px`;
    };

    function draw(id) {
        const main = document.getElementById('main');
        const scroll = main.scrollTop;
        const page = frame.contentDocument.body;
        selected = null;
        focused = null;
        range = null;
        page.innerHTML = source;
        if (!connect()) {
            page.textContent = 'This page has HTML that can\'t be edited here. Use "Edit HTML".';
        } else {
            page.querySelectorAll('img').forEach(image => {
                const path = image.getAttribute('src');
                if (path) image.src = imageUrl(path);
                image.addEventListener('load', fit);
            });
            if (id !== undefined) select(page.querySelector(`[data-id="${id}"]`));
        }
        drawBar();
        fit();
        main.scrollTop = scroll;
    }

    function select(element) {
        frame.contentDocument.querySelectorAll('.is-selected').forEach(other => other.classList.remove('is-selected'));
        range = null;
        const target = element?.closest('[data-kind]') ?? element?.querySelector('[data-kind]');
        selected = target ? { id: Number(target.dataset.id), kind: target.dataset.kind, element: target } : null;
        target?.classList.add('is-selected');
        if (selected?.kind === 'text' && focused?.element !== target) {
            target.contentEditable = 'true';
            focused = { id: selected.id, element: target, before: cleanHTML(target) };
            target.focus();
            if (target.textContent === 'New text') frame.contentWindow.getSelection().selectAllChildren(target);
        }
    }

    /** Runs a change on the source and shows the result. The change returns { html, id }, or null for nothing. */
    function apply(work) {
        commit();
        const result = work();
        if (!result) return;
        set(result.html);
        draw(result.id);
    }

    const addPicture = () => {
        commit();
        const { id } = selected;
        pickImage(file => attempt(async () => {
            const path = await addImage(file, folder);
            apply(() => edit.insertAfter(source, id, edit.imageHTML(path, '')));
        }));
    };

    function restoreRange() {
        frame.contentWindow.focus();
        focused?.element.focus();
        if (!range) return;
        const selection = frame.contentWindow.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
    }

    function askLink() {
        const selection = frame.contentWindow.getSelection();
        if (!selection.rangeCount) return;
        range = selection.getRangeAt(0).cloneRange();
        const node = range.startContainer;
        const current = (node.nodeType === 1 ? node : node.parentElement).closest('a');
        if (selection.isCollapsed && !current) return attempt(() => { throw new Error('Select the words that should become a link first.'); });
        if (current) range.selectNodeContents(current);
        const input = h('input', { type: 'url', value: current?.getAttribute('href') ?? 'https://', 'aria-label': 'Link', class: 'grow' });
        const use = () => {
            const url = input.value.trim();
            if (url && !/^(https:\/\/[^\s"<>]+|mailto:[^\s"<>]+|[\w/-]+\.html(#[\w-]+)?)$/.test(url)) return attempt(() => { throw new Error('Use a full link that starts with https://'); });
            restoreRange();
            const page = frame.contentDocument;
            if (url) {
                const link = current ?? page.createElement('a');
                link.setAttribute('href', url);
                if (url.startsWith('https:')) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
                if (!current) {
                    const place = page.getSelection().getRangeAt(0);
                    link.append(place.extractContents());
                    place.insertNode(link);
                }
            } else current?.replaceWith(...current.childNodes);
            typed();
            drawBar();
        };
        input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); use(); } });
        bar.replaceChildren(h('label', {}, 'Link'), input, button('Use link', use), current ? button('Remove link', () => { input.value = ''; use(); }) : '', button('Cancel', () => { restoreRange(); drawBar(); }));
        input.focus();
        input.select();
    }

    function drawBar() {
        // Keeps the text selected while you press a button
        const tool = (label, work, properties) => button(label, work, { onmousedown: event => event.preventDefault(), ...properties });
        const parts = [];
        if (selected && !asCode) {
            const { id, kind } = selected;
            if (kind === 'text') {
                parts.push(tool(h('strong', {}, 'B'), () => frame.contentDocument.execCommand('bold'), { 'aria-label': 'Bold' }),
                    tool(h('em', {}, 'I'), () => frame.contentDocument.execCommand('italic'), { 'aria-label': 'Italic' }), tool('Link', askLink));
            } else {
                const isImage = kind === 'image';
                const value = isImage ? edit.unescapeText(edit.parse(source)[id].attributes.alt ?? '') : edit.getTitle(source, id);
                const input = h('input', { type: 'text', value, class: 'grow', 'aria-label': isImage ? 'Image description' : 'Section title' });
                input.addEventListener('change', () => {
                    const text = input.value.trim();
                    if (!isImage && !text) { input.value = value; return; }
                    apply(() => ({ html: isImage ? edit.setAttribute(source, id, 'alt', text) : edit.setTitle(source, id, text), id }));
                });
                parts.push(h('label', {}, isImage ? 'Description' : 'Title'), input);
                if (isImage) parts.push(button('Replace image', () => pickImage(file => attempt(async () => {
                    const path = await addImage(file, folder);
                    apply(() => ({ html: edit.setAttribute(source, id, 'src', path), id }));
                }))));
            }
            const place = edit.blockOf(source, id);
            if (place) {
                const canMove = step => Boolean(place.blocks[place.index + step]?.movable);
                const now = () => selected.id;
                parts.push(tool('↑', () => apply(() => edit.moveBlock(source, now(), -1)), { disabled: !canMove(-1), 'aria-label': 'Move up' }),
                    tool('↓', () => apply(() => edit.moveBlock(source, now(), 1)), { disabled: !canMove(1), 'aria-label': 'Move down' }),
                    tool('Delete', () => apply(() => ({ html: edit.removeBlock(source, now()) }))),
                    tool('+ Paragraph', () => apply(() => edit.insertAfter(source, now(), edit.paragraphHTML))),
                    tool('+ Image', addPicture));
            }
        }
        if (!asCode) {
            if (!selected) parts.push(button('+ Paragraph', () => apply(() => edit.insertIntro(source))));
            parts.push(button('+ Section', () => apply(() => edit.insertSection(source, selected?.id))));
        }
        parts.push(button('Undo', () => { commit(); if (!history.length) return; source = history.pop(); change(source); code.value = source; if (!asCode) draw(); }),
            button(asCode ? 'Edit on the page' : 'Edit HTML', () => { commit(); asCode = !asCode; showMode(); }));
        bar.replaceChildren(...parts);
    }

    function showMode() {
        frame.hidden = asCode;
        code.hidden = !asCode;
        hint.hidden = asCode;
        code.value = source;
        if (asCode) { selected = null; drawBar(); } else draw();
    }
    code.addEventListener('change', () => set(code.value));
    // Also counts while typing, without filling the undo list
    code.addEventListener('input', () => change(code.value));

    frame.addEventListener('load', () => {
        const page = frame.contentDocument;
        page.addEventListener('click', event => {
            event.preventDefault();
            const target = event.target.closest('[data-kind]');
            if (target && target === focused?.element) return;
            commit();
            select(target);
            drawBar();
        }, true);
        page.addEventListener('focusout', event => {
            // Going to the bar keeps the text open, so its buttons can still work on it
            if (event.target === focused?.element && !bar.matches(':hover')) commit();
        });
        page.addEventListener('paste', event => {
            event.preventDefault();
            page.execCommand('insertText', false, event.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' '));
        });
        page.addEventListener('drop', event => event.preventDefault());
        page.addEventListener('dragover', event => event.preventDefault());
        page.addEventListener('input', typed);
        page.addEventListener('keydown', event => {
            const control = event.ctrlKey || event.metaKey;
            if (control && event.key.toLowerCase() === 's') { event.preventDefault(); commit(); saveNow(); return; }
            if (event.key !== 'Enter' || !focused) return;
            event.preventDefault();
            if (event.shiftKey) page.execCommand('insertLineBreak');
            else if (edit.blockOf(source, focused.id)) apply(() => edit.insertAfter(source, selected.id, edit.paragraphHTML));
        });
        new ResizeObserver(fit).observe(page.body);
        showMode();
    }, { once: true });
    frame.srcdoc = `<!DOCTYPE html><html lang="en"><head><base href="/">${STYLES.map(href => `<link rel="stylesheet" href="${href}">`).join('')}</head><body id="dynamic-content-placeholder"></body></html>`;
}
