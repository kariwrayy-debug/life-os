// Shared UI utilities: safe HTML escaping, toast, confirm modal, scroll preservation.

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let toastTimer = null;
export function showToast(message, duration = 2200) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), duration);
}

let confirmResolver = null;
export function confirmAction({ title = "Are you sure?", message = "", confirmText = "Delete", destructive = true } = {}) {
  const modal = document.getElementById("confirm-modal");
  const titleEl = document.getElementById("confirm-title");
  const msgEl = document.getElementById("confirm-message");
  const okBtn = document.getElementById("confirm-ok-btn");
  const cancelBtn = document.getElementById("confirm-cancel-btn");

  if (!modal || !titleEl || !msgEl || !okBtn || !cancelBtn) {
    return Promise.resolve(window.confirm(message || title));
  }

  titleEl.textContent = title;
  msgEl.textContent = message;
  okBtn.textContent = confirmText;
  okBtn.className = destructive
    ? "flex-1 px-4 py-2.5 text-sm font-bold text-red-500 rounded-lg active:bg-stone-100"
    : "flex-1 px-4 py-2.5 text-sm font-bold text-emerald-600 rounded-lg active:bg-stone-100";

  modal.classList.remove("hidden");

  return new Promise((resolve) => {
    confirmResolver = resolve;
    const cleanup = (result) => {
      modal.classList.add("hidden");
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      if (confirmResolver) {
        const r = confirmResolver;
        confirmResolver = null;
        r(result);
      }
    };
    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
  });
}

// Preserves #main-scroll scrollTop and window.scrollY across state re-renders.
export function preserveScroll(renderFn) {
  const scroller = document.getElementById("main-scroll");
  const top = scroller ? scroller.scrollTop : 0;
  const winY = window.scrollY;
  renderFn();
  if (scroller) scroller.scrollTop = top;
  if (window.scrollY !== winY) window.scrollTo(0, winY);
}

export function avatarColor(assignedTo, accent = "emerald") {
  const isMe = String(assignedTo || "").trim().toLowerCase() === "me";
  if (!isMe) return "bg-stone-200 text-stone-500";
  if (accent === "purple") return "bg-purple-100 text-purple-600";
  return "bg-emerald-100 text-emerald-600";
}

export function avatarInitial(assignedTo) {
  const clean = String(assignedTo || "").trim();
  return clean ? clean.charAt(0).toUpperCase() : "?";
}

