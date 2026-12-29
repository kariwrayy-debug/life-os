// Smart Ingredient Picker for Write/Edit Recipe (mirrors Plan's clean 2-step flow!).
// Matches Pantry items + Common USDA Foods + Quick Foods + Custom,
// picks Qty + Unit dropdown, and estimates calories/protein with simple unit conversion math!
import { COMMON_FOODS } from "./common-foods.js";
import { getQuickFoods } from "./db.js";
import { escapeHtml, showToast } from "./ui.js";

export const INGREDIENT_UNITS = [
  "", "cup", "cups", "tbsp", "tsp", "oz", "lb", "g",
  "whole", "large", "medium", "small", "slice", "slices",
  "clove", "cloves", "can", "jar", "bottle", "pkg", "scoop", "stick"
];

// Simple volume & weight unit conversion so "1 lb ground turkey" knows it's 4× a 4 oz entry!
const UNIT_GROUP = {
  tsp: { group: "vol", factor: 1 },
  tbsp: { group: "vol", factor: 3 },
  cup: { group: "vol", factor: 48 },
  cups: { group: "vol", factor: 48 },
  oz: { group: "wt", factor: 1 },
  lb: { group: "wt", factor: 16 },
  lbs: { group: "wt", factor: 16 },
  g: { group: "wt", factor: 1 / 28.3495 }
};

function parseBaseServingFromName(foodName) {
  const m = String(foodName || "").match(/\(([\d./]+)\s*(cup|cups|tbsp|tsp|oz|lb|lbs|g|slice|slices|large|medium|small|whole|scoop|stick|bottle|pouch|bar)?/i);
  if (!m) return { qty: 1, unit: "" };
  let qty = 1;
  if (m[1].includes("/")) {
    const [a, b] = m[1].split("/").map(Number);
    if (a && b) qty = a / b;
  } else {
    qty = Number(m[1]) || 1;
  }
  const unit = (m[2] || "").toLowerCase();
  return { qty, unit };
}

export function estimateMacrosForAmount(baseFood, qty, unit) {
  if (!baseFood || (!baseFood.calories && !baseFood.protein)) {
    return { calories: 0, protein: 0 };
  }
  const q = Number(qty) > 0 ? Number(qty) : 1;
  const base = parseBaseServingFromName(baseFood.name);
  const uNorm = String(unit || "").toLowerCase();

  let multiplier = q;
  const targetG = UNIT_GROUP[uNorm];
  const baseG = UNIT_GROUP[base.unit];

  if (targetG && baseG && targetG.group === baseG.group && base.qty > 0) {
    multiplier = (q * targetG.factor) / (base.qty * baseG.factor);
  } else if (uNorm === base.unit && base.qty > 0) {
    multiplier = q / base.qty;
  }

  return {
    calories: Math.round((Number(baseFood.calories) || 0) * multiplier),
    protein: Math.round((Number(baseFood.protein) || 0) * multiplier)
  };
}

export function formatIngredientLine(qty, unit, name) {
  const qStr = qty ? String(qty).trim() : "";
  const uStr = unit ? String(unit).trim() : "";
  // Strip parenthetical serving hint like "(4 oz)" from common-food display names
  const cleanName = String(name || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  return [qStr, uStr, cleanName].filter(Boolean).join(" ");
}

export async function openIngredientPicker({ inventory = [], initialItem = null, onAdd }) {
  // Overlay sits cleanly ABOVE the open Recipe modal (z-[60]) so we don't wipe the recipe form!
  let overlay = document.getElementById("ing-picker-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "ing-picker-overlay";
    document.body.appendChild(overlay);
  }

  const quickFoods = await getQuickFoods().catch(() => []);
  let lastQuery = "";

  const closeOverlay = () => {
    overlay.remove();
  };

  function showSearchStep() {
    overlay.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/50 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-2xl h-[78vh] flex flex-col overflow-hidden pb-safe">
          <div class="px-4 py-3 border-b border-stone-100 bg-stone-50 flex justify-between items-center">
            <h3 class="font-bold text-stone-700 text-sm">Add Ingredient</h3>
            <button id="ip-close" class="p-1.5 text-stone-400">✕</button>
          </div>
          <div class="p-3 border-b border-stone-100">
            <input id="ip-search" value="${escapeHtml(lastQuery)}" placeholder="Search ingredient (e.g. broccoli, chicken)…" class="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2.5 text-sm">
          </div>
          <div id="ip-list" class="flex-grow overflow-y-auto divide-y divide-stone-100"></div>
        </div>
      </div>
    `;

    document.getElementById("ip-close").onclick = closeOverlay;
    const searchEl = document.getElementById("ip-search");

    function renderList() {
      const raw = searchEl.value.trim();
      lastQuery = raw;
      const q = raw.toLowerCase();
      const listEl = document.getElementById("ip-list");
      const sections = [];

      if (raw) {
        sections.push(`
          <button data-ip-custom="${escapeHtml(raw)}" class="w-full text-left px-4 py-3 text-sm text-emerald-700 font-semibold hover:bg-stone-50">
            + Add "${escapeHtml(raw)}"
          </button>
        `);
      }

      // Your Pantry items (guaranteed exact matching — food only!)
      const matchedPantry = inventory.filter(
        (i) => i.type !== "Other" && String(i.name || "").toLowerCase().includes(q)
      );
      if (matchedPantry.length) {
        sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">In Your Pantry</div>`);
        matchedPantry.slice(0, 12).forEach((item) => {
          const inStock = item.stockStatus === "In Stock";
          // Match pantry item to USDA macro if available
          const macroMatch = COMMON_FOODS.find((f) =>
            f.name.toLowerCase().includes(String(item.name || "").toLowerCase()) ||
            String(item.name || "").toLowerCase().includes(f.name.toLowerCase().split(" (")[0])
          );
          sections.push(`
            <button data-ip-pantry="${escapeHtml(item.id)}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
              <span class="text-sm font-medium ${inStock ? "text-stone-800" : "text-amber-600"}">${escapeHtml(item.name)}</span>
              <span class="text-[10px] text-stone-400 shrink-0">${macroMatch ? `${macroMatch.calories} cal` : inStock ? "In Stock" : "Out"}</span>
            </button>
          `);
        });
      }

      // Instant USDA Common Foods (auto-populates calories & protein!)
      const matchedCommon = COMMON_FOODS.filter((f) =>
        !q || f.name.toLowerCase().includes(q)
      ).slice(0, q ? 12 : 8);
      if (matchedCommon.length) {
        sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">Common Foods (with macros)</div>`);
        matchedCommon.forEach((f, idx) => {
          sections.push(`
            <button data-ip-common="${idx}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
              <span class="text-sm text-stone-700">${escapeHtml(f.name)}</span>
              <span class="text-[10px] text-stone-400 shrink-0">${f.calories} cal • ${f.protein}g</span>
            </button>
          `);
        });
      }

      // Saved Quick Foods
      const matchedQuick = quickFoods.filter((f) => String(f.name || "").toLowerCase().includes(q));
      if (matchedQuick.length) {
        sections.push(`<div class="px-4 py-1.5 bg-stone-50 text-[10px] font-bold uppercase tracking-widest text-stone-400">My Quick Foods</div>`);
        matchedQuick.slice(0, 8).forEach((f) => {
          sections.push(`
            <button data-ip-quick="${escapeHtml(f.id)}" class="w-full text-left px-4 py-2.5 hover:bg-stone-50 flex justify-between items-center gap-2">
              <span class="text-sm text-stone-700">${escapeHtml(f.name)}</span>
              <span class="text-[10px] text-stone-400 shrink-0">${f.calories ? `${f.calories} cal` : ""}</span>
            </button>
          `);
        });
      }

      listEl.innerHTML = sections.join("") || `<div class="p-6 text-center text-xs text-stone-300 italic">Type an ingredient name</div>`;

      listEl.querySelector("[data-ip-custom]")?.addEventListener("click", () => {
        showAmountStep({ name: raw, baseFood: null, defaultQty: 1, defaultUnit: "" });
      });
      listEl.querySelectorAll("[data-ip-pantry]").forEach((btn) => {
        btn.onclick = () => {
          const item = inventory.find((i) => i.id === btn.dataset.ipPantry);
          if (!item) return;
          const macroMatch = COMMON_FOODS.find((f) =>
            f.name.toLowerCase().includes(String(item.name || "").toLowerCase()) ||
            String(item.name || "").toLowerCase().includes(f.name.toLowerCase().split(" (")[0])
          ) || null;
          const parsed = macroMatch ? parseBaseServingFromName(macroMatch.name) : { qty: 1, unit: "" };
          showAmountStep({ name: item.name, baseFood: macroMatch, defaultQty: parsed.qty, defaultUnit: parsed.unit });
        };
      });
      listEl.querySelectorAll("[data-ip-common]").forEach((btn) => {
        btn.onclick = () => {
          const f = matchedCommon[Number(btn.dataset.ipCommon)];
          if (!f) return;
          const parsed = parseBaseServingFromName(f.name);
          const cleanName = f.name.replace(/\s*\([^)]*\)\s*$/, "").trim();
          showAmountStep({ name: cleanName, baseFood: f, defaultQty: parsed.qty, defaultUnit: parsed.unit });
        };
      });
      listEl.querySelectorAll("[data-ip-quick]").forEach((btn) => {
        btn.onclick = () => {
          const f = quickFoods.find((x) => x.id === btn.dataset.ipQuick);
          if (f) showAmountStep({ name: f.name, baseFood: f, defaultQty: 1, defaultUnit: "" });
        };
      });
    }

    searchEl.oninput = renderList;
    renderList();
    setTimeout(() => searchEl.focus(), 60);
  }

  function showAmountStep({ name, baseFood = null, defaultQty = 1, defaultUnit = "" }) {
    const cleanDefaultUnit = INGREDIENT_UNITS.includes(defaultUnit) ? defaultUnit : "";

    overlay.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/50 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 pb-safe space-y-4">
          <div class="flex justify-between items-center">
            <button id="ia-back" class="text-xs font-bold text-stone-400 px-1 py-1">‹ Back</button>
            <h3 class="font-bold text-stone-800 text-sm">How much?</h3>
            <button id="ia-close" class="p-1.5 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>

          <input id="ia-name" value="${escapeHtml(name)}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold text-stone-800">

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[9px] font-bold uppercase tracking-widest text-stone-400 mb-1">Amount</label>
              <input id="ia-qty" type="number" inputmode="decimal" step="any" min="0.01" value="${defaultQty}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-bold text-stone-800">
            </div>
            <div>
              <label class="block text-[9px] font-bold uppercase tracking-widest text-stone-400 mb-1">Unit</label>
              <select id="ia-unit" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm font-semibold text-stone-700">
                ${INGREDIENT_UNITS.map((u) => `<option value="${u}" ${u === cleanDefaultUnit ? "selected" : ""}>${u || "(none / count)"}</option>`).join("")}
              </select>
            </div>
          </div>

          <div id="ia-macro-preview" class="text-center text-xs text-stone-500 bg-stone-50 rounded-xl py-2.5 px-3 border border-stone-100"></div>

          <button id="ia-save" class="w-full bg-stone-800 text-white font-bold py-3.5 rounded-xl text-sm shadow-sm">Add Ingredient</button>
        </div>
      </div>
    `;

    const qtyEl = document.getElementById("ia-qty");
    const unitEl = document.getElementById("ia-unit");
    const previewEl = document.getElementById("ia-macro-preview");

    const updatePreview = () => {
      const est = estimateMacrosForAmount(baseFood, qtyEl.value, unitEl.value);
      const line = formatIngredientLine(qtyEl.value, unitEl.value, document.getElementById("ia-name").value);
      previewEl.innerHTML = baseFood
        ? `<strong>${escapeHtml(line)}</strong> &bull; ~${est.calories} cal, ${est.protein}g prot`
        : `<strong>${escapeHtml(line)}</strong>`;
    };
    updatePreview();

    qtyEl.oninput = updatePreview;
    unitEl.onchange = updatePreview;
    document.getElementById("ia-name").oninput = updatePreview;
    document.getElementById("ia-back").onclick = showSearchStep;
    document.getElementById("ia-close").onclick = closeOverlay;

    document.getElementById("ia-save").onclick = () => {
      const finalName = document.getElementById("ia-name").value.trim();
      if (!finalName) return showToast("Ingredient name required");
      const qty = qtyEl.value.trim();
      const unit = unitEl.value;
      const line = formatIngredientLine(qty, unit, finalName);
      const est = estimateMacrosForAmount(baseFood, qty, unit);
      closeOverlay();
      if (onAdd) {
        onAdd({ line, calories: est.calories, protein: est.protein });
      }
    };
  }

  if (initialItem) {
    showAmountStep(initialItem);
  } else {
    showSearchStep();
  }
}

