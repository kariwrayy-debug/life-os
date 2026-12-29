import {
  auth,
  signInWithGoogle,
  completeRedirectIfNeeded,
  signOutUser,
  onAuthStateChanged
} from "./firebase.js";
import { loadHomeView } from "./views/home.js";
import { loadCleanView } from "./views/clean.js";
import { loadLifeView } from "./views/life.js";
import { loadMoveView } from "./views/move.js";
import { loadMealsView } from "./views/meals.js";
import { showToast } from "./ui.js";

const VIEWS = ["home", "clean", "life", "move", "meals"];
const scrollMemory = { home: 0, clean: 0, life: 0, move: 0, meals: 0 };
let currentView = "home";
let appInitialized = false;

export function navTo(viewName) {
  if (!VIEWS.includes(viewName)) return;
  const scroller = document.getElementById("main-scroll");
  if (scroller) {
    scrollMemory[currentView] = scroller.scrollTop;
  }

  currentView = viewName;

  VIEWS.forEach((tab) => {
    const viewEl = document.getElementById(`view-${tab}`);
    const navEl = document.getElementById(`nav-${tab}`);
    const isActive = tab === viewName;

    if (viewEl) viewEl.classList.toggle("hidden", !isActive);
    if (navEl) {
      navEl.classList.toggle("text-stone-800", isActive);
      navEl.classList.toggle("text-stone-400", !isActive);
    }
  });

  if (scroller) scroller.scrollTop = scrollMemory[viewName] || 0;

  if (viewName === "home") loadHomeView();
  else if (viewName === "clean") loadCleanView();
  else if (viewName === "life") loadLifeView();
  else if (viewName === "move") loadMoveView();
  else if (viewName === "meals") loadMealsView();
}

function showAuthGate(errorMsg = "") {
  document.getElementById("boot-screen")?.classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("app-shell").classList.add("hidden");
  const errEl = document.getElementById("auth-error");
  if (errEl) {
    errEl.textContent = errorMsg;
    errEl.classList.toggle("hidden", !errorMsg);
  }
}

function showAppShell(user) {
  document.getElementById("boot-screen")?.classList.add("hidden");
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");

  const avatarEl = document.getElementById("user-initial");
  if (avatarEl && user) {
    avatarEl.textContent = (user.displayName || user.email || "K").charAt(0).toUpperCase();
    avatarEl.title = `Signed in as ${user.email} — tap to sign out`;
  }

  if (!appInitialized) {
    appInitialized = true;
    navTo("home");
  }
}

function wireShellControls() {
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navTo(btn.dataset.nav));
  });

  const signInBtn = document.getElementById("btn-google-signin");
  if (signInBtn) {
    signInBtn.addEventListener("click", async () => {
      signInBtn.disabled = true;
      signInBtn.textContent = "Signing in…";
      try {
        await signInWithGoogle();
      } catch (err) {
        console.error(err);
        const msg = err?.code === "auth/unauthorized-domain"
          ? "Add kariwrayy-debug.github.io under Firebase → Authentication → Settings → Authorized domains."
          : (err?.message || "Could not sign in.");
        showAuthGate(msg);
      } finally {
        signInBtn.disabled = false;
        signInBtn.textContent = "Sign in with Google";
      }
    });
  }

  const userBtn = document.getElementById("btn-user-menu");
  if (userBtn) {
    userBtn.addEventListener("click", async () => {
      const email = auth.currentUser?.email || "";
      if (window.confirm(`Signed in as ${email}\n\nSign out?`)) {
        appInitialized = false;
        await signOutUser();
        showToast("Signed out");
      }
    });
  }
}

// Register service worker for standalone offline-capable PWA
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

wireShellControls();
completeRedirectIfNeeded();

onAuthStateChanged(auth, (user) => {
  if (user) showAppShell(user);
  else showAuthGate();
});
