// Kitchen (Meals) v2 — ADHD-friendly interconnected loop:
// Pantry (1-tap In Stock/Out) <-> Recipes (smart matching + filters) <-> Plan (live badges) <-> Shop (auto-refills Pantry!)
import {
  getRecipes,
  saveRecipe,
  deleteRecipe,
  toggleRecipeFavorite,
  getAllRecipePhotos,
  saveRecipePhoto,
  deleteRecipePhoto,
  getInventory,
  addGroceryItem,
  addPantryItem,
  addRawInventoryRecord,
  updateInventoryItem,
  toggleGroceryItem,
  removeFromGrocery,
  togglePantryShop,
  deleteInventoryItem,
  completeShoppingTrip,
  getLastShoppingTrip,
  getMealPlan,
  removeMealPlanItem,
  addPlanIngredientsToGrocery
} from "../db.js";
import { startOfLocalDay, addDays, toLocalDateKey, analyzeRecipeStock } from "../schedule.js";
import { STARTER_PANTRY, STARTER_RECIPES } from "../kitchen-starter.js";
import { openFoodPicker, openMealEntryEditor } from "../food-picker.js";
import { openIngredientPicker } from "../ingredient-picker.js";
import { aiCleanSteps } from "../ai.js";
import { openAiRecipeImporter, openAiPantryScanner, openAiWeekPlanner } from "../ai-ui.js";
import { openAddInventorySheet } from "../kitchen-add.js";
import { escapeHtml, confirmAction, showToast, preserveScroll, compressImageFile } from "../ui.js";

let currentTab = "plan";
let weekOffset = 0;
let recipeFilter = "all";
let recipes = [];
let recipePhotos = {};
let inventory = [];
let mealPlan = [];
let lastTrip = "Never";
const expandedRecipes = new Set();

const STORES = ["General", "Costco", "Walmart", "Nugget", "Other"];
const RECIPE_TAGS = ["Quick", "High Protein", "Kid-Friendly", "Favorite"];

// Crisp minimalist outline SVG tag icons (matching bottom nav line-art style — zero emojis!)
const TAG_ICONS = {
  "Quick": `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"></circle><path d="M12 9v4l2.5 1.5"></path><path d="M9 2h6"></path></svg>`,
  "High Protein": `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M3 10v4"></path><path d="M6 7v10"></path><path d="M6 12h12"></path><path d="M18 7v10"></path><path d="M21 10v4"></path></svg>`,
  "Kid-Friendly": `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"></circle><circle cx="9.2" cy="10.2" r="0.6" fill="currentColor"></circle><circle cx="14.8" cy="10.2" r="0.6" fill="currentColor"></circle><path d="M8.8 14.2a4 4 0 006.4 0"></path></svg>`,
  "Favorite": `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><polygon points="12 3 14.8 8.6 21 9.5 16.5 13.9 17.6 20 12 17 6.4 20 7.5 13.9 3 9.5 9.2 8.6 12 3"></polygon></svg>`
};

export async function loadMealsView() {
  const container = document.getElementById("view-meals");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountMealsView(container);
    container.dataset.mounted = "1";
  }

  await refreshMealsData();
}

async function refreshMealsData() {
  try {
    const [r, photos, inv, plan, trip] = await Promise.all([
      getRecipes(),
      getAllRecipePhotos().catch(() => ({})),
      getInventory(),
      getMealPlan(),
      getLastShoppingTrip()
    ]);
    recipes = r;
    recipePhotos = photos || {};
    inventory = inv;
    mealPlan = plan;
    lastTrip = trip;
    preserveScroll(renderActiveTab);
  } catch (err) {
    console.error("Meals load error:", err);
    showToast("Could not load kitchen data");
  }
}

function mountMealsView(container) {
  container.innerHTML = `
    <div class="space-y-4">
      <div class="px-1 pt-1">
        <h1 class="text-3xl font-light text-stone-800 tracking-tight mb-3">Kitchen</h1>
        <div class="grid grid-cols-4 border-b border-stone-200">
          ${["plan", "recipes", "grocery", "pantry"]
            .map(
              (t) => `
              <button data-meals-tab="${t}" class="pb-3 text-xs font-bold uppercase tracking-widest border-b-2 transition-colors text-center">
                ${t === "grocery" ? "Shop" : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            `
            )
            .join("")}
        </div>
      </div>
      <div id="meals-tab-body"></div>
    </div>
  `;

  container.querySelectorAll("[data-meals-tab]").forEach((btn) => {
    btn.onclick = () => {
      currentTab = btn.dataset.mealsTab;
      renderActiveTab();
    };
  });
}

function renderActiveTab() {
  document.querySelectorAll("[data-meals-tab]").forEach((btn) => {
    const active = btn.dataset.mealsTab === currentTab;
    btn.classList.toggle("text-stone-800", active);
    btn.classList.toggle("border-stone-800", active);
    btn.classList.toggle("text-stone-400", !active);
    btn.classList.toggle("border-transparent", !active);
  });

  if (currentTab === "plan") renderPlan();
  else if (currentTab === "recipes") renderRecipes();
  else if (currentTab === "grocery") renderGrocery();
  else if (currentTab === "pantry") renderPantry();
}

async function seedStarterKitchen(btn) {
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Loading…";
  }
  const existingInv = new Set(inventory.map((i) => String(i.name || "").toLowerCase().trim()));
  for (const item of STARTER_PANTRY) {
    if (!existingInv.has(item.name.toLowerCase())) {
      await addRawInventoryRecord(item);
    }
  }
  const existingRec = new Set(recipes.map((r) => String(r.name || "").toLowerCase().trim()));
  for (const r of STARTER_RECIPES) {
    if (!existingRec.has(r.name.toLowerCase())) {
      await saveRecipe(null, r);
    }
  }
  await refreshMealsData();
  showToast("Starter pantry & 5 recipes loaded!");
}

// --- PLAN TAB ---
function renderPlan() {
  const body = document.getElementById("meals-tab-body");
  if (!body) return;

  const start = addDays(startOfLocalDay(), weekOffset * 7);
  const label =
    weekOffset === 0
      ? "THIS WEEK"
      : weekOffset === 1
      ? "NEXT WEEK"
      : weekOffset === -1
      ? "LAST WEEK"
      : `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${addDays(start, 6).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;

  const cards = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    const key = toLocalDateKey(d);
    const title = d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
    const dayMeals = mealPlan.filter((p) => p.date === key);

    let totalCal = 0;
    dayMeals.forEach((m) => {
      const r = recipes.find((rx) => rx.name === m.recipe || rx.id === m.recipeId);
      const c = m.calories || parseInt(String(r?.calories || "").replace(/\D/g, ""), 10);
      if (!Number.isNaN(c) && c > 0) totalCal += c;
    });

    // Clean, zero-clutter stacked sections: full meal names never cut off, amber text = missing ingredients!
    const slots = ["Breakfast", "Lunch", "Dinner", "Snacks"]
      .map((type) => {
        const items = dayMeals.filter((m) => m.type === type || (type === "Snacks" && m.type === "Snack"));
        const itemsHtml = items
          .map((m) => {
            const r = recipes.find((rx) => rx.name === m.recipe || rx.id === m.recipeId);
            const missing = r ? !analyzeRecipeStock(r, inventory).isReady : false;
            const textCls = missing ? "text-amber-600" : "text-stone-800";
            const servLabel = Number(m.servings) && Number(m.servings) !== 1 ? ` <span class="text-stone-400 font-normal text-xs">${m.servings}×</span>` : "";
            return `
              <div class="flex items-center justify-between gap-2 py-1 pl-0.5">
                <button data-plan-edit="${escapeHtml(m.id)}" class="text-left text-[13px] font-semibold leading-snug ${textCls} flex-grow active:opacity-60">
                  ${escapeHtml(m.recipe)}${servLabel}
                </button>
                <button data-plan-del="${escapeHtml(m.id)}" class="text-stone-300 hover:text-red-500 px-1.5 text-sm leading-none shrink-0" aria-label="Remove">×</button>
              </div>
            `;
          })
          .join("");

        return `
          <div class="py-1.5 border-b border-stone-100 last:border-0">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-widest text-stone-400">${type}</span>
              <button data-pick-date="${key}" data-pick-type="${type}" class="text-stone-300 hover:text-stone-700 text-base font-bold leading-none px-1.5 py-0.5" aria-label="Add to ${type}">+</button>
            </div>
            ${itemsHtml}
          </div>
        `;
      })
      .join("");

    return `
      <div class="bg-white border border-stone-200 rounded-xl shadow-sm px-4 py-3">
        <div class="flex justify-between items-center pb-2 mb-1 border-b border-stone-100">
          <span class="text-xs font-bold text-stone-800 uppercase tracking-wider">${escapeHtml(title)}</span>
          ${totalCal > 0 ? `<span class="text-[10px] font-bold text-stone-400">${totalCal} kcal</span>` : ""}
        </div>
        <div>${slots}</div>
      </div>
    `;
  }).join("");

  const starterBanner = !recipes.length && !inventory.length
    ? `<button id="plan-seed-btn" class="w-full bg-emerald-50 text-emerald-700 border border-emerald-200 py-3 rounded-xl text-xs font-bold">✨ Load Starter Pantry &amp; 5 Recipes to Try It Out</button>`
    : "";

  // Populate Grocery List lives cleanly at the BOTTOM so your week stays front and center!
  body.innerHTML = `
    <div class="space-y-3">
      <div class="flex justify-between items-center bg-white p-2 rounded-xl border border-stone-200">
        <button id="plan-prev" class="text-stone-500 px-3 py-1 font-bold text-lg">‹</button>
        <span class="text-xs font-bold text-stone-600 uppercase tracking-widest">${escapeHtml(label)}</span>
        <button id="plan-next" class="text-stone-500 px-3 py-1 font-bold text-lg">›</button>
      </div>
      ${starterBanner}
      ${cards}
      <div class="pt-2 space-y-2">
        <button id="plan-shop-btn" class="w-full bg-stone-800 text-white py-3.5 rounded-xl text-xs font-bold tracking-wider shadow-sm active:bg-stone-600">
          POPULATE GROCERY LIST
        </button>
        <button id="plan-ai-week-btn" class="w-full bg-white text-stone-700 border border-stone-200 py-3 rounded-xl text-xs font-bold tracking-wider shadow-sm flex items-center justify-center gap-1.5 active:bg-stone-50">
          <svg class="w-3.5 h-3.5 text-stone-500" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"></path></svg>
          <span>PLAN MY WEEK</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById("plan-prev").onclick = () => { weekOffset -= 1; renderPlan(); };
  document.getElementById("plan-next").onclick = () => { weekOffset += 1; renderPlan(); };
  document.getElementById("plan-seed-btn")?.addEventListener("click", (e) => seedStarterKitchen(e.target));
  document.getElementById("plan-ai-week-btn").onclick = () => {
    openAiWeekPlanner({
      recipes,
      inventory,
      weekStart: start,
      onChanged: async () => {
        const [r, p] = await Promise.all([getRecipes(), getMealPlan()]);
        recipes = r;
        mealPlan = p;
        preserveScroll(renderPlan);
      }
    });
  };

  document.getElementById("plan-shop-btn").onclick = async () => {
    const ok = await confirmAction({
      title: "Populate Shopping List",
      message: "Add missing ingredients from upcoming planned meals to Shop?",
      confirmText: "Add Items",
      destructive: false
    });
    if (!ok) return;
    const count = await addPlanIngredientsToGrocery();
    inventory = await getInventory();
    showToast(count ? `Added ${count} missing item${count === 1 ? "" : "s"}` : "You already have everything!");
    currentTab = "grocery";
    renderActiveTab();
  };

  body.querySelectorAll("[data-plan-edit]").forEach((btn) => {
    btn.onclick = () => {
      const entry = mealPlan.find((m) => m.id === btn.dataset.planEdit);
      if (!entry) return;
      const r = recipes.find((rx) => rx.name === entry.recipe || rx.id === entry.recipeId) || null;
      const missingInfo = r ? analyzeRecipeStock(r, inventory).missing : null;
      openMealEntryEditor({
        entry,
        recipe: r,
        missingInfo,
        onSaved: async () => {
          mealPlan = await getMealPlan();
          preserveScroll(renderPlan);
        },
        onOpenMissing: r ? () => openMissingPopup(r) : null
      });
    };
  });

  body.querySelectorAll("[data-pick-date]").forEach((btn) => {
    btn.onclick = () =>
      openFoodPicker({
        dateKey: btn.dataset.pickDate,
        mealType: btn.dataset.pickType,
        recipes,
        inventory,
        onSaved: async () => {
          mealPlan = await getMealPlan();
          preserveScroll(renderPlan);
        }
      });
  });
  body.querySelectorAll("[data-plan-del]").forEach((btn) => {
    btn.onclick = async () => {
      await removeMealPlanItem(btn.dataset.planDel);
      mealPlan = await getMealPlan();
      preserveScroll(renderPlan);
    };
  });
}

function openMissingPopup(recipe) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  const st = analyzeRecipeStock(recipe, inventory);

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800 text-sm truncate pr-2">${escapeHtml(recipe.name)}</h3>
          <button id="mp-close" class="p-1.5 text-stone-400">✕</button>
        </div>
        <div class="divide-y divide-stone-100">
          ${st.missing
            .map((m) => `
              <div class="py-2.5 flex items-center justify-between gap-2 text-xs">
                <span class="text-stone-700">${escapeHtml(m.raw)}</span>
                ${
                  m.onList
                    ? `<span class="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-full">On Shop</span>`
                    : `<button data-mp-add="${escapeHtml(m.cleanName)}" class="text-[10px] font-bold bg-stone-800 text-white px-2.5 py-1 rounded-full shrink-0">+ Shop</button>`
                }
              </div>
            `)
            .join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("mp-close").onclick = () => { root.innerHTML = ""; };
  root.querySelectorAll("[data-mp-add]").forEach((btn) => {
    btn.onclick = async () => {
      await addGroceryItem(btn.dataset.mpAdd, "General");
      inventory = await getInventory();
      preserveScroll(renderPlan);
      openMissingPopup(recipe);
      showToast(`Added ${btn.dataset.mpAdd} to Shop`);
    };
  });
}

// --- RECIPES TAB ---
function renderRecipes() {
  const body = document.getElementById("meals-tab-body");
  if (!body) return;

  const analyzed = recipes.map((r) => ({
    recipe: r,
    stock: analyzeRecipeStock(r, inventory)
  }));

  const filtered = analyzed.filter(({ recipe, stock }) => {
    const tags = Array.isArray(recipe.tags) ? recipe.tags : [];
    if (recipeFilter === "ready") return stock.isReady;
    if (recipeFilter === "close") return stock.missingCount >= 1 && stock.missingCount <= 2;
    if (recipeFilter === "quick") return tags.includes("Quick");
    if (recipeFilter === "protein") return tags.includes("High Protein");
    if (recipeFilter === "kid") return tags.includes("Kid-Friendly");
    if (recipeFilter === "fav") return tags.includes("Favorite");
    return true;
  });

  // Sort Ready Now recipes to the top automatically
  filtered.sort((a, b) => a.stock.missingCount - b.stock.missingCount);

  const filterChips = [
    ["all", "All", ""],
    ["ready", "Ready", ""],
    ["close", "Missing 1–2", ""],
    ["quick", "", TAG_ICONS["Quick"]],
    ["protein", "", TAG_ICONS["High Protein"]],
    ["kid", "", TAG_ICONS["Kid-Friendly"]],
    ["fav", "", TAG_ICONS["Favorite"]]
  ];

  const chipsHtml = `
    <div class="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
      ${filterChips
        .map(
          ([k, lbl, icon]) => `
          <button data-rfilter="${k}" title="${k === "quick" ? "Quick" : k === "protein" ? "High Protein" : k === "kid" ? "Kid-Friendly" : k === "fav" ? "Favorites" : lbl}" class="${icon ? "p-2" : "px-3 py-1.5"} rounded-lg text-[11px] font-bold whitespace-nowrap border flex items-center justify-center ${recipeFilter === k ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">${icon || lbl}</button>
        `
        )
        .join("")}
    </div>
  `;

  let listHtml = "";
  if (!recipes.length) {
    listHtml = `
      <div class="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
        <p class="text-sm font-bold text-stone-700">Your cookbook is empty</p>
        <p class="text-xs text-stone-400">Load 5 basic recipes + starter pantry to see the smart matching live, or write your own!</p>
        <button id="recipes-seed-btn" class="w-full bg-emerald-600 text-white py-3 rounded-xl text-xs font-bold shadow-sm">Load 5 Starter Recipes &amp; Pantry</button>
      </div>
    `;
  } else if (!filtered.length) {
    listHtml = `<div class="p-8 text-center text-xs text-stone-300 italic bg-white border border-stone-200 rounded-xl">No recipes match this filter yet.</div>`;
  } else {
    listHtml = filtered
      .map(({ recipe: r, stock }) => {
        const isOpen = expandedRecipes.has(r.id);
        const tags = Array.isArray(r.tags) ? r.tags : [];
        const isFav = tags.includes("Favorite");
        const badge = stock.isReady
          ? `<span class="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">Ready</span>`
          : `<span class="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-bold">Missing ${stock.missingCount}</span>`;

        const tagPills = tags
          .filter((t) => t !== "Favorite" && TAG_ICONS[t])
          .map((t) => `<span class="inline-flex items-center justify-center bg-stone-100 text-stone-600 p-1 rounded" title="${escapeHtml(t)}" aria-label="${escapeHtml(t)}">${TAG_ICONS[t]}</span>`)
          .join("");

        const calNum = parseInt(String(r.calories || "").replace(/\D/g, ""), 10) || 0;
        const protNum = parseInt(String(r.protein || "").replace(/\D/g, ""), 10) || 0;
        const macroText = [
          calNum ? `${calNum} cal/serv` : "",
          protNum ? `${protNum}g prot` : ""
        ].filter(Boolean).join(" • ");

        const ingRows = stock.details
          .map((p) => {
            if (p.inStock) {
              return `<div class="flex justify-between py-2 border-b border-stone-100 text-xs"><span class="text-emerald-700">✓ ${escapeHtml(p.raw)}</span><span class="text-[9px] text-emerald-500 font-bold uppercase">${p.isFreebie ? "Staple" : "In Stock"}</span></div>`;
            }
            if (p.onList) {
              return `<div class="flex justify-between py-2 border-b border-stone-100 text-xs"><span class="text-stone-400">${escapeHtml(p.raw)}</span><span class="text-[9px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded font-bold">On Shop</span></div>`;
            }
            return `<div class="flex justify-between items-center py-2 border-b border-stone-100 text-xs gap-2"><span class="text-stone-800 font-semibold">${escapeHtml(p.raw)}</span><button data-shop-ing="${escapeHtml(p.cleanName)}" class="text-[10px] bg-stone-800 text-white px-2.5 py-1 rounded-full font-bold shrink-0">+ Shop</button></div>`;
          })
          .join("");

        const instList = Array.isArray(r.instructions) ? r.instructions : [];
        const instHtml = instList.length
          ? `<div class="mt-3 pt-2 border-t border-stone-100"><div class="text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-1.5">Instructions</div><ol class="list-decimal pl-4 text-xs text-stone-600 space-y-1">${instList.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol></div>`
          : "";

        const photoUrl = recipePhotos[r.id] || "";
        const thumbHtml = photoUrl
          ? `<img src="${photoUrl}" alt="" class="w-12 h-12 rounded-lg object-cover shrink-0 border border-stone-200">`
          : "";
        const heroHtml = photoUrl
          ? `<img src="${photoUrl}" alt="${escapeHtml(r.name)}" class="w-full max-h-52 object-cover rounded-xl mt-3 mb-2 border border-stone-200">`
          : "";

        return `
          <div class="bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
            <div class="p-3.5 flex justify-between items-center gap-3">
              <button data-toggle-recipe="${escapeHtml(r.id)}" class="flex items-center gap-3 flex-grow text-left min-w-0">
                ${thumbHtml}
                <div class="min-w-0">
                  <h4 class="font-bold text-stone-800 text-sm truncate">${escapeHtml(r.name)}</h4>
                  <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                    ${badge}
                    ${tagPills}
                    ${macroText ? `<span class="text-[10px] text-stone-400">${escapeHtml(macroText)}</span>` : ""}
                  </div>
                </div>
              </button>
              <button data-fav-recipe="${escapeHtml(r.id)}" class="p-1.5 shrink-0 ${isFav ? "text-amber-400" : "text-stone-300"}" aria-label="Favorite">
                <svg class="w-4 h-4" fill="${isFav ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><polygon points="12 3 14.8 8.6 21 9.5 16.5 13.9 17.6 20 12 17 6.4 20 7.5 13.9 3 9.5 9.2 8.6 12 3"></polygon></svg>
              </button>
            </div>
            <div class="${isOpen ? "" : "hidden"} bg-stone-50/60 px-4 pb-4 border-t border-stone-100">
              ${heroHtml}
              ${ingRows}
              ${instHtml}
              <div class="flex justify-between items-center pt-3 mt-3 border-t border-stone-100">
                <div class="flex gap-2">
                  <button data-edit-recipe="${escapeHtml(r.id)}" class="text-[11px] bg-white text-stone-600 px-3 py-1.5 rounded-lg border border-stone-200 font-bold">Edit</button>
                  ${!stock.isReady ? `<button data-shop-all-missing="${escapeHtml(r.id)}" class="text-[11px] bg-stone-800 text-white px-3 py-1.5 rounded-lg font-bold">+ Add Missing</button>` : ""}
                </div>
                <button data-del-recipe="${escapeHtml(r.id)}" data-del-name="${escapeHtml(r.name)}" class="text-[11px] text-red-400 hover:text-red-600 font-semibold px-2 py-1">Delete</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  body.innerHTML = `
    <div class="space-y-3">
      <div class="grid grid-cols-2 gap-2">
        <button id="btn-write-recipe" class="bg-stone-800 text-white py-3 rounded-xl text-xs font-bold shadow-sm active:bg-stone-700">+ Write Recipe</button>
        <button id="btn-ai-import" class="bg-white text-stone-700 border border-stone-200 py-3 rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 active:bg-stone-50">
          <svg class="w-3.5 h-3.5 text-stone-500" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"></path></svg>
          <span>AI Import</span>
        </button>
      </div>
      ${chipsHtml}
      ${listHtml}
    </div>
  `;

  document.getElementById("btn-write-recipe").onclick = () => openRecipeModal(null);
  document.getElementById("btn-ai-import").onclick = () => {
    openAiRecipeImporter({
      onParsed: (parsed) => openRecipeModal(null, parsed)
    });
  };
  document.getElementById("recipes-seed-btn")?.addEventListener("click", (e) => seedStarterKitchen(e.target));

  body.querySelectorAll("[data-rfilter]").forEach((btn) => {
    btn.onclick = () => {
      recipeFilter = btn.dataset.rfilter;
      preserveScroll(renderRecipes);
    };
  });

  body.querySelectorAll("[data-toggle-recipe]").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.toggleRecipe;
      if (expandedRecipes.has(id)) expandedRecipes.delete(id);
      else expandedRecipes.add(id);
      preserveScroll(renderRecipes);
    };
  });

  body.querySelectorAll("[data-fav-recipe]").forEach((btn) => {
    btn.onclick = async () => {
      const r = recipes.find((rx) => rx.id === btn.dataset.favRecipe);
      if (!r) return;
      await toggleRecipeFavorite(r.id, r.tags || []);
      recipes = await getRecipes();
      preserveScroll(renderRecipes);
    };
  });

  body.querySelectorAll("[data-shop-ing]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await addGroceryItem(btn.dataset.shopIng, "General");
      inventory = await getInventory();
      preserveScroll(renderRecipes);
      showToast(`Added ${btn.dataset.shopIng}`);
    };
  });

  body.querySelectorAll("[data-shop-all-missing]").forEach((btn) => {
    btn.onclick = async () => {
      const r = recipes.find((rx) => rx.id === btn.dataset.shopAllMissing);
      if (!r) return;
      const st = analyzeRecipeStock(r, inventory);
      let count = 0;
      for (const m of st.missing) {
        if (!m.onList) {
          await addGroceryItem(m.cleanName, "General");
          count += 1;
        }
      }
      inventory = await getInventory();
      preserveScroll(renderRecipes);
      showToast(count ? `Added ${count} missing item${count === 1 ? "" : "s"}` : "Already on Shop list!");
    };
  });

  body.querySelectorAll("[data-edit-recipe]").forEach((btn) => {
    btn.onclick = () => {
      const r = recipes.find((rx) => rx.id === btn.dataset.editRecipe);
      if (r) openRecipeModal(r);
    };
  });

  body.querySelectorAll("[data-del-recipe]").forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmAction({ title: "Delete Recipe", message: `Delete "${btn.dataset.delName}"?` });
      if (!ok) return;
      await deleteRecipe(btn.dataset.delRecipe);
      recipes = await getRecipes();
      preserveScroll(renderRecipes);
      showToast("Recipe deleted");
    };
  });
}

// --- SHOP (GROCERY) TAB ---
function renderGrocery() {
  const body = document.getElementById("meals-tab-body");
  if (!body) return;

  const list = inventory.filter((i) => i.shopStatus === "List" || i.shopStatus === "Cart");
  const groups = {};
  list.forEach((i) => {
    const store = i.store || "General";
    if (!groups[store]) groups[store] = [];
    groups[store].push(i);
  });

  const groupsHtml = Object.keys(groups).length
    ? Object.keys(groups)
        .sort()
        .map(
          (store) => `
          <div>
            <div class="text-[11px] font-bold text-stone-400 uppercase tracking-widest mt-4 mb-2 px-1">${escapeHtml(store)}</div>
            <div class="bg-white border border-stone-200 rounded-xl shadow-sm divide-y divide-stone-100">
              ${groups[store]
                .map(
                  (i) => `
                  <div class="p-3 flex items-center gap-3">
                    <input type="checkbox" ${i.shopStatus === "Cart" ? "checked" : ""} data-groc-toggle="${escapeHtml(i.id)}" data-groc-status="${escapeHtml(i.shopStatus)}" class="w-5 h-5 accent-stone-800 cursor-pointer shrink-0">
                    <span class="text-sm flex-grow ${i.shopStatus === "Cart" ? "line-through text-stone-300" : "text-stone-800"}">
                      ${escapeHtml(i.name)} ${i.notes ? `<span class="text-xs text-indigo-500 font-bold">(${escapeHtml(i.notes)})</span>` : ""}${i.type === "Other" ? `<span class="text-[9px] bg-stone-100 text-stone-400 px-1.5 py-0.5 rounded font-bold ml-1.5 align-middle">Other</span>` : ""}
                    </span>
                    <button data-inv-edit="${escapeHtml(i.id)}" class="text-stone-300 hover:text-stone-600 p-1.5" aria-label="Edit">✎</button>
                    <button data-groc-del="${escapeHtml(i.id)}" class="text-stone-300 hover:text-red-500 p-1.5" aria-label="Remove">×</button>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        `
        )
        .join("")
    : `<div class="p-8 text-center text-xs text-stone-300 italic bg-white border border-stone-200 rounded-xl">Shopping list is empty</div>`;

  body.innerHTML = `
    <div class="space-y-3">
      <button id="shop-add-btn" class="w-full bg-stone-800 text-white py-3 rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 active:bg-stone-700">
        <span class="text-base leading-none">+</span>
        <span>Add Item</span>
      </button>
      ${groupsHtml}
      ${
        list.some((i) => i.shopStatus === "Cart")
          ? `<button id="btn-complete-trip" class="w-full bg-emerald-600 text-white py-3.5 rounded-xl font-bold text-sm mt-4 shadow-sm">COMPLETE TRIP</button>`
          : ""
      }
      <p class="text-[10px] text-center text-stone-400 pt-2">Last trip: ${escapeHtml(lastTrip)}</p>
    </div>
  `;

  document.getElementById("shop-add-btn").onclick = () => {
    openAddInventorySheet({
      mode: "shop",
      stores: STORES,
      inventory,
      onSaved: async () => {
        inventory = await getInventory();
        preserveScroll(renderGrocery);
      },
      onScan: () => {
        openAiPantryScanner({
          stores: STORES,
          target: "shop",
          onSaved: async () => {
            inventory = await getInventory();
            preserveScroll(renderGrocery);
          }
        });
      }
    });
  };

  body.querySelectorAll("[data-groc-toggle]").forEach((cb) => {
    cb.onchange = async () => {
      await toggleGroceryItem(cb.dataset.grocToggle, cb.dataset.grocStatus);
      inventory = await getInventory();
      preserveScroll(renderGrocery);
    };
  });

  body.querySelectorAll("[data-groc-del]").forEach((btn) => {
    btn.onclick = async () => {
      await removeFromGrocery(btn.dataset.grocDel);
      inventory = await getInventory();
      preserveScroll(renderGrocery);
    };
  });

  body.querySelectorAll("[data-inv-edit]").forEach((btn) => {
    btn.onclick = () => {
      const item = inventory.find((i) => i.id === btn.dataset.invEdit);
      if (item) openInventoryModal(item);
    };
  });

  const completeBtn = document.getElementById("btn-complete-trip");
  if (completeBtn) {
    completeBtn.onclick = async () => {
      const hasOther = list.some((i) => i.shopStatus === "Cart" && i.type === "Other");
      const ok = await confirmAction({
        title: "Complete Trip",
        message: hasOther
          ? "Move food items into Pantry as In Stock and clear Other items?"
          : "Move checked items straight into Pantry as In Stock?",
        confirmText: "Complete",
        destructive: false
      });
      if (!ok) return;
      lastTrip = await completeShoppingTrip();
      inventory = await getInventory();
      preserveScroll(renderGrocery);
      showToast(hasOther ? "Trip complete!" : "Pantry refilled!");
    };
  }
}

// --- PANTRY TAB (Shows ALL items — Staples & One-Offs — with 1-tap In Stock / Out toggle + X delete!) ---
// IMPORTANT: Keep search input mounted outside the re-rendered rows so iPhone keyboard NEVER drops!
function renderPantry() {
  const body = document.getElementById("meals-tab-body");
  if (!body) return;

  if (!body.querySelector("#pantry-rows")) {
    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex gap-2">
          <input id="pantry-search" placeholder="Search pantry…" class="flex-grow min-w-0 bg-white border border-stone-200 px-3 py-2.5 text-xs rounded-xl">
          <select id="pantry-sort" class="bg-white border border-stone-200 px-2 py-2.5 text-xs rounded-xl text-stone-600">
            <option value="az">A–Z</option>
            <option value="store">Store</option>
            <option value="status">In / Out</option>
          </select>
          <button type="button" id="pantry-add-btn" class="bg-stone-800 text-white px-4 rounded-xl font-bold text-lg leading-none shrink-0 active:bg-stone-700" aria-label="Add pantry item">+</button>
        </div>
        <p class="text-[10px] text-stone-400 px-1">Tap the cart to add to Shop (even if in stock) • Tap a name to mark Out or edit</p>
        <div id="pantry-rows" class="space-y-3"></div>
      </div>
    `;

    document.getElementById("pantry-search").oninput = () => renderPantryRows();
    document.getElementById("pantry-sort").onchange = () => renderPantryRows();
    document.getElementById("pantry-add-btn").onclick = () => {
      openAddInventorySheet({
        mode: "pantry",
        stores: STORES,
        inventory,
        onSaved: async () => {
          inventory = await getInventory();
          preserveScroll(renderPantryRows);
        },
        onScan: () => {
          openAiPantryScanner({
            stores: STORES,
            onSaved: async () => {
              inventory = await getInventory();
              preserveScroll(renderPantryRows);
            }
          });
        }
      });
    };
  }

  renderPantryRows();
}

function renderPantryRows() {
  const container = document.getElementById("pantry-rows");
  if (!container) return;

  const searchVal = document.getElementById("pantry-search")?.value || "";
  const sortVal = document.getElementById("pantry-sort")?.value || "az";

  // Keep Pantry strictly food (non-food "Other" items stay Shop-only!)
  let items = inventory.filter((i) => i.type !== "Other");
  if (searchVal) {
    const q = searchVal.toLowerCase().trim();
    items = items.filter((i) =>
      String(i.name || "").toLowerCase().includes(q) ||
      String(i.store || "").toLowerCase().includes(q)
    );
  }

  if (!items.length) {
    container.innerHTML = `<div class="bg-white border border-stone-200 rounded-xl p-8 text-center text-xs text-stone-300 italic">${searchVal ? "No matching items" : "Pantry is empty"}</div>`;
    return;
  }

  const rowHtml = (i) => {
    const inStock = i.stockStatus === "In Stock";
    const onShop = i.shopStatus === "List" || i.shopStatus === "Cart";
    const oneOffBadge = i.type === "OneOff" || i.category === "Recipe"
      ? `<span class="text-[9px] bg-stone-100 text-stone-400 px-1.5 py-0.5 rounded font-bold ml-1">1-off</span>`
      : "";
    const cartBtnCls = onShop
      ? "bg-stone-800 text-white border-stone-800"
      : "bg-white text-stone-400 border-stone-200 hover:text-stone-700";
    return `
      <div class="p-3 flex items-center justify-between gap-2">
        <button data-inv-edit="${escapeHtml(i.id)}" class="min-w-0 flex-grow text-left">
          <div class="text-sm font-medium ${inStock ? "text-stone-800" : "text-amber-600"} truncate">
            ${escapeHtml(i.name)} ${i.notes ? `<span class="text-[10px] text-indigo-500 font-bold">(${escapeHtml(i.notes)})</span>` : ""}${oneOffBadge}
          </div>
          <div class="text-[10px] uppercase tracking-wider text-stone-400">
            ${escapeHtml(i.store || "General")}${onShop ? " • On Shop" : ""}${!inStock ? " • Out" : ""}
          </div>
        </button>
        <div class="flex items-center gap-1 shrink-0">
          <button data-pantry-cart="${escapeHtml(i.id)}" data-on-shop="${onShop ? "1" : "0"}" class="p-2 rounded-lg border transition-colors ${cartBtnCls}" aria-label="${onShop ? "Remove from Shop" : "Add to Shop"}">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.7 13.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6"></path></svg>
          </button>
          <button data-pantry-del="${escapeHtml(i.id)}" data-pantry-name="${escapeHtml(i.name)}" class="text-stone-300 hover:text-red-500 p-1.5 text-base leading-none" aria-label="Delete">×</button>
        </div>
      </div>
    `;
  };

  if (sortVal === "store") {
    const groups = {};
    items.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    items.forEach((i) => {
      const s = i.store || "General";
      if (!groups[s]) groups[s] = [];
      groups[s].push(i);
    });
    container.innerHTML = Object.keys(groups)
      .sort()
      .map(
        (store) => `
        <div>
          <div class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5 px-1">${escapeHtml(store)}</div>
          <div class="bg-white border border-stone-200 rounded-xl shadow-sm divide-y divide-stone-100">
            ${groups[store].map(rowHtml).join("")}
          </div>
        </div>
      `
      )
      .join("");
  } else {
    if (sortVal === "status") {
      items.sort((a, b) => String(a.stockStatus || "").localeCompare(String(b.stockStatus || "")) || String(a.name || "").localeCompare(String(b.name || "")));
    } else {
      items.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    }
    container.innerHTML = `<div class="bg-white border border-stone-200 rounded-xl shadow-sm divide-y divide-stone-100">${items.map(rowHtml).join("")}</div>`;
  }

  container.querySelectorAll("[data-pantry-cart]").forEach((btn) => {
    btn.onclick = async () => {
      const wasOnShop = btn.dataset.onShop === "1";
      const added = await togglePantryShop(btn.dataset.pantryCart, wasOnShop);
      inventory = await getInventory();
      preserveScroll(renderPantryRows);
      showToast(added ? "Added to Shop" : "Removed from Shop");
    };
  });

  container.querySelectorAll("[data-inv-edit]").forEach((btn) => {
    btn.onclick = () => {
      const item = inventory.find((i) => i.id === btn.dataset.invEdit);
      if (item) openInventoryModal(item);
    };
  });

  container.querySelectorAll("[data-pantry-del]").forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmAction({ title: "Remove Item", message: `Remove "${btn.dataset.pantryName}" from Pantry?` });
      if (!ok) return;
      await deleteInventoryItem(btn.dataset.pantryDel);
      inventory = await getInventory();
      preserveScroll(renderPantryRows);
    };
  });
}

// Recipe/Food picker now lives in shared ../food-picker.js!

function openRecipeModal(recipe, prefill = null) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  const seed = recipe || prefill || null;
  const activeTags = new Set(Array.isArray(seed?.tags) ? seed.tags : []);
  let pendingPhoto = recipe?.id ? (recipePhotos[recipe.id] || null) : null;
  let photoChanged = false;
  // Structured ingredient list (tracks optional auto-calculated macros per line!)
  const ingItems = (Array.isArray(seed?.ingredients) ? seed.ingredients : []).map((raw) => ({
    line: String(raw),
    calories: 0,
    protein: 0
  }));

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800">${recipe ? "Edit Recipe" : prefill ? "Review Imported Recipe" : "Write Recipe"}</h3>
          <button id="rm-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>

        <!-- Photo picker (Add / Change / Remove — stored compressed in Firestore!) -->
        <div id="rm-photo-box"></div>
        <input id="rm-photo-input" type="file" accept="image/*" class="hidden">

        <input id="rm-name" value="${escapeHtml(seed?.name || "")}" placeholder="Recipe Name" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Yield (serv)</label>
            <input id="rm-serv" value="${escapeHtml(seed?.servings || "")}" placeholder="e.g. 4" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Cal / serving</label>
            <input id="rm-cal" value="${escapeHtml(seed?.calories || "")}" placeholder="e.g. 520" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Prot g / serv</label>
            <input id="rm-prot" value="${escapeHtml(seed?.protein || "")}" placeholder="e.g. 36" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
          </div>
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-stone-400 mb-1.5">Tags</label>
          <div class="flex flex-wrap gap-1.5">
            ${RECIPE_TAGS.map(
              (t) => `
              <label class="cursor-pointer">
                <input type="checkbox" value="${escapeHtml(t)}" class="rm-tag hidden peer" ${activeTags.has(t) ? "checked" : ""}>
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-100 text-stone-600 peer-checked:bg-stone-800 peer-checked:text-white peer-checked:border-stone-800">${TAG_ICONS[t] || ""}<span>${escapeHtml(t)}</span></span>
              </label>
            `
            ).join("")}
          </div>
        </div>
        <!-- Structured Ingredients list (mirrors Plan's clean + flow!) -->
        <div class="bg-stone-50 border border-stone-200 rounded-xl overflow-hidden">
          <div class="px-3 py-2 border-b border-stone-200/70 flex items-center justify-between">
            <label class="text-[10px] font-bold uppercase tracking-widest text-stone-400">Ingredients</label>
            <button type="button" id="rm-add-ing" class="w-6 h-6 rounded-full bg-white border border-stone-200 text-stone-700 font-bold text-sm leading-none flex items-center justify-center active:bg-stone-100" aria-label="Add ingredient">+</button>
          </div>
          <div id="rm-ing-list" class="divide-y divide-stone-200/60"></div>
          <div id="rm-macro-calc" class="hidden px-3 py-2 bg-emerald-50/70 border-t border-emerald-100 flex items-center justify-between gap-2">
            <span id="rm-macro-calc-text" class="text-[11px] font-semibold text-emerald-800"></span>
            <button type="button" id="rm-macro-apply" class="text-[10px] font-bold bg-emerald-600 text-white px-2.5 py-1 rounded-full shrink-0">Apply</button>
          </div>
        </div>
        <div>
          <div class="flex items-center justify-between gap-2 mb-1">
            <label class="text-[9px] font-bold uppercase text-stone-400">Instructions (one step per line)</label>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" id="rm-clean-inst" class="inline-flex items-center gap-1 text-[10px] font-bold text-stone-600 bg-white border border-stone-200 px-2 py-1 rounded-md active:bg-stone-100">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"></path></svg>
                <span id="rm-clean-label">Clean Up</span>
              </button>
              <button type="button" id="rm-dictate-inst" class="inline-flex items-center gap-1 text-[10px] font-bold text-stone-500 bg-stone-100 border border-stone-200 px-2 py-1 rounded-md active:bg-stone-200">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"></path><path d="M19 10v2a7 7 0 01-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                <span id="rm-dictate-label">Dictate</span>
              </button>
            </div>
          </div>
          <textarea id="rm-inst" rows="2" placeholder="Talk or paste messy steps, then tap Clean Up…" class="auto-grow w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg overflow-hidden resize-none">${escapeHtml((seed?.instructions || []).join("\n"))}</textarea>
        </div>
        <button id="rm-save" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">SAVE RECIPE</button>
      </div>
    </div>
  `;

  const renderIngList = () => {
    const listEl = document.getElementById("rm-ing-list");
    if (!listEl) return;
    if (!ingItems.length) {
      listEl.innerHTML = `<div class="px-3 py-3 text-xs text-stone-400 italic text-center">Tap + to add ingredients</div>`;
    } else {
      listEl.innerHTML = ingItems
        .map(
          (item, idx) => `
          <div class="px-3 py-2 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-[13px] font-medium text-stone-800">${escapeHtml(item.line)}</div>
              ${item.calories ? `<div class="text-[10px] text-stone-400">~${item.calories} cal${item.protein ? ` • ${item.protein}g prot` : ""}</div>` : ""}
            </div>
            <button type="button" data-rm-ing-del="${idx}" class="text-stone-300 hover:text-red-500 px-1.5 text-sm leading-none shrink-0">×</button>
          </div>
        `
        )
        .join("");
      listEl.querySelectorAll("[data-rm-ing-del]").forEach((btn) => {
        btn.onclick = () => {
          ingItems.splice(Number(btn.dataset.rmIngDel), 1);
          renderIngList();
        };
      });
    }

    // Live per-serving calorie/protein calculator — hides automatically once synced!
    const totalCal = ingItems.reduce((s, it) => s + (Number(it.calories) || 0), 0);
    const totalProt = ingItems.reduce((s, it) => s + (Number(it.protein) || 0), 0);
    const servRaw = parseFloat(document.getElementById("rm-serv")?.value || "1");
    const servYield = Number.isFinite(servRaw) && servRaw > 0 ? servRaw : 1;
    const calcBar = document.getElementById("rm-macro-calc");
    const calcText = document.getElementById("rm-macro-calc-text");
    const calEl = document.getElementById("rm-cal");
    const protEl = document.getElementById("rm-prot");

    const perCal = Math.round(totalCal / servYield);
    const perProt = Math.round(totalProt / servYield);
    const curCal = parseInt(String(calEl?.value || "").replace(/\D/g, ""), 10) || 0;
    const curProt = parseInt(String(protEl?.value || "").replace(/\D/g, ""), 10) || 0;
    const isSynced = curCal === perCal && curProt === perProt;

    if (calcBar && calcText && (totalCal > 0 || totalProt > 0) && !isSynced) {
      calcText.textContent = `Est. ${perCal} cal • ${perProt}g prot / serv (${servYield} serv)`;
      calcBar.classList.remove("hidden");
      document.getElementById("rm-macro-apply").onclick = () => {
        calEl.value = String(perCal);
        protEl.value = String(perProt);
        calcBar.classList.add("hidden");
        showToast("Synced!");
      };
    } else if (calcBar) {
      calcBar.classList.add("hidden");
    }
  };
  renderIngList();

  document.getElementById("rm-serv").addEventListener("input", renderIngList);
  document.getElementById("rm-cal").addEventListener("input", renderIngList);
  document.getElementById("rm-prot").addEventListener("input", renderIngList);
  document.getElementById("rm-add-ing").onclick = () => {
    openIngredientPicker({
      inventory,
      onAdd: (added) => {
        ingItems.push(added);
        renderIngList();
      }
    });
  };

  // AI Clean Up button: converts rambling voice notes into crisp numbered steps
  document.getElementById("rm-clean-inst")?.addEventListener("click", async () => {
    const ta = document.getElementById("rm-inst");
    const btn = document.getElementById("rm-clean-inst");
    const labelEl = document.getElementById("rm-clean-label");
    const raw = ta?.value.trim() || "";
    if (!raw) return showToast("Type or dictate some notes first!");
    if (btn) btn.disabled = true;
    if (labelEl) labelEl.textContent = "Cleaning…";
    try {
      const steps = await aiCleanSteps(raw);
      if (!steps.length) throw new Error("No steps returned.");
      ta.value = steps.join("\n");
      ta.dispatchEvent(new Event("input"));
      showToast("Steps cleaned up!");
    } catch (err) {
      showToast(err && err.message ? err.message : "Could not clean up steps");
    } finally {
      if (btn) btn.disabled = false;
      if (labelEl) labelEl.textContent = "Clean Up";
    }
  });

  // Voice dictation button for Instructions (with graceful iPhone keyboard tip fallback)
  document.getElementById("rm-dictate-inst")?.addEventListener("click", () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      document.getElementById("rm-inst")?.focus();
      showToast("Tap the mic on your phone keyboard to dictate!");
      return;
    }
    const labelEl = document.getElementById("rm-dictate-label");
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    labelEl.textContent = "Listening…";
    rec.onresult = (evt) => {
      const text = evt.results[0][0].transcript.trim();
      const ta = document.getElementById("rm-inst");
      if (ta && text) {
        ta.value = ta.value.trim() ? `${ta.value.trim()}\n${text}` : text;
        ta.dispatchEvent(new Event("input"));
      }
    };
    rec.onend = () => { if (labelEl) labelEl.textContent = "Dictate"; };
    rec.onerror = () => {
      if (labelEl) labelEl.textContent = "Dictate";
      showToast("Try the mic on your phone keyboard!");
    };
    rec.start();
  });

  // Auto-grow textareas so your thumb smoothly scrolls the entire popup (no nested box scrolling!)
  root.querySelectorAll(".auto-grow").forEach((ta) => {
    const resize = () => {
      ta.style.height = "auto";
      ta.style.height = `${ta.scrollHeight + 2}px`;
    };
    ta.addEventListener("input", resize);
    requestAnimationFrame(resize);
  });

  // Photo box renderer (Add / Change / Remove)
  const photoBox = document.getElementById("rm-photo-box");
  const photoInput = document.getElementById("rm-photo-input");
  const renderPhotoBox = () => {
    if (pendingPhoto) {
      photoBox.innerHTML = `
        <div class="relative rounded-xl overflow-hidden border border-stone-200 bg-stone-50">
          <img src="${pendingPhoto}" alt="" class="w-full h-36 object-cover">
          <div class="absolute bottom-2 right-2 flex gap-1.5">
            <button type="button" id="rm-photo-change" class="bg-white/90 backdrop-blur text-stone-700 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">Change</button>
            <button type="button" id="rm-photo-remove" class="bg-white/90 backdrop-blur text-red-500 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">Remove</button>
          </div>
        </div>
      `;
      document.getElementById("rm-photo-change").onclick = () => photoInput.click();
      document.getElementById("rm-photo-remove").onclick = () => {
        pendingPhoto = null;
        photoChanged = true;
        renderPhotoBox();
      };
    } else {
      photoBox.innerHTML = `
        <button type="button" id="rm-photo-add" class="w-full py-2.5 border border-dashed border-stone-300 rounded-xl bg-stone-50 text-stone-500 text-xs font-bold flex items-center justify-center gap-1.5 active:bg-stone-100">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
          <span>Add Photo</span>
        </button>
      `;
      document.getElementById("rm-photo-add").onclick = () => photoInput.click();
    }
  };
  renderPhotoBox();

  photoInput.onchange = async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    try {
      pendingPhoto = await compressImageFile(file, 720, 0.72);
      photoChanged = true;
      renderPhotoBox();
    } catch {
      showToast("Could not load that photo");
    }
    photoInput.value = "";
  };

  const close = () => { root.innerHTML = ""; };
  document.getElementById("rm-close").onclick = close;
  document.getElementById("rm-save").onclick = async () => {
    const name = document.getElementById("rm-name").value.trim();
    if (!name) return showToast("Recipe name required");
    // Read all form values BEFORE closing the modal (close() clears modal HTML!)
    const payload = {
      name,
      servings: document.getElementById("rm-serv").value.trim(),
      calories: document.getElementById("rm-cal").value.trim(),
      protein: document.getElementById("rm-prot").value.trim(),
      tags: Array.from(document.querySelectorAll(".rm-tag:checked")).map((cb) => cb.value),
      ingredients: ingItems.map((it) => it.line).filter(Boolean),
      instructionsText: document.getElementById("rm-inst").value
    };
    close();
    const savedId = await saveRecipe(recipe?.id || null, payload);
    if (photoChanged && savedId) {
      if (pendingPhoto) {
        await saveRecipePhoto(savedId, pendingPhoto);
        recipePhotos[savedId] = pendingPhoto;
      } else {
        await deleteRecipePhoto(savedId).catch(() => {});
        delete recipePhotos[savedId];
      }
    }
    recipes = await getRecipes();
    preserveScroll(renderRecipes);
    showToast(recipe ? "Recipe updated" : "Recipe saved");
  };
}

function openInventoryModal(item) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  let editType = item.type === "Other" ? "Other" : "Staple";
  let editStock = item.stockStatus === "In Stock" ? "In Stock" : "Out of Stock";
  const alreadyOnShop = item.shopStatus === "List" || item.shopStatus === "Cart";

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800 text-sm">Edit Item</h3>
          <button id="im-close" class="p-1.5 text-stone-400">✕</button>
        </div>
        <input id="im-name" value="${escapeHtml(item.name || "")}" placeholder="Item Name" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" data-im-type="Staple" class="py-2 rounded-lg text-xs font-bold border ${editType === "Staple" ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">Food</button>
          <button type="button" data-im-type="Other" class="py-2 rounded-lg text-xs font-bold border ${editType === "Other" ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">Other</button>
        </div>
        <div id="im-stock-wrap" class="${editType === "Other" ? "hidden" : ""} space-y-2">
          <label class="block text-[9px] font-bold uppercase text-stone-400">Pantry Stock</label>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-im-stock="In Stock" class="py-2 rounded-lg text-xs font-bold border">In Stock</button>
            <button type="button" data-im-stock="Out of Stock" class="py-2 rounded-lg text-xs font-bold border">Out of Stock</button>
          </div>
          <label id="im-add-shop-wrap" class="hidden flex items-center gap-2 text-xs text-stone-600 pt-0.5 cursor-pointer">
            <input id="im-add-shop" type="checkbox" checked class="w-4 h-4 accent-stone-800">
            <span>Also add to Shop</span>
          </label>
        </div>
        <select id="im-store" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
          ${STORES.map((s) => `<option value="${s}" ${item.store === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <input id="im-notes" value="${escapeHtml(item.notes || "")}" placeholder="Notes / quantity (e.g. 2 cans)" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <button id="im-save" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">UPDATE</button>
      </div>
    </div>
  `;

  const syncStockUi = () => {
    const wrap = document.getElementById("im-stock-wrap");
    wrap?.classList.toggle("hidden", editType === "Other");
    root.querySelectorAll("[data-im-stock]").forEach((b) => {
      const active = b.dataset.imStock === editStock;
      const isOut = b.dataset.imStock === "Out of Stock";
      b.className = `py-2 rounded-lg text-xs font-bold border ${
        active
          ? isOut
            ? "bg-amber-500 text-white border-amber-500"
            : "bg-stone-800 text-white border-stone-800"
          : "bg-stone-100 text-stone-600 border-stone-200"
      }`;
    });
    const addShopWrap = document.getElementById("im-add-shop-wrap");
    addShopWrap?.classList.toggle("hidden", editType === "Other" || editStock !== "Out of Stock" || alreadyOnShop);
  };
  syncStockUi();

  root.querySelectorAll("[data-im-stock]").forEach((btn) => {
    btn.onclick = () => {
      editStock = btn.dataset.imStock;
      syncStockUi();
    };
  });

  root.querySelectorAll("[data-im-type]").forEach((btn) => {
    btn.onclick = () => {
      editType = btn.dataset.imType;
      root.querySelectorAll("[data-im-type]").forEach((b) => {
        const active = b.dataset.imType === editType;
        b.classList.toggle("bg-stone-800", active);
        b.classList.toggle("text-white", active);
        b.classList.toggle("border-stone-800", active);
        b.classList.toggle("bg-stone-100", !active);
        b.classList.toggle("text-stone-600", !active);
        b.classList.toggle("border-stone-200", !active);
      });
      syncStockUi();
    };
  });

  const close = () => { root.innerHTML = ""; };
  document.getElementById("im-close").onclick = close;
  document.getElementById("im-save").onclick = async () => {
    const name = document.getElementById("im-name").value.trim();
    if (!name) return showToast("Item name required");
    const wantAddShop =
      editType === "Staple" &&
      editStock === "Out of Stock" &&
      !alreadyOnShop &&
      !!document.getElementById("im-add-shop")?.checked;
    const payload = {
      name,
      store: document.getElementById("im-store").value,
      notes: document.getElementById("im-notes").value.trim(),
      type: editType,
      stockStatus: editType === "Staple" ? editStock : undefined,
      shopStatus: wantAddShop ? "List" : undefined
    };
    close();
    await updateInventoryItem(item.id, payload);
    inventory = await getInventory();
    preserveScroll(renderActiveTab);
    showToast(wantAddShop ? "Marked Out → Added to Shop" : "Updated");
  };
}
