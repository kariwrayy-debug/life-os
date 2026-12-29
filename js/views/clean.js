// Clean View: Combined Cleaning & Maintenance with calm stone UI, Due | All pill toggle,
// compact 7-day strip with due dots, starter list loader, and full-row tap-to-edit.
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
import { STARTER_CLEAN_TASKS } from "../routines-starter.js";
import { escapeHtml, confirmAction, showToast, preserveScroll, avatarColor, avatarInitial } from "../ui.js";

let cleanTasks = [];
let selectedDate = startOfLocalDay();
let showAll = false;
let kindFilter = "all"; // "all" | "clean" | "maint"

export async function loadCleanView() {
  const container = document.getElementById("view-clean");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountCleanView(container);
    container.dataset.mounted = "1";
  }

  await refreshClean();
}

async function refreshClean() {
  try {
    cleanTasks = await getCleanTasks();
    preserveScroll(renderCleanBody);
  } catch (err) {
    console.error("Clean load error:", err);
    showToast("Could not load cleaning tasks");
  }
}

function mountCleanView(container) {
  container.innerHTML = `<div id="clean-body" class="space-y-4"></div>`;
}

function formatLastDone(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `Last ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

function renderCleanBody() {
  const body = document.getElementById("clean-body");
  if (!body) return;

  const headerHtml = `
    <div class="flex items-center justify-between pt-1 px-1">
      <div>
        <h1 class="text-3xl font-light text-stone-800 tracking-tight">Clean</h1>
        <p class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mt-0.5">Cleaning &amp; Maintenance</p>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <div class="flex bg-stone-100 rounded-full p-0.5 border border-stone-200">
          <button id="clean-tab-due" class="px-3 py-1 rounded-full text-[11px] font-bold ${!showAll ? "bg-white text-stone-800 shadow-sm" : "text-stone-400"}">Due</button>
          <button id="clean-tab-all" class="px-3 py-1 rounded-full text-[11px] font-bold ${showAll ? "bg-white text-stone-800 shadow-sm" : "text-stone-400"}">All</button>
        </div>
        <button id="clean-add-btn" class="w-8 h-8 rounded-full bg-stone-800 text-white font-bold text-lg leading-none flex items-center justify-center active:bg-stone-700" aria-label="Add task">+</button>
      </div>
    </div>
  `;

  if (!cleanTasks.length) {
    body.innerHTML = `
      ${headerHtml}
      <div class="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3 shadow-sm">
        <h3 class="text-sm font-bold text-stone-800">Your cleaning list is empty</h3>
        <p class="text-xs text-stone-400">Load 16 practical cleaning &amp; maintenance tasks (spread across the week) to see how it works — edit or remove anything anytime!</p>
        <div class="flex flex-col gap-2 pt-1">
          <button id="clean-seed-btn" class="w-full bg-emerald-600 text-white py-3 rounded-xl text-xs font-bold shadow-sm active:bg-emerald-700">Load Starter Cleaning List</button>
          <button id="clean-empty-add" class="w-full bg-stone-100 text-stone-700 py-3 rounded-xl text-xs font-bold">+ Add My Own Task</button>
        </div>
      </div>
    `;
    wireCommonChrome(body);
    body.querySelector("#clean-seed-btn").onclick = async (e) => {
      e.target.disabled = true;
      e.target.textContent = "Loading…";
      for (const t of STARTER_CLEAN_TASKS) {
        await saveCleanTask(null, t);
      }
      await refreshClean();
      showToast("Starter cleaning list loaded!");
    };
    body.querySelector("#clean-empty-add").onclick = () => openCleanModal(null);
    return;
  }

  if (showAll) {
    body.innerHTML = headerHtml + renderAllListHtml();
    wireCommonChrome(body);
    body.querySelectorAll("[data-clean-kfilter]").forEach((btn) => {
      btn.onclick = () => {
        kindFilter = btn.dataset.cleanKfilter;
        preserveScroll(renderCleanBody);
      };
    });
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
    const hasDue = cleanTasks.some((t) => isTaskDue(t.frequency, t.lastCompleted, d));

    const labelCls = isSelected
      ? "text-[9px] font-bold text-stone-800"
      : isToday
      ? "text-[9px] font-bold text-emerald-600"
      : "text-[9px] font-bold text-stone-400";
    const numCls = isSelected
      ? "w-7 h-7 mx-auto flex items-center justify-center text-xs font-bold text-white bg-stone-800 rounded-full mt-0.5"
      : "w-7 h-7 mx-auto flex items-center justify-center text-xs font-bold text-stone-600 rounded-full mt-0.5";
    const dotCls = hasDue
      ? isSelected
        ? "bg-emerald-500"
        : "bg-emerald-400/70"
      : "bg-transparent";

    return `
      <button data-clean-date="${key}" class="py-1 rounded-lg active:bg-stone-50">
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
          <button id="clean-prev-week" class="text-stone-400 px-2 py-0.5 text-base font-bold">‹</button>
          <span class="text-xs font-bold text-stone-700 uppercase tracking-widest">${MONTH_NAMES[selectedDate.getMonth()]}</span>
          <button id="clean-next-week" class="text-stone-400 px-2 py-0.5 text-base font-bold">›</button>
        </div>
        ${!isTodaySelected ? `<button id="clean-jump-today" class="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">Today</button>` : `<span class="text-[10px] text-stone-400 px-1">Today</span>`}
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

  const due = cleanTasks.filter((t) => isTaskDue(t.frequency, t.lastCompleted, selectedDate));
  if (!due.length) {
    return `
      <div class="bg-white rounded-2xl p-6 text-center border border-stone-200 shadow-sm">
        <p class="text-sm font-semibold text-emerald-600">${isToday ? "All caught up for today!" : "Nothing scheduled for this day."}</p>
      </div>
    `;
  }

  return `
    <div class="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
      <div class="px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex justify-between items-center">
        <span class="text-[10px] font-bold text-stone-400 uppercase tracking-widest">${escapeHtml(dueHeader)}</span>
        <span class="text-[10px] font-bold text-emerald-600">${due.length}</span>
      </div>
      <div class="divide-y divide-stone-100">
        ${due
          .map((t) => {
            const isMaint = t.kind === "maint";
            const meta = [
              isMaint ? "Maintenance" : "",
              t.zone || "",
              t.level || "",
              formatSchedule(t.frequency)
            ].filter(Boolean).join(" • ");
            const showAvatar = t.assignedTo && t.assignedTo.toLowerCase() !== "me";
            return `
              <div class="px-4 py-3 flex items-center justify-between gap-2">
                <div class="flex items-start gap-3 min-w-0 flex-grow">
                  <input
                    type="checkbox"
                    ${isToday ? "" : "disabled"}
                    data-clean-done="${escapeHtml(t.id)}"
                    class="w-5 h-5 rounded border-stone-300 accent-emerald-600 mt-0.5 shrink-0 ${isToday ? "cursor-pointer" : "opacity-30"}"
                  >
                  <button data-clean-edit="${escapeHtml(t.id)}" class="text-left min-w-0 flex-grow active:opacity-60">
                    <p class="text-sm font-semibold text-stone-800 leading-snug">${escapeHtml(t.name)}</p>
                    ${meta ? `<p class="text-[10px] ${isMaint ? "text-amber-600" : "text-stone-400"} mt-0.5 truncate">${escapeHtml(meta)}</p>` : ""}
                  </button>
                </div>
                ${
                  showAvatar
                    ? `<div class="w-7 h-7 rounded-full ${avatarColor(t.assignedTo, "emerald")} flex items-center justify-center text-[10px] font-bold shrink-0">${escapeHtml(avatarInitial(t.assignedTo))}</div>`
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
  const chips = [
    ["all", "All"],
    ["clean", "Cleaning"],
    ["maint", "Maintenance"]
  ];
  const chipsHtml = `
    <div class="flex items-center gap-1.5">
      ${chips
        .map(
          ([k, lbl]) => `
          <button data-clean-kfilter="${k}" class="px-3 py-1.5 rounded-lg text-[11px] font-bold border ${kindFilter === k ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">${lbl}</button>
        `
        )
        .join("")}
    </div>
  `;

  const filtered = cleanTasks.filter((t) => {
    if (kindFilter === "maint") return t.kind === "maint";
    if (kindFilter === "clean") return t.kind !== "maint";
    return true;
  });

  if (!filtered.length) {
    return `${chipsHtml}<div class="bg-white rounded-xl border border-stone-200 p-8 text-center text-xs text-stone-300 italic">No tasks in this filter yet.</div>`;
  }

  const groups = {};
  filtered.forEach((t) => {
    const z = t.zone || "General";
    if (!groups[z]) groups[z] = [];
    groups[z].push(t);
  });

  const sectionsHtml = Object.keys(groups)
    .sort()
    .map(
      (zone) => `
      <div>
        <div class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5 px-1">${escapeHtml(zone)}</div>
        <div class="bg-white border border-stone-200 rounded-xl shadow-sm divide-y divide-stone-100">
          ${groups[zone]
            .map((t) => {
              const sched = formatSchedule(t.frequency) || "As needed";
              const last = formatLastDone(t.lastCompleted);
              const sub = [t.kind === "maint" ? "Maintenance" : "", t.level || "", last].filter(Boolean).join(" • ");
              return `
                <button data-clean-edit="${escapeHtml(t.id)}" class="w-full px-4 py-3 text-left flex items-center justify-between gap-2 active:bg-stone-50">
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

  return `${chipsHtml}<div class="space-y-3">${sectionsHtml}</div>`;
}

function wireCommonChrome(body) {
  body.querySelector("#clean-tab-due").onclick = () => { showAll = false; renderCleanBody(); };
  body.querySelector("#clean-tab-all").onclick = () => { showAll = true; renderCleanBody(); };
  body.querySelector("#clean-add-btn").onclick = () => openCleanModal(null);
}

function wireCalendar(body) {
  body.querySelector("#clean-prev-week")?.addEventListener("click", () => {
    selectedDate = addDays(selectedDate, -7);
    preserveScroll(renderCleanBody);
  });
  body.querySelector("#clean-next-week")?.addEventListener("click", () => {
    selectedDate = addDays(selectedDate, 7);
    preserveScroll(renderCleanBody);
  });
  body.querySelector("#clean-jump-today")?.addEventListener("click", () => {
    selectedDate = startOfLocalDay();
    preserveScroll(renderCleanBody);
  });
  body.querySelectorAll("[data-clean-date]").forEach((btn) => {
    btn.onclick = () => {
      selectedDate = parseLocalDateKey(btn.dataset.cleanDate);
      preserveScroll(renderCleanBody);
    };
  });
}

function wireDueEvents(body) {
  body.querySelectorAll("[data-clean-done]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      if (!cb.checked) return;
      const task = cleanTasks.find((t) => t.id === cb.dataset.cleanDone);
      await markCleanTaskComplete(task || { id: cb.dataset.cleanDone });
      cleanTasks = await getCleanTasks();
      preserveScroll(renderCleanBody);
      showToast("Logged to journal ✓");
    });
  });
  wireRowEdit(body);
}

function wireRowEdit(body) {
  body.querySelectorAll("[data-clean-edit]").forEach((btn) => {
    btn.onclick = () => {
      const task = cleanTasks.find((t) => t.id === btn.dataset.cleanEdit);
      if (task) openCleanModal(task);
    };
  });
}

function openCleanModal(task) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  let kind = task?.kind === "maint" ? "maint" : "clean";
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
          <h3 class="text-base font-bold text-stone-800">${task ? "Edit Task" : "Add Task"}</h3>
          <button id="cm-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>

        <input id="cm-name" value="${escapeHtml(task?.name || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm" placeholder="e.g. Mop Kitchen Floor">

        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" data-cm-kind="clean" class="py-2 rounded-xl text-xs font-bold border ${kind === "clean" ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">Cleaning</button>
          <button type="button" data-cm-kind="maint" class="py-2 rounded-xl text-xs font-bold border ${kind === "maint" ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">Maintenance</button>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Zone / Room</label>
            <input id="cm-zone" value="${escapeHtml(task?.zone || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-xs" placeholder="e.g. Kitchen">
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Effort</label>
            <input id="cm-level" value="${escapeHtml(task?.level || "")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-xs" placeholder="Quick / Deep">
          </div>
        </div>

        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Schedule</label>
          <select id="cm-type" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
            <option value="" ${schedType === "" ? "selected" : ""}>None / As Needed</option>
            <option value="interval" ${schedType === "interval" ? "selected" : ""}>Every X Days</option>
            <option value="weekly" ${schedType === "weekly" ? "selected" : ""}>Weekly on Days</option>
            <option value="monthly" ${schedType === "monthly" ? "selected" : ""}>Monthly on Nth Weekday</option>
          </select>
        </div>

        <div id="cm-interval" class="${schedType === "interval" ? "" : "hidden"}">
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Days Between</label>
          <input id="cm-days" type="number" min="1" value="${escapeHtml(intervalDays)}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
        </div>

        <div id="cm-weekly" class="${schedType === "weekly" ? "" : "hidden"}">
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Days of Week</label>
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
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Monthly Occurrence</label>
          <div class="grid grid-cols-2 gap-2">
            <select id="cm-nth" class="bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
              ${[["1", "1st"], ["2", "2nd"], ["3", "3rd"], ["4", "4th"], ["5", "Last"]]
                .map(([v, l]) => `<option value="${v}" ${nth === v ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
            <select id="cm-mday" class="bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm">
              ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
                .map((l, i) => `<option value="${i}" ${monthDay === String(i) ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
          </div>
        </div>

        <div>
          <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1">Assigned To</label>
          <input id="cm-assign" value="${escapeHtml(task?.assignedTo || "Me")}" class="w-full bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-sm" placeholder="e.g. Me">
        </div>

        <div class="flex gap-2 pt-1">
          ${task ? `<button id="cm-delete" class="flex-1 bg-red-50 text-red-600 font-bold py-3 rounded-xl text-sm">Delete</button>` : ""}
          <button id="cm-save" class="flex-1 bg-stone-800 text-white font-bold py-3 rounded-xl text-sm">Save Task</button>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll("[data-cm-kind]").forEach((btn) => {
    btn.onclick = () => {
      kind = btn.dataset.cmKind;
      root.querySelectorAll("[data-cm-kind]").forEach((b) => {
        const active = b.dataset.cmKind === kind;
        b.classList.toggle("bg-stone-800", active);
        b.classList.toggle("text-white", active);
        b.classList.toggle("border-stone-800", active);
        b.classList.toggle("bg-stone-100", !active);
        b.classList.toggle("text-stone-600", !active);
        b.classList.toggle("border-stone-200", !active);
      });
    };
  });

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
      preserveScroll(renderCleanBody);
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
      kind,
      zone: document.getElementById("cm-zone").value.trim(),
      level: document.getElementById("cm-level").value.trim(),
      frequency,
      assignedTo: document.getElementById("cm-assign").value.trim()
    };

    close();
    await saveCleanTask(task?.id || null, payload);
    cleanTasks = await getCleanTasks();
    preserveScroll(renderCleanBody);
    showToast(task ? "Task updated" : "Task added");
  };
}
