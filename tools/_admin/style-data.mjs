// The colours and the grain you can change in the editor, and how to tell if text in them is readable.
// Used by the server and by the editor page, so it can't import anything from Node.

const PAGE = { 'the page background': '--background-color', 'the cards': '--surface', 'the bands': '--band-color' };
const PAPER = '#FDFAF1';       // --on-button in css/base/variables.css
const INK_MUTED = '#C9BECD';   // --ink-muted

/** `on`: what the colour has to be readable with. `soft`: also used on a light tint of itself, this strong. */
const perMode = (mode, extra = []) => [
    { key: '--background-color', name: 'Page background' },
    { key: '--surface', name: 'Cards', hint: 'Also speech bubbles and plain buttons.' },
    { key: '--band-color', name: 'Bands', hint: 'The wide strips behind some parts.' },
    { key: '--text-color', name: 'Text', on: PAGE },
    { key: '--muted', name: 'Softer text', on: PAGE },
    { key: '--green-text', name: 'Green text', on: PAGE, soft: .10 },
    { key: '--purple-text', name: 'Purple text', on: PAGE, soft: .11 },
    ...extra,
].map(color => ({ ...color, mode }));

export const COLORS = [
    ...perMode('light'),
    ...perMode('dark', [{ key: '--lamp', name: 'Lamp glow' }]),
    ...[
        { key: '--green-dark', name: 'Green buttons', on: { 'its text': PAPER } },
        { key: '--purple', name: 'Purple buttons', on: { 'its text': PAPER } },
        { key: '--ink', name: 'Footer and closing banner', on: { 'its text': INK_MUTED } },
        { key: '--green', name: 'Green details', hint: 'Lines and outlines, never text.' },
    ].map(color => ({ ...color, mode: 'light', shared: true })),
];

/** The paper grain. The sliders go from `min` to `max`, `unit` is what comes after the number in the CSS. */
export const GRAIN = [
    { mode: 'light', key: '--grain-strength', name: 'Strength in light mode', min: 0, max: 40, step: 1, unit: '%', hint: '0 turns it off.' },
    { mode: 'dark', key: '--grain-strength', name: 'Strength in dark mode', min: 0, max: 40, step: 1, unit: '%', hint: '0 turns it off.' },
    { mode: 'light', key: '--grain-size', name: 'Size', min: .5, max: 3, step: .25, unit: '', hint: 'Lower is finer, higher is rougher. The same in both modes.' },
];
/** The shadows of the plants at the edges, see js/scripts/plants.js. The same kind of sliders. */
export const PLANTS = [
    { mode: 'light', key: '--plant-strength', name: 'Strength in light mode', min: 0, max: 20, step: 1, unit: '%', hint: '0 turns them off. Above 9 the texts under them get harder to read.' },
    { mode: 'dark', key: '--plant-strength', name: 'Strength in dark mode', min: 0, max: 50, step: 1, unit: '%', hint: '0 turns them off. Above 28 the texts under them get harder to read.' },
];
/** If a value fits one of the sliders above. */
export const isGrain = (value, { min, max, unit }) => {
    const number = typeof value === 'string' && value.match(/^(\d+(?:\.\d+)?)(%?)$/);
    return Boolean(number) && number[2] === unit && +number[1] >= min && +number[1] <= max;
};

/** The style of the 2026 redesign, for "Back to the original style". */
export const ORIGINAL = {
    light: {
        '--background-color': '#F6F1E4', '--surface': '#FDFAF1', '--band-color': '#EAE6D3', '--text-color': '#2A2230', '--muted': '#625869',
        '--green-text': '#2C6B40', '--purple-text': '#663A78', '--green-dark': '#2C6B40', '--purple': '#663A78', '--ink': '#2A1F33', '--green': '#86BF78',
        '--grain-strength': '8%', '--grain-size': '1', '--plant-strength': '9%',
    },
    dark: {
        '--background-color': '#17131C', '--surface': '#221B2A', '--band-color': '#1D1824', '--text-color': '#F3ECDC', '--muted': '#B8ACBD',
        '--green-text': '#9BD08F', '--purple-text': '#CDA6DC', '--lamp': '#F2B866',
        '--grain-strength': '6%', '--plant-strength': '28%',
    },
    fonts: { heading: 'Young Serif', body: 'Figtree', hand: 'Shantell Sans', weight: '400' },
};

export const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** How bright a colour (#rrggbb) looks, from 0 to 1. */
const luminance = hex => channels(hex).map(value => value / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);

/** From 1 (the same) to 21 (black on white). Text needs 4.5 (WCAG AA). */
export function contrast(a, b) {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + .05) / (low + .05);
}

/** Like color-mix() in CSS: `share` of a, the rest of b. */
function mix(a, b, share) {
    const other = channels(b);
    return `#${channels(a).map((value, i) => Math.round(value * share + other[i] * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
}

/** The lowest contrast of a colour with what is behind (or on) it: { ratio, on }. Infinity when it isn't used with text. */
export function readable(style, { mode, key, on = {}, soft }) {
    const own = style[mode];
    const pairs = Object.entries(on).map(([name, other]) => [name, own[other] ?? other]);
    if (soft) pairs.push(['its own label', mix(own[key], own['--background-color'], soft)]);
    return pairs.map(([name, other]) => ({ on: name, ratio: contrast(own[key], other) }))
        .reduce((lowest, item) => item.ratio < lowest.ratio ? item : lowest, { ratio: Infinity, on: '' });
}

/** The weights a font can show, as text because that is what a dropdown gives back. */
export const weightsOf = ({ weights: [from, to] }) => [400, 500, 600, 700].filter(weight => weight >= from && weight <= to).map(String);
