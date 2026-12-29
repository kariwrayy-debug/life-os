// Journal-first Firestore data layer for Life OS v2.
// Immutable history collections (`completions`, `nutritionLogs`, `workoutLogs`, `dailyNotes`)
// let you zoom back to any date (e.g. Dec 15) and see everything you did, ate, lifted, and wrote.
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
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { db, auth } from "./firebase.js";
import { toLocalDateKey, analyzeRecipeStock } from "./schedule.js";

const COLS = {
  adhoc: "adhocTasks",
  clean: "cleanTasks",
  life: "lifeTasks",
  completions: "completions",
  dailyNotes: "dailyNotes",
  workouts: "workoutTemplates",
  workoutPrograms: "workoutPrograms",
  workoutLogs: "workoutLogs",
  recipes: "recipes",
  recipePhotos: "recipePhotos",
  inventory: "inventory",
  mealPlan: "mealPlan",
  quickFoods: "quickFoods",
  nutrition: "nutritionLogs",
  settings: "settings"
};

function mapSnap(snap) {
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function normalizeKey(name) {
  return String(name || "").toLowerCase().trim();
}

function currentUserEmail() {
  return auth.currentUser?.email || "";
}

// --- JOURNAL: IMMUTABLE COMPLETIONS ---
export async function logCompletion({ date, taskId, title, area, meta = "" }) {
  await addDoc(collection(db, COLS.completions), {
    date: date || toLocalDateKey(),
    completedAt: new Date().toISOString(),
    completedBy: currentUserEmail(),
    taskId: taskId || "",
    title: String(title || "").trim(),
    area: area || "life", // "clean" | "maint" | "life" | "quick"
    meta: String(meta || "")
  });
}

export async function getCompletionsForDate(dateKey) {
  const snap = await getDocs(query(collection(db, COLS.completions), where("date", "==", dateKey)));
  return mapSnap(snap).sort((a, b) => String(a.completedAt || "").localeCompare(String(b.completedAt || "")));
}

export async function getMonthActivity(year, monthIndex) {
  const start = `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const end = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const [compSnap, nutSnap, workSnap, noteSnap, planSnap] = await Promise.all([
    getDocs(query(collection(db, COLS.completions), where("date", ">=", start), where("date", "<=", end))),
    getDocs(query(collection(db, COLS.nutrition), where("date", ">=", start), where("date", "<=", end))),
    getDocs(query(collection(db, COLS.workoutLogs), where("date", ">=", start), where("date", "<=", end))),
    getDocs(query(collection(db, COLS.dailyNotes), where("date", ">=", start), where("date", "<=", end))),
    getDocs(query(collection(db, COLS.mealPlan), where("date", ">=", start), where("date", "<=", end)))
  ]);

  // Map: dateKey -> { task, meal, move, note, plan }
  const map = {};
  const mark = (date, flag) => {
    if (!date) return;
    if (!map[date]) map[date] = {};
    map[date][flag] = true;
  };

  compSnap.forEach((d) => mark(d.data().date, "task"));
  nutSnap.forEach((d) => mark(d.data().date, "meal"));
  workSnap.forEach((d) => mark(d.data().date, "move"));
  noteSnap.forEach((d) => {
    if (String(d.data().note || "").trim()) mark(d.data().date, "note");
  });
  planSnap.forEach((d) => mark(d.data().date, "meal"));

  return map;
}

// --- JOURNAL: DAILY NOTES ---
export async function getDailyNote(dateKey) {
  const snap = await getDoc(doc(db, COLS.dailyNotes, dateKey));
  return snap.exists() ? snap.data().note || "" : "";
}

export async function saveDailyNote(dateKey, note) {
  await setDoc(
    doc(db, COLS.dailyNotes, dateKey),
    {
      date: dateKey,
      note: String(note || ""),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserEmail()
    },
    { merge: true }
  );
}

// --- QUICK CAPTURE (AD-HOC) ---
export async function getAdHocTasks() {
  const snap = await getDocs(collection(db, COLS.adhoc));
  return mapSnap(snap)
    .filter((t) => t.status !== "Completed")
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function addAdHocTask(name) {
  const clean = String(name || "").trim();
  if (!clean) return;
  await addDoc(collection(db, COLS.adhoc), {
    name: clean,
    status: "Pending",
    createdAt: new Date().toISOString(),
    createdDate: toLocalDateKey()
  });
}

export async function completeAdHocTask(id, name = "") {
  const dateKey = toLocalDateKey();
  await updateDoc(doc(db, COLS.adhoc, id), {
    status: "Completed",
    completedDate: dateKey,
    completedAt: new Date().toISOString()
  });
  if (name) {
    await logCompletion({ date: dateKey, taskId: id, title: name, area: "quick" });
  }
}

export async function deleteAdHocTask(id) {
  await deleteDoc(doc(db, COLS.adhoc, id));
}

// --- CLEANING & MAINTENANCE TASKS ---
export async function getCleanTasks() {
  const snap = await getDocs(collection(db, COLS.clean));
  return mapSnap(snap).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export async function saveCleanTask(id, payload) {
  const data = {
    name: String(payload.name || "").trim(),
    zone: String(payload.zone || "").trim(),
    level: String(payload.level || "").trim(),
    kind: payload.kind === "maint" ? "maint" : "clean",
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

export async function markCleanTaskComplete(taskOrId) {
  const task = typeof taskOrId === "object" ? taskOrId : { id: taskOrId };
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, COLS.clean, task.id), { lastCompleted: nowIso });
  await logCompletion({
    date: toLocalDateKey(),
    taskId: task.id,
    title: task.name || "Household Task",
    area: task.kind === "maint" ? "maint" : "clean",
    meta: task.zone || ""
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

export async function markLifeTaskComplete(taskOrId) {
  const task = typeof taskOrId === "object" ? taskOrId : { id: taskOrId };
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, COLS.life, task.id), { lastCompleted: nowIso });
  await logCompletion({
    date: toLocalDateKey(),
    taskId: task.id,
    title: task.name || "Routine",
    area: "life",
    meta: task.category || ""
  });
}

export async function deleteLifeTask(id) {
  await deleteDoc(doc(db, COLS.life, id));
}

// --- MOVE: WORKOUT PROGRAM & LOGS ---
export async function getWorkoutTemplates() {
  const snap = await getDocs(collection(db, COLS.workouts));
  return mapSnap(snap).sort((a, b) => {
    const wDiff = (Number(a.week) || 1) - (Number(b.week) || 1);
    if (wDiff !== 0) return wDiff;
    return (Number(a.order) || 0) - (Number(b.order) || 0);
  });
}

export async function saveWorkoutTemplate(id, payload) {
  const data = {
    week: Number(payload.week) || 1,
    order: Number(payload.order) || 0,
    name: String(payload.name || "").trim(),
    focus: String(payload.focus || "").trim(),
    exercises: Array.isArray(payload.exercises) ? payload.exercises : [],
    updatedAt: new Date().toISOString()
  };
  if (id) {
    await setDoc(doc(db, COLS.workouts, id), data, { merge: true });
    return id;
  }
  data.createdAt = new Date().toISOString();
  const ref = await addDoc(collection(db, COLS.workouts), data);
  return ref.id;
}

export async function deleteWorkoutTemplate(id) {
  await deleteDoc(doc(db, COLS.workouts, id));
}

export async function getWorkoutLogs() {
  const snap = await getDocs(collection(db, COLS.workoutLogs));
  return mapSnap(snap).sort((a, b) => String(b.completedAt || "").localeCompare(String(a.completedAt || "")));
}

export async function getWorkoutLogsForDate(dateKey) {
  const snap = await getDocs(query(collection(db, COLS.workoutLogs), where("date", "==", dateKey)));
  return mapSnap(snap).sort((a, b) => String(a.completedAt || "").localeCompare(String(b.completedAt || "")));
}

export async function saveWorkoutLog(payload) {
  const dateKey = payload.date || toLocalDateKey();
  const data = {
    date: dateKey,
    completedAt: new Date().toISOString(),
    completedBy: currentUserEmail(),
    templateId: payload.templateId || "",
    programWeek: Number(payload.programWeek) || 1,
    name: String(payload.name || "Workout").trim(),
    focus: String(payload.focus || "").trim(),
    durationMin: parseInt(payload.durationMin, 10) || 0,
    calories: parseInt(payload.calories, 10) || 0,
    notes: String(payload.notes || "").trim(),
    exercises: Array.isArray(payload.exercises) ? payload.exercises : []
  };
  const ref = await addDoc(collection(db, COLS.workoutLogs), data);
  return ref.id;
}

export async function deleteWorkoutLog(id) {
  await deleteDoc(doc(db, COLS.workoutLogs, id));
}

export async function getActiveProgramWeek() {
  const snap = await getDoc(doc(db, COLS.settings, "moveActiveWeek"));
  return snap.exists() ? Number(snap.data().value) || 1 : 1;
}

export async function setActiveProgramWeek(week) {
  await setDoc(doc(db, COLS.settings, "moveActiveWeek"), { value: Number(week) || 1 }, { merge: true });
}

// --- MOVE: SAVED PROGRAMS LIBRARY ---
export async function getWorkoutPrograms() {
  const snap = await getDocs(collection(db, COLS.workoutPrograms));
  return mapSnap(snap).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function saveWorkoutProgram(id, payload) {
  const data = {
    name: String(payload.name || "Untitled Program").trim(),
    subtitle: String(payload.subtitle || "").trim(),
    weeks: Number(payload.weeks) || 4,
    workouts: Array.isArray(payload.workouts) ? payload.workouts : [],
    updatedAt: new Date().toISOString()
  };
  if (id) {
    await setDoc(doc(db, COLS.workoutPrograms, id), data, { merge: true });
    return id;
  }
  data.createdAt = new Date().toISOString();
  const ref = await addDoc(collection(db, COLS.workoutPrograms), data);
  return ref.id;
}

export async function deleteWorkoutProgram(id) {
  await deleteDoc(doc(db, COLS.workoutPrograms, id));
}

export async function getActiveProgramMeta() {
  const snap = await getDoc(doc(db, COLS.settings, "moveActiveProgram"));
  return snap.exists() ? snap.data() || null : null;
}

export async function setActiveProgramMeta(meta) {
  await setDoc(doc(db, COLS.settings, "moveActiveProgram"), meta || { id: "", name: "" });
}

// --- INVENTORY (PANTRY + GROCERY LIST) ---
export async function getInventory() {
  const snap = await getDocs(collection(db, COLS.inventory));
  return mapSnap(snap).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export async function addGroceryItem(name, store = "General", notes = "", itemType = "Staple", stockStatus = null) {
  const clean = String(name || "").trim();
  if (!clean) return;
  const isOther = itemType === "Other";
  const items = await getInventory();
  const existing = items.find(
    (i) => normalizeKey(i.name) === normalizeKey(clean) && (i.type === "Other") === isOther
  );
  if (existing) {
    const update = {
      store: store || existing.store || "General",
      shopStatus: "List",
      notes: notes || existing.notes || ""
    };
    if (!isOther && stockStatus) update.stockStatus = stockStatus;
    await updateDoc(doc(db, COLS.inventory, existing.id), update);
  } else {
    await addDoc(collection(db, COLS.inventory), {
      name: clean,
      category: isOther ? "Household" : "Manual",
      store: store || "General",
      stockStatus: isOther ? "None" : stockStatus || "Out of Stock",
      shopStatus: "List",
      type: isOther ? "Other" : "Staple",
      notes: String(notes || "").trim()
    });
  }
}

export async function addPantryItem(name, store = "General", notes = "", stockStatus = "In Stock", shopStatus = null) {
  const clean = String(name || "").trim();
  if (!clean) return;
  const items = await getInventory();
  const existing = items.find((i) => normalizeKey(i.name) === normalizeKey(clean) && i.type !== "Other");
  if (existing) {
    const update = {
      stockStatus: stockStatus || "In Stock",
      store: store || existing.store || "General",
      type: "Staple",
      notes: notes || existing.notes || ""
    };
    if (shopStatus) update.shopStatus = shopStatus;
    await updateDoc(doc(db, COLS.inventory, existing.id), update);
  } else {
    await addDoc(collection(db, COLS.inventory), {
      name: clean,
      category: "Manual",
      store: store || "General",
      stockStatus: stockStatus || "In Stock",
      shopStatus: shopStatus || "None",
      type: "Staple",
      notes: String(notes || "").trim()
    });
  }
}

export async function updateInventoryItem(id, payload) {
  const update = {
    name: String(payload.name || "").trim(),
    store: String(payload.store || "General"),
    notes: String(payload.notes || "").trim()
  };
  if (payload.type === "Other") {
    update.type = "Other";
    update.category = "Household";
    update.stockStatus = "None";
  } else if (payload.type === "Staple") {
    update.type = "Staple";
    update.category = payload.category || "Manual";
    if (payload.stockStatus) update.stockStatus = payload.stockStatus;
  }
  if (payload.shopStatus) {
    update.shopStatus = payload.shopStatus;
  }
  await updateDoc(doc(db, COLS.inventory, id), update);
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

// Decoupled cart toggle: add/remove Pantry item from Shop WITHOUT changing In Stock / Out of Stock!
export async function togglePantryShop(id, isOnShop) {
  await updateDoc(doc(db, COLS.inventory, id), {
    shopStatus: isOnShop ? "None" : "List"
  });
  return !isOnShop;
}

// 1-tap stock toggle: marking Out automatically adds to Shop list; marking In Stock clears List!
export async function togglePantryStock(id, currentStockStatus) {
  if (currentStockStatus === "In Stock") {
    await updateDoc(doc(db, COLS.inventory, id), {
      stockStatus: "Out of Stock",
      shopStatus: "List"
    });
    return "out";
  }
  await updateDoc(doc(db, COLS.inventory, id), {
    stockStatus: "In Stock",
    shopStatus: "None"
  });
  return "in";
}

export async function addRawInventoryRecord(payload) {
  await addDoc(collection(db, COLS.inventory), {
    name: String(payload.name || "").trim(),
    category: payload.category || "Manual",
    store: payload.store || "General",
    stockStatus: payload.stockStatus || "In Stock",
    shopStatus: payload.shopStatus || "None",
    type: payload.type || "Staple",
    notes: String(payload.notes || "").trim()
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
    if (item.type === "Other") {
      // Non-food / one-off errand items clear automatically after purchase
      batch.delete(doc(db, COLS.inventory, item.id));
    } else {
      batch.update(doc(db, COLS.inventory, item.id), {
        stockStatus: "In Stock",
        shopStatus: "None"
      });
    }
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
    tags: Array.isArray(payload.tags) ? payload.tags : [],
    ingredients,
    instructions,
    updatedAt: new Date().toISOString()
  };

  if (id) {
    await setDoc(doc(db, COLS.recipes, id), data, { merge: true });
    return id;
  } else {
    data.createdAt = new Date().toISOString();
    const ref = await addDoc(collection(db, COLS.recipes), data);
    return ref.id;
  }
}

export async function getAllRecipePhotos() {
  const snap = await getDocs(collection(db, COLS.recipePhotos));
  const map = {};
  snap.forEach((d) => {
    const val = d.data()?.dataUrl;
    if (val) map[d.id] = val;
  });
  return map;
}

export async function saveRecipePhoto(recipeId, dataUrl) {
  await setDoc(doc(db, COLS.recipePhotos, recipeId), {
    dataUrl,
    updatedAt: new Date().toISOString()
  });
}

export async function deleteRecipePhoto(recipeId) {
  await deleteDoc(doc(db, COLS.recipePhotos, recipeId));
}

export async function toggleRecipeFavorite(id, currentTags = []) {
  const set = new Set(Array.isArray(currentTags) ? currentTags : []);
  if (set.has("Favorite")) set.delete("Favorite");
  else set.add("Favorite");
  await updateDoc(doc(db, COLS.recipes, id), { tags: Array.from(set) });
}

export async function deleteRecipe(id) {
  await deleteDoc(doc(db, COLS.recipes, id));
  await deleteDoc(doc(db, COLS.recipePhotos, id)).catch(() => {});
}

// --- MEAL PLAN (Multiple items per meal! Single source of truth for Plan + Home + Calories!) ---
export async function getMealPlan() {
  const snap = await getDocs(collection(db, COLS.mealPlan));
  return mapSnap(snap).sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
}

export async function addMealPlanItem({ date, type, recipe, recipeId = "", calories = 0, protein = 0, servings = 1, baseCalories = null, baseProtein = null }) {
  const calNum = parseInt(String(calories || "").replace(/\D/g, ""), 10) || 0;
  const protNum = parseInt(String(protein || "").replace(/\D/g, ""), 10) || 0;
  const servNum = Number(servings) > 0 ? Number(servings) : 1;
  const ref = await addDoc(collection(db, COLS.mealPlan), {
    date,
    type,
    recipe: String(recipe || "").trim(),
    recipeId: recipeId || "",
    calories: calNum,
    protein: protNum,
    servings: servNum,
    baseCalories: baseCalories != null ? Number(baseCalories) || 0 : Math.round(calNum / servNum),
    baseProtein: baseProtein != null ? Number(baseProtein) || 0 : Math.round(protNum / servNum),
    createdAt: new Date().toISOString()
  });
  return ref.id;
}

export async function updateMealPlanItem(id, payload) {
  const servNum = Number(payload.servings) > 0 ? Number(payload.servings) : 1;
  const baseCal = Math.max(0, parseInt(String(payload.baseCalories ?? 0).replace(/\D/g, ""), 10) || 0);
  const baseProt = Math.max(0, parseInt(String(payload.baseProtein ?? 0).replace(/\D/g, ""), 10) || 0);
  await updateDoc(doc(db, COLS.mealPlan, id), {
    recipe: String(payload.recipe || "").trim(),
    type: payload.type || "Snacks",
    servings: servNum,
    baseCalories: baseCal,
    baseProtein: baseProt,
    calories: Math.round(baseCal * servNum),
    protein: Math.round(baseProt * servNum),
    updatedAt: new Date().toISOString()
  });
}

export async function removeMealPlanItem(id) {
  await deleteDoc(doc(db, COLS.mealPlan, id));
}

// Keep backward-compatible helper name for any callers
export async function setMealPlanSlot(dateKey, mealType, recipeName, recipeId = "") {
  if (!recipeName) {
    const all = await getMealPlan();
    const matches = all.filter((m) => m.date === dateKey && m.type === mealType);
    for (const m of matches) await deleteDoc(doc(db, COLS.mealPlan, m.id));
    return;
  }
  await addMealPlanItem({ date: dateKey, type: mealType, recipe: recipeName, recipeId });
}

// --- QUICK FOODS MEMORY (remembers foods like "2 eggs" or "Nutri-Grain" forever!) ---
export async function getQuickFoods() {
  const snap = await getDocs(collection(db, COLS.quickFoods));
  return mapSnap(snap).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

export async function saveQuickFood({ name, calories = 0, protein = 0 }) {
  const clean = String(name || "").trim();
  if (!clean) return;
  const calNum = parseInt(String(calories || "").replace(/\D/g, ""), 10) || 0;
  const protNum = parseInt(String(protein || "").replace(/\D/g, ""), 10) || 0;
  const docId = clean.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 60) || "food";
  await setDoc(doc(db, COLS.quickFoods, docId), {
    name: clean,
    calories: calNum,
    protein: protNum,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

export async function addPlanIngredientsToGrocery() {
  const [plan, recipes, inventory] = await Promise.all([
    getMealPlan(),
    getRecipes(),
    getInventory()
  ]);

  const todayKey = toLocalDateKey();
  const upcoming = plan.filter((p) => p.date >= todayKey);
  const toAdd = new Map();

  upcoming.forEach((p) => {
    const recipe = recipes.find((r) => r.name === p.recipe || r.id === p.recipeId);
    if (!recipe) return;
    const analysis = analyzeRecipeStock(recipe, inventory);
    analysis.missing.forEach((m) => {
      const key = normalizeKey(m.cleanName);
      if (key && !m.onList) toAdd.set(key, m.cleanName);
    });
  });

  let addedCount = 0;
  for (const name of toAdd.values()) {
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
    loggedBy: currentUserEmail(),
    createdAt: new Date().toISOString()
  });
}

export async function deleteNutritionEntry(id) {
  await deleteDoc(doc(db, COLS.nutrition, id));
}
