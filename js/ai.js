// Life OS AI client — calls Kari's private Apps Script Gemini relay (zero API keys in GitHub!).
// Authenticates every request using the signed-in user's Firebase ID token.
import { auth } from "./firebase.js";

// Updated right after `clasp deploy` publishes the AI relay web app URL.
export const AI_RELAY_URL = "https://script.google.com/macros/s/AKfycbzHfTN2GpHkF55WTukrqQOHNAAJ0opXuf6l1xvrJT6K9Eo7bVREBamLoZQekD7_F-AV/exec";

async function callAiRelay(action, payload = {}) {
  if (!AI_RELAY_URL) {
    throw new Error("AI relay URL is not configured yet.");
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in first.");
  }
  const idToken = await user.getIdToken();

  // text/plain avoids CORS OPTIONS preflight which Apps Script Web Apps do not answer.
  const res = await fetch(AI_RELAY_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, idToken, ...payload })
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("AI relay returned an unexpected response.");
  }
  if (!json.ok) {
    throw new Error(json.error || "AI request failed.");
  }
  return json;
}

export async function aiCleanSteps(rawText) {
  const res = await callAiRelay("cleanSteps", { rawText });
  return res.steps || [];
}

export async function aiParseRecipe({ base64Data = "", mimeType = "", text = "", url = "" }) {
  const res = await callAiRelay("parseRecipe", { base64Data, mimeType, text, url });
  return res.recipe;
}

export async function aiScanPantryItem({ base64Data, mimeType }) {
  const res = await callAiRelay("scanPantryItem", { base64Data, mimeType });
  return res.item;
}

export async function aiPlanWeek({ inStock = [], recipes = [] }) {
  const res = await callAiRelay("planWeek", { inStock, recipes });
  return res.suggestions || [];
}

export async function aiGenerateWorkout({ prompt, durationMin = 35 }) {
  const res = await callAiRelay("generateWorkout", { prompt, durationMin });
  return res.workout;
}

export async function aiGenerateProgram({ prompt, weeks = 4, daysPerWeek = 3 }) {
  const res = await callAiRelay("generateProgram", { prompt, weeks, daysPerWeek });
  return res.program;
}

export async function aiScanWorkoutShot({ base64Data, mimeType }) {
  const res = await callAiRelay("scanWorkoutShot", { base64Data, mimeType });
  return res.stats;
}

export function dataUrlToInlineData(dataUrl) {
  const [meta, base64Data] = String(dataUrl || "").split(",");
  const mimeMatch = meta && meta.match(/data:([^;]+);/);
  return {
    mimeType: mimeMatch ? mimeMatch[1] : "image/jpeg",
    base64Data: base64Data || ""
  };
}

