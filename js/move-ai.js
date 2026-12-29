// Modular AI Workout & Saved Programs Library UI for Life OS Move tab
// Calm stone/rose aesthetic + crisp outline SVG icons (zero emojis in buttons).
import { aiGenerateWorkout, aiGenerateProgram } from "./ai.js";
import { getWorkoutPrograms, saveWorkoutProgram, deleteWorkoutProgram } from "./db.js";
import { STRONG_COMEBACK_PROGRAM } from "./program-data.js";
import { escapeHtml, confirmAction, showToast } from "./ui.js";

export const BUILTIN_STRONG_COMEBACK = {
  id: "builtin-strong-comeback",
  name: "Strong Comeback",
  subtitle: "4 weeks • 4 days/wk • Dumbbells, cables & machines • Shoulder-safe",
  weeks: 4,
  isBuiltIn: true,
  workouts: STRONG_COMEBACK_PROGRAM
};

function attachDictate(btnId, labelId, textareaId) {
  document.getElementById(btnId)?.addEventListener("click", () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      document.getElementById(textareaId)?.focus();
      showToast("Tap the mic on your phone keyboard to dictate!");
      return;
    }
    const labelEl = document.getElementById(labelId);
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    if (labelEl) labelEl.textContent = "Listening…";
    rec.onresult = (evt) => {
      const text = evt.results[0][0].transcript.trim();
      const ta = document.getElementById(textareaId);
      if (ta && text) {
        ta.value = ta.value.trim() ? `${ta.value.trim()} ${text}` : text;
      }
    };
    rec.onend = () => { if (labelEl) labelEl.textContent = "Dictate"; };
    rec.onerror = () => {
      if (labelEl) labelEl.textContent = "Dictate";
      showToast("Try the mic on your phone keyboard!");
    };
    rec.start();
  });
}

// 1. On-the-Fly Quick AI Workout Generator
export function openAiQuickWorkout({ activeWeek, onStartNow, onSaveToWeek }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  let durationMin = 30;
  let promptText = "";
  let generated = null;
  let loading = false;
  let errorMsg = "";

  const close = () => { root.innerHTML = ""; };

  const render = () => {
    let bodyHtml = "";
    if (loading) {
      bodyHtml = `
        <div class="py-10 text-center space-y-2">
          <p class="text-sm font-bold text-stone-700">Building your workout…</p>
          <p class="text-xs text-stone-400">Tailoring ${durationMin} min to your request</p>
        </div>
      `;
    } else if (generated) {
      const exRows = (generated.exercises || [])
        .map(
          (ex) => `
          <div class="py-2 border-b border-stone-100 last:border-0">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-stone-800">${escapeHtml(ex.name)}</span>
              <span class="text-[11px] font-semibold text-stone-500 shrink-0">${escapeHtml(String(ex.sets || 3))} × ${escapeHtml(String(ex.reps || "10"))}</span>
            </div>
            ${ex.cue ? `<p class="text-[10px] text-stone-400 mt-0.5 leading-snug">${escapeHtml(ex.cue)}</p>` : ""}
          </div>
        `
        )
        .join("");
      bodyHtml = `
        <div class="space-y-3">
          <div class="bg-stone-50 border border-stone-200 rounded-xl p-3.5">
            <div class="text-sm font-bold text-stone-800">${escapeHtml(generated.name || "Quick Workout")}</div>
            ${generated.focus ? `<div class="text-[11px] text-stone-500 mt-0.5">${escapeHtml(generated.focus)}</div>` : ""}
            <div class="mt-2 pt-1">${exRows}</div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" id="aqw-save-wk" class="bg-white text-stone-700 border border-stone-200 py-3 rounded-xl text-xs font-bold">Save to Wk ${activeWeek}</button>
            <button type="button" id="aqw-start" class="bg-stone-800 text-white py-3 rounded-xl text-xs font-bold">Start Now</button>
          </div>
          <button type="button" id="aqw-redo" class="w-full py-2 text-[11px] font-bold text-stone-400">Adjust / Try Another</button>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="space-y-3">
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="text-[9px] font-bold uppercase text-stone-400">What do you feel like doing?</label>
              <button type="button" id="aqw-dictate" class="inline-flex items-center gap-1 text-[10px] font-bold text-stone-500 bg-stone-100 border border-stone-200 px-2 py-1 rounded-md active:bg-stone-200">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"></path><path d="M19 10v2a7 7 0 01-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                <span id="aqw-dictate-label">Dictate</span>
              </button>
            </div>
            <textarea id="aqw-prompt" rows="3" placeholder="e.g. At the gym with dumbbells, want upper body + core and a quick sweat…" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-xl resize-none">${escapeHtml(promptText)}</textarea>
          </div>
          <div>
            <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1.5">Time</label>
            <div class="grid grid-cols-4 gap-1.5">
              ${[20, 30, 45, 60]
                .map(
                  (m) => `
                  <button type="button" data-aqw-min="${m}" class="py-2 rounded-xl text-xs font-bold border ${durationMin === m ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">${m}m</button>
                `
                )
                .join("")}
            </div>
          </div>
          ${errorMsg ? `<div class="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">${escapeHtml(errorMsg)}</div>` : ""}
          <button type="button" id="aqw-go" class="w-full bg-stone-800 text-white py-3 rounded-xl text-sm font-bold active:bg-stone-700">Build Workout</button>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800">Quick AI Workout</h3>
            <button type="button" id="aqw-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    document.getElementById("aqw-close").onclick = close;
    attachDictate("aqw-dictate", "aqw-dictate-label", "aqw-prompt");

    root.querySelectorAll("[data-aqw-min]").forEach((btn) => {
      btn.onclick = () => {
        promptText = document.getElementById("aqw-prompt")?.value || promptText;
        durationMin = Number(btn.dataset.aqwMin);
        render();
      };
    });

    document.getElementById("aqw-go")?.addEventListener("click", async () => {
      promptText = document.getElementById("aqw-prompt")?.value.trim() || "";
      if (!promptText) return showToast("Tell me what kind of workout you want!");
      errorMsg = "";
      loading = true;
      render();
      try {
        generated = await aiGenerateWorkout({ prompt: promptText, durationMin });
      } catch (err) {
        errorMsg = err && err.message ? err.message : "Could not build workout.";
      } finally {
        loading = false;
        render();
      }
    });

    document.getElementById("aqw-redo")?.addEventListener("click", () => {
      generated = null;
      render();
    });

    document.getElementById("aqw-start")?.addEventListener("click", () => {
      const w = generated;
      close();
      onStartNow(w);
    });

    document.getElementById("aqw-save-wk")?.addEventListener("click", async () => {
      const w = generated;
      close();
      await onSaveToWeek(w);
    });
  };

  render();
}

// 2. Alive-by-Whitney–style Saved Programs Library
export async function openProgramsLibrary({ activeMeta, hasTemplates, onStartProgram, onEndProgram }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  let customPrograms = [];
  let loading = true;

  const close = () => { root.innerHTML = ""; };

  const render = () => {
    const allPrograms = [BUILTIN_STRONG_COMEBACK, ...customPrograms];
    const activeId = activeMeta?.id || (hasTemplates ? BUILTIN_STRONG_COMEBACK.id : "");

    const cardsHtml = allPrograms
      .map((p) => {
        const isActive = activeId === p.id;
        const wkCount = Number(p.weeks) || 1;
        const count = Array.isArray(p.workouts) ? p.workouts.length : 0;
        return `
          <div class="border ${isActive ? "border-emerald-300 bg-emerald-50/40" : "border-stone-200 bg-stone-50"} rounded-xl p-3.5 space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h4 class="text-sm font-bold text-stone-800 truncate">${escapeHtml(p.name)}</h4>
                  ${isActive ? `<span class="text-[9px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full shrink-0">Active</span>` : ""}
                </div>
                ${p.subtitle ? `<p class="text-[11px] text-stone-500 mt-0.5 leading-snug">${escapeHtml(p.subtitle)}</p>` : ""}
                <p class="text-[10px] text-stone-400 mt-1">${wkCount} week${wkCount === 1 ? "" : "s"} • ${count} workout${count === 1 ? "" : "s"}</p>
              </div>
              ${!p.isBuiltIn && !isActive ? `<button type="button" data-pl-del="${escapeHtml(p.id)}" data-pl-name="${escapeHtml(p.name)}" class="text-stone-300 hover:text-red-500 p-1 text-base leading-none shrink-0" aria-label="Delete program">×</button>` : ""}
            </div>
            ${
              isActive
                ? `<button type="button" id="pl-end" class="w-full bg-white text-stone-600 border border-stone-200 py-2 rounded-lg text-xs font-bold">End Program</button>`
                : `<button type="button" data-pl-start="${escapeHtml(p.id)}" class="w-full bg-stone-800 text-white py-2 rounded-lg text-xs font-bold">${activeId ? "Switch to This Program" : "Start Program"}</button>`
            }
          </div>
        `;
      })
      .join("");

    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800">Programs</h3>
            <button type="button" id="pl-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          <button type="button" id="pl-build-ai" class="w-full bg-stone-800 text-white py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:bg-stone-700">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"></path></svg>
            <span>Build New Program (AI)</span>
          </button>
          ${loading ? `<div class="py-6 text-center text-xs text-stone-400">Loading library…</div>` : `<div class="space-y-2.5">${cardsHtml}</div>`}
          <p class="text-[10px] text-center text-stone-400">Ending or switching a program always keeps your completed History safe.</p>
        </div>
      </div>
    `;

    document.getElementById("pl-close").onclick = close;
    document.getElementById("pl-build-ai").onclick = () => {
      openAiProgramBuilder({
        onBack: () => openProgramsLibrary({ activeMeta, hasTemplates, onStartProgram, onEndProgram }),
        onSaved: async (prog) => {
          close();
          await onStartProgram(prog);
        }
      });
    };

    document.getElementById("pl-end")?.addEventListener("click", async () => {
      const ok = await confirmAction({
        title: "End Current Program",
        message: "Clear active weekly workouts so you can pick a new program? (Your completed History stays safe!)",
        confirmText: "End Program",
        destructive: false
      });
      if (!ok) return;
      close();
      await onEndProgram();
    });

    root.querySelectorAll("[data-pl-start]").forEach((btn) => {
      btn.onclick = async () => {
        const prog = allPrograms.find((p) => p.id === btn.dataset.plStart);
        if (!prog) return;
        if (activeId) {
          const ok = await confirmAction({
            title: `Start ${prog.name}?`,
            message: "End your current program and switch to this one? (Your completed History stays safe!)",
            confirmText: "Switch Program",
            destructive: false
          });
          if (!ok) return;
        }
        close();
        await onStartProgram(prog);
      };
    });

    root.querySelectorAll("[data-pl-del]").forEach((btn) => {
      btn.onclick = async () => {
        const ok = await confirmAction({
          title: "Delete Program",
          message: `Remove "${btn.dataset.plName}" from your library?`
        });
        if (!ok) return;
        await deleteWorkoutProgram(btn.dataset.plDel);
        customPrograms = await getWorkoutPrograms();
        render();
        showToast("Program removed");
      };
    });
  };

  render();
  try {
    customPrograms = await getWorkoutPrograms();
  } catch {
    customPrograms = [];
  }
  loading = false;
  render();
}

// 3. AI Multi-Week Program Builder
export function openAiProgramBuilder({ onBack, onSaved }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  let weeks = 4;
  let daysPerWeek = 3;
  let promptText = "";
  let loading = false;
  let errorMsg = "";

  const close = () => { root.innerHTML = ""; };

  const render = () => {
    root.innerHTML = `
      <div class="fixed inset-0 bg-stone-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-5 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto pb-safe space-y-3.5">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-stone-800">Build New Program</h3>
            <button type="button" id="apb-close" class="p-2 bg-stone-100 rounded-full text-stone-500">✕</button>
          </div>
          ${
            loading
              ? `
              <div class="py-10 text-center space-y-2">
                <p class="text-sm font-bold text-stone-700">Designing your ${weeks}-week program…</p>
                <p class="text-xs text-stone-400">This usually takes 10–15 seconds</p>
              </div>
              `
              : `
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[9px] font-bold uppercase text-stone-400">Goal &amp; vibe</label>
                  <button type="button" id="apb-dictate" class="inline-flex items-center gap-1 text-[10px] font-bold text-stone-500 bg-stone-100 border border-stone-200 px-2 py-1 rounded-md active:bg-stone-200">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"></path><path d="M19 10v2a7 7 0 01-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                    <span id="apb-dictate-label">Dictate</span>
                  </button>
                </div>
                <textarea id="apb-prompt" rows="3" placeholder="e.g. Sculpt &amp; fat loss, glutes + upper body, dumbbells &amp; machines, 40 min workouts…" class="w-full bg-stone-50 border border-stone-200 p-3 text-sm rounded-xl resize-none">${escapeHtml(promptText)}</textarea>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1.5">Weeks</label>
                  <div class="grid grid-cols-3 gap-1">
                    ${[2, 3, 4]
                      .map((w) => `<button type="button" data-apb-wk="${w}" class="py-2 rounded-lg text-xs font-bold border ${weeks === w ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">${w}</button>`)
                      .join("")}
                  </div>
                </div>
                <div>
                  <label class="block text-[9px] font-bold uppercase text-stone-400 mb-1.5">Days / week</label>
                  <div class="grid grid-cols-2 gap-1">
                    ${[3, 4]
                      .map((d) => `<button type="button" data-apb-days="${d}" class="py-2 rounded-lg text-xs font-bold border ${daysPerWeek === d ? "bg-stone-800 text-white border-stone-800" : "bg-stone-100 text-stone-600 border-stone-200"}">${d}</button>`)
                      .join("")}
                  </div>
                </div>
              </div>
              ${errorMsg ? `<div class="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">${escapeHtml(errorMsg)}</div>` : ""}
              <div class="flex gap-2">
                <button type="button" id="apb-back" class="px-4 py-3 rounded-xl text-xs font-bold bg-stone-100 text-stone-600">Back</button>
                <button type="button" id="apb-go" class="flex-grow bg-stone-800 text-white py-3 rounded-xl text-sm font-bold">Build &amp; Start</button>
              </div>
              `
          }
        </div>
      </div>
    `;

    document.getElementById("apb-close").onclick = close;
    document.getElementById("apb-back")?.addEventListener("click", () => { if (onBack) onBack(); });
    attachDictate("apb-dictate", "apb-dictate-label", "apb-prompt");

    root.querySelectorAll("[data-apb-wk]").forEach((b) => {
      b.onclick = () => {
        promptText = document.getElementById("apb-prompt")?.value || promptText;
        weeks = Number(b.dataset.apbWk);
        render();
      };
    });
    root.querySelectorAll("[data-apb-days]").forEach((b) => {
      b.onclick = () => {
        promptText = document.getElementById("apb-prompt")?.value || promptText;
        daysPerWeek = Number(b.dataset.apbDays);
        render();
      };
    });

    document.getElementById("apb-go")?.addEventListener("click", async () => {
      promptText = document.getElementById("apb-prompt")?.value.trim() || "";
      if (!promptText) return showToast("Describe your program goal first!");
      errorMsg = "";
      loading = true;
      render();
      try {
        const prog = await aiGenerateProgram({ prompt: promptText, weeks, daysPerWeek });
        const savedId = await saveWorkoutProgram(null, prog);
        showToast(`Saved "${prog.name}"!`);
        await onSaved({ id: savedId, ...prog });
      } catch (err) {
        errorMsg = err && err.message ? err.message : "Could not build program.";
        loading = false;
        render();
      }
    });
  };

  render();
}
