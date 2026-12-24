// The seasonal particles collect on every element with data-collect: a layer of snow, a heap of small hearts.
// What collects is the "pile" of a season in seasonal-overlay.js. Hovering or focusing the element shakes some off.
// The pile is a canvas inside the element, so it moves along with it. What still falls is drawn on the overlay.
const FILL_TIME = 90;        // seconds until a pile is about full
const HEIGHT_SNOW = [10, 16];   // px, on buttons and on anything larger
const HEIGHT_PIECES = [15, 22];
const LARGE = 90;            // px high, from here it counts as larger
const COLUMN = 3;            // px, the height of the pile is kept per column
const OVERHANG = 3;          // px that snow hangs over the edge
const FALL = 70;             // px above the pile where its own particles appear
const SHAKE = 0.4;           // share that falls off
const SHAKE_PAUSE = 1000;    // ms
const GRAVITY = 520;
const LOOSE_LIFE = 1.3;      // seconds

const TURN = Math.PI * 2;
const between = (min, max) => min + Math.random() * (max - min);
const pick = list => list[Math.floor(Math.random() * list.length)];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** config: { snow: true } for a layer, or { shapes: [{ share, draw, size, colors, flat }] } for a heap.
 *  Flat shapes come to rest on their side. */
export function createPiles(config) {
    const piles = new Map(); // element -> pile
    let drops = [];          // on their way down to a pile
    let loose = [];          // shaken off
    let nextScan = 0;
    let isDark = false;

    function addPile(el) {
        const canvas = document.createElement('canvas');
        canvas.className = 'season-pile';
        canvas.setAttribute('aria-hidden', 'true');
        const pile = { el, canvas, ctx: canvas.getContext('2d'), width: 0, heights: [], pieces: [], phase: Math.random() * TURN, nextDrop: between(0, 1), shaken: -Infinity, changed: true };
        pile.shake = () => shake(pile);
        el.append(canvas);
        el.addEventListener('pointerenter', pile.shake);
        el.addEventListener('focusin', pile.shake);
        piles.set(el, pile);
    }

    function removePile(pile) {
        pile.el.removeEventListener('pointerenter', pile.shake);
        pile.el.removeEventListener('focusin', pile.shake);
        pile.canvas.remove();
        piles.delete(pile.el);
        drops = drops.filter(drop => drop.pile !== pile);
        loose = loose.filter(bit => bit.pile !== pile);
    }

    // Project pages add buttons after loading their text
    function scan() {
        for (const pile of [...piles.values()]) if (!pile.el.isConnected) removePile(pile);
        for (const el of document.querySelectorAll('[data-collect]')) if (!piles.has(el)) addPile(el);
    }

    function fit(pile, width, height) {
        const { el, canvas } = pile;
        const style = getComputedStyle(el);
        const before = pile.width;
        const old = pile.heights;
        const count = Math.ceil(width / COLUMN) + 1;
        pile.width = width;
        pile.height = height;
        pile.max = (config.snow ? HEIGHT_SNOW : HEIGHT_PIECES)[height >= LARGE ? 1 : 0];
        // "20px 15px": how wide and how high the rounded corner is
        pile.corners = [style.borderTopLeftRadius, style.borderTopRightRadius].map(radius => {
            const [x, y = x] = radius.split(' ').map(parseFloat);
            return { x: Math.min(x || 0, width / 2), y: Math.min(y || 0, height / 2) };
        });
        pile.head = pile.max + 14;
        pile.canvasHeight = pile.head + Math.ceil(Math.max(pile.corners[0].y, pile.corners[1].y)) + OVERHANG + 2;
        if (before && config.snow) pile.heights = Array.from({ length: count }, (_, i) => old[Math.round(i / (count - 1) * (old.length - 1))]);
        else pile.heights = new Array(count).fill(0);
        if (before) {
            pile.pieces.forEach(piece => { piece.x *= width / before; });
            restack(pile);
        }
        const ratio = Math.min(devicePixelRatio || 1, 2);
        pile.ratio = ratio;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(pile.canvasHeight * ratio);
        canvas.style.cssText = `left:${-el.clientLeft}px;top:${-el.clientTop - pile.head}px;width:${width}px;height:${pile.canvasHeight}px`;
        pile.changed = true;
    }

    /** How far the top edge has gone down at x, because of the rounded corners. */
    function edge(pile, x) {
        const right = x > pile.width / 2;
        const corner = pile.corners[right ? 1 : 0];
        const inset = right ? pile.width - x : x;
        if (!corner.x || inset >= corner.x) return 0;
        return corner.y * (1 - Math.sqrt(1 - ((corner.x - Math.max(inset, 0)) / corner.x) ** 2));
    }

    /** How high the pile may get at x: lower at the ends and a bit uneven. */
    function limit(pile, x) {
        const end = clamp(Math.min(x, pile.width - x) / (pile.max * 2.2), 0, 1);
        const uneven = 0.86 + 0.09 * Math.sin(x * 0.045 + pile.phase) + 0.05 * Math.sin(x * 0.11 + pile.phase * 2);
        return pile.max * Math.sin(end * Math.PI / 2) * uneven;
    }

    const heightAt = (pile, x) => pile.heights[clamp(Math.round(x / COLUMN), 0, pile.heights.length - 1)];
    const hasRoom = (pile, x) => heightAt(pile, x) < limit(pile, x) * 0.92 - (config.snow ? 0 : 4);

    function createBit(color) {
        if (config.snow) return { size: between(1.4, 2.8), phase: 0, turn: 0 };
        let chance = Math.random() * config.shapes.reduce((sum, shape) => sum + shape.share, 0);
        const shape = config.shapes.find(option => (chance -= option.share) <= 0) ?? config.shapes[0];
        return { shape, size: between(...shape.size), color: color ?? pick(shape.colors), phase: 0, turn: (shape.flat ? pick([-1, 1]) * TURN / 4 : 0) + between(-0.6, 0.6) };
    }

    /** Raises the columns under a resting piece. */
    function raise(pile, piece) {
        const from = Math.max(0, Math.ceil((piece.x - piece.size * 0.9) / COLUMN));
        const to = Math.min(pile.heights.length - 1, Math.floor((piece.x + piece.size * 0.9) / COLUMN));
        for (let i = from; i <= to; i++) pile.heights[i] = Math.max(pile.heights[i], piece.y + piece.size * (piece.shape.flat ? 0.45 : 0.75));
    }

    function restack(pile) {
        if (config.snow) return;
        pile.heights.fill(0);
        pile.pieces.forEach(piece => raise(pile, piece));
    }

    function settle(pile, x, bit) {
        pile.changed = true;
        if (config.snow) {
            const spread = 13;
            const amount = pile.width * pile.max * 1.3 / (FILL_TIME * dropsPerSecond(pile)) / (spread * 1.77);
            pile.heights = pile.heights.map((height, i) => {
                const away = (i * COLUMN - x) / spread;
                return Math.abs(away) > 3 ? height : Math.max(height, Math.min(height + amount * Math.exp(-away * away), limit(pile, i * COLUMN)));
            });
            return;
        }
        // Rolls to the lowest place next to it
        const places = [x, x - bit.size, x + bit.size].map(place => clamp(place, bit.size, pile.width - bit.size));
        bit.x = places.reduce((best, place) => heightAt(pile, place) < heightAt(pile, best) - 1 ? place : best);
        bit.y = heightAt(pile, bit.x) + bit.size * (bit.shape.flat ? 0.5 : 0.65); // the middle of the piece
        pile.pieces.push(bit);
        raise(pile, bit);
    }

    function dropsPerSecond(pile) {
        if (config.snow) return clamp(pile.width / 110, 1, 4);
        const size = config.shapes[0].size;
        return pile.width * pile.max / (((size[0] + size[1]) / 2) ** 2 * (config.shapes[0].flat ? 2 : 3)) * 1.4 / FILL_TIME;
    }

    function shake(pile) {
        const now = performance.now();
        if (!pile.width || now - pile.shaken < SHAKE_PAUSE) return;
        pile.shaken = now;
        const fallOff = (bit, x, y) => loose.push({ ...bit, pile, x, y, vx: between(-45, 45), vy: between(-90, -10), spin: between(-5, 5), age: 0 });
        if (config.snow) {
            const amount = pile.heights.reduce((sum, height) => sum + height, 0) / pile.heights.length;
            if (amount < 0.5) return;
            const count = Math.round(pile.width / 9 * Math.min(1, amount / pile.max * 1.5));
            for (let i = 0; i < count; i++) {
                const x = between(6, pile.width - 6);
                fallOff(createBit(), x, edge(pile, x) - heightAt(pile, x));
            }
            const phase = Math.random() * TURN;
            pile.heights = pile.heights.map((height, i) => height * (1 - SHAKE + 0.18 * Math.sin(i * COLUMN * 0.06 + phase)));
        } else {
            // From the top down, so nothing is left hanging in the air
            pile.pieces.sort((a, b) => a.y - b.y);
            const removed = pile.pieces.splice(Math.floor(pile.pieces.length * (1 - SHAKE)));
            removed.forEach(piece => fallOff(piece, piece.x, edge(pile, piece.x) - piece.y));
            restack(pile);
        }
        pile.changed = true;
    }

    function drawBit(ctx, bit, dark) {
        ctx.rotate(bit.turn);
        if (bit.shape) {
            ctx.fillStyle = bit.color;
            bit.shape.draw(ctx, bit, 0);
        } else {
            ctx.fillStyle = dark ? '#FFFFFF' : '#A3BDD6';
            ctx.beginPath();
            ctx.arc(0, 0, bit.size, 0, TURN);
            ctx.fill();
        }
    }

    function drawSnow(pile) {
        const { ctx, heights, head, width } = pile;
        if (Math.max(...heights) < 0.3) return;
        const last = heights.length - 1;
        const at = i => Math.min(i * COLUMN, width);
        const top = i => head + edge(pile, at(i)) - heights[i];
        // The edge that hangs over is as thick as the snow allows
        const bottom = i => head + edge(pile, at(i)) + Math.min(OVERHANG, heights[i] * 0.6) * (0.6 + 0.4 * Math.sin(at(i) * 0.13 + pile.phase));
        ctx.beginPath();
        for (let i = 0; i <= last; i++) ctx.lineTo(at(i), top(i));
        for (let i = last; i >= 0; i--) ctx.lineTo(at(i), bottom(i));
        ctx.closePath();
        const shade = ctx.createLinearGradient(0, head - pile.max, 0, head + OVERHANG);
        shade.addColorStop(0, '#FFFFFF');
        shade.addColorStop(0.55, '#F4F8FC');
        shade.addColorStop(1, isDark ? '#C3D3E4' : '#B4CADF');
        ctx.fillStyle = shade;
        ctx.fill();
        if (isDark) return;
        // White snow needs an outline on a light page
        ctx.beginPath();
        for (let i = 0; i <= last; i++) if (heights[i] > 0.3) ctx.lineTo(at(i), top(i));
        ctx.strokeStyle = '#A3BDD6';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    function drawPile(pile) {
        const { ctx, ratio } = pile;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, pile.width, pile.canvasHeight);
        if (config.snow) drawSnow(pile);
        for (const piece of pile.pieces) {
            ctx.save();
            ctx.translate(piece.x, pile.head + edge(pile, piece.x) - piece.y);
            drawBit(ctx, piece, isDark);
            ctx.restore();
        }
        pile.changed = false;
    }

    const surface = (pile, x) => edge(pile, x) - heightAt(pile, x); // from the top of the element

    /** Moves everything on by one frame. */
    function update(step, dark) {
        nextScan -= step;
        if (nextScan <= 0) {
            nextScan = 1;
            scan();
        }
        // First measure everything, then change it
        const sizes = [...piles.values()].map(pile => {
            const box = pile.el.getBoundingClientRect();
            return [pile, box, pile.el.offsetWidth, pile.el.offsetHeight];
        });
        for (const [pile, box, width, height] of sizes) {
            pile.left = box.left;
            pile.top = box.top;
            pile.visible = width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
            if (!pile.visible) continue;
            if (width !== pile.width || height !== pile.height) fit(pile, width, height);
            pile.nextDrop -= step;
            if (pile.nextDrop <= 0) {
                pile.nextDrop = between(0.6, 1.4) / dropsPerSecond(pile);
                const places = Array.from({ length: 5 }, () => between(5, pile.width - 5));
                const x = places.find(place => hasRoom(pile, place));
                if (x !== undefined) drops.push({ ...createBit(), pile, x, y: surface(pile, x) - FALL, vy: between(32, 55) });
            }
        }

        drops = drops.filter(drop => {
            if (!drop.pile.visible) return false;
            drop.y += drop.vy * step;
            if (drop.y < surface(drop.pile, drop.x) - drop.size * 0.65) return true;
            if (hasRoom(drop.pile, drop.x)) settle(drop.pile, drop.x, { shape: drop.shape, size: drop.size, color: drop.color, phase: 0, turn: drop.turn });
            return false;
        });
        loose = loose.filter(bit => {
            bit.age += step;
            bit.vy += GRAVITY * step;
            bit.x += bit.vx * step;
            bit.y += bit.vy * step;
            bit.turn += bit.spin * step;
            return bit.age < LOOSE_LIFE && bit.pile.visible;
        });

        const switched = dark !== isDark;
        isDark = dark;
        for (const pile of piles.values()) {
            if (switched) pile.changed = true;
            if (pile.visible && pile.changed) drawPile(pile);
        }
    }

    /** Whether a particle of the overlay that fell from previousY to y landed on a pile. */
    function land(kind, x, previousY, y, color) {
        if (!config.snow && !config.shapes.some(shape => shape.draw === kind.draw)) return false;
        for (const pile of piles.values()) {
            if (!pile.visible || x < pile.left + 5 || x > pile.left + pile.width - 5) continue;
            const inside = x - pile.left;
            const top = pile.top + surface(pile, inside);
            if (previousY > top || y < top || !hasRoom(pile, inside)) continue;
            const bit = createBit(color);
            if (bit.shape && bit.shape.draw !== kind.draw) {
                bit.shape = config.shapes.find(shape => shape.draw === kind.draw);
                bit.size = between(...bit.shape.size);
            }
            settle(pile, inside, bit);
            return true;
        }
        return false;
    }

    /** Draws what is falling, on the canvas of the overlay. isDarkAt(x, y) tells whether the page is dark there. */
    function draw(ctx, isDarkAt) {
        for (const bit of [...drops, ...loose]) {
            const { pile } = bit;
            ctx.save();
            const [x, y] = [pile.left + bit.x, pile.top + bit.y];
            ctx.translate(x, y);
            ctx.globalAlpha = bit.age === undefined
                ? clamp((FALL + bit.y - surface(pile, bit.x)) / 25, 0, 1)
                : clamp((LOOSE_LIFE - bit.age) / 0.5, 0, 1);
            drawBit(ctx, bit, isDarkAt(x, y));
            ctx.restore();
        }
    }

    function stop() {
        for (const pile of [...piles.values()]) removePile(pile);
    }

    return { update, land, draw, stop };
}
