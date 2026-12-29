// Meals / Kitchen View: Plan, Recipes, Shop (Grocery), and Pantry.
import {
  getRecipes,
  saveRecipe,
  deleteRecipe,
  getInventory,
  addGroceryItem,
  addPantryItem,
  updateInventoryItem,
  toggleGroceryItem,
  removeFromGrocery,
  movePantryToGrocery,
  deleteInventoryItem,
  completeShoppingTrip,
  getLastShoppingTrip,
  getMealPlan,
  setMealPlanSlot,
  addPlanIngredientsToGrocery,
  logNutritionEntry
} from "../db.js";
import { startOfLocalDay, addDays, toLocalDateKey, parseIngredientName } from "../schedule.js";
import { escapeHtml, confirmAction, showToast, preserveScroll } from "../ui.js";

let currentTab = "plan";
let weekOffset = 0;
let recipes = [];
let inventory = [];
let mealPlan = [];
let lastTrip = "Never";
const expandedRecipes = new Set();

const STORES = ["General", "Costco", "Walmart", "Nugget", "Other"];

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
    const [r, inv, plan, trip] = await Promise.all([
      getRecipes(),
      getInventory(),
      getMealPlan(),
      getLastShoppingTrip()
    ]);
    recipes = r;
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
      const c = parseInt(String(r?.calories || "").replace(/\D/g, ""), 10);
      if (!Number.isNaN(c)) totalCal += c;
    });

    const slots = ["Breakfast", "Lunch", "Snack", "Dinner"]
      .map((type) => {
        const match = dayMeals.find((m) => m.type === type);
        return `
          <div class="flex items-center justify-between gap-2 py-1.5 px-1 rounded hover:bg-stone-50">
            <span class="text-[10px] font-bold uppercase text-stone-400 w-16 shrink-0">${type}</span>
            <button data-pick-date="${key}" data-pick-type="${type}" class="flex-grow text-right text-sm truncate ${match ? "font-bold text-stone-800" : "italic text-xs text-stone-300"}">
              ${match ? escapeHtml(match.recipe) : "Add…"}
            </button>
            ${
              match
                ? `<div class="flex items-center border-l border-stone-100 pl-1 shrink-0">
                    <button data-plan-log="${key}" data-plan-type="${type}" data-plan-name="${escapeHtml(match.recipe)}" class="text-stone-300 hover:text-emerald-600 px-1.5" title="Log">✓</button>
                    <button data-plan-clear="${key}" data-plan-type="${type}" class="text-stone-300 hover:text-red-500 px-1.5" title="Clear">×</button>
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    return `
      <div class="bg-white border border-stone-200 rounded-xl shadow-sm p-4">
        <div class="flex justify-between items-center border-b border-stone-100 pb-2 mb-2">
          <span class="text-xs font-bold text-stone-800 uppercase tracking-wider">${escapeHtml(title)}</span>
          ${totalCal > 0 ? `<span class="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">${totalCal} kcal</span>` : ""}
        </div>
        <div class="space-y-0.5">${slots}</div>
      </div>
    `;
  }).join("");

  body.innerHTML = `
    <div class="space-y-3">
      <div class="flex justify-between items-center bg-white p-2 rounded-xl border border-stone-200">
        <button id="plan-prev" class="text-stone-500 px-3 py-1 font-bold text-lg">‹</button>
        <span class="text-xs font-bold text-stone-600 uppercase tracking-widest">${escapeHtml(label)}</span>
        <button id="plan-next" class="text-stone-500 px-3 py-1 font-bold text-lg">›</button>
      </div>
      <button id="plan-shop-btn" class="w-full bg-stone-800 text-white py-3 rounded-xl text-xs font-bold tracking-wider shadow-sm active:bg-stone-600">
        POPULATE GROCERY LIST
      </button>
      ${cards}
    </div>
  `;

  document.getElementById("plan-prev").onclick = () => { weekOffset -= 1; renderPlan(); };
  document.getElementById("plan-next").onclick = () => { weekOffset += 1; renderPlan(); };
  document.getElementById("plan-shop-btn").onclick = async () => {
    const ok = await confirmAction({
      title: "Populate Shopping List",
      message: "Add missing ingredients from upcoming planned meals?",
      confirmText: "Add Items",
      destructive: false
    });
    if (!ok) return;
    const count = await addPlanIngredientsToGrocery();
    inventory = await getInventory();
    showToast(`Added ${count} item${count === 1 ? "" : "s"}`);
    currentTab = "grocery";
    renderActiveTab();
  };

  body.querySelectorAll("[data-pick-date]").forEach((btn) => {
    btn.onclick = () => openRecipePicker(btn.dataset.pickDate, btn.dataset.pickType);
  });
  body.querySelectorAll("[data-plan-clear]").forEach((btn) => {
    btn.onclick = async () => {
      await setMealPlanSlot(btn.dataset.planClear, btn.dataset.planType, "");
      mealPlan = await getMealPlan();
      preserveScroll(renderPlan);
    };
  });
  body.querySelectorAll("[data-plan-log]").forEach((btn) => {
    btn.onclick = async () => {
      const r = recipes.find((rx) => rx.name === btn.dataset.planName);
      await logNutritionEntry({
        date: btn.dataset.planLog,
        mealType: btn.dataset.planType,
        foodItem: btn.dataset.planName,
        calories: r?.calories || 0,
        protein: r?.protein || 0
      });
      showToast("Logged to Today!");
    };
  });
}

// --- RECIPES TAB ---
function renderRecipes() {
  const body = document.getElementById("meals-tab-body");
  if (!body) return;

  const invMap = new Map();
  inventory.forEach((i) => invMap.set(String(i.name || "").toLowerCase().trim(), i));

  const listHtml = recipes.length
    ? recipes
        .map((r) => {
          const isOpen = expandedRecipes.has(r.id);
          const ingList = Array.isArray(r.ingredients) ? r.ingredients : [];
          const instList = Array.isArray(r.instructions) ? r.instructions : [];

          const parsed = ingList.map((raw) => {
            const clean = parseIngredientName(raw);
            if (!clean) return { raw, clean: null, inStock: true, onList: false };
            const inv = invMap.get(clean.toLowerCase());
            return {
              raw,
              clean,
              inStock: inv?.stockStatus === "In Stock",
              onList: inv?.shopStatus === "List" || inv?.shopStatus === "Cart"
            };
          });
          const missing = parsed.filter((p) => !p.inStock).length;
          const badge =
            missing === 0
              ? `<span class="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">Ready</span>`
              : `<span class="text-[10px] text-red-500 bg-red-50 px-2 py-0.5 rounded-full font-bold">Missing ${missing}</span>`;

          const ingRows = parsed
            .map((p) => {
              if (p.inStock) {
                return `<div class="flex justify-between py-2 border-b border-stone-100 text-xs"><span class="text-emerald-700">${escapeHtml(p.raw)}</span><span class="text-[9px] text-emerald-500 font-bold uppercase">In Stock</span></div>`;
              }
              if (p.onList) {
                return `<div class="flex justify-between py-2 border-b border-stone-100 text-xs"><span class="text-stone-400">${escapeHtml(p.raw)}</span><span class="text-[9px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded font-bold">On List</span></div>`;
              }
              return `<div class="flex justify-between items-center py-2 border-b border-stone-100 text-xs gap-2"><span class="text-stone-800 font-semibold">${escapeHtml(p.raw)}</span><button data-shop-ing="${escapeHtml(p.clean || p.raw)}" class="text-[10px] bg-stone-800 text-white px-2.5 py-1 rounded font-bold shrink-0">+ Shop</button></div>`;
            })
            .join("");

          const instHtml = instList.length
            ? `<div class="mt-3 pt-2 border-t border-stone-100"><div class="text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-1.5">Instructions</div><ol class="list-decimal pl-4 text-xs text-stone-600 space-y-1">${instList.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol></div>`
            : "";

          return `
            <div class="bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
              <button data-toggle-recipe="${escapeHtml(r.id)}" class="w-full p-4 flex justify-between items-center text-left">
                <div>
                  <h4 class="font-bold text-stone-800 text-sm">${escapeHtml(r.name)}</h4>
                  <div class="flex items-center gap-2 mt-1">${badge}${r.calories ? `<span class="text-[10px] text-stone-400">${escapeHtml(r.calories)}</span>` : ""}</div>
                </div>
                <span class="text-stone-400 text-xs transition-transform ${isOpen ? "rotate-180" : ""}">▼</span>
              </button>
              <div class="${isOpen ? "" : "hidden"} bg-stone-50/60 px-4 pb-4 border-t border-stone-100">
                ${ingRows}
                ${instHtml}
                <div class="flex justify-between items-center pt-3 mt-3 border-t border-stone-100">
                  <button data-edit-recipe="${escapeHtml(r.id)}" class="text-[11px] bg-white text-stone-600 px-3 py-1.5 rounded-lg border border-stone-200 font-bold">Edit</button>
                  <button data-del-recipe="${escapeHtml(r.id)}" data-del-name="${escapeHtml(r.name)}" class="text-[11px] text-red-400 hover:text-red-600 font-semibold px-2 py-1">Delete</button>
                </div>
              </div>
            </div>
          `;
        })
        .join("")
    : `<div class="p-8 text-center text-xs text-stone-300 italic">No recipes yet — tap "+ Write Recipe" to add your first one!</div>`;

  body.innerHTML = `
    <div class="space-y-3">
      <div class="grid grid-cols-2 gap-2">
        <button id="btn-write-recipe" class="bg-stone-800 text-white py-3 rounded-xl text-xs font-bold shadow-sm active:bg-stone-700">+ Write Recipe</button>
        <button id="btn-ai-soon" class="bg-indigo-50 text-indigo-600 border border-indigo-100 py-3 rounded-xl text-xs font-bold">AI Scan (Soon)</button>
      </div>
      ${listHtml}
    </div>
  `;

  document.getElementById("btn-write-recipe").onclick = () => openRecipeModal(null);
  document.getElementById("btn-ai-soon").onclick = () => showToast("AI scan & Chef Gemini connect in Phase 2!");

  body.querySelectorAll("[data-toggle-recipe]").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.toggleRecipe;
      if (expandedRecipes.has(id)) expandedRecipes.delete(id);
      else expandedRecipes.add(id);
      preserveScroll(renderRecipes);
    };
  });

  body.querySelectorAll("[data-shop-ing]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = "Added ✓";
      await addGroceryItem(btn.dataset.shopIng, "General");
      inventory = await getInventory();
      preserveScroll(renderRecipes);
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
                      ${escapeHtml(i.name)} ${i.notes ? `<span class="text-xs text-indigo-500 font-bold">(${escapeHtml(i.notes)})</span>` : ""}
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
      <div class="flex justify-between items-center px-1">
        <span class="text-[10px] font-bold uppercase tracking-widest text-stone-400">Shopping List</span>
        <span class="text-[10px] text-stone-400 italic">Last trip: ${escapeHtml(lastTrip)}</span>
      </div>
      <form id="grocery-form" class="flex gap-2">
        <input id="grocery-input" placeholder="Add item…" class="flex-grow bg-white border border-stone-200 p-3 text-sm rounded-xl">
        <select id="grocery-store" class="bg-white border border-stone-200 px-2 text-xs rounded-xl text-stone-600">
          ${STORES.map((s) => `<option value="${s}">${s}</option>`).join("")}
        </select>
        <button type="submit" class="bg-stone-800 text-white px-4 rounded-xl font-bold text-lg">+</button>
      </form>
      ${groupsHtml}
      ${
        list.some((i) => i.shopStatus === "Cart")
          ? `<button id="btn-complete-trip" class="w-full bg-emerald-50 text-emerald-700 border border-emerald-200 py-3.5 rounded-xl font-bold text-sm mt-4">COMPLETE SHOPPING TRIP</button>`
          : ""
      }
    </div>
  `;

  document.getElementById("grocery-form").onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById("grocery-input");
    const val = input.value.trim();
    if (!val) return;
    const store = document.getElementById("grocery-store").value;
    input.value = "";
    await addGroceryItem(val, store);
    inventory = await getInventory();
    preserveScroll(renderGrocery);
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
      const ok = await confirmAction({
        title: "Complete Trip",
        message: "Move checked items into Pantry as In Stock?",
        confirmText: "Complete",
        destructive: false
      });
      if (!ok) return;
      lastTrip = await completeShoppingTrip();
      inventory = await getInventory();
      preserveScroll(renderGrocery);
      showToast("Pantry updated!");
    };
  }
}

// --- PANTRY TAB ---
function renderPantry() {
  const body = document.getElementById("meals-tab-body");
  if (!body) return;

  const existingSearch = document.getElementById("pantry-search")?.value || "";
  const existingSort = document.getElementById("pantry-sort")?.value || "az";

  let items = inventory.filter((i) => i.type === "Staple" || i.stockStatus === "In Stock");
  if (existingSearch) {
    const q = existingSearch.toLowerCase();
    items = items.filter((i) => String(i.name || "").toLowerCase().includes(q));
  }
  if (existingSort === "store") items.sort((a, b) => String(a.store || "").localeCompare(String(b.store || "")));
  else if (existingSort === "status") items.sort((a, b) => String(a.stockStatus || "").localeCompare(String(b.stockStatus || "")));
  else items.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

  body.innerHTML = `
    <div class="space-y-3">
      <div class="flex gap-2">
        <input id="pantry-search" value="${escapeHtml(existingSearch)}" placeholder="Search pantry…" class="flex-grow bg-white border border-stone-200 px-3 py-2 text-xs rounded-xl">
        <select id="pantry-sort" class="bg-white border border-stone-200 px-2 py-2 text-xs rounded-xl text-stone-600">
          <option value="az" ${existingSort === "az" ? "selected" : ""}>A–Z</option>
          <option value="store" ${existingSort === "store" ? "selected" : ""}>Store</option>
          <option value="status" ${existingSort === "status" ? "selected" : ""}>Status</option>
        </select>
      </div>
      <form id="pantry-form" class="flex gap-2">
        <input id="pantry-input" placeholder="New staple…" class="flex-grow bg-white border border-stone-200 p-3 text-sm rounded-xl">
        <select id="pantry-store" class="bg-white border border-stone-200 px-2 text-xs rounded-xl text-stone-600">
          ${STORES.map((s) => `<option value="${s}">${s}</option>`).join("")}
        </select>
        <button type="submit" class="bg-stone-800 text-white px-4 rounded-xl font-bold text-lg">+</button>
      </form>
      <div class="bg-white border border-stone-200 rounded-xl shadow-sm divide-y divide-stone-100">
        ${
          items.length
            ? items
                .map(
                  (i) => `
                  <div class="p-3 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-sm text-stone-800 truncate">
                        ${escapeHtml(i.name)} ${i.notes ? `<span class="text-[10px] text-indigo-500 font-bold">(${escapeHtml(i.notes)})</span>` : ""}
                      </div>
                      <div class="text-[10px] uppercase tracking-wider ${i.stockStatus === "In Stock" ? "text-emerald-600" : "text-red-400"}">
                        ${escapeHtml(i.store || "General")} • ${escapeHtml(i.stockStatus || "Out")}
                      </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <button data-pantry-shop="${escapeHtml(i.id)}" class="text-[10px] bg-stone-100 text-stone-600 px-2.5 py-1.5 rounded-lg border border-stone-200 font-bold">+ Shop</button>
                      <button data-inv-edit="${escapeHtml(i.id)}" class="text-stone-300 hover:text-stone-600 p-1.5" aria-label="Edit">✎</button>
                      <button data-pantry-del="${escapeHtml(i.id)}" data-pantry-name="${escapeHtml(i.name)}" class="text-stone-300 hover:text-red-500 p-1.5" aria-label="Delete">×</button>
                    </div>
                  </div>
                `
                )
                .join("")
            : `<div class="p-8 text-center text-xs text-stone-300 italic">Pantry is empty</div>`
        }
      </div>
    </div>
  `;

  document.getElementById("pantry-search").oninput = () => preserveScroll(renderPantry);
  document.getElementById("pantry-sort").onchange = () => preserveScroll(renderPantry);
  document.getElementById("pantry-form").onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById("pantry-input");
    const val = input.value.trim();
    if (!val) return;
    await addPantryItem(val, document.getElementById("pantry-store").value);
    inventory = await getInventory();
    preserveScroll(renderPantry);
  };

  body.querySelectorAll("[data-pantry-shop]").forEach((btn) => {
    btn.onclick = async () => {
      await movePantryToGrocery(btn.dataset.pantryShop);
      inventory = await getInventory();
      preserveScroll(renderPantry);
      showToast("Moved to Shop list");
    };
  });

  body.querySelectorAll("[data-inv-edit]").forEach((btn) => {
    btn.onclick = () => {
      const item = inventory.find((i) => i.id === btn.dataset.invEdit);
      if (item) openInventoryModal(item);
    };
  });

  body.querySelectorAll("[data-pantry-del]").forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmAction({ title: "Delete Item", message: `Delete "${btn.dataset.pantryName}"?` });
      if (!ok) return;
      await deleteInventoryItem(btn.dataset.pantryDel);
      inventory = await getInventory();
      preserveScroll(renderPantry);
    };
  });
}

// --- MODALS ---
function openRecipePicker(dateKey, mealType) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-sm rounded-2xl shadow-xl h-[75vh] flex flex-col overflow-hidden">
        <div class="px-4 py-3 border-b border-stone-100 bg-stone-50 flex justify-between items-center">
          <h3 class="font-bold text-stone-700 text-sm">Pick ${escapeHtml(mealType)}</h3>
          <button id="pk-close" class="p-1.5 text-stone-400">✕</button>
        </div>
        <div class="p-2 border-b border-stone-100">
          <input id="pk-search" placeholder="Search recipes or type a meal…" class="w-full bg-stone-50 rounded-lg px-3 py-2 text-sm">
        </div>
        <div id="pk-list" class="flex-grow overflow-y-auto divide-y divide-stone-100"></div>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ""; };
  document.getElementById("pk-close").onclick = close;

  const renderList = () => {
    const raw = document.getElementById("pk-search").value.trim();
    const q = raw.toLowerCase();
    const listEl = document.getElementById("pk-list");
    const matches = recipes.filter((r) => String(r.name || "").toLowerCase().includes(q));

    listEl.innerHTML =
      (raw
        ? `<button data-pk-pick="" data-pk-name="${escapeHtml(raw)}" class="w-full text-left p-3 text-sm text-emerald-700 font-semibold hover:bg-stone-50">Use "${escapeHtml(raw)}"</button>`
        : "") +
      matches
        .map(
          (r) => `<button data-pk-pick="${escapeHtml(r.id)}" data-pk-name="${escapeHtml(r.name)}" class="w-full text-left p-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">${escapeHtml(r.name)}</button>`
        )
        .join("");

    listEl.querySelectorAll("[data-pk-pick]").forEach((btn) => {
      btn.onclick = async () => {
        close();
        await setMealPlanSlot(dateKey, mealType, btn.dataset.pkName, btn.dataset.pkPick);
        mealPlan = await getMealPlan();
        preserveScroll(renderPlan);
      };
    });
  };

  document.getElementById("pk-search").oninput = renderList;
  renderList();
}

function openRecipeModal(recipe) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800">${recipe ? "Edit Recipe" : "Write Recipe"}</h3>
          <button id="rm-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>
        <input id="rm-name" value="${escapeHtml(recipe?.name || "")}" placeholder="Recipe Name" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <div class="grid grid-cols-3 gap-2">
          <input id="rm-serv" value="${escapeHtml(recipe?.servings || "")}" placeholder="Servings" class="bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
          <input id="rm-cal" value="${escapeHtml(recipe?.calories || "")}" placeholder="Calories" class="bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
          <input id="rm-prot" value="${escapeHtml(recipe?.protein || "")}" placeholder="Protein (g)" class="bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
        </div>
        <textarea id="rm-ing" rows="4" placeholder="Ingredients (one per line)" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg resize-none">${escapeHtml((recipe?.ingredients || []).join("\n"))}</textarea>
        <textarea id="rm-inst" rows="5" placeholder="Instructions (one step per line)" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg resize-none">${escapeHtml((recipe?.instructions || []).join("\n"))}</textarea>
        <button id="rm-save" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">SAVE RECIPE</button>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ""; };
  document.getElementById("rm-close").onclick = close;
  document.getElementById("rm-save").onclick = async () => {
    const name = document.getElementById("rm-name").value.trim();
    if (!name) return showToast("Recipe name required");
    close();
    await saveRecipe(recipe?.id || null, {
      name,
      servings: document.getElementById("rm-serv").value.trim(),
      calories: document.getElementById("rm-cal").value.trim(),
      protein: document.getElementById("rm-prot").value.trim(),
      ingredientsText: document.getElementById("rm-ing").value,
      instructionsText: document.getElementById("rm-inst").value
    });
    recipes = await getRecipes();
    preserveScroll(renderRecipes);
    showToast(recipe ? "Recipe updated" : "Recipe saved");
  };
}

function openInventoryModal(item) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800 text-sm">Edit Item</h3>
          <button id="im-close" class="p-1.5 text-stone-400">✕</button>
        </div>
        <input id="im-name" value="${escapeHtml(item.name || "")}" placeholder="Item Name" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <select id="im-store" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
          ${STORES.map((s) => `<option value="${s}" ${item.store === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <input id="im-notes" value="${escapeHtml(item.notes || "")}" placeholder="Notes / quantity (e.g. 2 cans)" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <button id="im-save" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">UPDATE</button>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ""; };
  document.getElementById("im-close").onclick = close;
  document.getElementById("im-save").onclick = async () => {
    const name = document.getElementById("im-name").value.trim();
    if (!name) return showToast("Item name required");
    close();
    await updateInventoryItem(item.id, {
      name,
      store: document.getElementById("im-store").value,
      notes: document.getElementById("im-notes").value.trim()
    });
    inventory = await getInventory();
    preserveScroll(renderActiveTab);
    showToast("Updated");
  };
}

