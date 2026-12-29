// Life View: Timed daily/weekly/monthly routines with calm stone UI, Due | All pill toggle,
// compact 7-day strip with due dots, starter routines loader, and full-row tap-to-edit.
import { getLifeTasks, saveLifeTask, markLifeTaskComplete, deleteLifeTask } from "../db.js";
import {
  MONTH_NAMES,
  DAY_NAMES_SHORT,
  startOfLocalDay,
  addDays,
  isSameLocalDay,
  toLocalDateKey,
  parseLocalDateKey,
  isTaskDue,
  formatSchedule,
  formatTime12h
} from "../schedule.js";
import { STARTER_LIFE_ROUTINES } from "../routines-starter.js";
import { escapeHtml, confirmAction, showToast, preserveScroll, avatarColor, avatarInitial } from "../ui.js";

let lifeTasks = [];
let selectedDate = startOfLocalDay();
let showAll = false;

export async function loadLifeView() {
  const container = document.getElementById("view-life");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountLifeView(container);
    container.dataset.mounted = "1";
  }

  await refreshLife();
}

async function refreshLife() {
  try {
    lifeTasks = await getLifeTasks();
    preserveScroll(renderLifeBody);
  } catch (err) {
    console.error("Life load error:", err);
    showToast("Could not load routines");
  }
}

function mountLifeView(container) {
  container.innerHTML = `<div id="life-body" class="space-y-4"></div>`;
}

function formatLastDone(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `Last ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

function renderLifeBody() {
  const body = document.getElementById("life-body");
  if (!body) return;

  const headerHtml = `
    <div class="flex items-center justify-between pt-1 px-1">
      <div>
        <h1 class="text-3xl font-light text-stone-800 tracking-tight">Life</h1>
        <p class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mt-0.5">Routines &amp; Admin</p>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <div class="flex bg-stone-100 rounded-full p-0.5 border border-stone-200">
          <button id="life-tab-due" class="px-3 py-1 rounded-full text-[11px] font-bold ${!showAll ? "bg-white text-stone-800 shadow-sm" : "text-stone-400"}">Due</button>
          <button id="life-tab-all" class="px-3 py-1 rounded-full text-[11px] font-bold ${showAll ? "bg-white text-stone-800 shadow-sm" : "text-stone-400"}">All</button>
        </div>
        <button id="life-add-btn" class="w-8 h-8 rounded-full bg-stone-800 text-white font-bold text-lg leading-none flex items-center justify-center active:bg-stone-700" aria-label="Add routine">+</button>
      </div>
    </div>
  `;

  if (!lifeTasks.length) {
    body.innerHTML = `
      ${headerHtml}
      <div class="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3 shadow-sm">
        <h3 class="text-sm font-bold text-stone-800">No life routines yet</h3>
        <p class="text-xs text-stone-400">Load 9 simple daily, weekly &amp; monthly anchors (morning reset, meal planning, kid prep, bills) — customize or delete anything anytime!</p>
        <div class="flex flex-col gap-2 pt-1">
          <button id="life-seed-btn" class="w-full bg-purple-600 text-white py-3 rounded-xl text-xs font-bold shadow-sm active:bg-purple-700">Load Starter Routines</button>
          <button id="life-empty-add" class="w-full bg-stone-100 text-stone-700 py-3 rounded-xl text-xs font-bold">+ Add My Own Routine</button>
        </div>
      </div>
    `;
    wireCommonChrome(body);
    body.querySelector("#life-seed-btn").onclick = async (e) => {
      e.target.disabled = true;
      e.target.textContent = "Loading…";
      for (const r of STARTER_LIFE_ROUTINES) {
        await saveLifeTask(null, r);
      }
      await refreshLife();
      showToast("Starter routines loaded!");
    };
    body.querySelector("#life-empty-add").onclick = () => openLifeModal(null);
    return;
  }

  if (showAll) {
    body.innerHTML = headerHtml + renderAllListHtml();
    wireCommonChrome(body);
    wireRowEdit(body);
    return;
  }

  body.innerHTML = headerHtml + renderCalendarCardHtml() + renderDueListHtml();
  wireCommonChrome(body);
  wireCalendar(body);
  wireDueEvents(body);
}

function renderCalendarCardHtml() {
  const startOfWeek = addDays(selectedDate, -selectedDate.getDay());
  const today = startOfLocalDay();

  const daysHtml = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(startOfWeek, i);
    const key = toLocalDateKey(d);
    const isSelected = isSameLocalDay(d, selectedDate);
    const isToday = isSameLocalDay(d, today);
    const hasDue = lifeTasks.some((t) => isTaskDue(t.frequency, t.lastCompleted, d));

    const labelCls = isSelected
      ? "text-[9px] font-bold text-stone-800"
      : isToday
      ? "text-[9px] font-bold text-purple-600"
      : "text-[9px] font-bold text-stone-400";
    const numCls = isSelected
      ? "w-7 h-7 mx-auto flex items-center justify-center text-xs font-bold text-white bg-stone-800 rounded-full mt-0.5"
      : "w-7 h-7 mx-auto flex items-center justify-center text-xs font-bold text-stone-600 rounded-full mt-0.5";
    const dotCls = hasDue
      ? isSelected
        ? "bg-purple-500"
        : "bg-purple-400/70"
      : "bg-transparent";

    return `
      <button data-life-date="${key}" class="py-1 rounded-lg active:bg-stone-50">
        <span class="${labelCls}">${DAY_NAMES_SHORT[i]}</span>
        <div class="${numCls}">${d.getDate()}</div>
        <div class="w-1 h-1 mx-auto rounded-full mt-0.5 ${dotCls}"></div>
      </button>
    `;
  }).join("");

  const isTodaySelected = isSameLocalDay(selectedDate, today);

  return `
    <div class="bg-white rounded-2xl px-3 py-2.5 shadow-sm border border-stone-200 space-y-1.5">
      <div class="flex justify-between items-center px-1">
        <div class="flex items-center gap-1">
          <button id="life-prev-week" class="text-stone-400 px-2 py-0.5 text-base font-bold">‹</button>
          <span class="text-xs font-bold text-stone-700 uppercase tracking-widest">${MONTH_NAMES[selectedDate.getMonth()]}</span>
          <button id="life-next-week" class="text-stone-400 px-2 py-0.5 text-base font-bold">›</button>
        </div>
        ${!isTodaySelected ? `<button id="life-jump-today" class="text-[10px] font-bold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-100">Today</button>` : `<span class="text-[10px] text-stone-400 px-1">Today</span>`}
      </div>
      <div class="grid grid-cols-7 text-center gap-0.5">${daysHtml}</div>
    </div>
  `;
}

function renderDueListHtml() {
  const isToday = isSameLocalDay(selectedDate, new Date());
  const dueHeader = isToday
    ? "DUE TODAY"
    : `DUE ${selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase()}`;

  const due = lifeTasks.filter((t) => isTaskDue(t.frequency, t.lastCompleted, selectedDate));
  if (!due.length) {
    return `
      <div class="bg-white rounded-2xl p-6 text-center border border-stone-200 shadow-sm">
        <p class="text-sm font-semibold text-purple-600">${isToday ? "All routines complete for today!" : "Nothing scheduled for this day."}</p>
      </div>
    `;
  }

  return `
    <div class="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
        <span class="text-[10px] font-bold text-stone-400 uppercase tracking-widest">${escapeHtml(dueHeader)}</span>
        <span class="text-[10px] font-bold text-purple-600">${due.length}</span>
      </div>
      <div class="divide-y divide-stone-100">
        ${due
          .map((t) => {
            const timeBadge = t.time
              ? `<span class="font-bold text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded mr-1">${escapeHtml(formatTime12h(t.time))}</span>`
              : "";
            const meta = [t.category || "", formatSchedule(t.frequency)].filter(Boolean).join(" • ");
            const showAvatar = t.assignedTo && t.assignedTo.toLowerCase() !== "me";
            return `
              <div class="px-4 py-3 flex items-center justify-between gap-2">
                <div class="flex items-start gap-3 min-w-0 flex-grow">
                  <input
                    type="checkbox"
                    ${isToday ? "" : "disabled"}
                    data-life-done="${escapeHtml(t.id)}"
                    class="w-5 h-5 rounded border-stone-300 accent-purple-600 mt-0.5 shrink-0 ${isToday ? "cursor-pointer" : "opacity-30"}"
                  >
                  <button data-life-edit="${escapeHtml(t.id)}" class="text-left min-w-0 flex-grow active:opacity-60">
                    <p class="text-sm font-semibold text-stone-800 leading-snug">${escapeHtml(t.name)}</p>
                    ${timeBadge || meta ? `<p class="text-[10px] text-stone-400 truncate mt-0.5">${timeBadge}${escapeHtml(meta)}</p>` : ""}
                  </button>
                </div>
                ${
                  showAvatar
                    ? `<div class="w-7 h-7 rounded-full ${avatarColor(t.assignedTo, "purple")} flex items-center justify-center text-[10px] font-bold shrink-0">${escapeHtml(avatarInitial(t.assignedTo))}</div>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderAllListHtml() {
  const groups = {};
  lifeTasks.forEach((t) => {
    const cat = t.category || "General";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(t);
  });

  const sectionsHtml = Object.keys(groups)
    .sort()
    .map(
      (cat) => `
      <div>
        <div class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5 px-1">${escapeHtml(cat)}</div>
        <div class="bg-white border border-stone-200 rounded-xl shadow-sm divide-y divide-stone-100">
          ${groups[cat]
            .map((t) => {
              const sched = formatSchedule(t.frequency) || "As needed";
              const sub = [t.time ? formatTime12h(t.time) : "", formatLastDone(t.lastCompleted)].filter(Boolean).join(" • ");
              return `
                <button data-life-edit="${escapeHtml(t.id)}" class="w-full px-4 py-3 text-left flex items-center justify-between gap-2 active:bg-stone-50">
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-stone-800 truncate">${escapeHtml(t.name)}</div>
                    ${sub ? `<div class="text-[10px] text-stone-400 mt-0.5 truncate">${escapeHtml(sub)}</div>` : ""}
                  </div>
                  <span class="bg-stone-100 text-stone-500 text-[10px] px-2 py-1 rounded font-bold shrink-0">${escapeHtml(sched)}</span>
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    `
    )
    .join("");

  return `<div class="space-y-3">${sectionsHtml}</div>`;
}

function wireCommonChrome(body) {
  body.querySelector("#life-tab-due").onclick = () => { showAll = false; renderLifeBody(); };
  body.querySelector("#life-tab-all").onclick = () => { showAll = true; renderLifeBody(); };
  body.querySelector("#life-add-btn").onclick = () => openLifeModal(null);
}

function wireCalendar(body) {
  body.querySelector("#life-prev-week")?.addEventListener("click", () => {
    selectedDate = addDays(selectedDate, -7);
    preserveScroll(renderLifeBody);
  });
  body.querySelector("#life-next-week")?.addEventListener("click", () => {
    selectedDate = addDays(selectedDate, 7);
    preserveScroll(renderLifeBody);
  });
  body.querySelector("#life-jump-today")?.addEventListener("click", () => {
    selectedDate = startOfLocalDay();
    preserveScroll(renderLifeBody);
  });
  body.querySelectorAll("[data-life-date]").forEach((btn) => {
    btn.onclick = () => {
      selectedDate = parseLocalDateKey(btn.dataset.lifeDate);
      preserveScroll(renderLifeBody);
    };
  });
}

function wireDueEvents(body) {
  body.querySelectorAll("[data-life-done]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      if (!cb.checked) return;
      const task = lifeTasks.find((t) => t.id === cb.dataset.lifeDone);
      await markLifeTaskComplete(task || { id: cb.dataset.lifeDone });
      lifeTasks = await getLifeTasks();
      preserveScroll(renderLifeBody);
      showToast("Logged to journal ✓");
    });
  });
  wireRowEdit(body);
}

function wireRowEdit(body) {
  body.querySelectorAll("[data-life-edit]").forEach((btn) => {
    btn.onclick = () => {
      const task = lifeTasks.find((t) => t.id === btn.dataset.lifeEdit);
      if (task) openLifeModal(task);
    };
  });
}

function openLifeModal(task) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const freq = String(task?.frequency || "");
  let schedType = "";
  let intervalDays = "7";
  let weeklyDays = [];
  let nth = "1";
  let monthDay = "1";

  if (!Number.isNaN(Number(freq)) && freq && !freq.includes(":")) {
    schedType = "interval";
    intervalDays = freq;
  } else if (freq.startsWith("interval:")) {
    schedType = "interval";
    intervalDays = freq.split(":")[1] || "7";
  } else if (freq.startsWith("weekly:")) {
    schedType = "weekly";
    weeklyDays = freq.split(":")[1].split(",");
  } else if (freq.startsWith("monthly:")) {
    schedType = "monthly";
    const parts = freq.split(":");
    nth = parts[1] || "1";
    monthDay = parts[2] || "1";
  }

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3.5">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-stone-800">${task ? "Edit Routine" : "Add Routine"}</h3>
          <button id="lm-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>

        <input id="lm-name" value="${escapeHtml(task?.name || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm" placeholder="e.g. Meal Plan & Grocery Check">

        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Category</label>
          <input id="lm-cat" value="${escapeHtml(task?.category || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm" placeholder="e.g. Morning, Kids, Health, Admin">
        </div>

        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Schedule</label>
          <select id="lm-type" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
            <option value="" ${schedType === "" ? "selected" : ""}>None / As Needed</option>
            <option value="interval" ${schedType === "interval" ? "selected" : ""}>Every X Days</option>
            <option value="weekly" ${schedType === "weekly" ? "selected" : ""}>Weekly on Days</option>
            <option value="monthly" ${schedType === "monthly" ? "selected" : ""}>Monthly on Nth Weekday</option>
          </select>
        </div>

        <div id="lm-interval" class="${schedType === "interval" ? "" : "hidden"}">
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Days Between</label>
          <input id="lm-days" type="number" min="1" value="${escapeHtml(intervalDays)}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
        </div>

        <div id="lm-weekly" class="${schedType === "weekly" ? "" : "hidden"}">
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Days of Week</label>
          <div class="grid grid-cols-7 gap-1">
            ${["S", "M", "T", "W", "T", "F", "S"]
              .map(
                (lbl, idx) => `
                <label class="cursor-pointer text-center">
                  <input type="checkbox" value="${idx}" class="lm-wd hidden peer" ${weeklyDays.includes(String(idx)) ? "checked" : ""}>
                  <div class="text-xs py-2 rounded-lg bg-stone-100 peer-checked:bg-purple-600 peer-checked:text-white font-bold text-stone-400">${lbl}</div>
                </label>
              `
              )
              .join("")}
          </div>
        </div>

        <div id="lm-monthly" class="${schedType === "monthly" ? "" : "hidden"}">
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Monthly Occurrence</label>
          <div class="grid grid-cols-2 gap-2">
            <select id="lm-nth" class="bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
              ${[["1", "1st"], ["2", "2nd"], ["3", "3rd"], ["4", "4th"], ["5", "Last"]]
                .map(([v, l]) => `<option value="${v}" ${nth === v ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
            <select id="lm-mday" class="bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
              ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
                .map((l, i) => `<option value="${i}" ${monthDay === String(i) ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Time (Optional)</label>
            <input id="lm-time" type="time" value="${escapeHtml(task?.time || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Assigned To</label>
            <input id="lm-assign" value="${escapeHtml(task?.assignedTo || "Me")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
          </div>
        </div>

        <div class="flex gap-2 pt-1">
          ${task ? `<button id="lm-delete" class="flex-1 bg-red-50 text-red-600 font-bold py-3 rounded-xl text-sm">Delete</button>` : ""}
          <button id="lm-save" class="flex-1 bg-stone-800 text-white font-bold py-3 rounded-xl text-sm">Save Routine</button>
        </div>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ""; };
  document.getElementById("lm-close").onclick = close;
  document.getElementById("lm-type").onchange = (e) => {
    const t = e.target.value;
    document.getElementById("lm-interval").classList.toggle("hidden", t !== "interval");
    document.getElementById("lm-weekly").classList.toggle("hidden", t !== "weekly");
    document.getElementById("lm-monthly").classList.toggle("hidden", t !== "monthly");
  };

  if (task) {
    document.getElementById("lm-delete").onclick = async () => {
      const ok = await confirmAction({ title: "Delete Routine", message: `Delete "${task.name}"?` });
      if (!ok) return;
      close();
      await deleteLifeTask(task.id);
      lifeTasks = await getLifeTasks();
      preserveScroll(renderLifeBody);
      showToast("Deleted");
    };
  }

  document.getElementById("lm-save").onclick = async () => {
    const name = document.getElementById("lm-name").value.trim();
    if (!name) return showToast("Please enter a routine name");

    const type = document.getElementById("lm-type").value;
    let frequency = "";
    if (type === "interval") {
      frequency = `interval:${document.getElementById("lm-days").value || 7}`;
    } else if (type === "weekly") {
      const days = Array.from(document.querySelectorAll(".lm-wd:checked")).map((cb) => cb.value);
      if (!days.length) return showToast("Pick at least one day");
      frequency = `weekly:${days.join(",")}`;
    } else if (type === "monthly") {
      frequency = `monthly:${document.getElementById("lm-nth").value}:${document.getElementById("lm-mday").value}`;
    }

    const payload = {
      name,
      category: document.getElementById("lm-cat").value.trim(),
      frequency,
      time: document.getElementById("lm-time").value,
      assignedTo: document.getElementById("lm-assign").value.trim()
    };

    close();
    await saveLifeTask(task?.id || null, payload);
    lifeTasks = await getLifeTasks();
    preserveScroll(renderLifeBody);
    showToast(task ? "Routine updated" : "Routine added");
  };
}
