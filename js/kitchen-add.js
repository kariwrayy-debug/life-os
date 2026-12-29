// Clean unified "+" add sheet for Kitchen Shop & Pantry (supports Food vs Other + Camera Scan!)
import { addGroceryItem, addPantryItem } from "./db.js";
import { escapeHtml, showToast } from "./ui.js";

export function openAddInventorySheet({ mode = "shop", stores = [], inventory = [], onSaved, onScan = null }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const isShop = mode === "shop";
  let itemType = "Staple"; // "Staple" (Food / Pantry) | "Other" (Shop-only, auto-clears on Complete Trip)

  const close = () => { root.innerHTML = ""; };

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3.5">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800">${isShop ? "Add to Shop" : "Add to Pantry"}</h3>
          <button type="button" id="kas-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>

        ${
          onScan
            ? `
            <button type="button" id="kas-scan" class="w-full py-2.5 px-3 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 flex items-center justify-center gap-2 active:bg-stone-100">
              <svg class="w-4 h-4 text-stone-500" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
              <span>Scan Package or Nutrition Label</span>
            </button>
            `
            : ""
        }

        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">${isShop ? "Item name or search pantry" : "Food item name"}</label>
          <input id="kas-name" placeholder="${isShop ? "e.g. Bananas, Paper towels…" : "e.g. Canned corn, Oats…"}" autocomplete="off" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-xl">
          <div id="kas-matches" class="hidden mt-1.5 bg-white border border-stone-200 rounded-xl divide-y divide-stone-100 max-h-40 overflow-y-auto"></div>
        </div>

        ${
          isShop
            ? `
            <div>
              <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1.5">Type</label>
              <div class="grid grid-cols-2 gap-1.5">
                <button type="button" data-kas-type="Staple" class="py-2 rounded-xl text-xs font-bold border bg-stone-800 text-white border-stone-800">Food</button>
                <button type="button" data-kas-type="Other" class="py-2 rounded-xl text-xs font-bold border bg-stone-100 text-stone-600 border-stone-200">Other</button>
              </div>
              <p id="kas-type-hint" class="text-[10px] text-stone-400 mt-1.5">Refills your Pantry automatically when you complete your trip.</p>
            </div>
            `
            : ""
        }

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Store</label>
            <select id="kas-store" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-xl text-stone-700">
              ${stores.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Notes / qty</label>
            <input id="kas-notes" placeholder="e.g. 2 cans" class="w-full bg-stone-50 border border-stone-200 p-2.5 text-xs rounded-xl">
          </div>
        </div>

        <button type="button" id="kas-save" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold active:bg-stone-700">
          ${isShop ? "Add to Shop" : "Add to Pantry"}
        </button>
      </div>
    </div>
  `;

  document.getElementById("kas-close").onclick = close;
  document.getElementById("kas-scan")?.addEventListener("click", () => {
    close();
    if (onScan) onScan();
  });

  const nameEl = document.getElementById("kas-name");
  const storeEl = document.getElementById("kas-store");
  const notesEl = document.getElementById("kas-notes");
  const matchesEl = document.getElementById("kas-matches");
  const hintEl = document.getElementById("kas-type-hint");

  const updateTypeUi = () => {
    root.querySelectorAll("[data-kas-type]").forEach((btn) => {
      const active = btn.dataset.kasType === itemType;
      btn.classList.toggle("bg-stone-800", active);
      btn.classList.toggle("text-white", active);
      btn.classList.toggle("border-stone-800", active);
      btn.classList.toggle("bg-stone-100", !active);
      btn.classList.toggle("text-stone-600", !active);
      btn.classList.toggle("border-stone-200", !active);
    });
    if (hintEl) {
      hintEl.textContent =
        itemType === "Other"
          ? "Shop-only (toiletries, errands, etc.) — clears automatically when you complete your trip."
          : "Refills your Pantry automatically when you complete your trip.";
    }
  };

  root.querySelectorAll("[data-kas-type]").forEach((btn) => {
    btn.onclick = () => {
      itemType = btn.dataset.kasType;
      updateTypeUi();
      renderMatches();
    };
  });

  const renderMatches = () => {
    if (!matchesEl || !isShop || itemType === "Other") {
      matchesEl?.classList.add("hidden");
      return;
    }
    const q = (nameEl?.value || "").toLowerCase().trim();
    const foodItems = inventory.filter((i) => i.type !== "Other");
    const candidates = q
      ? foodItems.filter((i) => String(i.name || "").toLowerCase().includes(q)).slice(0, 6)
      : foodItems.filter((i) => i.stockStatus !== "In Stock" && i.shopStatus !== "List" && i.shopStatus !== "Cart").slice(0, 5);

    if (!candidates.length) {
      matchesEl.classList.add("hidden");
      return;
    }
    matchesEl.innerHTML = candidates
      .map(
        (item) => `
        <button type="button" data-kas-pick="${escapeHtml(item.id)}" class="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left active:bg-stone-50">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-stone-800 truncate">${escapeHtml(item.name)}</div>
            <div class="text-[10px] text-stone-400 uppercase tracking-wider">${escapeHtml(item.store || "General")}</div>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${item.stockStatus === "In Stock" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}">
            ${item.stockStatus === "In Stock" ? "In Stock" : "Out"}
          </span>
        </button>
      `
      )
      .join("");
    matchesEl.classList.remove("hidden");

    matchesEl.querySelectorAll("[data-kas-pick]").forEach((btn) => {
      btn.onclick = () => {
        const picked = foodItems.find((i) => i.id === btn.dataset.kasPick);
        if (!picked) return;
        nameEl.value = picked.name;
        if (picked.store && stores.includes(picked.store)) storeEl.value = picked.store;
        if (picked.notes && !notesEl.value) notesEl.value = picked.notes;
        matchesEl.classList.add("hidden");
      };
    });
  };

  if (isShop) {
    nameEl?.addEventListener("input", renderMatches);
    renderMatches();
  }

  const submit = async () => {
    const name = nameEl?.value.trim() || "";
    if (!name) return showToast("Item name required");
    // Read ALL values BEFORE closing modal!
    const store = storeEl?.value || "General";
    const notes = notesEl?.value.trim() || "";
    const chosenType = isShop ? itemType : "Staple";
    close();
    if (isShop) {
      await addGroceryItem(name, store, notes, chosenType);
      showToast(chosenType === "Other" ? `Added ${name} (Other) to Shop` : `Added ${name} to Shop`);
    } else {
      await addPantryItem(name, store, notes);
      showToast(`Added ${name} to Pantry`);
    }
    if (onSaved) await onSaved();
  };

  document.getElementById("kas-save").onclick = submit;
  nameEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  });
}
