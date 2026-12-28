// Home (Today) View: Planned Meals, Due Tasks (Clean + Life), Nutrition, and Quick Capture.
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
  logNutritionEntry
} from "../db.js";
import { toLocalDateKey, isTaskDue, formatTime12h } from "../schedule.js";
import { escapeHtml, confirmAction, showToast, preserveScroll } from "../ui.js";

let homeData = {
  adhoc: [],
  cleanDue: [],
  lifeDue: [],
  mealsToday: [],
  recipes: [],
  nutrition: { logs: [], totalCal: 0, totalProt: 0 }
};

export async function loadHomeView() {
  const container = document.getElementById("view-home");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountHomeSkeleton(container);
    container.dataset.mounted = "1";
  }

  try {
    const todayKey = toLocalDateKey();
    const [adhoc, cleanAll, lifeAll, mealPlan, recipes, nutrition] = await Promise.all([
      getAdHocTasks(),
      getCleanTasks(),
      getLifeTasks(),
      getMealPlan(),
      getRecipes(),
      getDailyNutrition(todayKey)
    ]);

    const today = new Date();
    homeData = {
      adhoc,
      cleanDue: cleanAll.filter((t) => isTaskDue(t.frequency, t.lastCompleted, today)),
      lifeDue: lifeAll.filter((t) => isTaskDue(t.frequency, t.lastCompleted, today)),
      mealsToday: mealPlan.filter((m) => m.date === todayKey),
      recipes,
      nutrition
    };

    preserveScroll(renderHomeContent);
  } catch (err) {
    console.error("Home load error:", err);
    showToast("Check Firestore rules & setup");
  }
}

function mountHomeSkeleton(container) {
  const dateLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric"
  });

  container.innerHTML = `
    <div class="space-y-5">
      <div class="px-1 pt-1 flex justify-between items-end">
        <div>
          <h1 class="text-3xl font-light text-stone-800 tracking-tight">Today</h1>
          <p class="text-[11px] font-bold text-stone-400 uppercase tracking-widest mt-0.5">${escapeHtml(dateLabel)}</p>
        </div>
        <div class="text-right">
          <span class="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Calories</span>
          <div class="text-xl font-light text-stone-800" id="home-calories">0 <span class="text-xs text-stone-400">/ 1,800</span></div>
        </div>
      </div>

      <!-- Today's Meals -->
      <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
          <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Today's Meals</h3>
          <span class="text-[10px] font-bold text-stone-400" id="home-prot-badge"></span>
        </div>
        <div id="home-meals-list" class="divide-y divide-stone-100">
          <div class="p-4 text-center text-xs text-stone-300 italic">Loading meals…</div>
        </div>
      </div>

      <!-- Today's Tasks (Clean + Life combined preview) -->
      <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
          <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Today's Tasks</h3>
          <span class="text-[10px] font-bold text-stone-400" id="home-task-count"></span>
        </div>
        <div id="home-tasks-list" class="divide-y divide-stone-100">
          <div class="p-4 text-center text-xs text-stone-300 italic">Loading tasks…</div>
        </div>
      </div>

      <!-- Quick Capture -->
      <div class="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b border-stone-100 bg-stone-50/60">
          <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Quick Capture</h3>
        </div>
        <div id="home-adhoc-list" class="divide-y divide-stone-100">
          <div class="p-4 text-center text-xs text-stone-300 italic">Loading…</div>
        </div>
        <form id="home-quick-form" class="p-3 border-t border-stone-100 flex gap-2">
          <input
            type="text"
            id="home-quick-input"
            placeholder="Jot down a task…"
            class="flex-grow bg-stone-50 border border-stone-200 px-3 py-2.5 text-sm rounded-lg focus:border-stone-400 text-stone-700"
          >
          <button type="submit" class="bg-stone-800 text-white px-4 rounded-lg text-sm font-bold active:bg-stone-600">+</button>
        </form>
      </div>
    </div>
  `;

  document.getElementById("home-quick-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("home-quick-input");
    const val = input.value.trim();
    if (!val) return;
    input.value = "";
    input.disabled = true;
    try {
      await addAdHocTask(val);
      homeData.adhoc = await getAdHocTasks();
      preserveScroll(renderAdHoc);
      showToast("Captured");
    } finally {
      input.disabled = false;
      input.focus();
    }
  });
}

function renderHomeContent() {
  const calEl = document.getElementById("home-calories");
  const protEl = document.getElementById("home-prot-badge");
  if (calEl) {
    calEl.innerHTML = `${homeData.nutrition.totalCal} <span class="text-xs font-normal text-stone-400">/ 1,800</span>`;
  }
  if (protEl) {
    protEl.textContent = homeData.nutrition.totalProt ? `${homeData.nutrition.totalProt}g protein` : "";
  }

  renderMealsToday();
  renderDueTasks();
  renderAdHoc();
}

function renderMealsToday() {
  const el = document.getElementById("home-meals-list");
  if (!el) return;

  const order = ["Breakfast", "Lunch", "Snack", "Dinner"];
  const planned = [...homeData.mealsToday].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const loggedItems = homeData.nutrition.logs;

  if (!planned.length && !loggedItems.length) {
    el.innerHTML = `<div class="p-4 text-center text-xs text-stone-300 italic">No meals planned or logged yet</div>`;
    return;
  }

  const rows = [];
  planned.forEach((p) => {
    const recipe = homeData.recipes.find((r) => r.name === p.recipe || r.id === p.recipeId);
    const alreadyLogged = loggedItems.some((l) => l.foodItem === p.recipe && l.mealType === p.type);
    rows.push(`
      <div class="px-4 py-3 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[10px] font-bold uppercase tracking-wider text-stone-400">${escapeHtml(p.type)}</div>
          <div class="text-sm font-semibold text-stone-800 truncate">${escapeHtml(p.recipe)}</div>
        </div>
        <button
          data-log-meal="${escapeHtml(p.recipe)}"
          data-log-type="${escapeHtml(p.type)}"
          data-log-cal="${escapeHtml(recipe?.calories || "")}"
          data-log-prot="${escapeHtml(recipe?.protein || "")}"
          class="${alreadyLogged ? "bg-emerald-50 text-emerald-600 border-emerald-200 cursor-default" : "bg-stone-100 text-stone-600 border-stone-200 active:bg-stone-200"} text-[10px] font-bold px-3 py-1.5 rounded-full border shrink-0"
          ${alreadyLogged ? "disabled" : ""}
        >${alreadyLogged ? "Logged ✓" : "Log"}</button>
      </div>
    `);
  });

  // Also show any nutrition logs not matching a planned meal slot
  loggedItems
    .filter((l) => !planned.some((p) => p.recipe === l.foodItem && p.type === l.mealType))
    .forEach((l) => {
      rows.push(`
        <div class="px-4 py-2.5 flex items-center justify-between bg-stone-50/40">
          <span class="text-sm text-stone-600">${escapeHtml(l.foodItem)}</span>
          <span class="text-[11px] text-stone-400">${l.calories || 0} kcal</span>
        </div>
      `);
    });

  el.innerHTML = rows.join("");

  el.querySelectorAll("[data-log-meal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      await logNutritionEntry({
        date: toLocalDateKey(),
        mealType: btn.dataset.logType,
        foodItem: btn.dataset.logMeal,
        calories: btn.dataset.logCal,
        protein: btn.dataset.logProt
      });
      homeData.nutrition = await getDailyNutrition(toLocalDateKey());
      preserveScroll(renderHomeContent);
      showToast("Meal logged");
    });
  });
}

function renderDueTasks() {
  const el = document.getElementById("home-tasks-list");
  const countEl = document.getElementById("home-task-count");
  if (!el) return;

  const combined = [
    ...homeData.lifeDue.map((t) => ({ ...t, source: "life" })),
    ...homeData.cleanDue.map((t) => ({ ...t, source: "clean" }))
  ];

  if (countEl) {
    countEl.textContent = combined.length ? `${combined.length} due` : "All done";
  }

  if (!combined.length) {
    el.innerHTML = `<div class="p-4 text-center text-xs text-emerald-600 bg-emerald-50/60 font-semibold">All caught up for today!</div>`;
    return;
  }

  el.innerHTML = combined
    .map((t) => {
      const dot = t.source === "life" ? "bg-purple-400" : "bg-emerald-400";
      const meta = t.source === "life"
        ? [t.time ? formatTime12h(t.time) : "", t.category || "Life"].filter(Boolean).join(" • ")
        : [t.zone || "Clean", t.level].filter(Boolean).join(" • ");
      return `
        <div class="px-4 py-3 flex items-center gap-3">
          <input
            type="checkbox"
            data-done-source="${t.source}"
            data-done-id="${escapeHtml(t.id)}"
            class="w-5 h-5 rounded border-stone-300 accent-stone-800 cursor-pointer shrink-0"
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
    .join("");

  el.querySelectorAll("[data-done-id]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      if (!cb.checked) return;
      const id = cb.dataset.doneId;
      const source = cb.dataset.doneSource;
      cb.parentElement.classList.add("checked-state");
      if (source === "clean") {
        await markCleanTaskComplete(id);
        homeData.cleanDue = homeData.cleanDue.filter((t) => t.id !== id);
      } else {
        await markLifeTaskComplete(id);
        homeData.lifeDue = homeData.lifeDue.filter((t) => t.id !== id);
      }
      preserveScroll(renderDueTasks);
      showToast("Nice work!");
    });
  });
}

function renderAdHoc() {
  const el = document.getElementById("home-adhoc-list");
  if (!el) return;

  if (!homeData.adhoc.length) {
    el.innerHTML = `<div class="p-4 text-center text-xs text-stone-300 italic">Nothing captured yet</div>`;
    return;
  }

  el.innerHTML = homeData.adhoc
    .map(
      (t) => `
      <div class="px-4 py-3 flex items-center gap-3">
        <input type="checkbox" data-adhoc-done="${escapeHtml(t.id)}" class="w-4 h-4 rounded border-stone-300 accent-stone-700 cursor-pointer shrink-0">
        <span class="text-sm text-stone-700 flex-grow">${escapeHtml(t.name)}</span>
        <button data-adhoc-del="${escapeHtml(t.id)}" data-adhoc-name="${escapeHtml(t.name)}" class="text-stone-300 hover:text-red-500 p-1 shrink-0" aria-label="Delete">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
        </button>
      </div>
    `
    )
    .join("");

  el.querySelectorAll("[data-adhoc-done]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      if (!cb.checked) return;
      cb.nextElementSibling.classList.add("checked-state");
      const id = cb.dataset.adhocDone;
      await completeAdHocTask(id);
      homeData.adhoc = homeData.adhoc.filter((t) => t.id !== id);
      setTimeout(() => preserveScroll(renderAdHoc), 250);
    });
  });

  el.querySelectorAll("[data-adhoc-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "Delete Task",
        message: `Remove "${btn.dataset.adhocName}"?`
      });
      if (!ok) return;
      const id = btn.dataset.adhocDel;
      await deleteAdHocTask(id);
      homeData.adhoc = homeData.adhoc.filter((t) => t.id !== id);
      preserveScroll(renderAdHoc);
    });
  });
}
