// Clean View: 7-day calendar strip, due cleaning tasks, Add/Edit modal, Master Schedule.
import { getCleanTasks, saveCleanTask, markCleanTaskComplete, deleteCleanTask } from "../db.js";
import {
  MONTH_NAMES,
  DAY_NAMES_SHORT,
  startOfLocalDay,
  addDays,
  isSameLocalDay,
  toLocalDateKey,
  parseLocalDateKey,
  isTaskDue,
  formatSchedule
} from "../schedule.js";
import { escapeHtml, confirmAction, showToast, preserveScroll, avatarColor, avatarInitial } from "../ui.js";

let cleanTasks = [];
let selectedDate = startOfLocalDay();

export async function loadCleanView() {
  const container = document.getElementById("view-clean");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountCleanView(container);
    container.dataset.mounted = "1";
  }

  try {
    cleanTasks = await getCleanTasks();
    preserveScroll(() => {
      renderCalendar();
      renderTaskList();
    });
  } catch (err) {
    console.error("Clean load error:", err);
    showToast("Could not load cleaning tasks");
  }
}

function mountCleanView(container) {
  container.innerHTML = `
    <div class="space-y-5">
      <div class="bg-white p-4 pb-3 shadow-sm border-b border-stone-200 sticky top-0 z-10 -mx-4 -mt-4">
        <div class="flex justify-between items-center mb-3 px-1">
          <div class="flex items-center gap-2">
            <button id="clean-prev-week" class="text-stone-400 hover:text-stone-700 px-2 py-1 text-lg font-bold">‹</button>
            <h2 class="text-lg font-bold text-stone-800" id="clean-cal-month">Month</h2>
            <button id="clean-next-week" class="text-stone-400 hover:text-stone-700 px-2 py-1 text-lg font-bold">›</button>
          </div>
          <button id="clean-jump-today" class="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">Today</button>
        </div>
        <div class="grid grid-cols-7 text-center gap-1" id="clean-cal-days"></div>
      </div>

      <div>
        <div class="flex justify-between items-center mb-3 px-1">
          <h3 class="text-xs font-bold text-stone-400 uppercase tracking-widest">Household Tasks</h3>
          <button id="clean-add-btn" class="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-100">+ Add Task</button>
        </div>
        <div id="clean-task-list" class="bg-white rounded-2xl p-4 shadow-sm border border-stone-200">
          <div class="p-6 text-center text-xs text-stone-300 italic">Loading…</div>
        </div>
      </div>

      <div class="text-center pt-2">
        <button id="clean-master-btn" class="text-[11px] text-stone-500 uppercase tracking-widest font-bold px-4 py-2.5 bg-white rounded-full border border-stone-200 shadow-sm active:bg-stone-50">
          Manage Master List
        </button>
      </div>
    </div>
  `;

  document.getElementById("clean-prev-week").onclick = () => {
    selectedDate = addDays(selectedDate, -7);
    renderCalendar();
    renderTaskList();
  };
  document.getElementById("clean-next-week").onclick = () => {
    selectedDate = addDays(selectedDate, 7);
    renderCalendar();
    renderTaskList();
  };
  document.getElementById("clean-jump-today").onclick = () => {
    selectedDate = startOfLocalDay();
    renderCalendar();
    renderTaskList();
  };
  document.getElementById("clean-add-btn").onclick = () => openCleanModal(null);
  document.getElementById("clean-master-btn").onclick = openMasterModal;
}

function renderCalendar() {
  const monthEl = document.getElementById("clean-cal-month");
  const daysEl = document.getElementById("clean-cal-days");
  if (!monthEl || !daysEl) return;

  monthEl.textContent = MONTH_NAMES[selectedDate.getMonth()];
  const startOfWeek = addDays(selectedDate, -selectedDate.getDay());
  const today = startOfLocalDay();

  daysEl.innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(startOfWeek, i);
    const key = toLocalDateKey(d);
    const isSelected = isSameLocalDay(d, selectedDate);
    const isToday = isSameLocalDay(d, today);

    const labelCls = isSelected
      ? "text-[10px] font-bold text-emerald-700"
      : isToday
      ? "text-[10px] font-bold text-emerald-500"
      : "text-[10px] font-bold text-stone-400";
    const numCls = isSelected
      ? "w-8 h-8 mx-auto flex items-center justify-center text-sm font-bold text-white bg-stone-800 rounded-full mt-1 shadow"
      : "w-8 h-8 mx-auto flex items-center justify-center text-sm font-bold text-stone-600 rounded-full mt-1";
    const dot = isToday
      ? `<div class="w-1 h-1 mx-auto bg-emerald-500 rounded-full mt-1"></div>`
      : `<div class="w-1 h-1 mx-auto bg-transparent rounded-full mt-1"></div>`;

    return `
      <button data-clean-date="${key}" class="py-1 rounded-lg active:bg-stone-100">
        <span class="${labelCls}">${DAY_NAMES_SHORT[i]}</span>
        <div class="${numCls}">${d.getDate()}</div>
        ${dot}
      </button>
    `;
  }).join("");

  daysEl.querySelectorAll("[data-clean-date]").forEach((btn) => {
    btn.onclick = () => {
      selectedDate = parseLocalDateKey(btn.dataset.cleanDate);
      renderCalendar();
      renderTaskList();
    };
  });
}

function renderTaskList() {
  const el = document.getElementById("clean-task-list");
  if (!el) return;

  if (!cleanTasks.length) {
    el.innerHTML = `<div class="p-6 text-center text-xs text-stone-300 italic">No cleaning tasks yet — tap "+ Add Task" to start.</div>`;
    return;
  }

  const isToday = isSameLocalDay(selectedDate, new Date());
  const dueHeader = isToday
    ? "DUE TODAY"
    : `DUE ${selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase()}`;

  const due = cleanTasks.filter((t) => isTaskDue(t.frequency, t.lastCompleted, selectedDate));

  if (!due.length) {
    el.innerHTML = `<div class="p-6 text-center text-emerald-600 bg-emerald-50 rounded-xl text-sm font-semibold">${isToday ? "All caught up for today!" : "Nothing scheduled for this day."}</div>`;
    return;
  }

  el.innerHTML =
    `<h4 class="text-xs font-bold text-emerald-800 mb-2 border-b border-emerald-100 pb-2">${escapeHtml(dueHeader)}</h4>` +
    due
      .map((t) => {
        const meta = [t.zone || "No Zone", t.level, formatSchedule(t.frequency)].filter(Boolean).join(" • ");
        return `
          <div class="flex items-center justify-between py-3 border-b border-stone-50 last:border-0">
            <div class="flex items-start gap-3 min-w-0 flex-grow">
              <input
                type="checkbox"
                ${isToday ? "" : "disabled"}
                data-clean-done="${escapeHtml(t.id)}"
                class="w-5 h-5 rounded border-stone-300 accent-emerald-600 mt-0.5 shrink-0 ${isToday ? "cursor-pointer" : "opacity-30"}"
              >
              <button data-clean-edit="${escapeHtml(t.id)}" class="text-left min-w-0 flex-grow">
                <p class="text-sm font-bold text-stone-800 truncate">${escapeHtml(t.name)}</p>
                <p class="text-[10px] text-stone-400 truncate">${escapeHtml(meta)}</p>
              </button>
            </div>
            <div class="w-8 h-8 rounded-full ${avatarColor(t.assignedTo, "emerald")} flex items-center justify-center text-[10px] font-bold shrink-0 ml-2">
              ${escapeHtml(avatarInitial(t.assignedTo))}
            </div>
          </div>
        `;
      })
      .join("");

  el.querySelectorAll("[data-clean-done]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      if (!cb.checked) return;
      const task = cleanTasks.find((t) => t.id === cb.dataset.cleanDone);
      await markCleanTaskComplete(task || { id: cb.dataset.cleanDone });
      cleanTasks = await getCleanTasks();
      preserveScroll(renderTaskList);
      showToast("Logged to journal ✓");
    });
  });

  el.querySelectorAll("[data-clean-edit]").forEach((btn) => {
    btn.onclick = () => {
      const task = cleanTasks.find((t) => t.id === btn.dataset.cleanEdit);
      if (task) openCleanModal(task);
    };
  });
}

function openCleanModal(task) {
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
    <div id="clean-modal-backdrop" class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-lg font-bold text-stone-800">${task ? "Edit Task" : "Add Task"}</h3>
          <button id="cm-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>

        <div>
          <label class="block text-xs font-bold text-stone-400 mb-1">Task Name</label>
          <input id="cm-name" value="${escapeHtml(task?.name || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm" placeholder="e.g. Vacuum Living Room">
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-stone-400 mb-1">Zone / Room</label>
            <input id="cm-zone" value="${escapeHtml(task?.zone || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm" placeholder="e.g. Kitchen">
          </div>
          <div>
            <label class="block text-xs font-bold text-stone-400 mb-1">Effort / Level</label>
            <input id="cm-level" value="${escapeHtml(task?.level || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm" placeholder="e.g. Quick">
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold text-stone-400 mb-1">Schedule</label>
          <select id="cm-type" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm">
            <option value="" ${schedType === "" ? "selected" : ""}>None / As Needed</option>
            <option value="interval" ${schedType === "interval" ? "selected" : ""}>Every X Days</option>
            <option value="weekly" ${schedType === "weekly" ? "selected" : ""}>Weekly on Days</option>
            <option value="monthly" ${schedType === "monthly" ? "selected" : ""}>Monthly on Nth Weekday</option>
          </select>
        </div>

        <div id="cm-interval" class="${schedType === "interval" ? "" : "hidden"}">
          <label class="block text-xs font-bold text-stone-400 mb-1">Days Between Cleaning</label>
          <input id="cm-days" type="number" min="1" value="${escapeHtml(intervalDays)}" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm">
        </div>

        <div id="cm-weekly" class="${schedType === "weekly" ? "" : "hidden"}">
          <label class="block text-xs font-bold text-stone-400 mb-1">Days of Week</label>
          <div class="grid grid-cols-7 gap-1">
            ${["S", "M", "T", "W", "T", "F", "S"]
              .map(
                (lbl, idx) => `
                <label class="cursor-pointer text-center">
                  <input type="checkbox" value="${idx}" class="cm-wd hidden peer" ${weeklyDays.includes(String(idx)) ? "checked" : ""}>
                  <div class="text-xs py-2 rounded-lg bg-stone-100 peer-checked:bg-emerald-600 peer-checked:text-white font-bold text-stone-400">${lbl}</div>
                </label>
              `
              )
              .join("")}
          </div>
        </div>

        <div id="cm-monthly" class="${schedType === "monthly" ? "" : "hidden"}">
          <label class="block text-xs font-bold text-stone-400 mb-1">Monthly Occurrence</label>
          <div class="grid grid-cols-2 gap-2">
            <select id="cm-nth" class="bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm">
              ${[["1", "1st"], ["2", "2nd"], ["3", "3rd"], ["4", "4th"], ["5", "Last"]]
                .map(([v, l]) => `<option value="${v}" ${nth === v ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
            <select id="cm-mday" class="bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm">
              ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
                .map((l, i) => `<option value="${i}" ${monthDay === String(i) ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold text-stone-400 mb-1">Assigned To</label>
          <input id="cm-assign" value="${escapeHtml(task?.assignedTo || "Me")}" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm" placeholder="e.g. Me">
        </div>

        <div class="flex gap-3 pt-2">
          ${task ? `<button id="cm-delete" class="flex-1 bg-red-50 text-red-600 font-bold py-3 rounded-xl">Delete</button>` : ""}
          <button id="cm-save" class="flex-1 bg-emerald-600 text-white font-bold py-3 rounded-xl shadow">Save Task</button>
        </div>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ""; };
  document.getElementById("cm-close").onclick = close;
  document.getElementById("cm-type").onchange = (e) => {
    const t = e.target.value;
    document.getElementById("cm-interval").classList.toggle("hidden", t !== "interval");
    document.getElementById("cm-weekly").classList.toggle("hidden", t !== "weekly");
    document.getElementById("cm-monthly").classList.toggle("hidden", t !== "monthly");
  };

  if (task) {
    document.getElementById("cm-delete").onclick = async () => {
      const ok = await confirmAction({ title: "Delete Task", message: `Delete "${task.name}"?` });
      if (!ok) return;
      close();
      await deleteCleanTask(task.id);
      cleanTasks = await getCleanTasks();
      preserveScroll(renderTaskList);
      showToast("Deleted");
    };
  }

  document.getElementById("cm-save").onclick = async () => {
    const name = document.getElementById("cm-name").value.trim();
    if (!name) return showToast("Please enter a task name");

    const type = document.getElementById("cm-type").value;
    let frequency = "";
    if (type === "interval") {
      frequency = `interval:${document.getElementById("cm-days").value || 7}`;
    } else if (type === "weekly") {
      const days = Array.from(document.querySelectorAll(".cm-wd:checked")).map((cb) => cb.value);
      if (!days.length) return showToast("Pick at least one day");
      frequency = `weekly:${days.join(",")}`;
    } else if (type === "monthly") {
      frequency = `monthly:${document.getElementById("cm-nth").value}:${document.getElementById("cm-mday").value}`;
    }

    const payload = {
      name,
      zone: document.getElementById("cm-zone").value.trim(),
      level: document.getElementById("cm-level").value.trim(),
      frequency,
      assignedTo: document.getElementById("cm-assign").value.trim()
    };

    close();
    await saveCleanTask(task?.id || null, payload);
    cleanTasks = await getCleanTasks();
    preserveScroll(renderTaskList);
    showToast(task ? "Task updated" : "Task added");
  };
}

function openMasterModal() {
  const root = document.getElementById("modal-root");
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-100 z-40 flex flex-col overflow-hidden">
      <div class="bg-white pt-safe px-4 py-3 border-b border-stone-200 flex justify-between items-center shadow-sm">
        <h3 class="font-bold text-stone-800">Cleaning Master List</h3>
        <button id="cmaster-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
      </div>
      <div class="flex-grow overflow-y-auto p-4 space-y-2.5 pb-safe">
        ${
          cleanTasks.length
            ? cleanTasks
                .map(
                  (t) => `
                <button data-cmaster-edit="${escapeHtml(t.id)}" class="w-full text-left bg-white p-4 rounded-xl border border-stone-200 shadow-sm flex justify-between items-start">
                  <div>
                    <div class="font-bold text-sm text-stone-800">${escapeHtml(t.name)}</div>
                    <div class="text-[10px] text-stone-400 mt-0.5">${escapeHtml([t.zone || "No Zone", t.level].filter(Boolean).join(" • "))}</div>
                  </div>
                  <span class="bg-stone-100 text-stone-500 text-[10px] px-2 py-1 rounded font-bold shrink-0 ml-2">${escapeHtml(formatSchedule(t.frequency) || "As needed")}</span>
                </button>
              `
                )
                .join("")
            : `<div class="p-8 text-center text-xs text-stone-400 italic">No tasks yet.</div>`
        }
      </div>
    </div>
  `;

  document.getElementById("cmaster-close").onclick = () => { root.innerHTML = ""; };
  root.querySelectorAll("[data-cmaster-edit]").forEach((btn) => {
    btn.onclick = () => {
      const task = cleanTasks.find((t) => t.id === btn.dataset.cmasterEdit);
      if (task) openCleanModal(task);
    };
  });
}

