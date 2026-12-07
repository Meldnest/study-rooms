// Shared page parts: the head every page starts with, icons from the sprite in index.html, and plan item rows.
import { esc } from "../util.js";
import { isDone } from "../learnwith.js";

export const icon = (name, cls = "ico") => `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

// Where you are (eyebrow), the page's name (the page's one h1) and what you can do here (lead).
export function pageHead({ title, eyebrow = "", lead = "", leadHtml = "", actions = "" }) {
  return `<header class="pagehead"><div class="ph-text">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ""}<h1 tabindex="-1">${esc(title)}</h1>${lead || leadHtml ? `<p class="lead">${leadHtml || esc(lead)}</p>` : ""}</div>${actions ? `<div class="ph-actions row">${actions}</div>` : ""}</header>`;
}

// One step of a room's study plan, with the button that opens it (data-go, handled by the page).
export const KIND = { lesson: "Read", audio: "Listen", cards: "Recall", quiz: "Quiz", lab: "Lab", mock: "Exam", diag: "Diagnostic", review: "Review", cheats: "Drill" };
export const itemRow = (it, i) => `<li class="item ${isDone(it) ? "done" : ""}"><span class="k k-${it.kind}">${KIND[it.kind] || esc(it.kind)}</span>
  <span class="it"><b>${esc(it.title)}</b><small class="mut">${esc(it.why || "")} · about ${it.minutes} min${isDone(it) ? " · done" : ""}</small></span>
  <button class="${i === 0 ? "pri" : ""}" data-go="${esc(it.id)}" aria-label="${isDone(it) ? "Again" : i === 0 ? "Start" : "Open"}: ${esc(it.title)}">${isDone(it) ? "Again" : i === 0 ? "Start" : "Open"}</button></li>`;
export const levelName = l => ({ new: "New", experienced: "Experienced", expert: "Expert" }[l] || "New");
