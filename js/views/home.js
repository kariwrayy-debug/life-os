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
  getRecipes,
  getDailyNutrition,
  logNutritionEntry,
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
  formatTime12h
} from "../schedule.js";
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
  nutrition: { logs: [], totalCal: 0, totalProt: 0 },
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
    const [adhoc, cleanAll, lifeAll, completions, mealPlan, recipes, nutrition, workoutsForDate, note] =
      await Promise.all([
        getAdHocTasks(),
        getCleanTasks(),
        getLifeTasks(),
        getCompletionsForDate(dateKey),
        getMealPlan(),
        getRecipes(),
        getDailyNutrition(dateKey),
        getWorkoutLogsForDate(dateKey),
        getDailyNote(dateKey)
      ]);

    homeData = {
      adhoc,
      cleanAll,
      lifeAll,
      completions,
      mealsForDate: mealPlan.filter((m) => m.date === dateKey),
      workoutsForDate,
      recipes,
      nutrition,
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
    <div class="space-y-4">
      <!-- Time-Machine Date Header -->
      <div class="bg-white rounded-2xl border border-stone-200 shadow-sm px-3 py-3 flex items-center justify-between gap-2">
        <button id="home-prev-day" class="w-9 h-9 rounded-full hover:bg-stone-100 text-stone-500 text-xl font-bold flex items-center justify-center shrink-0" aria-label="Previous day">‹</button>

        <button id="home-open-cal" class="flex-grow text-center py-1 rounded-xl active:bg-stone-50">
          <div class="flex items-center justify-center gap-1.5">
            <h1 id="home-date-title" class="text-lg font-bold text-stone-800 tracking-tight">Today</h1>
            <span class="text-stone-400 text-xs">▾</span>
          </div>
          <p id="home-date-sub" class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mt-0.5"></p>
        </button>

        <button id="home-next-day" class="w-9 h-9 rounded-full hover:bg-stone-100 text-stone-500 text-xl font-bold flex items-center justify-center shrink-0" aria-label="Next day">›</button>
      </div>

      <!-- Mode Pill + Calories -->
      <div class="flex items-center justify-between px-1">
        <div class="flex items-center gap-2">
          <span id="home-mode-badge" class="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-stone-800 text-white">Today</span>
          <button id="home-jump-today" class="hidden text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Back to Today</button>
        </div>
        <div class="text-right">
          <span class="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Calories</span>
          <span class="text-sm font-bold text-stone-800 ml-1" id="home-calories">0</span>
          <span class="text-[10px] text-stone-400">/ 1,800</span>
        </div>
      </div>

      <!-- Dynamic Sections -->
      <div id="home-sections" class="space-y-4"></div>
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
  const subEl = document.getElementById("home-date-sub");
  const badgeEl = document.getElementById("home-mode-badge");
  const jumpEl = document.getElementById("home-jump-today");
  const calEl = document.getElementById("home-calories");

  if (titleEl) {
    titleEl.textContent = selectedDate.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: selectedDate.getFullYear() === new Date().getFullYear() ? undefined : "numeric"
    });
  }
  if (subEl) {
    subEl.textContent = selectedDate.toLocaleDateString("en-US", { weekday: "long" });
  }
  if (badgeEl) {
    if (mode === "today") {
      badgeEl.textContent = "Today";
      badgeEl.className = "text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-stone-800 text-white";
    } else if (mode === "past") {
      badgeEl.textContent = "Journal";
      badgeEl.className = "text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-amber-100 text-amber-800";
    } else {
      badgeEl.textContent = "Upcoming";
      badgeEl.className = "text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-sky-100 text-sky-700";
    }
  }
  if (jumpEl) jumpEl.classList.toggle("hidden", mode === "today");
  if (calEl) calEl.textContent = String(homeData.nutrition.totalCal || 0);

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

function renderMealsCard(mode) {
  const order = ["Breakfast", "Lunch", "Snack", "Dinner"];
  const planned = [...homeData.mealsForDate].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const logged = homeData.nutrition.logs;
  const protBadge = homeData.nutrition.totalProt ? `${homeData.nutrition.totalProt}g protein` : "";

  let inner = "";
  if (!planned.length && !logged.length) {
    inner = `<div class="p-4 text-center text-xs text-stone-300 italic">${mode === "past" ? "No meals logged this day" : "No meals planned yet"}</div>`;
  } else {
    const rows = [];
    if (mode !== "past") {
      planned.forEach((p) => {
        const recipe = homeData.recipes.find((r) => r.name === p.recipe || r.id === p.recipeId);
        const alreadyLogged = logged.some((l) => l.foodItem === p.recipe && l.mealType === p.type);
        rows.push(`
          <div class="px-4 py-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-[10px] font-bold uppercase tracking-wider text-stone-400">${escapeHtml(p.type)}</div>
              <div class="text-sm font-semibold text-stone-800 truncate">${escapeHtml(p.recipe)}</div>
            </div>
            ${
              mode === "today"
                ? `<button
                    data-log-meal="${escapeHtml(p.recipe)}"
                    data-log-type="${escapeHtml(p.type)}"
                    data-log-cal="${escapeHtml(recipe?.calories || "")}"
                    data-log-prot="${escapeHtml(recipe?.protein || "")}"
                    class="${alreadyLogged ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-stone-100 text-stone-600 border-stone-200 active:bg-stone-200"} text-[10px] font-bold px-3 py-1.5 rounded-full border shrink-0"
                    ${alreadyLogged ? "disabled" : ""}
                  >${alreadyLogged ? "Logged ✓" : "Log"}</button>`
                : ""
            }
          </div>
        `);
      });
    }

    logged
      .filter((l) => mode === "past" || !planned.some((p) => p.recipe === l.foodItem && p.type === l.mealType))
      .forEach((l) => {
        rows.push(`
          <div class="px-4 py-2.5 flex items-center justify-between gap-2 ${mode === "past" ? "" : "bg-stone-50/40"}">
            <div class="min-w-0">
              <span class="text-[10px] font-bold uppercase text-stone-400 mr-1.5">${escapeHtml(l.mealType || "Meal")}</span>
              <span class="text-sm text-stone-700">${escapeHtml(l.foodItem)}</span>
            </div>
            <span class="text-[11px] text-stone-400 shrink-0">${l.calories || 0} kcal</span>
          </div>
        `);
      });
    inner = rows.join("");
  }

  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
        <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">${mode === "past" ? "What I Ate" : "Meals"}</h3>
        <span class="text-[10px] font-bold text-stone-400">${escapeHtml(protBadge)}</span>
      </div>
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
        <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
          <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Movement</h3>
        </div>
        <div class="p-4 flex items-center justify-between gap-2">
          <span class="text-xs text-stone-400 italic">${mode === "past" ? "Rest day / no workout logged" : "No workout logged yet today"}</span>
          ${mode === "today" ? `<button id="home-go-move" class="text-[10px] font-bold bg-rose-50 text-rose-600 border border-rose-200 px-3 py-1.5 rounded-full">Open Move →</button>` : ""}
        </div>
      </div>
    `;
  }

  return `
    <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
        <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Movement</h3>
        <span class="text-[10px] font-bold text-rose-500">${logs.length} workout${logs.length === 1 ? "" : "s"}</span>
      </div>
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
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
        <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">${mode === "today" ? "Today's Tasks" : "Scheduled Tasks"}</h3>
        <span class="text-[10px] font-bold text-stone-400">${combined.length ? `${combined.length} due` : "All clear"}</span>
      </div>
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
  const goMoveBtn = root.querySelector("#home-go-move");
  if (goMoveBtn) {
    goMoveBtn.onclick = () => document.getElementById("nav-move")?.click();
  }

  root.querySelectorAll("[data-log-meal]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await logNutritionEntry({
        date: toLocalDateKey(selectedDate),
        mealType: btn.dataset.logType,
        foodItem: btn.dataset.logMeal,
        calories: btn.dataset.logCal,
        protein: btn.dataset.logProt
      });
      await refreshDateData();
      showToast("Meal logged");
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
