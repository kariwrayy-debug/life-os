// Home (Today & Time-Machine Journal) View.
// - Today: Live action center (Meals, Workout, Tasks, Quick Capture, Daily Note)
// - Past date: Permanent journal snapshot of everything eaten, done, lifted, and written
// - Future date: Preview of planned meals & scheduled tasks
// - Tap the month/date label to zoom out to a full Month/Year calendar with activity dots!
import {
  getAdHocTasks,
  addAdHocTask,
  completeAdHocTask,
  deleteAdHocTask,
  getCleanTasks,
  markCleanTaskComplete,
  getLifeTasks,
  markLifeTaskComplete,
  getMealPlan,
  removeMealPlanItem,
  getInventory,
  getRecipes,
  getCompletionsForDate,
  getWorkoutLogsForDate,
  getDailyNote,
  saveDailyNote,
  getMonthActivity
} from "../db.js";
import {
  MONTH_NAMES,
  DAY_NAMES_SHORT,
  startOfLocalDay,
  addDays,
  isSameLocalDay,
  toLocalDateKey,
  parseLocalDateKey,
  isTaskDue,
  formatTime12h,
  analyzeRecipeStock
} from "../schedule.js";
import { openFoodPicker, openMealEntryEditor } from "../food-picker.js";
import { escapeHtml, confirmAction, showToast, preserveScroll } from "../ui.js";

let selectedDate = startOfLocalDay();
let homeData = {
  adhoc: [],
  cleanAll: [],
  lifeAll: [],
  completions: [],
  mealsForDate: [],
  workoutsForDate: [],
  recipes: [],
  inventory: [],
  totals: { cal: 0, prot: 0, burned: 0 },
  note: ""
};

export async function loadHomeView() {
  const container = document.getElementById("view-home");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountHomeSkeleton(container);
    container.dataset.mounted = "1";
  }

  await refreshDateData();
}

async function refreshDateData() {
  const dateKey = toLocalDateKey(selectedDate);
  try {
    const [adhoc, cleanAll, lifeAll, completions, mealPlan, recipes, inventory, workoutsForDate, note] =
      await Promise.all([
        getAdHocTasks(),
        getCleanTasks(),
        getLifeTasks(),
        getCompletionsForDate(dateKey),
        getMealPlan(),
        getRecipes(),
        getInventory(),
        getWorkoutLogsForDate(dateKey),
        getDailyNote(dateKey)
      ]);

    const mealsForDate = mealPlan.filter((m) => m.date === dateKey);
    // Single source of truth: what's on the day IS what counts toward calories & protein!
    let cal = 0;
    let prot = 0;
    mealsForDate.forEach((m) => {
      const r = recipes.find((rx) => rx.name === m.recipe || rx.id === m.recipeId);
      const mc = Number(m.calories) || parseInt(String(r?.calories || "").replace(/\D/g, ""), 10) || 0;
      const mp = Number(m.protein) || parseInt(String(r?.protein || "").replace(/\D/g, ""), 10) || 0;
      cal += mc;
      prot += mp;
    });

    const burned = workoutsForDate.reduce((sum, w) => sum + (parseInt(w.calories, 10) || 0), 0);

    homeData = {
      adhoc,
      cleanAll,
      lifeAll,
      completions,
      mealsForDate,
      workoutsForDate,
      recipes,
      inventory,
      totals: { cal, prot, burned },
      note
    };

    preserveScroll(renderHomeContent);
  } catch (err) {
    console.error("Home load error:", err);
    showToast("Check Firestore rules & setup");
  }
}

function mountHomeSkeleton(container) {
  container.innerHTML = `
    <div class="space-y-3">
      <!-- Slim Time-Machine Date Bar -->
      <div class="flex items-center justify-between gap-2 px-1">
        <div class="flex items-center bg-white rounded-full border border-stone-200 shadow-sm px-1 py-0.5">
          <button id="home-prev-day" class="w-7 h-7 rounded-full active:bg-stone-100 text-stone-400 text-lg font-bold flex items-center justify-center leading-none" aria-label="Previous day">‹</button>
          <button id="home-open-cal" class="px-2.5 py-1 rounded-full active:bg-stone-50 flex items-center gap-1">
            <span id="home-date-title" class="text-sm font-bold text-stone-800 tracking-tight whitespace-nowrap">Today</span>
            <span class="text-stone-400 text-[10px]">▾</span>
          </button>
          <button id="home-next-day" class="w-7 h-7 rounded-full active:bg-stone-100 text-stone-400 text-lg font-bold flex items-center justify-center leading-none" aria-label="Next day">›</button>
        </div>

        <div class="flex items-center gap-2">
          <span id="home-mode-badge" class="hidden text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Journal</span>
          <button id="home-jump-today" class="hidden text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Today</button>
          <div class="text-right leading-tight whitespace-nowrap">
            <div>
              <span class="text-xs font-bold text-stone-800" id="home-calories">0</span>
              <span class="text-[10px] text-stone-400">/ 1,800 kcal</span>
            </div>
            <div id="home-burned-row" class="hidden text-[9px] font-bold text-rose-500"></div>
          </div>
        </div>
      </div>

      <!-- Dynamic Sections -->
      <div id="home-sections" class="space-y-3"></div>
    </div>
  `;

  document.getElementById("home-prev-day").onclick = () => {
    selectedDate = addDays(selectedDate, -1);
    refreshDateData();
  };
  document.getElementById("home-next-day").onclick = () => {
    selectedDate = addDays(selectedDate, 1);
    refreshDateData();
  };
  document.getElementById("home-jump-today").onclick = () => {
    selectedDate = startOfLocalDay();
    refreshDateData();
  };
  document.getElementById("home-open-cal").onclick = () => openZoomCalendar();
}

function getDayMode() {
  const today = startOfLocalDay().getTime();
  const sel = startOfLocalDay(selectedDate).getTime();
  if (sel === today) return "today";
  return sel < today ? "past" : "future";
}

function renderHomeContent() {
  const mode = getDayMode();
  const titleEl = document.getElementById("home-date-title");
  const badgeEl = document.getElementById("home-mode-badge");
  const jumpEl = document.getElementById("home-jump-today");
  const calEl = document.getElementById("home-calories");

  if (titleEl) {
    titleEl.textContent = selectedDate.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: selectedDate.getFullYear() === new Date().getFullYear() ? undefined : "numeric"
    });
  }
  if (badgeEl) {
    if (mode === "today") {
      badgeEl.classList.add("hidden");
    } else if (mode === "past") {
      badgeEl.textContent = "Journal";
      badgeEl.className = "text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-100 text-amber-800";
    } else {
      badgeEl.textContent = "Upcoming";
      badgeEl.className = "text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-sky-100 text-sky-700";
    }
  }
  if (jumpEl) jumpEl.classList.toggle("hidden", mode === "today");
  if (calEl) calEl.textContent = String(homeData.totals.cal || 0);
  const burnedEl = document.getElementById("home-burned-row");
  if (burnedEl) {
    const b = homeData.totals.burned || 0;
    if (b > 0) {
      const net = (homeData.totals.cal || 0) - b;
      burnedEl.textContent = `−${b} active • ${net} net`;
      burnedEl.classList.remove("hidden");
    } else {
      burnedEl.classList.add("hidden");
    }
  }

  const sectionsEl = document.getElementById("home-sections");
  if (!sectionsEl) return;

  sectionsEl.innerHTML = [
    renderMealsCard(mode),
    renderWorkoutCard(mode),
    renderTasksCard(mode),
    mode === "today" ? renderQuickCaptureCard() : "",
    renderDailyNoteCard(mode)
  ].join("");

  wireHomeSectionEvents(sectionsEl, mode);
}

const SUBTLE_ARROW_SVG = `<svg class="w-3.5 h-3.5 text-stone-400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M5 12h14"></path><path d="M13 6l6 6-6 6"></path></svg>`;

function cardHeaderWithArrow(title, tab, rightMeta = "") {
  return `
    <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
      <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">${escapeHtml(title)}</h3>
      <button data-goto-tab="${tab}" class="flex items-center gap-2 text-stone-400 hover:text-stone-700 active:opacity-60 py-0.5 pl-2" aria-label="Open ${escapeHtml(tab)}">
        ${rightMeta}
        ${SUBTLE_ARROW_SVG}
      </button>
    </div>
  `;
}

function renderMealsCard(mode) {
  const order = ["Breakfast", "Lunch", "Dinner", "Snacks"];
  const items = homeData.mealsForDate;
  const protBadge = homeData.totals.prot ? `${homeData.totals.prot}g protein` : "";

  const rows = [];
  order.forEach((group) => {
    const groupItems = items.filter((m) => m.type === group || (group === "Snacks" && m.type === "Snack"));
    if (!groupItems.length && mode === "past") return;
    if (!groupItems.length && mode !== "today") return;

    const addBtn = mode === "today"
      ? `<button data-home-add-meal="${group}" class="text-stone-300 hover:text-stone-700 text-base font-bold leading-none px-1.5" aria-label="Add ${group}">+</button>`
      : "";

    rows.push(`
      <div class="px-4 py-2">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold uppercase tracking-widest text-stone-400">${group}</span>
          ${addBtn}
        </div>
        ${groupItems
          .map((m) => {
            const r = homeData.recipes.find((rx) => rx.name === m.recipe || rx.id === m.recipeId);
            const missing = mode !== "past" && r ? !analyzeRecipeStock(r, homeData.inventory).isReady : false;
            const mc = Number(m.calories) || parseInt(String(r?.calories || "").replace(/\D/g, ""), 10) || 0;
            const servLabel = Number(m.servings) && Number(m.servings) !== 1 ? ` <span class="text-stone-400 font-normal text-xs">${m.servings}×</span>` : "";
            return `
              <div class="flex items-center justify-between gap-2 py-1">
                <button ${mode === "today" ? `data-home-edit-meal="${escapeHtml(m.id)}"` : ""} class="text-left text-[13px] font-semibold leading-snug ${missing ? "text-amber-600" : "text-stone-800"} flex-grow active:opacity-60">${escapeHtml(m.recipe)}${servLabel}</button>
                <div class="flex items-center gap-1 shrink-0">
                  ${mc ? `<span class="text-[10px] text-stone-400">${mc}</span>` : ""}
                  ${mode === "today" ? `<button data-home-del-meal="${escapeHtml(m.id)}" class="text-stone-300 hover:text-red-500 px-1 text-sm leading-none" aria-label="Remove">×</button>` : ""}
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `);
  });

  const inner = rows.length
    ? rows.join("")
    : `<div class="p-4 text-center text-xs text-stone-300 italic">${mode === "past" ? "No meals saved this day" : "No meals planned yet"}</div>`;

  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      ${cardHeaderWithArrow(mode === "past" ? "What I Ate" : "Meals", "meals", protBadge ? `<span class="text-[10px] font-bold text-stone-400">${escapeHtml(protBadge)}</span>` : "")}
      <div class="divide-y divide-stone-100">${inner}</div>
    </div>
  `;
}

function renderWorkoutCard(mode) {
  const logs = homeData.workoutsForDate;
  if (!logs.length) {
    if (mode === "future") return "";
    return `
      <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        ${cardHeaderWithArrow("Movement", "move")}
        <div class="p-4 text-center">
          <span class="text-xs text-stone-400 italic">${mode === "past" ? "Rest day / no workout logged" : "No workout logged yet today"}</span>
        </div>
      </div>
    `;
  }

  const totalBurn = homeData.totals.burned || 0;
  const moveMeta = totalBurn > 0
    ? `${logs.length} workout${logs.length === 1 ? "" : "s"} • −${totalBurn} cal`
    : `${logs.length} workout${logs.length === 1 ? "" : "s"}`;

  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      ${cardHeaderWithArrow("Movement", "move", `<span class="text-[10px] font-bold text-rose-500">${escapeHtml(moveMeta)}</span>`)}
      <div class="divide-y divide-stone-100">
        ${logs
          .map((w) => {
            const meta = [
              w.durationMin ? `${w.durationMin} min` : "",
              w.calories ? `${w.calories} cal` : "",
              w.exercises?.length ? `${w.exercises.length} exercises` : ""
            ].filter(Boolean).join(" • ");
            const exPreview = (w.exercises || [])
              .map((ex) => {
                const best = (ex.sets || []).reduce((acc, s) => {
                  const wt = Number(s.weight) || 0;
                  return wt > acc.w ? { w: wt, r: s.reps || "" } : acc;
                }, { w: 0, r: "" });
                return `<div class="text-[11px] text-stone-500 flex justify-between"><span>${escapeHtml(ex.name)}</span><span class="text-stone-400">${best.w ? `${best.w} lbs × ${best.r}` : `${(ex.sets || []).length} sets`}</span></div>`;
              })
              .join("");

            return `
              <div class="p-4 space-y-1.5">
                <div class="flex justify-between items-center">
                  <span class="text-sm font-bold text-stone-800">${escapeHtml(w.name)}</span>
                  <span class="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">Wk ${w.programWeek || 1}</span>
                </div>
                ${meta ? `<div class="text-[10px] text-stone-400 font-semibold">${escapeHtml(meta)}</div>` : ""}
                ${mode === "past" && exPreview ? `<div class="pt-2 mt-2 border-t border-stone-100 space-y-1">${exPreview}</div>` : ""}
                ${w.notes ? `<div class="text-[11px] text-stone-500 italic pt-1">"${escapeHtml(w.notes)}"</div>` : ""}
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderTasksCard(mode) {
  if (mode === "past") {
    const comps = homeData.completions;
    return `
      <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
          <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">What I Completed</h3>
          <span class="text-[10px] font-bold text-emerald-600">${comps.length} done</span>
        </div>
        ${
          comps.length
            ? `<div class="divide-y divide-stone-100">
                ${comps
                  .map((c) => {
                    const dot =
                      c.area === "clean"
                        ? "bg-emerald-400"
                        : c.area === "maint"
                        ? "bg-amber-400"
                        : c.area === "life"
                        ? "bg-purple-400"
                        : "bg-stone-400";
                    return `
                      <div class="px-4 py-2.5 flex items-center gap-2.5">
                        <span class="w-2 h-2 rounded-full ${dot} shrink-0"></span>
                        <span class="text-sm text-stone-700 flex-grow">${escapeHtml(c.title)}</span>
                        <span class="text-[10px] uppercase font-bold text-stone-300">${escapeHtml(c.area)}</span>
                      </div>
                    `;
                  })
                  .join("")}
              </div>`
            : `<div class="p-4 text-center text-xs text-stone-300 italic">No tasks logged this day</div>`
        }
      </div>
    `;
  }

  // Today or Future: show due tasks from Clean + Life
  const cleanDue = homeData.cleanAll.filter((t) => isTaskDue(t.frequency, t.lastCompleted, selectedDate));
  const lifeDue = homeData.lifeAll.filter((t) => isTaskDue(t.frequency, t.lastCompleted, selectedDate));
  const combined = [
    ...lifeDue.map((t) => ({ ...t, source: "life" })),
    ...cleanDue.map((t) => ({ ...t, source: "clean" }))
  ];

  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      ${cardHeaderWithArrow(mode === "today" ? "Today's Tasks" : "Scheduled Tasks", "clean", combined.length ? `<span class="text-[10px] font-bold text-stone-400">${combined.length} due</span>` : "")}
      ${
        combined.length
          ? `<div class="divide-y divide-stone-100">
              ${combined
                .map((t) => {
                  const dot = t.source === "life" ? "bg-purple-400" : t.kind === "maint" ? "bg-amber-400" : "bg-emerald-400";
                  const meta = t.source === "life"
                    ? [t.time ? formatTime12h(t.time) : "", t.category || "Life"].filter(Boolean).join(" • ")
                    : [t.zone || "Clean", t.kind === "maint" ? "Maintenance" : t.level].filter(Boolean).join(" • ");
                  return `
                    <div class="px-4 py-3 flex items-center gap-3">
                      <input
                        type="checkbox"
                        ${mode === "today" ? "" : "disabled"}
                        data-done-source="${t.source}"
                        data-done-id="${escapeHtml(t.id)}"
                        class="w-5 h-5 rounded border-stone-300 accent-stone-800 shrink-0 ${mode === "today" ? "cursor-pointer" : "opacity-30"}"
                      >
                      <div class="flex-grow min-w-0">
                        <div class="flex items-center gap-2">
                          <span class="w-1.5 h-1.5 rounded-full ${dot} shrink-0"></span>
                          <span class="text-sm font-medium text-stone-800 truncate">${escapeHtml(t.name)}</span>
                        </div>
                        <p class="text-[10px] text-stone-400 ml-3.5">${escapeHtml(meta)}</p>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`
          : `<div class="p-4 text-center text-xs text-emerald-600 bg-emerald-50/60 font-semibold">${mode === "today" ? "All caught up for today!" : "Nothing scheduled yet."}</div>`
      }
    </div>
  `;
}

function renderQuickCaptureCard() {
  const rows = homeData.adhoc.length
    ? homeData.adhoc
        .map(
          (t) => `
          <div class="px-4 py-2.5 flex items-center gap-3">
            <input type="checkbox" data-adhoc-done="${escapeHtml(t.id)}" data-adhoc-name="${escapeHtml(t.name)}" class="w-4 h-4 rounded border-stone-300 accent-stone-700 cursor-pointer shrink-0">
            <span class="text-sm text-stone-700 flex-grow">${escapeHtml(t.name)}</span>
            <button data-adhoc-del="${escapeHtml(t.id)}" data-adhoc-name="${escapeHtml(t.name)}" class="text-stone-300 hover:text-red-500 p-1 shrink-0" aria-label="Delete">×</button>
          </div>
        `
        )
        .join("")
    : `<div class="p-4 text-center text-xs text-stone-300 italic">Nothing captured yet</div>`;

  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60">
        <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Quick Capture</h3>
      </div>
      <div class="divide-y divide-stone-100">${rows}</div>
      <form id="home-quick-form" class="p-3 border-t border-stone-100 flex gap-2">
        <input id="home-quick-input" placeholder="Jot down a task…" class="flex-grow bg-stone-50 border border-stone-200 px-3 py-2 text-sm rounded-lg text-stone-700">
        <button type="submit" class="bg-stone-800 text-white px-4 rounded-lg text-sm font-bold">+</button>
      </form>
    </div>
  `;
}

function renderDailyNoteCard(mode) {
  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
        <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Daily Note</h3>
        <button id="home-save-note" class="text-[10px] font-bold text-stone-600 bg-white border border-stone-200 px-2.5 py-1 rounded-full">Save</button>
      </div>
      <div class="p-3">
        <textarea
          id="home-note-input"
          rows="2"
          placeholder="${mode === "past" ? "No journal note saved for this day." : "How did today go? Quick wins, mood, reminders…"}"
          class="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm text-stone-700 resize-none"
        >${escapeHtml(homeData.note)}</textarea>
      </div>
    </div>
  `;
}

function wireHomeSectionEvents(root, mode) {
  root.querySelectorAll("[data-goto-tab]").forEach((btn) => {
    btn.onclick = () => document.getElementById(`nav-${btn.dataset.gotoTab}`)?.click();
  });

  root.querySelectorAll("[data-home-add-meal]").forEach((btn) => {
    btn.onclick = () =>
      openFoodPicker({
        dateKey: toLocalDateKey(selectedDate),
        mealType: btn.dataset.homeAddMeal,
        recipes: homeData.recipes,
        inventory: homeData.inventory,
        onSaved: refreshDateData
      });
  });

  root.querySelectorAll("[data-home-edit-meal]").forEach((btn) => {
    btn.onclick = () => {
      const entry = homeData.mealsForDate.find((m) => m.id === btn.dataset.homeEditMeal);
      if (!entry) return;
      const r = homeData.recipes.find((rx) => rx.name === entry.recipe || rx.id === entry.recipeId) || null;
      const missingInfo = r ? analyzeRecipeStock(r, homeData.inventory).missing : null;
      openMealEntryEditor({
        entry,
        recipe: r,
        missingInfo,
        onSaved: refreshDateData,
        onOpenMissing: r && missingInfo?.length
          ? async () => {
              const { addGroceryItem } = await import("../db.js");
              for (const m of missingInfo) {
                if (!m.onList) await addGroceryItem(m.cleanName, "General");
              }
              document.getElementById("modal-root").innerHTML = "";
              await refreshDateData();
              showToast("Missing items added to Shop!");
            }
          : null
      });
    };
  });

  root.querySelectorAll("[data-home-del-meal]").forEach((btn) => {
    btn.onclick = async () => {
      await removeMealPlanItem(btn.dataset.homeDelMeal);
      await refreshDateData();
    };
  });

  root.querySelectorAll("[data-done-id]").forEach((cb) => {
    cb.onchange = async () => {
      if (!cb.checked || mode !== "today") return;
      const id = cb.dataset.doneId;
      const source = cb.dataset.doneSource;
      if (source === "clean") {
        const task = homeData.cleanAll.find((t) => t.id === id);
        await markCleanTaskComplete(task || { id });
      } else {
        const task = homeData.lifeAll.find((t) => t.id === id);
        await markLifeTaskComplete(task || { id });
      }
      await refreshDateData();
      showToast("Logged to journal ✓");
    };
  });

  const qForm = root.querySelector("#home-quick-form");
  if (qForm) {
    qForm.onsubmit = async (e) => {
      e.preventDefault();
      const input = root.querySelector("#home-quick-input");
      const val = input.value.trim();
      if (!val) return;
      input.value = "";
      await addAdHocTask(val);
      homeData.adhoc = await getAdHocTasks();
      preserveScroll(renderHomeContent);
      showToast("Captured");
    };
  }

  root.querySelectorAll("[data-adhoc-done]").forEach((cb) => {
    cb.onchange = async () => {
      if (!cb.checked) return;
      await completeAdHocTask(cb.dataset.adhocDone, cb.dataset.adhocName);
      await refreshDateData();
      showToast("Saved to journal");
    };
  });

  root.querySelectorAll("[data-adhoc-del]").forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmAction({
        title: "Delete Task",
        message: `Remove "${btn.dataset.adhocName}"?`
      });
      if (!ok) return;
      await deleteAdHocTask(btn.dataset.adhocDel);
      homeData.adhoc = homeData.adhoc.filter((t) => t.id !== btn.dataset.adhocDel);
      preserveScroll(renderHomeContent);
    };
  });

  const saveNoteBtn = root.querySelector("#home-save-note");
  if (saveNoteBtn) {
    saveNoteBtn.onclick = async () => {
      const text = root.querySelector("#home-note-input")?.value || "";
      await saveDailyNote(toLocalDateKey(selectedDate), text);
      homeData.note = text;
      showToast("Note saved");
    };
  }
}

// --- ZOOM-OUT MONTH / YEAR CALENDAR MODAL ---
async function openZoomCalendar() {
  const root = document.getElementById("modal-root");
  if (!root) return;

  let viewYear = selectedDate.getFullYear();
  let viewMonth = selectedDate.getMonth();

  async function renderMonthGrid() {
    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl w-full max-w-sm p-5 shadow-2xl space-y-4">
          <div class="flex items-center justify-between gap-2">
            <button id="zc-prev" class="w-9 h-9 rounded-full bg-stone-100 text-stone-600 font-bold text-lg">‹</button>
            <div class="flex items-center gap-1.5">
              <select id="zc-month" class="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-sm font-bold text-stone-800">
                ${MONTH_NAMES.map((m, i) => `<option value="${i}" ${i === viewMonth ? "selected" : ""}>${m}</option>`).join("")}
              </select>
              <select id="zc-year" class="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-sm font-bold text-stone-800">
                ${[2025, 2026, 2027, 2028].map((y) => `<option value="${y}" ${y === viewYear ? "selected" : ""}>${y}</option>`).join("")}
              </select>
            </div>
            <button id="zc-next" class="w-9 h-9 rounded-full bg-stone-100 text-stone-600 font-bold text-lg">›</button>
          </div>

          <div class="grid grid-cols-7 text-center text-[10px] font-bold text-stone-400">
            ${DAY_NAMES_SHORT.map((d) => `<div>${d.slice(0, 1)}</div>`).join("")}
          </div>

          <div id="zc-grid" class="grid grid-cols-7 gap-1 text-center min-h-[220px] items-start">
            <div class="col-span-7 py-10 text-xs text-stone-300 italic">Loading history…</div>
          </div>

          <div class="flex flex-wrap justify-center gap-3 text-[10px] text-stone-400 pt-1 border-t border-stone-100">
            <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Tasks</span>
            <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>Meals</span>
            <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>Move</span>
            <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-purple-500"></span>Note</span>
          </div>

          <div class="flex gap-2">
            <button id="zc-today" class="flex-1 bg-stone-100 text-stone-700 font-bold py-2.5 rounded-xl text-xs">Jump to Today</button>
            <button id="zc-close" class="flex-1 bg-stone-800 text-white font-bold py-2.5 rounded-xl text-xs">Close</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById("zc-close").onclick = () => { root.innerHTML = ""; };
    document.getElementById("zc-today").onclick = () => {
      selectedDate = startOfLocalDay();
      root.innerHTML = "";
      refreshDateData();
    };
    document.getElementById("zc-prev").onclick = () => {
      viewMonth -= 1;
      if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
      renderMonthGrid();
    };
    document.getElementById("zc-next").onclick = () => {
      viewMonth += 1;
      if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
      renderMonthGrid();
    };
    document.getElementById("zc-month").onchange = (e) => {
      viewMonth = Number(e.target.value);
      renderMonthGrid();
    };
    document.getElementById("zc-year").onchange = (e) => {
      viewYear = Number(e.target.value);
      renderMonthGrid();
    };

    const activity = await getMonthActivity(viewYear, viewMonth).catch(() => ({}));
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const today = startOfLocalDay();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(`<div></div>`);
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      const key = toLocalDateKey(d);
      const isSel = isSameLocalDay(d, selectedDate);
      const isTod = isSameLocalDay(d, today);
      const act = activity[key] || {};

      const dots = [
        act.task ? `<span class="w-1 h-1 rounded-full bg-emerald-500"></span>` : "",
        act.meal ? `<span class="w-1 h-1 rounded-full bg-amber-500"></span>` : "",
        act.move ? `<span class="w-1 h-1 rounded-full bg-rose-500"></span>` : "",
        act.note ? `<span class="w-1 h-1 rounded-full bg-purple-500"></span>` : ""
      ].filter(Boolean).join("");

      cells.push(`
        <button data-zc-pick="${key}" class="py-1.5 rounded-xl flex flex-col items-center ${isSel ? "bg-stone-800 text-white shadow" : isTod ? "bg-stone-100 text-stone-900 font-bold" : "text-stone-700 hover:bg-stone-50"}">
          <span class="text-xs font-bold leading-none">${day}</span>
          <div class="flex items-center justify-center gap-0.5 h-2 mt-1">${dots}</div>
        </button>
      `);
    }

    const gridEl = document.getElementById("zc-grid");
    if (gridEl) {
      gridEl.innerHTML = cells.join("");
      gridEl.querySelectorAll("[data-zc-pick]").forEach((btn) => {
        btn.onclick = () => {
          selectedDate = parseLocalDateKey(btn.dataset.zcPick);
          root.innerHTML = "";
          refreshDateData();
        };
      });
    }
  }

  renderMonthGrid();
}
