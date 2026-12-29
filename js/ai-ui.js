// Modular AI UI modals for Life OS Kitchen (keeps meals.js clean & lightweight!)
// Uses calm stone aesthetic + crisp minimalist outline SVG icons (zero emojis).
import { aiParseRecipe, aiScanPantryItem, aiPlanWeek, dataUrlToInlineData } from "./ai.js";
import { addPantryItem, addGroceryItem, saveQuickFood, saveRecipe, addMealPlanItem } from "./db.js";
import { addDays, toLocalDateKey, analyzeRecipeStock } from "./schedule.js";
import { escapeHtml, showToast, compressImageFile } from "./ui.js";

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

// 1. AI Recipe Importer (Photo / PDF, Paste Text, or Web Link)
export function openAiRecipeImporter({ onParsed }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  let mode = "photo";
  let pendingData = null; // { mimeType, base64Data, label, previewUrl? }

  const close = () => { root.innerHTML = ""; };

  const render = () => {
    const tabCls = (m) =>
      mode === m
        ? "bg-stone-800 text-white border-stone-800"
        : "bg-stone-100 text-stone-600 border-stone-200";

    let bodyHtml = "";
    if (mode === "photo") {
      bodyHtml = `
        <div class="space-y-3">
          <input id="ai-rec-file" type="file" accept="image/*,application/pdf" class="hidden">
          ${
            pendingData
              ? `
              <div class="rounded-xl border border-stone-200 bg-stone-50 p-3 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  ${
                    pendingData.previewUrl
                      ? `<img src="${pendingData.previewUrl}" alt="" class="w-12 h-12 rounded-lg object-cover border border-stone-200 shrink-0">`
                      : `<div class="w-12 h-12 rounded-lg bg-stone-200/70 flex items-center justify-center text-stone-500 text-[10px] font-bold shrink-0">PDF</div>`
                  }
                  <div class="text-xs font-semibold text-stone-700 truncate">${escapeHtml(pendingData.label)}</div>
                </div>
                <button type="button" id="ai-rec-clear" class="text-xs text-stone-400 hover:text-stone-700 px-2 py-1 shrink-0">Change</button>
              </div>
              `
              : `
              <button type="button" id="ai-rec-pick" class="w-full py-7 border border-dashed border-stone-300 rounded-xl bg-stone-50 text-stone-600 text-xs font-bold flex flex-col items-center justify-center gap-2 active:bg-stone-100">
                <svg class="w-6 h-6 text-stone-400" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                <span>Choose Recipe Photo, Screenshot, or PDF</span>
              </button>
              `
          }
          <p class="text-[11px] text-stone-400">Snap a cookbook page, Instagram screenshot, or recipe card — Gemini extracts ingredients, steps, and macros per serving.</p>
        </div>
      `;
    } else if (mode === "text") {
      bodyHtml = `
        <div class="space-y-2">
          <textarea id="ai-rec-text" rows="6" placeholder="Paste a caption, notes, or messy recipe text…" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-xl resize-none"></textarea>
          <p class="text-[11px] text-stone-400">Great for social captions or texts from family.</p>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="space-y-2">
          <input id="ai-rec-url" type="url" placeholder="https://example.com/recipe" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-xl">
          <p class="text-[11px] text-stone-400">Paste a food blog URL (some sites block automated reading — if so, screenshot or paste the text instead).</p>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-4">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800">AI Import Recipe</h3>
            <button id="ai-rec-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <button type="button" data-ai-mode="photo" class="py-2 rounded-lg text-[11px] font-bold border ${tabCls("photo")}">Photo / PDF</button>
            <button type="button" data-ai-mode="text" class="py-2 rounded-lg text-[11px] font-bold border ${tabCls("text")}">Paste Text</button>
            <button type="button" data-ai-mode="url" class="py-2 rounded-lg text-[11px] font-bold border ${tabCls("url")}">Web Link</button>
          </div>
          ${bodyHtml}
          <div id="ai-rec-err" class="hidden text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"></div>
          <button type="button" id="ai-rec-go" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold active:bg-stone-700">Extract Recipe</button>
        </div>
      </div>
    `;

    document.getElementById("ai-rec-close").onclick = close;
    root.querySelectorAll("[data-ai-mode]").forEach((btn) => {
      btn.onclick = () => {
        mode = btn.dataset.aiMode;
        render();
      };
    });

    const fileInput = document.getElementById("ai-rec-file");
    document.getElementById("ai-rec-pick")?.addEventListener("click", () => fileInput?.click());
    document.getElementById("ai-rec-clear")?.addEventListener("click", () => {
      pendingData = null;
      render();
    });
    fileInput?.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
          if (file.size > 4.5 * 1024 * 1024) {
            showToast("PDF too large (max ~4 MB)");
            return;
          }
          const url = await readFileAsDataUrl(file);
          const { base64Data } = dataUrlToInlineData(url);
          pendingData = { mimeType: "application/pdf", base64Data, label: file.name, previewUrl: "" };
        } else {
          const url = await compressImageFile(file, 1024, 0.8);
          const { mimeType, base64Data } = dataUrlToInlineData(url);
          pendingData = { mimeType, base64Data, label: file.name || "Recipe photo", previewUrl: url };
        }
        render();
      } catch {
        showToast("Could not read that file");
      }
    });

    document.getElementById("ai-rec-go").onclick = async () => {
      const errEl = document.getElementById("ai-rec-err");
      const btn = document.getElementById("ai-rec-go");
      const showErr = (msg) => {
        if (!errEl) return;
        errEl.textContent = msg;
        errEl.classList.remove("hidden");
      };
      errEl?.classList.add("hidden");

      const payload = {};
      if (mode === "photo") {
        if (!pendingData) return showErr("Please choose a photo or PDF first.");
        payload.base64Data = pendingData.base64Data;
        payload.mimeType = pendingData.mimeType;
      } else if (mode === "text") {
        const text = document.getElementById("ai-rec-text")?.value.trim() || "";
        if (!text) return showErr("Please paste some recipe text first.");
        payload.text = text;
      } else {
        const url = document.getElementById("ai-rec-url")?.value.trim() || "";
        if (!url) return showErr("Please paste a recipe URL first.");
        payload.url = url;
      }

      btn.disabled = true;
      btn.textContent = "Reading recipe…";
      try {
        const parsed = await aiParseRecipe(payload);
        if (!parsed || !parsed.name) throw new Error("Couldn't find a recipe — try another photo or paste the text.");
        close();
        onParsed({
          name: String(parsed.name || "").trim(),
          servings: String(parsed.servings || "").trim(),
          calories: String(parsed.calories || "").trim(),
          protein: String(parsed.protein || "").trim(),
          tags: Array.isArray(parsed.tags) ? parsed.tags : [],
          ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients.map(String) : [],
          instructions: Array.isArray(parsed.instructions) ? parsed.instructions.map(String) : []
        });
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "Extract Recipe";
        showErr(err && err.message ? err.message : "Could not extract recipe.");
      }
    };
  };

  render();
}

// 2. AI Pantry Item / Nutrition Label Scanner
export function openAiPantryScanner({ stores, onSaved, target = "pantry" }) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  const isShop = target === "shop";

  let previewUrl = "";
  let scanned = null;
  let scanning = false;
  let errorMsg = "";

  const close = () => { root.innerHTML = ""; };

  const render = () => {
    let bodyHtml = "";
    if (scanning) {
      bodyHtml = `
        <div class="py-10 text-center space-y-2">
          ${previewUrl ? `<img src="${previewUrl}" alt="" class="w-20 h-20 object-cover rounded-xl mx-auto border border-stone-200 mb-2">` : ""}
          <p class="text-sm font-bold text-stone-700">Scanning item…</p>
          <p class="text-xs text-stone-400">Reading label &amp; nutrition details</p>
        </div>
      `;
    } else if (scanned) {
      bodyHtml = `
        <div class="space-y-3">
          ${previewUrl ? `<img src="${previewUrl}" alt="" class="w-full h-32 object-cover rounded-xl border border-stone-200">` : ""}
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Item Name</label>
            <input id="aps-name" value="${escapeHtml(scanned.name || "")}" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-sm rounded-lg">
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Store</label>
              <select id="aps-store" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
                ${stores.map((s) => `<option value="${s}">${s}</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Size / Notes</label>
              <input id="aps-notes" value="${escapeHtml(scanned.notes || "")}" placeholder="e.g. 15 oz can" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Serving</label>
              <input id="aps-serving" value="${escapeHtml(scanned.servingSize || "")}" placeholder="1/2 cup" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
            </div>
            <div>
              <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Cal / serv</label>
              <input id="aps-cal" value="${escapeHtml(String(scanned.calories || ""))}" placeholder="70" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
            </div>
            <div>
              <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Prot g</label>
              <input id="aps-prot" value="${escapeHtml(String(scanned.protein || ""))}" placeholder="2" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-lg">
            </div>
          </div>
          <p class="text-[10px] text-stone-400">${isShop ? "Adds to Shop and saves macros to Quick Foods for meal tracking." : "Saves to Pantry as In Stock and saves macros to Quick Foods for meal tracking."}</p>
          <div class="flex gap-2">
            <button type="button" id="aps-retake" class="px-4 py-3 rounded-xl text-xs font-bold bg-stone-100 text-stone-600">Retake</button>
            <button type="button" id="aps-save" class="flex-grow bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">${isShop ? "Add to Shop" : "Add to Pantry"}</button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="space-y-3">
          <button type="button" id="aps-pick" class="w-full py-8 border border-dashed border-stone-300 rounded-xl bg-stone-50 text-stone-600 text-xs font-bold flex flex-col items-center justify-center gap-2 active:bg-stone-100">
            <svg class="w-6 h-6 text-stone-400" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
            <span>Snap Package or Nutrition Label</span>
          </button>
          ${errorMsg ? `<div class="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">${escapeHtml(errorMsg)}</div>` : ""}
          <p class="text-[11px] text-stone-400">Tip: photographing the nutrition label gives the most accurate calories and protein.</p>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800">Scan Pantry Item</h3>
            <button id="aps-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          <input id="aps-file" type="file" accept="image/*" capture="environment" class="hidden">
          ${bodyHtml}
        </div>
      </div>
    `;

    document.getElementById("aps-close").onclick = close;
    const fileInput = document.getElementById("aps-file");
    document.getElementById("aps-pick")?.addEventListener("click", () => fileInput?.click());
    document.getElementById("aps-retake")?.addEventListener("click", () => {
      scanned = null;
      previewUrl = "";
      errorMsg = "";
      render();
    });

    fileInput?.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      errorMsg = "";
      scanning = true;
      try {
        previewUrl = await compressImageFile(file, 900, 0.78);
        render();
        const { mimeType, base64Data } = dataUrlToInlineData(previewUrl);
        scanned = await aiScanPantryItem({ base64Data, mimeType });
        if (!scanned || !scanned.name) throw new Error("Couldn't identify that item.");
      } catch (err) {
        scanned = null;
        errorMsg = err && err.message ? err.message : "Scan failed — try another photo.";
      } finally {
        scanning = false;
        render();
      }
    });

    document.getElementById("aps-save")?.addEventListener("click", async () => {
      const name = document.getElementById("aps-name")?.value.trim() || "";
      if (!name) return showToast("Item name required");
      // Read all form values BEFORE close()!
      const store = document.getElementById("aps-store")?.value || "General";
      const notesRaw = document.getElementById("aps-notes")?.value.trim() || "";
      const serving = document.getElementById("aps-serving")?.value.trim() || "";
      const cal = parseInt(String(document.getElementById("aps-cal")?.value || "").replace(/\D/g, ""), 10) || 0;
      const prot = parseInt(String(document.getElementById("aps-prot")?.value || "").replace(/\D/g, ""), 10) || 0;
      close();
      if (isShop) {
        await addGroceryItem(name, store, notesRaw, "Staple");
      } else {
        await addPantryItem(name, store, notesRaw);
      }
      if (cal > 0 || prot > 0) {
        const qfName = serving ? `${name} (${serving})` : name;
        await saveQuickFood({ name: qfName, calories: cal, protein: prot }).catch(() => {});
      }
      showToast(isShop ? `Added ${name} to Shop!` : `Added ${name} to Pantry!`);
      await onSaved();
    });
  };

  render();
}

// 3. AI "Plan My Week" Dinner Suggester
export function openAiWeekPlanner({ recipes, inventory, weekStart, onChanged }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    return {
      key: toLocalDateKey(d),
      label: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
    };
  });

  let loading = true;
  let errorMsg = "";
  let suggestions = [];
  const addedIdx = new Set();
  const savedIdx = new Set();

  const close = () => { root.innerHTML = ""; };

  const render = () => {
    let bodyHtml = "";
    if (loading) {
      bodyHtml = `
        <div class="py-10 text-center space-y-2">
          <p class="text-sm font-bold text-stone-700">Building dinner ideas…</p>
          <p class="text-xs text-stone-400">Checking your pantry stock &amp; saved recipes</p>
        </div>
      `;
    } else if (errorMsg) {
      bodyHtml = `
        <div class="space-y-3 py-4">
          <div class="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">${escapeHtml(errorMsg)}</div>
          <button type="button" id="apw-retry" class="w-full bg-stone-800 text-white py-3 rounded-xl text-xs font-bold">Try Again</button>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="space-y-2.5">
          ${suggestions
            .map((s, idx) => {
              const isSaved = s.source === "saved" || savedIdx.has(idx);
              const isAdded = addedIdx.has(idx);
              const cal = parseInt(String(s.calories || "").replace(/\D/g, ""), 10) || 0;
              const prot = parseInt(String(s.protein || "").replace(/\D/g, ""), 10) || 0;
              const macroStr = [cal ? `${cal} cal` : "", prot ? `${prot}g prot` : ""].filter(Boolean).join(" • ");
              return `
                <div class="bg-stone-50 border border-stone-200 rounded-xl p-3 space-y-2">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-sm font-bold text-stone-800 leading-snug">${escapeHtml(s.name || "Dinner Idea")}</div>
                      ${s.reason ? `<div class="text-[11px] text-stone-500 mt-0.5">${escapeHtml(s.reason)}</div>` : ""}
                      ${macroStr ? `<div class="text-[10px] text-stone-400 mt-1">${escapeHtml(macroStr)}</div>` : ""}
                    </div>
                    <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${s.source === "saved" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-white text-stone-500 border border-stone-200"}">${s.source === "saved" ? "Saved" : "New"}</span>
                  </div>
                  <div class="flex items-center gap-1.5 pt-1">
                    <select id="apw-day-${idx}" class="flex-grow bg-white border border-stone-200 px-2 py-1.5 rounded-lg text-[11px] text-stone-700">
                      ${days.map((d, di) => `<option value="${d.key}" ${di === (idx % days.length) ? "selected" : ""}>${escapeHtml(d.label)}</option>`).join("")}
                    </select>
                    <button type="button" data-apw-add="${idx}" class="px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${isAdded ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-stone-800 text-white"}">${isAdded ? "Added" : "Add"}</button>
                    ${!isSaved ? `<button type="button" data-apw-save="${idx}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white text-stone-600 border border-stone-200 shrink-0">Save</button>` : ""}
                  </div>
                </div>
              `;
            })
            .join("")}
          <button type="button" id="apw-retry" class="w-full py-2.5 rounded-xl text-xs font-bold text-stone-500 bg-stone-100 border border-stone-200">Shuffle Ideas</button>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800">Plan My Week</h3>
            <button id="apw-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    document.getElementById("apw-close").onclick = close;
    document.getElementById("apw-retry")?.addEventListener("click", runPlan);

    root.querySelectorAll("[data-apw-add]").forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.apwAdd);
        const s = suggestions[idx];
        const dateKey = document.getElementById(`apw-day-${idx}`)?.value || days[0].key;
        if (!s) return;
        const match = recipes.find((r) => String(r.name || "").toLowerCase() === String(s.name || "").toLowerCase());
        const cal = parseInt(String(s.calories || match?.calories || "").replace(/\D/g, ""), 10) || 0;
        const prot = parseInt(String(s.protein || match?.protein || "").replace(/\D/g, ""), 10) || 0;
        await addMealPlanItem({
          date: dateKey,
          type: "Dinner",
          recipe: s.name,
          recipeId: match?.id || "",
          calories: cal,
          protein: prot,
          servings: 1,
          baseCalories: cal,
          baseProtein: prot
        });
        addedIdx.add(idx);
        render();
        showToast(`Added ${s.name}`);
        await onChanged();
      };
    });

    root.querySelectorAll("[data-apw-save]").forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.apwSave);
        const s = suggestions[idx];
        if (!s) return;
        await saveRecipe(null, {
          name: s.name,
          servings: "4",
          calories: String(s.calories || ""),
          protein: String(s.protein || ""),
          tags: [],
          ingredients: Array.isArray(s.ingredients) ? s.ingredients : [],
          instructionsText: Array.isArray(s.instructions) ? s.instructions.join("\n") : ""
        });
        savedIdx.add(idx);
        render();
        showToast(`Saved ${s.name} to Recipes`);
        await onChanged();
      };
    });
  };

  const runPlan = async () => {
    loading = true;
    errorMsg = "";
    addedIdx.clear();
    savedIdx.clear();
    render();
    try {
      const inStock = inventory
        .filter((i) => i.type !== "Other" && i.stockStatus === "In Stock")
        .map((i) => i.name)
        .filter(Boolean);
      const recipeSummary = recipes.map((r) => {
        const st = analyzeRecipeStock(r, inventory);
        return `${r.name} (${st.isReady ? "Ready" : `Missing ${st.missingCount}`})`;
      });
      suggestions = await aiPlanWeek({ inStock, recipes: recipeSummary });
      if (!suggestions.length) throw new Error("No suggestions came back — try again.");
    } catch (err) {
      errorMsg = err && err.message ? err.message : "Could not generate a plan right now.";
    } finally {
      loading = false;
      render();
    }
  };

  runPlan();
}

