// Finds the editable pieces in a page's HTML and changes only those, so comments and layout of the rest stay
// as they were. Works on the text itself; used by the editor in the browser and by test.mjs.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title', 'iframe']);
const INLINE = new Set(['a', 'b', 'br', 'code', 'em', 'i', 'mark', 's', 'small', 'span', 'strong', 'sub', 'sup', 'u']);
const TEXT = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'figcaption', 'blockquote', 'td', 'th', 'dt', 'dd', 'a', 'div']);
const CLOSES_P = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'dl', 'table', 'section', 'figure', 'blockquote', 'pre', 'hr']);
const CONTAINERS = ['text-wrapper', 'contributions', 'expandable-content'];

const TOKEN = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTRIBUTE = /([^\s=/"'>]+)(?:(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'>]+))?/g;

export const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export const escapeAttribute = text => escapeText(text).replaceAll('"', '&quot;');
export const unescapeText = text => text.replace(/&(quot|lt|gt|#39|amp);/g, (_, name) => ({ quot: '"', lt: '<', gt: '>', '#39': "'", amp: '&' }[name]));

/** Every element in document order (its index is its id), with its place in the text. Reads tags like a browser. */
export function parse(html) {
    const elements = [];
    const open = [];
    const close = (count, at, end, explicit) => {
        while (open.length > count) {
            const element = open.pop();
            Object.assign(element, { closeStart: at, end: open.length === count ? end : at, closed: explicit && open.length === count });
        }
    };
    TOKEN.lastIndex = 0;
    for (let match; (match = TOKEN.exec(html));) {
        const [token, slash, name, rest] = match;
        if (!name) continue; // a comment
        const tag = name.toLowerCase();
        const start = match.index;
        const after = start + token.length;
        if (slash) {
            const index = open.map(element => element.tag).lastIndexOf(tag);
            if (index >= 0) close(index, start, after, true);
            else if (tag === 'p') { // browsers make an empty paragraph of a loose </p>
                const element = { id: elements.length, tag, attributes: {}, start, openEnd: after, closeStart: after, end: after, closed: false, parent: open.at(-1) ?? null, children: [] };
                element.parent?.children.push(element);
                elements.push(element);
            }
            continue;
        }
        if (CLOSES_P.has(tag)) {
            const index = open.map(element => element.tag).lastIndexOf('p');
            if (index >= 0) close(index, start, start, false);
        }
        const attributes = {};
        for (const [, key, , value = ''] of rest.matchAll(ATTRIBUTE)) attributes[key.toLowerCase()] ??= value.replace(/^(["'])([\s\S]*)\1$/, '$2');
        const element = { id: elements.length, tag, attributes, start, openEnd: after, closeStart: after, end: after, closed: true, parent: open.at(-1) ?? null, children: [] };
        element.parent?.children.push(element);
        elements.push(element);
        if (VOID.has(tag)) continue;
        open.push(element);
        if (RAW.has(tag)) {
            const closing = html.toLowerCase().indexOf(`</${tag}`, after);
            if (closing >= 0) TOKEN.lastIndex = closing;
        }
    }
    close(0, html.length, html.length, false);
    return elements;
}

const hasClass = (element, name) => (element?.attributes.class ?? '').split(/\s+/).includes(name);
const onlyInline = element => element.children.every(child => INLINE.has(child.tag) && onlyInline(child));
const ownText = (html, element) => {
    let text = '';
    let at = element.openEnd;
    for (const child of element.children) { text += html.slice(at, child.start); at = child.end; }
    return (text + html.slice(at, element.closeStart)).replace(/<!--[\s\S]*?-->/g, '');
};

/** What a visitor of the editor can do with an element: 'text', 'title', 'image' or null. */
export function kindOf(html, element) {
    if (element.tag === 'img') return hasClass(element, 'expand-icon') || hasClass(element, 'snippet-icon') ? null : 'image';
    if (hasClass(element, 'expandable-button')) return 'title';
    if (!TEXT.has(element.tag) || !element.closed || !onlyInline(element)) return null;
    for (let parent = element.parent; parent; parent = parent.parent) if (kindOf(html, parent) === 'text') return null;
    if (element.tag === 'div' || element.tag === 'a') return ownText(html, element).trim() ? 'text' : null;
    return 'text';
}

const splice = (html, start, end, text) => html.slice(0, start) + text + html.slice(end);

/** Changes the inside of a text, and keeps the line breaks around it. */
export function setText(html, id, inner) {
    const element = parse(html)[id];
    const old = html.slice(element.openEnd, element.closeStart);
    const [before] = old.match(/^\s*/);
    const after = old.trim() ? old.match(/\s*$/)[0] : '';
    return splice(html, element.openEnd, element.closeStart, before + inner.trim() + after);
}

function titleRange(html, element) {
    let at = element.openEnd;
    for (const end of [...element.children.map(child => child.start), element.closeStart]) {
        const text = html.slice(at, end);
        if (text.trim()) {
            const start = at + text.match(/^\s*/)[0].length;
            return [start, start + text.trim().length];
        }
        at = element.children.find(child => child.start === end)?.end ?? end;
    }
    return [element.openEnd, element.openEnd];
}

export const getTitle = (html, id) => unescapeText(html.slice(...titleRange(html, parse(html)[id]))).replace(/\s+/g, ' ');
export const setTitle = (html, id, title) => splice(html, ...titleRange(html, parse(html)[id]), escapeText(title));

export function setAttribute(html, id, name, value) {
    const element = parse(html)[id];
    const offset = element.start + 1 + element.tag.length;
    const text = html.slice(offset, element.openEnd - 1);
    for (const match of text.matchAll(ATTRIBUTE)) {
        if (match[1].toLowerCase() !== name) continue;
        return splice(html, offset + match.index, offset + match.index + match[0].length, `${match[1]}="${escapeAttribute(value)}"`);
    }
    return splice(html, offset, offset, ` ${name}="${escapeAttribute(value)}"`);
}

const isContainer = element => CONTAINERS.some(name => hasClass(element, name));

/** A comment behind a closing tag, like <!-- contributions -->, belongs to that element. */
const withComment = (html, end) => end + html.slice(end).match(/^(?:[ \t]*<!--(?:(?!-->)[^\n])*-->)*/)[0].length;

/** The parts of a container that move as one. A code snippet button belongs with the empty box under it. */
function blocksOf(html, container) {
    const blocks = [];
    for (const child of container.children) {
        const last = blocks.at(-1);
        if (hasClass(child, 'expandable-content') && last && hasClass(last.first, 'expandable-button')) last.end = withComment(html, child.end);
        else blocks.push({ first: child, start: child.start, end: withComment(html, child.end), movable: child.closed });
    }
    return blocks;
}

/** The block an element is in: { block, blocks, index }, or null when it can't be moved. */
export function blockOf(html, id) {
    for (let element = parse(html)[id]; element?.parent; element = element.parent) {
        if (!isContainer(element.parent)) continue;
        const blocks = blocksOf(html, element.parent);
        const index = blocks.findIndex(block => element.start >= block.start && element.start < block.end);
        return blocks[index].movable ? { block: blocks[index], blocks, index } : null;
    }
    return null;
}

/** Swaps a block with its neighbour. Returns { html, id } with the element's new id, or null at the edge. */
export function moveBlock(html, id, step) {
    const found = blockOf(html, id);
    const other = found?.blocks[found.index + step];
    if (!other?.movable) return null;
    const [a, b] = step < 0 ? [other, found.block] : [found.block, other];
    const [first, middle, second] = [html.slice(a.start, a.end), html.slice(a.end, b.start), html.slice(b.start, b.end)];
    const next = html.slice(0, a.start) + second + middle + first + html.slice(b.end);
    const position = parse(html)[id].start - found.block.start + (step < 0 ? a.start : a.start + second.length + middle.length);
    return { html: next, id: parse(next).find(element => element.start === position).id };
}

/** Deletes a block with its own line. */
export function removeBlock(html, id) {
    const { block } = blockOf(html, id);
    const before = html.slice(0, block.start).match(/\n?[ \t]*$/)[0];
    const alone = /^[ \t]*(\n|$)/.test(html.slice(block.end));
    return splice(html, block.start - (alone ? before.length : 0), block.end, '');
}

const indentAt = (html, position) => html.slice(0, position).match(/(?:^|\n)([ \t]*)[^\n]*$/)[1];
const indented = (text, indent) => text.replaceAll('\n', `\n${indent}`);
const newId = (html, position) => parse(html).find(element => element.start >= position)?.id;

function insertAt(html, position, indent, text) {
    const next = splice(html, position, position, `\n${indent}${indented(text, indent)}`);
    return { html: next, id: newId(next, position) };
}

export const paragraphHTML = '<p>New text</p>';
export const imageHTML = (src, alt) => `<img src="${escapeAttribute(src)}" onclick="openOverlay(this)" alt="${escapeAttribute(alt)}">`;
export const sectionHTML = `<div class="expandable-container">
    <button class="expandable-button" onclick="toggleContent(this)">
        New section
        <img class="expand-icon" src="assets/images/icons/arrow-down.png" alt="">
    </button>
    <div class="expandable-content">
        <p>New text</p>
    </div>
</div>`;

/** Adds a block under the one the element is in. On a section's title it goes to the top of that section. */
export function insertAfter(html, id, text) {
    const element = parse(html)[id];
    const content = hasClass(element.parent, 'expandable-container') && hasClass(element, 'expandable-button')
        && element.parent.children.find(child => hasClass(child, 'expandable-content'));
    if (content) return insertAt(html, content.openEnd, `${indentAt(html, content.start)}    `, text);
    const found = blockOf(html, id);
    return found && insertAt(html, found.block.end, indentAt(html, found.block.start), text);
}

/** Adds an expandable section: after the one the element is in, or else as the last one. */
export function insertSection(html, id) {
    const elements = parse(html);
    for (let element = elements[id]; element; element = element.parent) {
        if (hasClass(element, 'expandable-container') && element.closed) return insertAt(html, withComment(html, element.end), indentAt(html, element.start), sectionHTML);
    }
    const list = elements.find(element => hasClass(element, 'contributions'));
    const last = list?.children.filter(child => child.closed && (hasClass(child, 'expandable-container') || child.tag === 'h2')).at(-1);
    if (last) return insertAt(html, withComment(html, last.end), indentAt(html, last.start), sectionHTML);
    if (list) return insertAt(html, list.openEnd, `${indentAt(html, list.start)}    `, sectionHTML);
    const text = `${html.trimEnd()}\n\n<div class="contributions">\n    <h2>How We Made It</h2>\n</div>\n`;
    return insertSection(text);
}

/** Adds a paragraph to the introduction, also when there is nothing to select yet. */
export function insertIntro(html) {
    const wrapper = parse(html).find(element => hasClass(element, 'text-wrapper'));
    if (wrapper) return insertAt(html, wrapper.openEnd, `${indentAt(html, wrapper.start)}    `, paragraphHTML);
    return { html: `<div class="text-wrapper">\n    ${paragraphHTML}\n</div>\n\n${html}`, id: 1 };
}

export const newPageHTML = title => `<div class="text-wrapper">
    <p>${escapeText(title)} is a new project. Write what it is about here.</p>
</div>

<div class="contributions">
    <h2>How We Made It</h2>
</div>
`;
