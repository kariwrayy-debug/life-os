// Move View (Alive by Whitney–inspired flexible workout program!).
// - Week 1, Week 2, Week 3... (stays on current week until YOU advance — zero missed-day guilt!)
// - 4 flexible workouts per week (editable, addable, duplicable to next week)
// - Tap a workout -> check off exercises & sets with previous-weight hints + rest timer
// - Complete Workout -> logs permanently to your journal (shows on Home & Zoom-Out Calendar!)
import {
  getWorkoutTemplates,
  saveWorkoutTemplate,
  deleteWorkoutTemplate,
  getWorkoutLogs,
  saveWorkoutLog,
  deleteWorkoutLog,
  getActiveProgramWeek,
  setActiveProgramWeek,
  getActiveProgramMeta,
  setActiveProgramMeta
} from "../db.js";
import { toLocalDateKey } from "../schedule.js";
import { escapeHtml, confirmAction, showToast, preserveScroll, compressImageFile } from "../ui.js";
import { STRONG_COMEBACK_PROGRAM } from "../program-data.js";
import { aiScanWorkoutShot, dataUrlToInlineData } from "../ai.js";
import { BUILTIN_STRONG_COMEBACK, openAiQuickWorkout, openProgramsLibrary } from "../move-ai.js";
import { openExercisePicker } from "../exercise-picker.js";

let templates = [];
let logs = [];
let activeWeek = 1;
let activeProgramMeta = null;
let showHistory = false;
let restInterval = null;

export async function loadMoveView() {
  const container = document.getElementById("view-move");
  if (!container) return;

  if (!container.dataset.mounted) {
    mountMoveSkeleton(container);
    container.dataset.mounted = "1";
  }

  await refreshMoveData();
}

async function refreshMoveData() {
  try {
    [templates, logs, activeWeek, activeProgramMeta] = await Promise.all([
      getWorkoutTemplates(),
      getWorkoutLogs(),
      getActiveProgramWeek(),
      getActiveProgramMeta()
    ]);
    preserveScroll(renderMoveBody);
  } catch (err) {
    console.error("Move load error:", err);
    showToast("Could not load workouts");
  }
}

function getSavedExercises() {
  const byKey = new Map();
  const push = (ex) => {
    const n = String(ex?.name || "").trim();
    if (!n) return;
    const k = n.toLowerCase();
    const prev = byKey.get(k);
    const cue = String(ex?.cue || "").trim();
    if (!prev) {
      byKey.set(k, {
        name: n,
        sets: Number(ex?.sets) || 3,
        reps: String(ex?.reps || "10"),
        restSec: Number(ex?.restSec) || 60,
        cue
      });
    } else if (!prev.cue && cue) {
      // Always keep the richest coaching cue when merging!
      prev.cue = cue;
      if (ex?.restSec) prev.restSec = Number(ex.restSec) || prev.restSec;
    }
  };
  // Seed Strong Comeback first so rich cues & rest times are always present
  STRONG_COMEBACK_PROGRAM.forEach((w) => (w.exercises || []).forEach(push));
  templates.forEach((w) => (w.exercises || []).forEach(push));
  logs.forEach((l) => (l.exercises || []).forEach(push));
  return Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
}

async function applyProgram(program) {
  for (const existing of templates) {
    await deleteWorkoutTemplate(existing.id);
  }
  const workouts = Array.isArray(program.workouts) ? program.workouts : [];
  for (const w of workouts) {
    await saveWorkoutTemplate(null, {
      week: Number(w.week) || 1,
      order: Number(w.order) || 1,
      name: w.name || "Workout",
      focus: w.focus || "",
      exercises: Array.isArray(w.exercises) ? w.exercises : []
    });
  }
  activeWeek = 1;
  await setActiveProgramWeek(1);
  await setActiveProgramMeta({ id: program.id || "", name: program.name || "Program" });
  await refreshMoveData();
  showToast(`Started ${program.name}!`);
}

async function endCurrentProgram() {
  for (const existing of templates) {
    await deleteWorkoutTemplate(existing.id);
  }
  activeWeek = 1;
  await setActiveProgramWeek(1);
  await setActiveProgramMeta({ id: "", name: "" });
  await refreshMoveData();
  showToast("Program ended — ready for a new one!");
}

function mountMoveSkeleton(container) {
  container.innerHTML = `<div id="move-body" class="space-y-4"></div>`;
}

function getLastExerciseBest(exerciseName) {
  const target = String(exerciseName || "").toLowerCase().trim();
  for (const log of logs) {
    const match = (log.exercises || []).find(
      (ex) => String(ex.name || "").toLowerCase().trim() === target
    );
    if (!match || !Array.isArray(match.sets)) continue;
    const filled = match.sets.filter((s) => s.weight || s.done);
    if (filled.length) {
      return { date: log.date, sets: match.sets };
    }
  }
  return null;
}

function isWorkoutDoneInWeek(templateId, week) {
  return logs.find((l) => l.templateId === templateId && Number(l.programWeek) === Number(week));
}

function renderMoveBody() {
  const body = document.getElementById("move-body");
  if (!body) return;

  const weekWorkouts = templates.filter((t) => Number(t.week) === Number(activeWeek));
  const doneCount = weekWorkouts.filter((t) => isWorkoutDoneInWeek(t.id, activeWeek)).length;
  const maxWeek = Math.max(activeWeek, ...templates.map((t) => Number(t.week) || 1), 1);

  const programLabel = activeProgramMeta?.name || (templates.length ? "Strong Comeback" : "No Active Program");

  const tabsHtml = `
    <div class="flex items-center justify-between pt-1 px-1">
      <div class="min-w-0 pr-2">
        <h1 class="text-3xl font-light text-stone-800 tracking-tight">Move</h1>
        <p class="text-[10px] font-bold uppercase tracking-widest text-stone-400 mt-0.5 truncate">${escapeHtml(programLabel)}</p>
      </div>
      <div class="flex bg-stone-100 rounded-full p-0.5 border border-stone-200 shrink-0">
        <button id="move-tab-program" class="px-3 py-1 rounded-full text-[11px] font-bold ${!showHistory ? "bg-white text-stone-800 shadow-sm" : "text-stone-400"}">Program</button>
        <button id="move-tab-history" class="px-3 py-1 rounded-full text-[11px] font-bold ${showHistory ? "bg-white text-stone-800 shadow-sm" : "text-stone-400"}">History</button>
      </div>
    </div>
  `;

  if (showHistory) {
    body.innerHTML = tabsHtml + renderHistorySection();
    wireMoveChrome(body, weekWorkouts);
    body.querySelectorAll("[data-hist-open]").forEach((btn) => {
      btn.onclick = () => {
        const log = logs.find((l) => l.id === btn.dataset.histOpen);
        if (log) openLogDetailModal(log);
      };
    });
    return;
  }

  const pct = weekWorkouts.length ? Math.round((doneCount / weekWorkouts.length) * 100) : 0;

  const programHeader = `
    <div class="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div class="flex items-center justify-between">
        <button id="move-prev-wk" class="w-9 h-9 rounded-full bg-stone-100 text-stone-600 font-bold text-lg ${activeWeek <= 1 ? "opacity-30" : ""}" ${activeWeek <= 1 ? "disabled" : ""}>‹</button>
        <div class="text-center">
          <div class="text-lg font-bold text-stone-800">Week ${activeWeek}</div>
          <div class="text-[10px] font-bold uppercase tracking-widest ${doneCount === weekWorkouts.length && weekWorkouts.length ? "text-emerald-600" : "text-stone-400"}">
            ${weekWorkouts.length ? `${doneCount} of ${weekWorkouts.length} completed` : "No workouts yet"}
          </div>
        </div>
        <button id="move-next-wk" class="w-9 h-9 rounded-full bg-stone-100 text-stone-600 font-bold text-lg">›</button>
      </div>
      <div class="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
        <div class="h-full bg-rose-400 rounded-full transition-all duration-300" style="width:${pct}%"></div>
      </div>
      ${
        weekWorkouts.length && doneCount === weekWorkouts.length
          ? `<button id="move-advance-wk" class="w-full bg-emerald-600 text-white py-2.5 rounded-xl text-xs font-bold shadow-sm">🎉 Start Week ${activeWeek + 1}</button>`
          : ""
      }
    </div>
  `;

  const quickBarHtml = `
    <div class="grid grid-cols-2 gap-2">
      <button id="move-ai-workout" class="bg-stone-800 text-white py-2.5 rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 active:bg-stone-700">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"></path></svg>
        <span>AI Workout</span>
      </button>
      <button id="move-programs-btn" class="bg-white text-stone-700 border border-stone-200 py-2.5 rounded-xl text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 active:bg-stone-50">
        <svg class="w-3.5 h-3.5 text-stone-500" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><rect x="3" y="4" width="7" height="7" rx="1"></rect><rect x="14" y="4" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>
        <span>Programs</span>
      </button>
    </div>
  `;

  let cardsHtml = "";
  if (!templates.length) {
    cardsHtml = `
      <div class="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
        <h3 class="text-sm font-bold text-stone-800">Pick a Program or Quick Workout</h3>
        <p class="text-xs text-stone-400">Browse your Programs library (Strong Comeback is ready!) or generate a quick AI workout right now.</p>
        <div class="flex flex-col gap-2 pt-1">
          <button id="move-seed-starter" class="w-full bg-rose-500 text-white py-3 rounded-xl text-xs font-bold shadow-sm">Start Strong Comeback (4 Weeks)</button>
          <button id="move-add-workout" class="w-full bg-stone-100 text-stone-700 py-3 rounded-xl text-xs font-bold">+ Create Blank Workout</button>
        </div>
      </div>
    `;
  } else if (!weekWorkouts.length) {
    cardsHtml = `
      <div class="bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
        <p class="text-sm font-bold text-stone-700">Week ${activeWeek} is empty</p>
        <p class="text-xs text-stone-400">Copy last week's workouts to keep your flow going, or add new ones.</p>
        <div class="flex gap-2">
          ${activeWeek > 1 ? `<button id="move-copy-prev" class="flex-1 bg-rose-500 text-white py-3 rounded-xl text-xs font-bold">Copy Week ${activeWeek - 1}</button>` : ""}
          <button id="move-add-workout" class="flex-1 bg-stone-100 text-stone-700 py-3 rounded-xl text-xs font-bold">+ Add Workout</button>
        </div>
      </div>
    `;
  } else {
    cardsHtml = `
      <div class="space-y-3">
        ${weekWorkouts
          .map((w, idx) => {
            const doneLog = isWorkoutDoneInWeek(w.id, activeWeek);
            const exCount = (w.exercises || []).length;
            return `
              <div class="bg-white border ${doneLog ? "border-emerald-200 bg-emerald-50/30" : "border-stone-200"} rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
                <button data-start-workout="${escapeHtml(w.id)}" class="flex-grow text-left min-w-0 active:opacity-60">
                  <div class="flex items-center gap-2">
                    <span class="text-[10px] font-bold uppercase tracking-widest ${doneLog ? "text-emerald-600" : "text-rose-500"}">Workout ${idx + 1}</span>
                    ${doneLog ? `<span class="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Done ${escapeHtml(doneLog.date.slice(5))} ✓</span>` : ""}
                  </div>
                  <h3 class="text-base font-bold text-stone-800 mt-0.5 leading-snug">${escapeHtml(w.name)}</h3>
                  <p class="text-[11px] text-stone-400 truncate">${escapeHtml([w.focus, `${exCount} exercise${exCount === 1 ? "" : "s"}`].filter(Boolean).join(" • "))}</p>
                </button>
                <button data-edit-workout="${escapeHtml(w.id)}" class="w-8 h-8 rounded-full bg-stone-100 text-stone-500 text-xs flex items-center justify-center shrink-0" aria-label="Edit">✎</button>
              </div>
            `;
          })
          .join("")}
        <button id="move-add-workout" class="w-full py-3 rounded-xl border border-dashed border-stone-300 text-xs font-bold text-stone-500 hover:bg-white">
          + Add Workout to Week ${activeWeek}
        </button>
      </div>
    `;
  }

  const tipHtml = `
    <p class="text-[10px] text-center text-stone-400 pt-2">
      Week ${activeWeek} of ${maxWeek} • Tip: enter your Apple Watch minutes &amp; calories when you finish!
    </p>
  `;

  body.innerHTML = tabsHtml + quickBarHtml + programHeader + cardsHtml + tipHtml;
  wireMoveChrome(body, weekWorkouts);
}

function renderHistorySection() {
  if (!logs.length) {
    return `<div class="bg-white border border-stone-200 rounded-2xl p-8 text-center text-xs text-stone-300 italic">No completed workouts yet — your history will show up right here!</div>`;
  }
  return `
    <div class="space-y-2.5">
      ${logs
        .map((l) => {
          const meta = [
            l.date,
            `Wk ${l.programWeek || 1}`,
            l.durationMin ? `${l.durationMin}m` : "",
            l.calories ? `${l.calories} cal` : ""
          ].filter(Boolean).join(" • ");
          return `
            <button data-hist-open="${escapeHtml(l.id)}" class="w-full text-left bg-white border border-stone-200 rounded-2xl p-4 shadow-sm flex justify-between items-center gap-2">
              <div class="min-w-0">
                <div class="text-sm font-bold text-stone-800 truncate">${escapeHtml(l.name)}</div>
                <div class="text-[10px] text-stone-400 mt-0.5">${escapeHtml(meta)}</div>
              </div>
              <span class="text-xs text-stone-300">›</span>
            </button>
          `;
        })
        .join("")}
    </div>
  `;
}

function wireMoveChrome(body, weekWorkouts) {
  body.querySelector("#move-tab-program").onclick = () => { showHistory = false; renderMoveBody(); };
  body.querySelector("#move-tab-history").onclick = () => { showHistory = true; renderMoveBody(); };

  const prevBtn = body.querySelector("#move-prev-wk");
  if (prevBtn) {
    prevBtn.onclick = async () => {
      if (activeWeek <= 1) return;
      activeWeek -= 1;
      await setActiveProgramWeek(activeWeek);
      renderMoveBody();
    };
  }
  const nextBtn = body.querySelector("#move-next-wk");
  if (nextBtn) {
    nextBtn.onclick = async () => {
      activeWeek += 1;
      await setActiveProgramWeek(activeWeek);
      renderMoveBody();
    };
  }
  const advBtn = body.querySelector("#move-advance-wk");
  if (advBtn) {
    advBtn.onclick = async () => {
      const nextWk = activeWeek + 1;
      const existingNext = templates.some((t) => Number(t.week) === nextWk);
      if (!existingNext) {
        await duplicateWeek(activeWeek, nextWk);
      }
      activeWeek = nextWk;
      await setActiveProgramWeek(activeWeek);
      await refreshMoveData();
      showToast(`Welcome to Week ${nextWk}!`);
    };
  }

  const aiWorkoutBtn = body.querySelector("#move-ai-workout");
  if (aiWorkoutBtn) {
    aiWorkoutBtn.onclick = () => {
      openAiQuickWorkout({
        activeWeek,
        onStartNow: (workout) => {
          openWorkoutSession({
            id: "",
            name: workout.name || "AI Quick Workout",
            focus: workout.focus || "",
            exercises: workout.exercises || []
          });
        },
        onSaveToWeek: async (workout) => {
          await saveWorkoutTemplate(null, {
            week: activeWeek,
            order: weekWorkouts.length + 1,
            name: workout.name || "AI Quick Workout",
            focus: workout.focus || "",
            exercises: workout.exercises || []
          });
          await refreshMoveData();
          showToast(`Added to Week ${activeWeek}!`);
        }
      });
    };
  }

  const programsBtn = body.querySelector("#move-programs-btn");
  if (programsBtn) {
    programsBtn.onclick = () => {
      openProgramsLibrary({
        activeMeta: activeProgramMeta,
        hasTemplates: templates.length > 0,
        onStartProgram: async (prog) => {
          await applyProgram(prog);
        },
        onEndProgram: async () => {
          await endCurrentProgram();
        }
      });
    };
  }

  const seedBtn = body.querySelector("#move-seed-starter");
  if (seedBtn) {
    seedBtn.onclick = async () => {
      seedBtn.disabled = true;
      seedBtn.textContent = "Loading 4 weeks…";
      await applyProgram(BUILTIN_STRONG_COMEBACK);
    };
  }

  const copyPrevBtn = body.querySelector("#move-copy-prev");
  if (copyPrevBtn) {
    copyPrevBtn.onclick = async () => {
      await duplicateWeek(activeWeek - 1, activeWeek);
      await refreshMoveData();
      showToast(`Copied Week ${activeWeek - 1}`);
    };
  }

  const addBtn = body.querySelector("#move-add-workout");
  if (addBtn) {
    addBtn.onclick = () => openTemplateEditor(null, activeWeek, weekWorkouts.length + 1);
  }

  body.querySelectorAll("[data-start-workout]").forEach((btn) => {
    btn.onclick = () => {
      const t = templates.find((x) => x.id === btn.dataset.startWorkout);
      if (t) openWorkoutSession(t);
    };
  });
  body.querySelectorAll("[data-edit-workout]").forEach((btn) => {
    btn.onclick = () => {
      const t = templates.find((x) => x.id === btn.dataset.editWorkout);
      if (t) openTemplateEditor(t, t.week, t.order);
    };
  });
}

async function duplicateWeek(fromWeek, toWeek) {
  const source = templates.filter((t) => Number(t.week) === Number(fromWeek));
  for (const w of source) {
    await saveWorkoutTemplate(null, {
      week: toWeek,
      order: w.order,
      name: w.name,
      focus: w.focus,
      exercises: (w.exercises || []).map((e) => ({ ...e }))
    });
  }
}

// --- LIVE WORKOUT SESSION (Alive-style check-off + weight logging + rest timer!) ---
function openWorkoutSession(template) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const startedAt = Date.now();
  // Prepare editable set state pre-filled from last logged weight!
  const sessionExercises = (template.exercises || []).map((ex) => {
    const prev = getLastExerciseBest(ex.name);
    const numSets = Math.max(1, Number(ex.sets) || 3);
    const sets = Array.from({ length: numSets }, (_, i) => {
      const prevSet = prev?.sets?.[i] || prev?.sets?.[prev.sets.length - 1];
      return {
        weight: prevSet?.weight ? String(prevSet.weight) : "",
        reps: prevSet?.reps ? String(prevSet.reps) : String(ex.reps || "10"),
        done: false
      };
    });
    const lastHint = prev
      ? `Last (${prev.date.slice(5)}): ${prev.sets.map((s) => (s.weight ? `${s.weight}×${s.reps}` : s.reps)).join(", ")}`
      : "First time logging";
    return {
      name: ex.name,
      targetReps: ex.reps || "10",
      restSec: Number(ex.restSec) || 0,
      cue: ex.cue || "",
      lastHint,
      sets
    };
  });

  function renderSession() {
    const totalSets = sessionExercises.reduce((sum, ex) => sum + ex.sets.length, 0);
    const doneSets = sessionExercises.reduce((sum, ex) => sum + ex.sets.filter((s) => s.done).length, 0);
    const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-50 z-50 flex flex-col overflow-hidden">
        <div class="bg-white pt-safe px-4 py-3 border-b border-stone-200 shadow-sm space-y-2">
          <div class="flex justify-between items-center gap-2">
            <button id="ws-cancel" class="text-xs font-bold text-stone-400 px-2 py-1">Close</button>
            <div class="text-center min-w-0">
              <div class="text-sm font-bold text-stone-800 truncate">${escapeHtml(template.name)}</div>
              <div class="text-[10px] font-bold uppercase tracking-widest text-rose-500">Week ${activeWeek} • ${doneSets}/${totalSets} sets</div>
            </div>
            <button id="ws-timer-btn" class="text-[10px] font-bold bg-stone-100 text-stone-600 px-2.5 py-1.5 rounded-full">60s</button>
          </div>
          <div class="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div class="h-full bg-rose-400 rounded-full transition-all duration-200" style="width:${pct}%"></div>
          </div>
        </div>

        <div class="flex-grow overflow-y-auto p-4 space-y-3 pb-28">
          ${sessionExercises
            .map((ex, eIdx) => {
              const allDone = ex.sets.every((s) => s.done);
              return `
                <div class="bg-white rounded-2xl border ${allDone ? "border-emerald-200" : "border-stone-200"} p-4 shadow-sm space-y-2.5">
                  <div class="flex justify-between items-start gap-2">
                    <div>
                      <h4 class="text-sm font-bold ${allDone ? "text-emerald-700" : "text-stone-800"}">${escapeHtml(ex.name)} ${allDone ? "✓" : ""}</h4>
                      ${ex.cue ? `<p class="text-[11px] text-stone-500 mt-0.5 leading-snug">${escapeHtml(ex.cue)}</p>` : ""}
                      <p class="text-[10px] text-stone-400 mt-0.5">${escapeHtml(ex.lastHint)}</p>
                    </div>
                    ${ex.restSec ? `<button data-rest="${ex.restSec}" class="text-[10px] font-bold bg-rose-50 text-rose-600 px-2 py-1 rounded-full shrink-0">${ex.restSec}s rest</button>` : ""}
                  </div>
                  <div class="space-y-1.5">
                    <div class="grid grid-cols-12 text-[9px] font-bold uppercase text-stone-400 px-1">
                      <span class="col-span-2">Set</span>
                      <span class="col-span-4 text-center">Weight (lbs)</span>
                      <span class="col-span-4 text-center">Reps</span>
                      <span class="col-span-2 text-right">Done</span>
                    </div>
                    ${ex.sets
                      .map(
                        (s, sIdx) => `
                        <div class="grid grid-cols-12 items-center gap-1.5 ${s.done ? "opacity-60" : ""}">
                          <span class="col-span-2 text-xs font-bold text-stone-500 pl-1">${sIdx + 1}</span>
                          <input data-ex="${eIdx}" data-set="${sIdx}" data-field="weight" type="number" inputmode="decimal" placeholder="lbs" value="${escapeHtml(s.weight)}" class="col-span-4 bg-stone-50 border border-stone-200 rounded-lg py-2 px-2 text-sm text-center font-semibold">
                          <input data-ex="${eIdx}" data-set="${sIdx}" data-field="reps" placeholder="reps" value="${escapeHtml(s.reps)}" class="col-span-4 bg-stone-50 border border-stone-200 rounded-lg py-2 px-2 text-sm text-center font-semibold">
                          <div class="col-span-2 flex justify-end">
                            <input data-ex-done="${eIdx}" data-set-done="${sIdx}" type="checkbox" ${s.done ? "checked" : ""} class="w-6 h-6 accent-emerald-600 rounded cursor-pointer">
                          </div>
                        </div>
                      `
                      )
                      .join("")}
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        <div class="flex-none bg-white border-t border-stone-200 p-4 pb-safe">
          <button id="ws-finish" class="w-full bg-stone-800 text-white py-3.5 rounded-xl font-bold text-sm shadow-sm active:bg-stone-600">
            Complete Workout
          </button>
        </div>
      </div>
    `;

    document.getElementById("ws-cancel").onclick = () => {
      clearInterval(restInterval);
      root.innerHTML = "";
    };

    const startRestTimer = (secs) => {
      clearInterval(restInterval);
      let left = secs;
      const btn = document.getElementById("ws-timer-btn");
      if (!btn) return;
      btn.textContent = `${left}s`;
      btn.className = "text-[10px] font-bold bg-rose-500 text-white px-2.5 py-1.5 rounded-full";
      restInterval = setInterval(() => {
        left -= 1;
        if (!document.getElementById("ws-timer-btn")) return clearInterval(restInterval);
        if (left <= 0) {
          clearInterval(restInterval);
          btn.textContent = "Go! ✓";
          btn.className = "text-[10px] font-bold bg-emerald-500 text-white px-2.5 py-1.5 rounded-full";
          showToast("Rest done — next set!");
        } else {
          btn.textContent = `${left}s`;
        }
      }, 1000);
    };

    document.getElementById("ws-timer-btn").onclick = () => startRestTimer(60);
    root.querySelectorAll("[data-rest]").forEach((btn) => {
      btn.onclick = () => startRestTimer(Number(btn.dataset.rest) || 60);
    });

    root.querySelectorAll("[data-field]").forEach((inp) => {
      inp.oninput = () => {
        sessionExercises[Number(inp.dataset.ex)].sets[Number(inp.dataset.set)][inp.dataset.field] = inp.value;
      };
    });

    root.querySelectorAll("[data-ex-done]").forEach((cb) => {
      cb.onchange = () => {
        const eIdx = Number(cb.dataset.exDone);
        const sIdx = Number(cb.dataset.setDone);
        sessionExercises[eIdx].sets[sIdx].done = cb.checked;
        renderSession();
      };
    });

    document.getElementById("ws-finish").onclick = () => {
      clearInterval(restInterval);
      const elapsedMin = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
      openFinishSheet(template, sessionExercises, elapsedMin);
    };
  }

  renderSession();
}

function openFinishSheet(template, sessionExercises, elapsedMin) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4 pb-safe text-center">
        <div class="text-3xl">🎉</div>
        <div>
          <h3 class="text-lg font-bold text-stone-800">Workout Complete!</h3>
          <p class="text-xs text-stone-400 mt-0.5">${escapeHtml(template.name)} • Week ${activeWeek}</p>
        </div>
        <input id="wf-shot-input" type="file" accept="image/*" class="hidden">
        <button type="button" id="wf-scan-shot" class="w-full py-2.5 px-3 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 flex items-center justify-center gap-2 active:bg-stone-100">
          <svg class="w-4 h-4 text-rose-500" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
          <span id="wf-scan-label">Scan Apple Watch Screenshot</span>
        </button>
        <div class="grid grid-cols-2 gap-3 text-left">
          <div>
            <label class="block text-[10px] font-bold uppercase text-stone-400 mb-1">Minutes (Watch)</label>
            <input id="wf-min" type="number" inputmode="numeric" value="${elapsedMin}" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm font-bold">
          </div>
          <div>
            <label class="block text-[10px] font-bold uppercase text-stone-400 mb-1">Active Cal (Optional)</label>
            <input id="wf-cal" type="number" inputmode="numeric" placeholder="e.g. 240" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm font-bold">
          </div>
        </div>
        <textarea id="wf-notes" rows="2" placeholder="How did it feel? PRs, soreness, notes…" class="w-full bg-stone-50 border border-stone-200 rounded-lg p-3 text-sm resize-none text-left"></textarea>
        <button id="wf-save" class="w-full bg-emerald-600 text-white py-3.5 rounded-xl font-bold text-sm shadow">Save to Journal</button>
      </div>
    </div>
  `;

  const shotInput = document.getElementById("wf-shot-input");
  const scanBtn = document.getElementById("wf-scan-shot");
  const scanLbl = document.getElementById("wf-scan-label");
  if (scanBtn && shotInput) {
    scanBtn.onclick = () => shotInput.click();
    shotInput.onchange = async () => {
      const file = shotInput.files?.[0];
      if (!file) return;
      scanBtn.disabled = true;
      if (scanLbl) scanLbl.textContent = "Reading screenshot…";
      try {
        const dataUrl = await compressImageFile(file, 960, 0.8);
        const { mimeType, base64Data } = dataUrlToInlineData(dataUrl);
        const stats = await aiScanWorkoutShot({ base64Data, mimeType });
        if (stats?.durationMin) document.getElementById("wf-min").value = String(stats.durationMin);
        const calVal = stats?.activeCalories ?? stats?.totalCalories;
        if (calVal) document.getElementById("wf-cal").value = String(calVal);
        if (stats?.summary) {
          const notesEl = document.getElementById("wf-notes");
          notesEl.value = notesEl.value.trim() ? `${notesEl.value.trim()} • ${stats.summary}` : stats.summary;
        }
        showToast("Watch stats filled in!");
      } catch (err) {
        showToast(err && err.message ? err.message : "Could not read screenshot");
      } finally {
        scanBtn.disabled = false;
        if (scanLbl) scanLbl.textContent = "Scan Apple Watch Screenshot";
        shotInput.value = "";
      }
    };
  }

  document.getElementById("wf-save").onclick = async () => {
    const cleanExercises = sessionExercises.map((ex) => ({
      name: ex.name,
      sets: ex.sets.map((s) => ({
        weight: s.weight || "",
        reps: s.reps || "",
        done: !!s.done
      }))
    }));
    await saveWorkoutLog({
      date: toLocalDateKey(),
      templateId: template.id,
      programWeek: activeWeek,
      name: template.name,
      focus: template.focus || "",
      durationMin: document.getElementById("wf-min").value,
      calories: document.getElementById("wf-cal").value,
      notes: document.getElementById("wf-notes").value,
      exercises: cleanExercises
    });
    root.innerHTML = "";
    await refreshMoveData();
    showToast("Saved to your journal!");
  };
}

function openTemplateEditor(template, week, order) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const savedExercises = getSavedExercises();
  const rows = (template?.exercises || []).map((e) => ({
    name: String(e.name || ""),
    sets: String(e.sets || 3),
    reps: String(e.reps || "10"),
    restSec: Number(e.restSec) || 60,
    cue: String(e.cue || "")
  }));

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-stone-800">${template ? "Edit Workout" : "New Workout"} (Week ${week})</h3>
          <button id="wt-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
        </div>
        <input id="wt-name" value="${escapeHtml(template?.name || "")}" placeholder="Workout Name (e.g. Arm Day)" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">
        <input id="wt-focus" value="${escapeHtml(template?.focus || "")}" placeholder="Focus (e.g. Shoulders & Arms)" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-lg">

        <div class="bg-stone-50 border border-stone-200 rounded-xl overflow-hidden">
          <div class="grid grid-cols-12 gap-1.5 px-3 py-2 border-b border-stone-200/70 text-[9px] font-bold uppercase tracking-wider text-stone-400">
            <span class="col-span-6">Exercise</span>
            <span class="col-span-2 text-center">Sets</span>
            <span class="col-span-3 text-center">Reps</span>
            <span class="col-span-1"></span>
          </div>
          <div id="wt-ex-rows" class="divide-y divide-stone-200/60"></div>
          <button type="button" id="wt-add-ex" class="w-full py-2.5 text-xs font-bold text-stone-600 bg-white border-t border-stone-200/70 active:bg-stone-50">
            + Add Exercise
          </button>
        </div>

        <div class="flex gap-2 pt-1">
          ${template ? `<button id="wt-del" class="flex-1 bg-red-50 text-red-600 font-bold py-3 rounded-xl text-sm">Delete</button>` : ""}
          <button id="wt-save" class="flex-1 bg-stone-800 text-white font-bold py-3 rounded-xl text-sm">Save Workout</button>
        </div>
      </div>
    </div>
  `;

  const syncRowsFromDom = () => {
    const container = document.getElementById("wt-ex-rows");
    if (!container) return;
    container.querySelectorAll("[data-wt-row]").forEach((rowEl) => {
      const idx = Number(rowEl.dataset.wtRow);
      if (!rows[idx]) return;
      rows[idx].sets = rowEl.querySelector("[data-wt-f='sets']")?.value || rows[idx].sets;
      rows[idx].reps = rowEl.querySelector("[data-wt-f='reps']")?.value || rows[idx].reps;
    });
  };

  const renderRows = () => {
    const container = document.getElementById("wt-ex-rows");
    if (!container) return;
    if (!rows.length) {
      container.innerHTML = `<div class="px-3 py-4 text-xs text-stone-400 italic text-center">Tap + Add Exercise to search &amp; add</div>`;
      return;
    }
    container.innerHTML = rows
      .map(
        (ex, idx) => `
        <div data-wt-row="${idx}" class="grid grid-cols-12 gap-1.5 items-center px-2 py-2 bg-white">
          <button type="button" data-wt-edit="${idx}" class="col-span-6 text-left min-w-0 px-1 py-1 active:opacity-60">
            <div class="text-xs font-semibold text-stone-800 truncate">${escapeHtml(ex.name)}</div>
            ${ex.cue ? `<div class="text-[10px] text-stone-400 truncate">${escapeHtml(ex.cue)}</div>` : ""}
          </button>
          <input data-wt-f="sets" type="number" inputmode="numeric" value="${escapeHtml(ex.sets)}" placeholder="3" class="col-span-2 bg-stone-50 border border-stone-200 rounded-lg px-1 py-2 text-xs text-center font-semibold min-w-0">
          <input data-wt-f="reps" value="${escapeHtml(ex.reps)}" placeholder="10–12" class="col-span-3 bg-stone-50 border border-stone-200 rounded-lg px-1 py-2 text-xs text-center font-semibold min-w-0">
          <button type="button" data-wt-rm="${idx}" class="col-span-1 text-stone-300 hover:text-red-500 text-sm font-bold leading-none text-center" aria-label="Remove">×</button>
        </div>
      `
      )
      .join("");

    container.querySelectorAll("[data-wt-edit]").forEach((btn) => {
      btn.onclick = () => {
        syncRowsFromDom();
        const idx = Number(btn.dataset.wtEdit);
        openExercisePicker({
          savedExercises,
          initial: rows[idx],
          onPick: (picked) => {
            rows[idx] = { ...picked, sets: String(picked.sets) };
            renderRows();
          }
        });
      };
    });

    container.querySelectorAll("[data-wt-rm]").forEach((btn) => {
      btn.onclick = () => {
        syncRowsFromDom();
        rows.splice(Number(btn.dataset.wtRm), 1);
        renderRows();
      };
    });
  };
  renderRows();

  document.getElementById("wt-add-ex").onclick = () => {
    syncRowsFromDom();
    openExercisePicker({
      savedExercises,
      onPick: (picked) => {
        rows.push({ ...picked, sets: String(picked.sets) });
        renderRows();
      }
    });
  };

  const close = () => { root.innerHTML = ""; };
  document.getElementById("wt-close").onclick = close;

  if (template) {
    document.getElementById("wt-del").onclick = async () => {
      const ok = await confirmAction({ title: "Delete Workout", message: `Delete "${template.name}"?` });
      if (!ok) return;
      close();
      await deleteWorkoutTemplate(template.id);
      await refreshMoveData();
      showToast("Deleted");
    };
  }

  document.getElementById("wt-save").onclick = async () => {
    syncRowsFromDom();
    const name = document.getElementById("wt-name").value.trim();
    if (!name) return showToast("Workout name required");
    const exercises = rows
      .map((r) => ({
        name: String(r.name || "").trim(),
        sets: Math.max(1, parseInt(r.sets, 10) || 3),
        reps: String(r.reps || "10").trim() || "10",
        restSec: Number(r.restSec) || 60,
        cue: String(r.cue || "").trim()
      }))
      .filter((r) => r.name);

    const focus = document.getElementById("wt-focus").value.trim();
    close();
    await saveWorkoutTemplate(template?.id || null, {
      week,
      order: template?.order || order,
      name,
      focus,
      exercises
    });
    await refreshMoveData();
    showToast("Workout saved");
  };
}

function openLogDetailModal(log) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  const exHtml = (log.exercises || [])
    .map(
      (ex) => `
      <div class="py-2 border-b border-stone-100 last:border-0">
        <div class="text-xs font-bold text-stone-800">${escapeHtml(ex.name)}</div>
        <div class="text-[11px] text-stone-500 mt-0.5">
          ${(ex.sets || []).map((s, i) => `Set ${i + 1}: ${s.weight ? `${s.weight} lbs × ` : ""}${s.reps}`).join(" • ")}
        </div>
      </div>
    `
    )
    .join("");

  root.innerHTML = `
    <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl p-5 w-full max-w-sm shadow-2xl max-h-[80vh] flex flex-col">
        <div class="flex justify-between items-start pb-3 border-b border-stone-100">
          <div>
            <h3 class="font-bold text-stone-800">${escapeHtml(log.name)}</h3>
            <p class="text-[10px] text-stone-400">${escapeHtml(log.date)} • Week ${log.programWeek || 1}${log.durationMin ? ` • ${log.durationMin}m` : ""}${log.calories ? ` • ${log.calories} cal` : ""}</p>
          </div>
          <button id="ld-close" class="p-1.5 text-stone-400">✕</button>
        </div>
        <div class="flex-grow overflow-y-auto py-2">${exHtml}</div>
        ${log.notes ? `<p class="text-xs italic text-stone-500 pt-2 border-t border-stone-100">"${escapeHtml(log.notes)}"</p>` : ""}
        <button id="ld-del" class="mt-3 text-xs font-bold text-red-400 py-2">Delete Log</button>
      </div>
    </div>
  `;

  document.getElementById("ld-close").onclick = () => { root.innerHTML = ""; };
  document.getElementById("ld-del").onclick = async () => {
    const ok = await confirmAction({ title: "Delete Log", message: "Remove this workout from history?" });
    if (!ok) return;
    root.innerHTML = "";
    await deleteWorkoutLog(log.id);
    await refreshMoveData();
    showToast("Log removed");
  };
}

