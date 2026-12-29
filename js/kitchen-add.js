// Clean unified "+" add sheet for Kitchen Shop & Pantry (matches Edit Item controls: Food/Other + In/Out Stock + Camera Scan!)
import { addGroceryItem, addPantryItem } from "./db.js";
import { escapeHtml, showToast } from "./ui.js";

export function openAddInventorySheet({ mode = "shop", stores = [], inventory = [], onSaved, onScan = null }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const isShop = mode === "shop";
  let itemType = "Staple"; // "Staple" (Food / Pantry) | "Other" (Shop-only, auto-clears on Complete Trip)
  let stockStatus = isShop ? "Out of Stock" : "In Stock";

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
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Item name or search pantry</label>
          <input id="kas-name" placeholder="e.g. Bananas, Paper towels…" autocomplete="off" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-xl">
          <div id="kas-matches" class="hidden mt-1.5 bg-white border border-stone-200 rounded-xl divide-y divide-stone-100 max-h-40 overflow-y-auto"></div>
        </div>

        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1.5">Type</label>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-kas-type="Staple" class="py-2 rounded-xl text-xs font-bold border bg-stone-800 text-white border-stone-800">Food</button>
            <button type="button" data-kas-type="Other" class="py-2 rounded-xl text-xs font-bold border bg-stone-100 text-stone-600 border-stone-200">Other</button>
          </div>
          <p id="kas-type-hint" class="text-[10px] text-stone-400 mt-1.5"></p>
        </div>

        <div id="kas-stock-wrap" class="space-y-2">
          <label class="block text-[9px] font-bold uppercase text-stone-400">Pantry Stock</label>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-kas-stock="In Stock" class="py-2 rounded-xl text-xs font-bold border">In Stock</button>
            <button type="button" data-kas-stock="Out of Stock" class="py-2 rounded-xl text-xs font-bold border">Out of Stock</button>
          </div>
          ${
            !isShop
              ? `
              <label id="kas-add-shop-wrap" class="hidden flex items-center gap-2 text-xs text-stone-600 pt-0.5 cursor-pointer">
                <input id="kas-add-shop" type="checkbox" checked class="w-4 h-4 accent-stone-800">
                <span>Also add to Shop</span>
              </label>
              `
              : ""
          }
        </div>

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
  const stockWrap = document.getElementById("kas-stock-wrap");
  const addShopWrap = document.getElementById("kas-add-shop-wrap");
  const saveBtn = document.getElementById("kas-save");

  const syncUi = () => {
    root.querySelectorAll("[data-kas-type]").forEach((btn) => {
      const active = btn.dataset.kasType === itemType;
      btn.classList.toggle("bg-stone-800", active);
      btn.classList.toggle("text-white", active);
      btn.classList.toggle("border-stone-800", active);
      btn.classList.toggle("bg-stone-100", !active);
      btn.classList.toggle("text-stone-600", !active);
      btn.classList.toggle("border-stone-200", !active);
    });

    stockWrap?.classList.toggle("hidden", itemType === "Other");
    root.querySelectorAll("[data-kas-stock]").forEach((b) => {
      const active = b.dataset.kasStock === stockStatus;
      const isOut = b.dataset.kasStock === "Out of Stock";
      b.className = `py-2 rounded-xl text-xs font-bold border ${
        active
          ? isOut
            ? "bg-amber-500 text-white border-amber-500"
            : "bg-stone-800 text-white border-stone-800"
          : "bg-stone-100 text-stone-600 border-stone-200"
      }`;
    });

    if (addShopWrap) {
      addShopWrap.classList.toggle("hidden", itemType === "Other" || stockStatus !== "Out of Stock");
    }

    if (hintEl) {
      hintEl.textContent =
        itemType === "Other"
          ? "Shop-only (toiletries, errands, etc.) — goes to Shop and clears when bought."
          : isShop
          ? "Tracks in Pantry and flips to In Stock when you complete your trip."
          : "Tracks in your Pantry food list.";
    }

    if (saveBtn) {
      saveBtn.textContent = itemType === "Other" ? "Add to Shop (Other)" : isShop ? "Add to Shop" : "Add to Pantry";
    }
  };

  root.querySelectorAll("[data-kas-type]").forEach((btn) => {
    btn.onclick = () => {
      itemType = btn.dataset.kasType;
      syncUi();
      renderMatches();
    };
  });

  root.querySelectorAll("[data-kas-stock]").forEach((btn) => {
    btn.onclick = () => {
      stockStatus = btn.dataset.kasStock;
      syncUi();
    };
  });

  const renderMatches = () => {
    if (!matchesEl || itemType === "Other") {
      matchesEl?.classList.add("hidden");
      return;
    }
    const q = (nameEl?.value || "").toLowerCase().trim();
    const foodItems = inventory.filter((i) => i.type !== "Other");
    const candidates = q
      ? foodItems.filter((i) => String(i.name || "").toLowerCase().includes(q)).slice(0, 6)
      : isShop
      ? foodItems.filter((i) => i.stockStatus !== "In Stock" && i.shopStatus !== "List" && i.shopStatus !== "Cart").slice(0, 5)
      : [];

    if (!candidates.length) {
      matchesEl.classList.add("hidden");
      return;
    }
    matchesEl.innerHTML = candidates
      .map(
        (item) => `
        <button type="button" data-kas-pick="${escapeHtml(item.id)}" class="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left active:bg-stone-50">
          <div class="min-w-0">
            <div class="text-xs font-semibold ${item.stockStatus === "In Stock" ? "text-stone-800" : "text-amber-600"} truncate">${escapeHtml(item.name)}</div>
            <div class="text-[10px] text-stone-400 uppercase tracking-wider">${escapeHtml(item.store || "General")}</div>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${item.stockStatus === "In Stock" ? "bg-stone-100 text-stone-600" : "bg-amber-50 text-amber-700"}">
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
        stockStatus = picked.stockStatus === "In Stock" ? "In Stock" : "Out of Stock";
        syncUi();
        matchesEl.classList.add("hidden");
      };
    });
  };

  syncUi();
  nameEl?.addEventListener("input", renderMatches);
  renderMatches();

  const submit = async () => {
    const name = nameEl?.value.trim() || "";
    if (!name) return showToast("Item name required");
    // Read ALL values BEFORE closing modal!
    const store = storeEl?.value || "General";
    const notes = notesEl?.value.trim() || "";
    const chosenType = itemType;
    const chosenStock = stockStatus;
    const wantAlsoShop = !isShop && chosenType === "Staple" && chosenStock === "Out of Stock" && !!document.getElementById("kas-add-shop")?.checked;
    close();
    if (chosenType === "Other") {
      await addGroceryItem(name, store, notes, "Other");
      showToast(`Added ${name} (Other) to Shop`);
    } else if (isShop) {
      await addGroceryItem(name, store, notes, "Staple", chosenStock);
      showToast(`Added ${name} to Shop`);
    } else {
      await addPantryItem(name, store, notes, chosenStock, wantAlsoShop ? "List" : null);
      showToast(wantAlsoShop ? `Added ${name} (Out) → Shop` : `Added ${name} to Pantry`);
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
