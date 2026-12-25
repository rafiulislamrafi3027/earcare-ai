// Shared helpers for every page.

export async function api(path, { method = "GET", body, form } = {}) {
  const opts = { method, credentials: "same-origin", headers: {} };
  if (form) opts.body = form;
  else if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, opts);
  } catch {
    throw new Error("Cannot reach the server. Check your internet connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !location.pathname.startsWith("/login")) {
    location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
    throw new Error(data.error || "Please log in.");
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export const pct = (x) => `${(x * 100).toFixed(1)}%`;
export const fmtDate = (d) =>
  new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function showAlert(container, message, type = "error") {
  container.replaceChildren(el("div", { class: `alert ${type}`, text: message }));
}

const SUN = ["M12 4V2", "M12 22v-2", "M4.9 4.9 3.5 3.5", "M20.5 20.5l-1.4-1.4", "M4 12H2", "M22 12h-2", "M4.9 19.1l-1.4 1.4", "M20.5 3.5l-1.4 1.4", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"];
const MOON = ["M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"];

function themeIcon(dark) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of dark ? SUN : MOON) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

export function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

/** A button that switches between the light and the dark theme and remembers the choice. */
export function themeToggleButton(extraClass = "") {
  const btn = el("button", { type: "button", class: `theme-toggle ${extraClass}`.trim() });
  const paint = () => {
    const dark = currentTheme() === "dark";
    btn.replaceChildren(themeIcon(dark));
    const label = dark ? "Switch to light mode" : "Switch to dark mode";
    btn.setAttribute("aria-label", label);
    btn.title = label;
  };
  btn.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* storage blocked: the choice lasts for this page only */
    }
    paint();
  });
  paint();
  return btn;
}

/** Loads the logged-in user and draws the top bar. Redirects to /login if needed. */
export async function initPage(active, { adminOnly = false } = {}) {
  const { user } = await api("/api/auth/me");
  if (adminOnly && user.role !== "admin") {
    location.href = "/new";
    throw new Error("Admins only");
  }
  const links = [
    ["new", "/new", "New examination"],
    ["history", "/history", "History"],
    ...(user.role === "admin" ? [["admin", "/admin", "Doctors"]] : []),
    ["account", "/account", "My account"],
  ];
  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    location.href = "/login";
  };
  const menu = el(
    "div",
    { class: "menu", id: "main-menu" },
    el("nav", { class: "nav" }, links.map(([key, href, label]) => el("a", { href, class: key === active ? "active" : "" }, label))),
    el(
      "div",
      { class: "user-box" },
      themeToggleButton(),
      el("span", { class: "user-name", text: user.name }),
      el("span", { class: "role", text: user.role }),
      el("button", { class: "btn small", onclick: logout }, "Log out")
    )
  );
  const toggle = el(
    "button",
    { class: "menu-toggle", type: "button", "aria-label": "Open menu", "aria-expanded": "false", "aria-controls": "main-menu" },
    el("span"), el("span"), el("span")
  );
  toggle.addEventListener("click", () => {
    const open = menu.classList.toggle("open");
    toggle.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  // close the phone menu again when the screen becomes wide (e.g. phone turned sideways, window resized)
  window.matchMedia("(min-width: 901px)").addEventListener("change", (e) => {
    if (e.matches) {
      menu.classList.remove("open");
      toggle.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
  const bar = el(
    "div",
    { class: "topbar-inner" },
    el("a", { class: "brand", href: "/new" }, el("span", { class: "brand-mark", text: "AI" }), el("span", { class: "brand-text", text: "Otoscopic AI Portal" })),
    toggle,
    menu
  );
  document.getElementById("topbar").replaceChildren(bar);
  return user;
}

const IMAGE_CAPTIONS = [
  ["original", "Original image"],
  ["preprocessed", "Preprocessed (model input)"],
  ["gradcam", "Grad-CAM"],
  ["gradcampp", "Grad-CAM++"],
];

function predictionParts(p) {
  const probs = p.probabilities.map((row, i) => {
    const fill = el("div", { class: "prob-fill" });
    fill.style.width = `${(row.probability * 100).toFixed(1)}%`;
    return el(
      "div",
      { class: `prob-row ${i === 0 ? "top" : ""}` },
      el("span", {}, row.label),
      el("div", { class: "prob-track" }, fill),
      el("span", { class: "val", text: pct(row.probability) })
    );
  });
  return {
    head: el(
      "div",
      { class: "result-head" },
      el("div", {}, el("div", { class: "muted small", text: "AI prediction" }), el("div", { class: "diagnosis", text: p.label })),
      el("span", { class: `confidence-badge ${p.lowConfidence ? "low" : ""}`, text: `Confidence ${pct(p.confidence)}` })
    ),
    warning: p.lowConfidence
      ? el("div", { class: "alert warning", text: "Low confidence: the model is not sure about this image. Rely on the clinical examination, or retake the image." })
      : null,
    probs: [el("h2", { text: "Class probabilities" }), ...probs],
  };
}

function imageGrid(srcFor) {
  return el(
    "div",
    { class: "image-grid" },
    IMAGE_CAPTIONS.filter(([k]) => srcFor(k)).map(([k, caption]) =>
      el(
        "figure",
        {},
        el("a", { href: srcFor(k), target: "_blank", rel: "noopener" }, el("img", { src: srcFor(k), alt: caption, loading: "lazy" })),
        el("figcaption", { text: caption })
      )
    )
  );
}

const DISCLAIMER =
  "Grad-CAM shows the regions the CNN branch relied on. This is a research decision-support tool, not a diagnosis; the final decision is the doctor's.";

/** Draws a saved examination (after a new analysis and on the examination page). */
export function renderResult(exam, container) {
  const { head, warning, probs } = predictionParts(exam.prediction);
  const parts = [
    head,
    warning,
    el(
      "div",
      { class: "meta" },
      el("div", {}, el("span", { text: "Patient" }), exam.patient.name),
      el("div", {}, el("span", { text: "Age / sex" }), `${exam.patient.age} / ${exam.patient.sex}`),
      el("div", {}, el("span", { text: "Ear" }), exam.ear),
      el("div", {}, el("span", { text: "Date" }), fmtDate(exam.createdAt)),
      exam.doctor ? el("div", {}, el("span", { text: "Doctor" }), exam.doctor.name) : null
    ),
    exam.notes ? el("p", { class: "small" }, el("strong", {}, "Notes: "), exam.notes) : null,
    ...probs,
    imageGrid((k) => (exam.images.includes(k) ? `/api/exams/${exam.id}/images/${k}` : null)),
    el("p", { class: "disclaimer", text: `Model: ${exam.modelName || "DenseNet121 + DeiT-S ensemble"}. ${DISCLAIMER}` }),
  ];
  container.replaceChildren(...parts.filter(Boolean));
}

/** Draws the result of one live camera frame (nothing is saved). */
export function renderLiveResult(result, container, seconds) {
  const { head, warning, probs } = predictionParts(result.prediction);
  const parts = [
    el("div", { class: "live-badge" }, el("span", { class: "live-dot" }), `Live result · updated ${new Date().toLocaleTimeString("en-GB")}`, seconds ? ` · ${seconds.toFixed(1)} s` : ""),
    head,
    warning,
    ...probs,
    imageGrid((k) => result.images[k] || null),
    el("p", { class: "disclaimer", text: `Not saved. Press "Capture this frame", fill in the patient details and press "Analyse & save" to keep it. ${DISCLAIMER}` }),
  ];
  container.replaceChildren(...parts.filter(Boolean));
}

const SVG_NS = "http://www.w3.org/2000/svg";
function eyeIcon(open) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const paths = open
    ? ["M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"]
    : ["M3 3l18 18", "M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1", "M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6", "M9.9 9.9a3 3 0 0 0 4.2 4.2"];
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/** Adds an eye button to every password field so the user can show or hide what they typed. */
export function addPasswordToggles(root = document) {
  for (const input of root.querySelectorAll('input[type="password"]')) {
    if (input.parentElement.classList.contains("password-wrap")) continue;
    const wrap = el("div", { class: "password-wrap" });
    input.replaceWith(wrap);
    const btn = el("button", { type: "button", class: "password-toggle", "aria-label": "Show password", title: "Show password" }, eyeIcon(true));
    btn.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.replaceChildren(eyeIcon(!show));
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      btn.title = show ? "Hide password" : "Show password";
      input.focus();
    });
    wrap.append(input, btn);
  }
}
