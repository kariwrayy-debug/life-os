// Clean in-app Exercise Search Picker (replaces iOS <datalist> keyboard bar!).
// Searches Strong Comeback + active program + workout history and carries coaching cues & rest times!
import { escapeHtml, showToast } from "./ui.js";

export function openExercisePicker({ savedExercises = [], initial = null, onPick }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  // Overlay inside #modal-root so closing returns cleanly to the workout editor underneath!
  const overlay = document.createElement("div");
  overlay.className = "fixed inset-0 bg-stone-900/50 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4";
  root.appendChild(overlay);

  const close = () => overlay.remove();

  let selected = initial
    ? {
        name: String(initial.name || ""),
        sets: String(initial.sets || 3),
        reps: String(initial.reps || "10"),
        restSec: Number(initial.restSec) || 60,
        cue: String(initial.cue || "")
      }
    : null;

  const renderSearch = () => {
    overlay.innerHTML = `
      <div class="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md shadow-2xl max-h-[85vh] flex flex-col overflow-hidden pb-safe">
        <div class="p-4 border-b border-stone-100 space-y-3">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800 text-sm">${initial ? "Change Exercise" : "Add Exercise"}</h3>
            <button type="button" id="ep-close" class="p-1.5 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          <input id="ep-search" placeholder="Search exercises (e.g. squat, press, row)…" autocomplete="off" value="${escapeHtml(initial?.name || "")}" class="w-full bg-stone-50 border border-stone-200 px-3.5 py-2.5 text-sm rounded-xl">
        </div>
        <div id="ep-results" class="flex-grow overflow-y-auto divide-y divide-stone-100"></div>
      </div>
    `;

    overlay.querySelector("#ep-close").onclick = close;
    const searchEl = overlay.querySelector("#ep-search");
    const resultsEl = overlay.querySelector("#ep-results");

    const drawResults = () => {
      const q = (searchEl.value || "").toLowerCase().trim();
      const matches = q
        ? savedExercises.filter((ex) => ex.name.toLowerCase().includes(q))
        : savedExercises;

      const htmlParts = [];
      if (q && !savedExercises.some((ex) => ex.name.toLowerCase() === q)) {
        htmlParts.push(`
          <button type="button" id="ep-create-custom" class="w-full px-4 py-3 text-left flex items-center justify-between gap-2 bg-stone-50/70 active:bg-stone-100">
            <div class="min-w-0">
              <div class="text-sm font-bold text-stone-800 truncate">Use "${escapeHtml(searchEl.value.trim())}"</div>
              <div class="text-[10px] text-stone-400">New custom exercise (add optional form note next)</div>
            </div>
            <span class="text-xs font-bold text-stone-500 shrink-0">Add →</span>
          </button>
        `);
      }

      if (!matches.length && !q) {
        htmlParts.push(`<div class="p-6 text-center text-xs text-stone-400 italic">Type an exercise name to add it!</div>`);
      } else {
        matches.slice(0, 40).forEach((ex, idx) => {
          htmlParts.push(`
            <button type="button" data-ep-idx="${idx}" class="w-full px-4 py-3 text-left active:bg-stone-50">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-semibold text-stone-800 truncate">${escapeHtml(ex.name)}</span>
                <span class="text-[10px] font-bold text-stone-400 shrink-0">${ex.sets || 3} × ${escapeHtml(String(ex.reps || "10"))}</span>
              </div>
              ${ex.cue ? `<p class="text-[11px] text-stone-400 mt-0.5 line-clamp-2 leading-snug">${escapeHtml(ex.cue)}</p>` : ""}
            </button>
          `);
        });
      }

      resultsEl.innerHTML = htmlParts.join("");

      overlay.querySelector("#ep-create-custom")?.addEventListener("click", () => {
        selected = {
          name: searchEl.value.trim(),
          sets: "3",
          reps: "10–12",
          restSec: 60,
          cue: ""
        };
        renderConfirm();
      });

      resultsEl.querySelectorAll("[data-ep-idx]").forEach((btn) => {
        btn.onclick = () => {
          const ex = matches[Number(btn.dataset.epIdx)];
          if (!ex) return;
          selected = {
            name: ex.name,
            sets: String(ex.sets || 3),
            reps: String(ex.reps || "10"),
            restSec: Number(ex.restSec) || 60,
            cue: String(ex.cue || "")
          };
          renderConfirm();
        };
      });
    };

    searchEl.oninput = drawResults;
    drawResults();
    setTimeout(() => searchEl.focus(), 60);
  };

  const renderConfirm = () => {
    overlay.innerHTML = `
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl space-y-3.5 pb-safe">
        <div class="flex justify-between items-center">
          <button type="button" id="ep-back" class="text-xs font-bold text-stone-400 px-1">‹ Back</button>
          <h3 class="font-bold text-stone-800 text-sm">Exercise Details</h3>
          <button type="button" id="ep-close" class="p-1.5 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>
        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Exercise Name</label>
          <input id="ep-name" value="${escapeHtml(selected.name)}" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-sm font-semibold rounded-lg">
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Sets</label>
            <input id="ep-sets" type="number" inputmode="numeric" value="${escapeHtml(selected.sets)}" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-sm text-center font-semibold rounded-lg">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Reps</label>
            <input id="ep-reps" value="${escapeHtml(selected.reps)}" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-sm text-center font-semibold rounded-lg">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Rest (sec)</label>
            <input id="ep-rest" type="number" inputmode="numeric" value="${escapeHtml(String(selected.restSec || 60))}" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-sm text-center font-semibold rounded-lg">
          </div>
        </div>
        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Form cue / note (optional)</label>
          <textarea id="ep-cue" rows="2" placeholder="e.g. Feet shoulder-width, keep chest tall…" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg resize-none">${escapeHtml(selected.cue)}</textarea>
        </div>
        <button type="button" id="ep-confirm" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">${initial ? "Update Exercise" : "Add to Workout"}</button>
      </div>
    `;

    overlay.querySelector("#ep-close").onclick = close;
    overlay.querySelector("#ep-back").onclick = renderSearch;
    overlay.querySelector("#ep-confirm").onclick = () => {
      const name = overlay.querySelector("#ep-name").value.trim();
      if (!name) return showToast("Exercise name required");
      const out = {
        name,
        sets: Math.max(1, parseInt(overlay.querySelector("#ep-sets").value, 10) || 3),
        reps: overlay.querySelector("#ep-reps").value.trim() || "10",
        restSec: parseInt(overlay.querySelector("#ep-rest").value, 10) || 60,
        cue: overlay.querySelector("#ep-cue").value.trim()
      };
      close();
      onPick(out);
    };
  };

  renderSearch();
}
