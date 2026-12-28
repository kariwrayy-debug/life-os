// Clean Firestore data layer for Life OS.
import {
  collection,
  doc,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { toLocalDateKey, parseIngredientName } from "./schedule.js";

const COLS = {
  adhoc: "adhocTasks",
  clean: "cleanTasks",
  life: "lifeTasks",
  recipes: "recipes",
  inventory: "inventory",
  mealPlan: "mealPlan",
  nutrition: "nutritionLogs",
  settings: "settings"
};

function mapSnap(snap) {
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function normalizeKey(name) {
  return String(name || "").toLowerCase().trim();
}

// --- QUICK CAPTURE (AD-HOC) ---
export async function getAdHocTasks() {
  const snap = await getDocs(query(collection(db, COLS.adhoc), orderBy("createdAt", "desc")));
  return mapSnap(snap).filter((t) => t.status !== "Completed");
}

export async function addAdHocTask(name) {
  const clean = String(name || "").trim();
  if (!clean) return;
  await addDoc(collection(db, COLS.adhoc), {
    name: clean,
    status: "Pending",
    createdAt: new Date().toISOString()
  });
}

export async function completeAdHocTask(id) {
  await updateDoc(doc(db, COLS.adhoc, id), {
    status: "Completed",
    completedAt: new Date().toISOString()
  });
}

export async function deleteAdHocTask(id) {
  await deleteDoc(doc(db, COLS.adhoc, id));
}

// --- CLEANING TASKS ---
export async function getCleanTasks() {
  const snap = await getDocs(collection(db, COLS.clean));
  return mapSnap(snap).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export async function saveCleanTask(id, payload) {
  const data = {
    name: String(payload.name || "").trim(),
    zone: String(payload.zone || "").trim(),
    level: String(payload.level || "").trim(),
    frequency: String(payload.frequency || ""),
    assignedTo: String(payload.assignedTo || "").trim(),
    updatedAt: new Date().toISOString()
  };
  if (id) {
    await setDoc(doc(db, COLS.clean, id), data, { merge: true });
  } else {
    data.lastCompleted = "";
    data.createdAt = new Date().toISOString();
    await addDoc(collection(db, COLS.clean), data);
  }
}

export async function markCleanTaskComplete(id) {
  await updateDoc(doc(db, COLS.clean, id), {
    lastCompleted: new Date().toISOString()
  });
}

export async function deleteCleanTask(id) {
  await deleteDoc(doc(db, COLS.clean, id));
}

// --- LIFE ROUTINES ---
export async function getLifeTasks() {
  const snap = await getDocs(collection(db, COLS.life));
  return mapSnap(snap).sort((a, b) => {
    const tA = String(a.time || "");
    const tB = String(b.time || "");
    if (tA && tB) return tA.localeCompare(tB);
    if (tA) return -1;
    if (tB) return 1;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

export async function saveLifeTask(id, payload) {
  const data = {
    name: String(payload.name || "").trim(),
    category: String(payload.category || "").trim(),
    frequency: String(payload.frequency || ""),
    assignedTo: String(payload.assignedTo || "").trim(),
    time: String(payload.time || ""),
    updatedAt: new Date().toISOString()
  };
  if (id) {
    await setDoc(doc(db, COLS.life, id), data, { merge: true });
  } else {
    data.lastCompleted = "";
    data.createdAt = new Date().toISOString();
    await addDoc(collection(db, COLS.life), data);
  }
}

export async function markLifeTaskComplete(id) {
  await updateDoc(doc(db, COLS.life, id), {
    lastCompleted: new Date().toISOString()
  });
}

export async function deleteLifeTask(id) {
  await deleteDoc(doc(db, COLS.life, id));
}

// --- INVENTORY (PANTRY + GROCERY LIST) ---
export async function getInventory() {
  const snap = await getDocs(collection(db, COLS.inventory));
  return mapSnap(snap).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export async function addGroceryItem(name, store = "General", notes = "") {
  const clean = String(name || "").trim();
  if (!clean) return;
  const items = await getInventory();
  const existing = items.find((i) => normalizeKey(i.name) === normalizeKey(clean));
  if (existing) {
    await updateDoc(doc(db, COLS.inventory, existing.id), {
      store: store || existing.store || "General",
      shopStatus: "List",
      notes: notes || existing.notes || ""
    });
  } else {
    await addDoc(collection(db, COLS.inventory), {
      name: clean,
      category: "Manual",
      store: store || "General",
      stockStatus: "Out of Stock",
      shopStatus: "List",
      type: "Staple",
      notes: String(notes || "").trim()
    });
  }
}

export async function addPantryItem(name, store = "General", notes = "") {
  const clean = String(name || "").trim();
  if (!clean) return;
  const items = await getInventory();
  const existing = items.find((i) => normalizeKey(i.name) === normalizeKey(clean));
  if (existing) {
    await updateDoc(doc(db, COLS.inventory, existing.id), {
      stockStatus: "In Stock",
      store: store || existing.store || "General",
      type: "Staple",
      notes: notes || existing.notes || ""
    });
  } else {
    await addDoc(collection(db, COLS.inventory), {
      name: clean,
      category: "Manual",
      store: store || "General",
      stockStatus: "In Stock",
      shopStatus: "None",
      type: "Staple",
      notes: String(notes || "").trim()
    });
  }
}

export async function updateInventoryItem(id, payload) {
  await updateDoc(doc(db, COLS.inventory, id), {
    name: String(payload.name || "").trim(),
    store: String(payload.store || "General"),
    notes: String(payload.notes || "").trim()
  });
}

export async function toggleGroceryItem(id, currentShopStatus) {
  const next = currentShopStatus === "Cart" ? "List" : "Cart";
  await updateDoc(doc(db, COLS.inventory, id), { shopStatus: next });
}

export async function removeFromGrocery(id) {
  await updateDoc(doc(db, COLS.inventory, id), { shopStatus: "None" });
}

export async function movePantryToGrocery(id) {
  await updateDoc(doc(db, COLS.inventory, id), {
    stockStatus: "Out of Stock",
    shopStatus: "List"
  });
}

export async function deleteInventoryItem(id) {
  await deleteDoc(doc(db, COLS.inventory, id));
}

export async function completeShoppingTrip() {
  const items = await getInventory();
  const inCart = items.filter((i) => i.shopStatus === "Cart");
  const batch = writeBatch(db);
  inCart.forEach((item) => {
    batch.update(doc(db, COLS.inventory, item.id), {
      stockStatus: "In Stock",
      shopStatus: "None"
    });
  });
  const todayLabel = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  batch.set(doc(db, COLS.settings, "lastShoppingTrip"), { value: todayLabel }, { merge: true });
  await batch.commit();
  return todayLabel;
}

export async function getLastShoppingTrip() {
  const snap = await getDoc(doc(db, COLS.settings, "lastShoppingTrip"));
  return snap.exists() ? snap.data().value || "Never" : "Never";
}

// --- RECIPES ---
export async function getRecipes() {
  const snap = await getDocs(collection(db, COLS.recipes));
  return mapSnap(snap).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function saveRecipe(id, payload) {
  const ingredients = Array.isArray(payload.ingredients)
    ? payload.ingredients
    : String(payload.ingredientsText || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const instructions = Array.isArray(payload.instructions)
    ? payload.instructions
    : String(payload.instructionsText || "").split("\n").map((s) => s.trim()).filter(Boolean);

  const data = {
    name: String(payload.name || "").trim(),
    servings: String(payload.servings || "").trim(),
    calories: String(payload.calories || "").trim(),
    protein: String(payload.protein || "").trim(),
    url: String(payload.url || "").trim(),
    ingredients,
    instructions,
    updatedAt: new Date().toISOString()
  };

  if (id) {
    await setDoc(doc(db, COLS.recipes, id), data, { merge: true });
  } else {
    data.createdAt = new Date().toISOString();
    await addDoc(collection(db, COLS.recipes), data);
  }
}

export async function deleteRecipe(id) {
  await deleteDoc(doc(db, COLS.recipes, id));
}

// --- MEAL PLAN ---
export async function getMealPlan() {
  const snap = await getDocs(collection(db, COLS.mealPlan));
  return mapSnap(snap);
}

export async function setMealPlanSlot(dateKey, mealType, recipeName, recipeId = "") {
  const docId = `${dateKey}_${mealType}`;
  if (!recipeName) {
    await deleteDoc(doc(db, COLS.mealPlan, docId));
  } else {
    await setDoc(doc(db, COLS.mealPlan, docId), {
      date: dateKey,
      type: mealType,
      recipe: recipeName,
      recipeId: recipeId || ""
    });
  }
}

export async function addPlanIngredientsToGrocery() {
  const [plan, recipes, inventory] = await Promise.all([
    getMealPlan(),
    getRecipes(),
    getInventory()
  ]);

  const invMap = new Map();
  inventory.forEach((item) => invMap.set(normalizeKey(item.name), item));

  const todayKey = toLocalDateKey();
  const upcoming = plan.filter((p) => p.date >= todayKey);
  const toAdd = new Set();

  upcoming.forEach((p) => {
    const recipe = recipes.find((r) => r.name === p.recipe || r.id === p.recipeId);
    if (!recipe || !Array.isArray(recipe.ingredients)) return;
    recipe.ingredients.forEach((raw) => {
      const clean = parseIngredientName(raw);
      if (!clean) return;
      const existing = invMap.get(normalizeKey(clean));
      if (existing && existing.stockStatus === "In Stock") return;
      toAdd.add(clean);
    });
  });

  let addedCount = 0;
  for (const name of toAdd) {
    await addGroceryItem(name, "General");
    addedCount += 1;
  }
  return addedCount;
}

// --- NUTRITION LOGS ---
export async function getDailyNutrition(dateKey = toLocalDateKey()) {
  const snap = await getDocs(query(collection(db, COLS.nutrition), where("date", "==", dateKey)));
  const logs = mapSnap(snap);
  let totalCal = 0;
  let totalProt = 0;
  logs.forEach((l) => {
    totalCal += parseInt(l.calories, 10) || 0;
    totalProt += parseInt(l.protein, 10) || 0;
  });
  return { logs, totalCal, totalProt };
}

export async function logNutritionEntry({ date, mealType, foodItem, calories = 0, protein = 0 }) {
  const calNum = parseInt(String(calories || "").replace(/\D/g, ""), 10) || 0;
  const protNum = parseInt(String(protein || "").replace(/\D/g, ""), 10) || 0;
  await addDoc(collection(db, COLS.nutrition), {
    date: date || toLocalDateKey(),
    mealType: mealType || "Meal",
    foodItem: String(foodItem || "").trim(),
    calories: calNum,
    protein: protNum,
    createdAt: new Date().toISOString()
  });
}

export async function deleteNutritionEntry(id) {
  await deleteDoc(doc(db, COLS.nutrition, id));
}
