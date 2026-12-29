// Shared Smart Food & Recipe Picker (used by both Plan tab and Home tab!).
// Clean 2-step flow:
//   1. Search & tap an item (Recipe, Common Food, Quick Food, Brand, or custom typed name)
//   2. Confirm sheet opens with Servings stepper + Cal/serving + Prot g/serv pre-populated!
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
  return (json.products || [])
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
  let lastQuery = "";

  function showPickerStep() {
    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-2xl h-[80vh] sm:h-[76vh] flex flex-col overflow-hidden pb-safe">
          <div class="px-4 py-3 border-b border-stone-100 bg-stone-50 flex justify-between items-center">
            <h3 class="font-bold text-stone-700 text-sm">Add to ${escapeHtml(mealType)}</h3>
            <button id="fp-close" class="p-1.5 text-stone-400">✕</button>
          </div>

          <div class="p-3 border-b border-stone-100 flex gap-2">
            <input id="fp-search" value="${escapeHtml(lastQuery)}" placeholder="Search or type a food…" class="flex-grow bg-stone-50 border border-stone-200 rounded-xl px-3 py-2.5 text-sm">
            <button id="fp-online-btn" class="bg-stone-100 text-stone-600 border border-stone-200 rounded-xl px-3 text-[11px] font-bold shrink-0">
              Brands
            </button>
          </div>

          <div id="fp-list" class="flex-grow overflow-y-auto divide-y divide-stone-100"></div>
        </div>
      </div>
    `;

    document.getElementById("fp-close").onclick = () => { root.innerHTML = ""; };
    const searchEl = document.getElementById("fp-search");

    document.getElementById("fp-online-btn").onclick = async () => {
      const q = searchEl.value.trim();
      if (!q) return showToast("Type a brand food (e.g. Nutri-Grain)");
      lastQuery = q;
      onlineStatus = "Searching brands…";
      onlineResults = [];
      renderList();
      try {
        onlineResults = await searchOpenFoodFacts(q);
        onlineStatus = onlineResults.length ? "" : "No packaged brands found — tap + Add above!";
      } catch {
        onlineStatus = "Could not reach brand lookup right now.";
      }
      renderList();
    };

    function renderList() {
      const raw = searchEl.value.trim();
      lastQuery = raw;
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
        sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">Brands</div>`);
        onlineResults.forEach((f, idx) => {
          sections.push(`
            <button data-fp-online="${idx}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
              <div class="min-w-0">
                <div class="text-sm font-medium text-stone-800">${escapeHtml(f.name)}</div>
                <div class="text-[10px] text-stone-400">${escapeHtml(f.basis)}</div>
              </div>
              <span class="text-[11px] font-semibold text-stone-500 shrink-0">${f.calories} cal</span>
            </button>
          `);
        });
      }

      // Recipes sorted Ready first; missing-ingredient names shown in soft amber text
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
              ${r.calories ? `<span class="text-[11px] text-stone-400 shrink-0">${parseNum(r.calories)} cal</span>` : ""}
            </button>
          `);
        });
      }

      // Instant offline everyday whole foods (eggs, toast, fruit, etc.)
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

      // Saved Quick Foods
      const matchedQuick = quickFoods.filter((f) => String(f.name || "").toLowerCase().includes(q));
      if (matchedQuick.length) {
        sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">My Quick Foods</div>`);
        matchedQuick.forEach((f) => {
          sections.push(`
            <button data-fp-saved="${escapeHtml(f.id)}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
              <span class="text-sm text-stone-700">${escapeHtml(f.name)}</span>
              <span class="text-[11px] text-stone-400 shrink-0">${f.calories ? `${f.calories} cal` : ""}</span>
            </button>
          `);
        });
      }

      listEl.innerHTML = sections.join("") || `<div class="p-6 text-center text-xs text-stone-300 italic">Type to search or add a food</div>`;

      listEl.querySelector("[data-fp-quickadd]")?.addEventListener("click", () => {
        showConfirmStep({ name: raw, calories: 0, protein: 0, rememberDefault: true });
      });
      listEl.querySelectorAll("[data-fp-common]").forEach((btn) => {
        btn.onclick = () => {
          const f = matchedCommon[Number(btn.dataset.fpCommon)];
          if (f) showConfirmStep({ name: f.name, calories: f.calories, protein: f.protein, rememberDefault: false });
        };
      });
      listEl.querySelectorAll("[data-fp-online]").forEach((btn) => {
        btn.onclick = () => {
          const f = onlineResults[Number(btn.dataset.fpOnline)];
          if (f) showConfirmStep({ name: f.name, calories: f.calories, protein: f.protein, rememberDefault: true });
        };
      });
      listEl.querySelectorAll("[data-fp-recipe]").forEach((btn) => {
        btn.onclick = () => {
          const r = recipes.find((rx) => rx.id === btn.dataset.fpRecipe);
          if (r) {
            showConfirmStep({
              name: r.name,
              recipeId: r.id,
              calories: parseNum(r.calories),
              protein: parseNum(r.protein),
              rememberDefault: false
            });
          }
        };
      });
      listEl.querySelectorAll("[data-fp-saved]").forEach((btn) => {
        btn.onclick = () => {
          const f = quickFoods.find((x) => x.id === btn.dataset.fpSaved);
          if (f) showConfirmStep({ name: f.name, calories: f.calories, protein: f.protein, rememberDefault: false });
        };
      });
    }

    searchEl.oninput = renderList;
    renderList();
  }

  // Step 2: Clean Servings / Calories / Protein confirmation sheet (pre-populated when known!)
  function showConfirmStep({ name, recipeId = "", calories = 0, protein = 0, rememberDefault = false }) {
    let servings = 1;
    const isRecipe = !!recipeId;

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 pb-safe space-y-4">
          <div class="flex justify-between items-center">
            <button id="fc-back" class="text-xs font-bold text-stone-400 px-1 py-1">‹ Back</button>
            <h3 class="font-bold text-stone-800 text-sm">Add to ${escapeHtml(mealType)}</h3>
            <button id="fc-close" class="p-1.5 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>

          <input id="fc-name" value="${escapeHtml(name)}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold text-stone-800">

          <div class="flex items-center justify-between gap-3">
            <div>
              <div class="text-[10px] font-bold uppercase tracking-widest text-stone-400">Servings</div>
              <div class="text-[11px] text-stone-400 mt-0.5" id="fc-total-preview"></div>
            </div>
            <div class="flex items-center gap-1.5 bg-stone-100 rounded-xl p-1 border border-stone-200">
              <button id="fc-minus" class="w-8 h-8 rounded-lg bg-white text-stone-700 font-bold text-base shadow-sm">−</button>
              <input id="fc-serv" type="number" inputmode="decimal" step="any" min="0.01" value="1" class="w-12 bg-transparent text-sm font-bold text-stone-800 text-center">
              <button id="fc-plus" class="w-8 h-8 rounded-lg bg-white text-stone-700 font-bold text-base shadow-sm">+</button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[9px] font-bold uppercase tracking-widest text-stone-400 mb-1">Cal / serving</label>
              <input id="fc-cal" type="number" inputmode="numeric" value="${calories || ""}" placeholder="0" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold">
            </div>
            <div>
              <label class="block text-[9px] font-bold uppercase tracking-widest text-stone-400 mb-1">Prot g / serv</label>
              <input id="fc-prot" type="number" inputmode="numeric" value="${protein || ""}" placeholder="0" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold">
            </div>
          </div>

          ${
            !isRecipe
              ? `<label class="flex items-center gap-2 text-xs text-stone-500 cursor-pointer">
                  <input id="fc-remember" type="checkbox" ${rememberDefault ? "checked" : ""} class="w-4 h-4 accent-stone-800 rounded">
                  <span>Save to My Quick Foods</span>
                </label>`
              : ""
          }

          <button id="fc-save" class="w-full bg-stone-800 text-white font-bold py-3.5 rounded-xl text-sm shadow-sm">Add to ${escapeHtml(mealType)}</button>
        </div>
      </div>
    `;

    const servInput = document.getElementById("fc-serv");
    const updatePreview = () => {
      const c = Math.max(0, parseNum(document.getElementById("fc-cal").value));
      const p = Math.max(0, parseNum(document.getElementById("fc-prot").value));
      const s = Number(servInput.value);
      const validS = Number.isFinite(s) && s > 0 ? s : 1;
      servings = validS;
      document.getElementById("fc-total-preview").textContent = `Total: ${Math.round(c * validS)} cal • ${Math.round(p * validS)}g prot`;
    };
    updatePreview();

    document.getElementById("fc-back").onclick = showPickerStep;
    document.getElementById("fc-close").onclick = () => { root.innerHTML = ""; };
    document.getElementById("fc-cal").oninput = updatePreview;
    document.getElementById("fc-prot").oninput = updatePreview;
    servInput.oninput = updatePreview;
    document.getElementById("fc-minus").onclick = () => {
      const next = Math.max(0.25, Math.round((servings - 0.25) * 100) / 100);
      servInput.value = String(next);
      updatePreview();
    };
    document.getElementById("fc-plus").onclick = () => {
      const next = Math.min(20, Math.round((servings + 0.25) * 100) / 100);
      servInput.value = String(next);
      updatePreview();
    };

    document.getElementById("fc-save").onclick = async () => {
      const finalName = document.getElementById("fc-name").value.trim();
      if (!finalName) return showToast("Name required");
      const baseCal = Math.max(0, parseNum(document.getElementById("fc-cal").value));
      const baseProt = Math.max(0, parseNum(document.getElementById("fc-prot").value));
      const remember = !isRecipe && !!document.getElementById("fc-remember")?.checked;

      root.innerHTML = "";
      await addMealPlanItem({
        date: dateKey,
        type: mealType,
        recipe: finalName,
        recipeId,
        servings,
        baseCalories: baseCal,
        baseProtein: baseProt,
        calories: Math.round(baseCal * servings),
        protein: Math.round(baseProt * servings)
      });
      if (remember && (baseCal || baseProt || finalName)) {
        await saveQuickFood({ name: finalName, calories: baseCal, protein: baseProt }).catch(() => {});
      }
      if (onSaved) await onSaved();
      showToast(`Added ${finalName}`);
    };
  }

  showPickerStep();
}

// --- EDIT AN EXISTING MEAL ENTRY (tap toast / salmon / snack on Plan or Home!) ---
export function openMealEntryEditor({ entry, recipe = null, missingInfo = null, onSaved, onOpenMissing }) {
  const root = document.getElementById("modal-root");
  if (!root || !entry) return;

  let servings = Number(entry.servings) > 0 ? Number(entry.servings) : 1;
  const fallbackTotalCal = Number(entry.calories) || parseNum(recipe?.calories) || 0;
  const fallbackTotalProt = Number(entry.protein) || parseNum(recipe?.protein) || 0;
  const baseCal = entry.baseCalories != null ? Number(entry.baseCalories) : Math.round(fallbackTotalCal / servings);
  const baseProt = entry.baseProtein != null ? Number(entry.baseProtein) : Math.round(fallbackTotalProt / servings);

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
          <div class="flex items-center gap-1.5 bg-stone-100 rounded-xl p-1 border border-stone-200">
            <button id="me-minus" class="w-8 h-8 rounded-lg bg-white text-stone-700 font-bold text-base shadow-sm">−</button>
            <input id="me-serv" type="number" inputmode="decimal" step="any" min="0.01" value="${servings}" class="w-12 bg-transparent text-sm font-bold text-stone-800 text-center">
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

  const servInput = document.getElementById("me-serv");
  const updatePreview = () => {
    const c = Math.max(0, parseNum(document.getElementById("me-cal").value));
    const p = Math.max(0, parseNum(document.getElementById("me-prot").value));
    const s = Number(servInput.value);
    const validS = Number.isFinite(s) && s > 0 ? s : 1;
    servings = validS;
    document.getElementById("me-total-preview").textContent = `Total: ${Math.round(c * validS)} cal • ${Math.round(p * validS)}g prot`;
  };
  updatePreview();

  const close = () => { root.innerHTML = ""; };
  document.getElementById("me-close").onclick = close;
  document.getElementById("me-cal").oninput = updatePreview;
  document.getElementById("me-prot").oninput = updatePreview;
  servInput.oninput = updatePreview;
  document.getElementById("me-minus").onclick = () => {
    const next = Math.max(0.25, Math.round((servings - 0.25) * 100) / 100);
    servInput.value = String(next);
    updatePreview();
  };
  document.getElementById("me-plus").onclick = () => {
    const next = Math.min(20, Math.round((servings + 0.25) * 100) / 100);
    servInput.value = String(next);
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
