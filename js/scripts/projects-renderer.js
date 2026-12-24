import { localize, t } from "./i18n.js";
import { projects, projectColor, projectUrl, statusLabel } from "./projects-data.js";

const TYPE_LABELS = { GameJam: "Jam Project", Personal: "" }; // in-house is the default, so it isn't mentioned

function cardHTML(p) {
    const accent = projectColor(p, "button");
    const type = TYPE_LABELS[p.type] ?? `${p.type} Project`;
    return `
    <article class="project-card" data-tags="${[...p.tags, p.type].join(" ")}"${accent ? ` style="--accent: ${accent}"` : ""}>
        <div class="card-tilt" data-tilt="deep" data-collect>
            <a href="${projectUrl(p)}" class="card-link" draggable="false">
                <div class="card-art"><img class="card-image" src="${p.banner}" alt="" draggable="false"></div>
                <div class="card-content">
                    <h3>${p.title}</h3>
                    <div class="card-facts">${[t(type), p.genre, p.platform].filter(Boolean).join(" · ")}</div>
                    <p>${p.blurb}</p>
                    <div class="view-project-link">${t("View project")} <span aria-hidden="true">→</span></div>
                </div>
                <div class="card-status${p.status === "Ongoing" ? " is-ongoing" : ""}">${t(statusLabel(p))}</div>
            </a>
            <div class="glass" aria-hidden="true"></div>
        </div>
    </article>`;
}

export function renderProjects() {
    const container = document.querySelector(".projects-container");
    if (!container) return; // Exit if the container is missing

    // data-limit shows only the newest few, as on the homepage
    const shown = projects.slice(0, Number(container.dataset.limit) || undefined);
    container.innerHTML = localize(shown).map(cardHTML).join("");
}
