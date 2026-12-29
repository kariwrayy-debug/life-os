// Shared Smart Food & Recipe Picker (used by both Plan tab and Home tab!).
// Zero clutter: shows Ready recipes in calm dark text, missing-ingredient recipes in warm amber text.
// Includes My Quick Foods memory + FREE Open Food Facts lookup (no API key required!).
import {
  getRecipes,
  getInventory,
  getQuickFoods,
  saveQuickFood,
  addMealPlanItem,
  updateMealPlanItem,
  removeMealPlanItem
} from "./db.js";
import { analyzeRecipeStock } from "./schedule.js";
import { COMMON_FOODS } from "./common-foods.js";
import { escapeHtml, showToast } from "./ui.js";

function parseNum(v) {
  const n = parseInt(String(v || "").replace(/[^\d.]/g, ""), 10);
  return Number.isNaN(n) ? 0 : Math.round(n);
}

async function searchOpenFoodFacts(queryText) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(queryText)}&search_simple=1&action=process&json=1&page_size=20&sort_by=unique_scans_n&fields=product_name,brands,serving_size,nutriments`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Lookup failed");
  const json = await res.json();
  const qLower = queryText.toLowerCase().trim();
  const mapped = (json.products || [])
    .filter((p) => p.product_name && String(p.product_name).toLowerCase().includes(qLower))
    .slice(0, 8)
    .map((p) => {
      const nut = p.nutriments || {};
      const cal = Math.round(nut["energy-kcal_serving"] ?? nut["energy-kcal_100g"] ?? 0);
      const prot = Math.round(nut["proteins_serving"] ?? nut["proteins_100g"] ?? 0);
      const basis = nut["energy-kcal_serving"] != null ? (p.serving_size || "1 serving") : "per 100g";
      const label = p.brands ? `${p.product_name} (${p.brands.split(",")[0].trim()})` : p.product_name;
      return { name: label.slice(0, 60), calories: cal, protein: prot, basis };
    });
  return mapped;
}

export async function openFoodPicker({ dateKey, mealType, recipes: passedRecipes, inventory: passedInv, onSaved }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const [recipes, inventory, quickFoods] = await Promise.all([
    passedRecipes ? Promise.resolve(passedRecipes) : getRecipes(),
    passedInv ? Promise.resolve(passedInv) : getInventory(),
    getQuickFoods().catch(() => [])
  ]);

  let onlineResults = [];
  let onlineStatus = "";
  let servings = 1;

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-2xl h-[82vh] sm:h-[78vh] flex flex-col overflow-hidden pb-safe">
        <div class="px-4 py-3 border-b border-stone-100 bg-stone-50 flex justify-between items-center">
          <h3 class="font-bold text-stone-700 text-sm">Add to ${escapeHtml(mealType)}</h3>
          <button id="fp-close" class="p-1.5 text-stone-400">✕</button>
        </div>

        <div class="p-3 border-b border-stone-100 space-y-2">
          <input id="fp-search" placeholder="Search recipes, foods, or type anything…" class="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2.5 text-sm">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1 bg-stone-100 rounded-lg px-1.5 py-1 border border-stone-200">
              <span class="text-[10px] font-bold uppercase text-stone-400 px-1">Serv</span>
              <button id="fp-serv-minus" class="w-6 h-6 rounded bg-white text-stone-600 font-bold text-xs leading-none">−</button>
              <span id="fp-serv-val" class="text-xs font-bold text-stone-800 w-7 text-center">1</span>
              <button id="fp-serv-plus" class="w-6 h-6 rounded bg-white text-stone-600 font-bold text-xs leading-none">+</button>
            </div>
            <button id="fp-online-btn" class="flex-1 bg-stone-100 text-stone-600 border border-stone-200 rounded-lg py-1.5 text-[11px] font-bold">
              Search brands
            </button>
            <button id="fp-custom-toggle" class="bg-stone-100 text-stone-600 border border-stone-200 rounded-lg px-2.5 py-1.5 text-[11px] font-bold">
              Custom
            </button>
          </div>
          <div id="fp-custom-box" class="hidden pt-1 space-y-2">
            <div class="grid grid-cols-2 gap-2">
              <input id="fp-cal" type="number" inputmode="numeric" placeholder="Calories (opt)" class="bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-xs">
              <input id="fp-prot" type="number" inputmode="numeric" placeholder="Protein g (opt)" class="bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-xs">
            </div>
            <button id="fp-custom-save" class="w-full bg-stone-800 text-white rounded-lg py-2 text-xs font-bold">Add Custom Item</button>
          </div>
        </div>

        <div id="fp-list" class="flex-grow overflow-y-auto divide-y divide-stone-100"></div>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ""; };
  document.getElementById("fp-close").onclick = close;

  const updateServ = (next) => {
    servings = Math.max(0.5, Math.min(10, Math.round(next * 2) / 2));
    document.getElementById("fp-serv-val").textContent = String(servings);
  };
  document.getElementById("fp-serv-minus").onclick = () => updateServ(servings - 0.5);
  document.getElementById("fp-serv-plus").onclick = () => updateServ(servings + 0.5);

  const customBox = document.getElementById("fp-custom-box");
  document.getElementById("fp-custom-toggle").onclick = () => {
    customBox.classList.toggle("hidden");
  };

  async function pickAndSave({ name, recipeId = "", calories = 0, protein = 0, remember = false }) {
    close();
    const baseCal = parseNum(calories);
    const baseProt = parseNum(protein);
    await addMealPlanItem({
      date: dateKey,
      type: mealType,
      recipe: name,
      recipeId,
      servings,
      baseCalories: baseCal,
      baseProtein: baseProt,
      calories: Math.round(baseCal * servings),
      protein: Math.round(baseProt * servings)
    });
    if (remember && name) {
      await saveQuickFood({ name, calories: baseCal, protein: baseProt }).catch(() => {});
    }
    if (onSaved) await onSaved();
    showToast(`Added ${name}`);
  }

  document.getElementById("fp-custom-save").onclick = () => {
    const name = document.getElementById("fp-search").value.trim();
    if (!name) return showToast("Type a food name first");
    pickAndSave({
      name,
      calories: document.getElementById("fp-cal").value,
      protein: document.getElementById("fp-prot").value,
      remember: true
    });
  };

  document.getElementById("fp-online-btn").onclick = async () => {
    const q = document.getElementById("fp-search").value.trim();
    if (!q) return showToast("Type a food to look up (e.g. Nutri-Grain)");
    onlineStatus = "Searching foods…";
    onlineResults = [];
    renderList();
    try {
      onlineResults = await searchOpenFoodFacts(q);
      onlineStatus = onlineResults.length ? "" : "No packaged foods found — add it as Custom!";
    } catch {
      onlineStatus = "Could not reach food lookup right now.";
    }
    renderList();
  };

  function renderList() {
    const raw = document.getElementById("fp-search").value.trim();
    const q = raw.toLowerCase();
    const listEl = document.getElementById("fp-list");
    const sections = [];

    if (raw) {
      sections.push(`
        <button data-fp-quickadd="${escapeHtml(raw)}" class="w-full text-left px-4 py-3 text-sm text-emerald-700 font-semibold hover:bg-stone-50">
          + Add "${escapeHtml(raw)}"
        </button>
      `);
    }

    if (onlineStatus) {
      sections.push(`<div class="px-4 py-3 text-xs text-stone-400 italic">${escapeHtml(onlineStatus)}</div>`);
    }

    if (onlineResults.length) {
      sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">Online Lookup</div>`);
      onlineResults.forEach((f, idx) => {
        sections.push(`
          <button data-fp-online="${idx}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
            <div class="min-w-0">
              <div class="text-sm font-medium text-stone-800">${escapeHtml(f.name)}</div>
              <div class="text-[10px] text-stone-400">${escapeHtml(f.basis)}</div>
            </div>
            <span class="text-[11px] font-semibold text-stone-500 shrink-0">${f.calories} kcal</span>
          </button>
        `);
      });
    }

    // Recipes sorted Ready first; missing-ingredient names shown in soft amber text (no badges!)
    const matchedRecipes = recipes
      .filter((r) => String(r.name || "").toLowerCase().includes(q))
      .map((r) => ({ r, st: analyzeRecipeStock(r, inventory) }))
      .sort((a, b) => a.st.missingCount - b.st.missingCount);

    if (matchedRecipes.length) {
      sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">Recipes</div>`);
      matchedRecipes.forEach(({ r, st }) => {
        const textCls = st.isReady ? "text-stone-800" : "text-amber-600";
        const sub = !st.isReady
          ? `<div class="text-[10px] text-amber-500/80 truncate">Missing: ${escapeHtml(st.missing.map((m) => m.cleanName).join(", "))}</div>`
          : "";
        sections.push(`
          <button data-fp-recipe="${escapeHtml(r.id)}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
            <div class="min-w-0">
              <div class="text-sm font-semibold ${textCls}">${escapeHtml(r.name)}</div>
              ${sub}
            </div>
            ${r.calories ? `<span class="text-[11px] text-stone-400 shrink-0">${parseNum(r.calories)} kcal</span>` : ""}
          </button>
        `);
      });
    }

    // Instant everyday whole foods (eggs, toast, fruit, etc. — zero wait, works offline!)
    const matchedCommon = q
      ? COMMON_FOODS.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 10)
      : [];
    if (matchedCommon.length) {
      sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">Common Foods</div>`);
      matchedCommon.forEach((f, idx) => {
        sections.push(`
          <button data-fp-common="${idx}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
            <span class="text-sm font-medium text-stone-800">${escapeHtml(f.name)}</span>
            <span class="text-[11px] text-stone-400 shrink-0">${f.calories} cal • ${f.protein}g</span>
          </button>
        `);
      });
    }

    // Remembered Quick Foods
    const matchedQuick = quickFoods.filter((f) => String(f.name || "").toLowerCase().includes(q));
    if (matchedQuick.length) {
      sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">My Quick Foods</div>`);
      matchedQuick.forEach((f) => {
        sections.push(`
          <button data-fp-saved="${escapeHtml(f.id)}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
            <span class="text-sm text-stone-700">${escapeHtml(f.name)}</span>
            <span class="text-[11px] text-stone-400 shrink-0">${f.calories ? `${f.calories} kcal` : ""}</span>
          </button>
        `);
      });
    }

    listEl.innerHTML = sections.join("") || `<div class="p-6 text-center text-xs text-stone-300 italic">Type to search or add a food</div>`;

    listEl.querySelector("[data-fp-quickadd]")?.addEventListener("click", () => {
      pickAndSave({ name: raw, remember: true });
    });
    listEl.querySelectorAll("[data-fp-common]").forEach((btn) => {
      btn.onclick = () => {
        const f = matchedCommon[Number(btn.dataset.fpCommon)];
        if (f) pickAndSave({ name: f.name, calories: f.calories, protein: f.protein });
      };
    });
    listEl.querySelectorAll("[data-fp-online]").forEach((btn) => {
      btn.onclick = () => {
        const f = onlineResults[Number(btn.dataset.fpOnline)];
        if (f) pickAndSave({ name: f.name, calories: f.calories, protein: f.protein, remember: true });
      };
    });
    listEl.querySelectorAll("[data-fp-recipe]").forEach((btn) => {
      btn.onclick = () => {
        const r = recipes.find((rx) => rx.id === btn.dataset.fpRecipe);
        if (r) {
          pickAndSave({
            name: r.name,
            recipeId: r.id,
            calories: parseNum(r.calories),
            protein: parseNum(r.protein)
          });
        }
      };
    });
    listEl.querySelectorAll("[data-fp-saved]").forEach((btn) => {
      btn.onclick = () => {
        const f = quickFoods.find((x) => x.id === btn.dataset.fpSaved);
        if (f) pickAndSave({ name: f.name, calories: f.calories, protein: f.protein });
      };
    });
  }

  document.getElementById("fp-search").oninput = renderList;
  renderList();
}

// --- EDIT AN EXISTING MEAL ENTRY (tap toast / salmon / snack on Plan or Home!) ---
export function openMealEntryEditor({ entry, recipe = null, missingInfo = null, onSaved, onOpenMissing }) {
  const root = document.getElementById("modal-root");
  if (!root || !entry) return;

  let servings = Number(entry.servings) > 0 ? Number(entry.servings) : 1;
  // Recover per-serving calories cleanly (supports older entries saved before baseCalories existed!)
  const fallbackTotalCal = Number(entry.calories) || parseNum(recipe?.calories) || 0;
  const fallbackTotalProt = Number(entry.protein) || parseNum(recipe?.protein) || 0;
  let baseCal = entry.baseCalories != null ? Number(entry.baseCalories) : Math.round(fallbackTotalCal / servings);
  let baseProt = entry.baseProtein != null ? Number(entry.baseProtein) : Math.round(fallbackTotalProt / servings);

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 pb-safe space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800 text-sm">Edit Entry</h3>
          <button id="me-close" class="p-1.5 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>

        <input id="me-name" value="${escapeHtml(entry.recipe || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold text-stone-800">

        <div class="flex items-center justify-between gap-3">
          <div>
            <div class="text-[10px] font-bold uppercase tracking-widest text-stone-400">Servings</div>
            <div class="text-[11px] text-stone-400 mt-0.5" id="me-total-preview"></div>
          </div>
          <div class="flex items-center gap-2 bg-stone-100 rounded-xl p-1 border border-stone-200">
            <button id="me-minus" class="w-8 h-8 rounded-lg bg-white text-stone-700 font-bold text-base shadow-sm">−</button>
            <span id="me-serv" class="text-sm font-bold text-stone-800 w-9 text-center">${servings}</span>
            <button id="me-plus" class="w-8 h-8 rounded-lg bg-white text-stone-700 font-bold text-base shadow-sm">+</button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[9px] font-bold uppercase tracking-widest text-stone-400 mb-1">Cal / serving</label>
            <input id="me-cal" type="number" inputmode="numeric" value="${baseCal}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase tracking-widest text-stone-400 mb-1">Prot g / serv</label>
            <input id="me-prot" type="number" inputmode="numeric" value="${baseProt}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold">
          </div>
        </div>

        ${
          missingInfo && missingInfo.length
            ? `<button id="me-missing-btn" class="w-full text-left bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs text-amber-800 font-semibold">
                Missing: ${escapeHtml(missingInfo.map((m) => m.cleanName).join(", "))} — tap to add to Shop
              </button>`
            : ""
        }

        <label class="flex items-center gap-2 text-xs text-stone-500 cursor-pointer">
          <input id="me-remember" type="checkbox" class="w-4 h-4 accent-stone-800 rounded">
          <span>Update in My Quick Foods</span>
        </label>

        <div class="flex gap-2 pt-1">
          <button id="me-del" class="flex-1 bg-red-50 text-red-500 font-bold py-3 rounded-xl text-sm">Remove</button>
          <button id="me-save" class="flex-1 bg-stone-800 text-white font-bold py-3 rounded-xl text-sm">Save</button>
        </div>
      </div>
    </div>
  `;

  const updatePreview = () => {
    const c = Math.max(0, parseNum(document.getElementById("me-cal").value));
    const p = Math.max(0, parseNum(document.getElementById("me-prot").value));
    document.getElementById("me-serv").textContent = String(servings);
    document.getElementById("me-total-preview").textContent = `Total: ${Math.round(c * servings)} cal • ${Math.round(p * servings)}g prot`;
  };
  updatePreview();

  const close = () => { root.innerHTML = ""; };
  document.getElementById("me-close").onclick = close;
  document.getElementById("me-cal").oninput = updatePreview;
  document.getElementById("me-prot").oninput = updatePreview;
  document.getElementById("me-minus").onclick = () => {
    servings = Math.max(0.5, Math.round((servings - 0.5) * 2) / 2);
    updatePreview();
  };
  document.getElementById("me-plus").onclick = () => {
    servings = Math.min(10, Math.round((servings + 0.5) * 2) / 2);
    updatePreview();
  };

  document.getElementById("me-missing-btn")?.addEventListener("click", () => {
    if (onOpenMissing) onOpenMissing();
  });

  document.getElementById("me-del").onclick = async () => {
    close();
    await removeMealPlanItem(entry.id);
    if (onSaved) await onSaved();
    showToast("Removed");
  };

  document.getElementById("me-save").onclick = async () => {
    const name = document.getElementById("me-name").value.trim();
    if (!name) return showToast("Name required");
    const c = Math.max(0, parseNum(document.getElementById("me-cal").value));
    const p = Math.max(0, parseNum(document.getElementById("me-prot").value));
    const remember = document.getElementById("me-remember").checked;
    close();
    await updateMealPlanItem(entry.id, {
      recipe: name,
      type: entry.type,
      servings,
      baseCalories: c,
      baseProtein: p
    });
    if (remember) {
      await saveQuickFood({ name, calories: c, protein: p }).catch(() => {});
    }
    if (onSaved) await onSaved();
    showToast("Updated");
  };
}

