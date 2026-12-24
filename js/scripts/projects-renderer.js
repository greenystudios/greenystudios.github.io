import { projects, projectUrl, statusLabel } from "./projects-data.js";

const TYPE_LABELS = { GameJam: "Jam Project", Personal: "In-House Project" };
const TAG_LABELS = { GameDesigner: "Game Design", Programmer: "Programming", Artist: "Art" };

function cardHTML(p) {
    return `
    <article class="project-card" data-tags="${[...p.tags, p.type].join(" ")}">
        <div class="card-tilt">
            <a href="${projectUrl(p)}" class="card-link" draggable="false">
                <img class="card-image" src="${p.banner}" alt="" draggable="false">
                <div class="card-content">
                    <div class="project-type-tag">${TYPE_LABELS[p.type] || `${p.type} Project`}</div>
                    <h3>${p.title}</h3>
                    <div class="card-facts">${[statusLabel(p), p.genre, p.platform].filter(Boolean).join(" · ")}</div>
                    <p>${p.blurb}</p>
                    <div class="tags">${p.tags.map(tag => `<span>${TAG_LABELS[tag] || tag}</span>`).join("")}</div>
                    <div class="view-project-link">View project <span aria-hidden="true">→</span></div>
                </div>
            </a>
            <div class="card-glass" aria-hidden="true"></div>
        </div>
    </article>`;
}

export function renderProjects() {
    const container = document.querySelector(".projects-container");
    if (!container) return; // Exit if the container is missing

    container.innerHTML = projects.map(cardHTML).join("");
}
