/**
 * Shadows of plants down the edges of the page, as if they stand next to the desk. They scroll along with it.
 * A page chooses them with <body data-plants="monstera palm">: monstera, palm, pothos, strelitzia or human.
 * They take turns, left and right, in slots at fixed distances.
 * <section data-plant-slot="2"> takes the plant from that slot (from 0) and puts it on its bottom edge.
 * Styles: css/components/handmade.css
 */
const SLOTS = 16;                          // enough for the longest page, the end of the page cuts off the rest
const FACES_RIGHT = ['palm', 'strelitzia']; // drawn for the right edge
const ONCE = ['pothos', 'human'];          // pothos hangs from the menu, and there is only one human

export function initPlants() {
    const names = document.body.dataset.plants?.split(' ').filter(Boolean) ?? [];
    if (!names.length) return;
    names.sort((a, b) => (b === 'pothos') - (a === 'pothos')); // the menu is at the top
    const others = names.filter(name => !ONCE.includes(name));
    const slots = [...names];
    while (others.length && slots.length < SLOTS) slots.push(others[(slots.length - names.length) % others.length]);

    const startsRight = FACES_RIGHT.includes(names[0]);
    const layer = document.createElement('div');
    layer.className = 'plants';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = slots.map((name, slot) => {
        const right = (slot % 2 === 1) !== startsRight;
        const flipped = right !== FACES_RIGHT.includes(name);
        return `<div class="plant plant-${name}${right ? ' on-right' : ''}${flipped ? ' is-flipped' : ''}" style="--slot: ${slot}"><i></i>${name === 'human' ? '<b class="bloom"></b>' : ''}</div>`;
    }).join('');
    document.body.append(layer);

    for (const section of document.querySelectorAll('section[data-plant-slot]')) {
        const plant = layer.children[section.dataset.plantSlot];
        if (!plant) continue;
        plant.replaceWith(document.createElement('div'));   // keeps the count of the others right, the css hides the even ones on phones
        plant.setAttribute('aria-hidden', 'true');
        section.prepend(plant);
    }
}
