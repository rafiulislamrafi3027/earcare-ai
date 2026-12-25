// Landing page: theme switch, phone menu, active link while scrolling, and the portal link for logged-in users.
const root = document.documentElement;
const themeBtn = document.getElementById("theme-btn");
const SVG = "http://www.w3.org/2000/svg";

function icon(paths) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}
const SUN = ["M12 4V2", "M12 22v-2", "M4.9 4.9 3.5 3.5", "M20.5 20.5l-1.4-1.4", "M4 12H2", "M22 12h-2", "M4.9 19.1l-1.4 1.4", "M20.5 3.5l-1.4 1.4", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"];
const MOON = ["M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"];

function paintTheme() {
  const dark = root.getAttribute("data-theme") === "dark";
  themeBtn.replaceChildren(icon(dark ? SUN : MOON));
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  themeBtn.setAttribute("aria-label", label);
  themeBtn.title = label;
}
themeBtn.addEventListener("click", () => {
  const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
  root.setAttribute("data-theme", next);
  try {
    localStorage.setItem("theme", next);
  } catch {
    /* storage blocked */
  }
  paintTheme();
});
paintTheme();

// phone menu
const nav = document.getElementById("main-nav");
const menuBtn = document.getElementById("menu-btn");
function setMenu(open) {
  nav.classList.toggle("open", open);
  menuBtn.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
menuBtn.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
window.matchMedia("(min-width: 861px)").addEventListener("change", (e) => { if (e.matches) setMenu(false); });

// highlight the nav link of the section on screen
const links = [...nav.querySelectorAll('a[href^="#"]')];
const targets = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const id = entry.target.id;
        for (const a of links) a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
      }
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  targets.forEach((t) => observer.observe(t));
}

// already logged in: buttons go straight to the portal
fetch("/api/auth/me", { credentials: "same-origin" })
  .then((r) => (r.ok ? r.json() : null))
  .then((data) => {
    if (!data?.user) return;
    const login = document.getElementById("login-link");
    login.href = "/new";
    login.querySelector("span").textContent = "Open Portal";
    document.querySelectorAll("[data-portal-link]").forEach((a) => (a.href = "/new"));
  })
  .catch(() => {});

document.getElementById("year").textContent = new Date().getFullYear();

// Real example: if an admin picked an examination in the portal, show its AI result here.
// The server sends only the prediction and the images: never the patient's details.
const COLORS = {
  normal: ["d1", "#34c38f"],
  "chronic otitis media": ["d2", "#ef6b6b"],
  "earwax plug": ["d3", "#f6a43a"],
  myringosclerosis: ["d4", "#8b6cf2"],
};
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const imgUrl = (f, kind) => `/api/public/featured/${encodeURIComponent(f.id)}/images/${kind}?v=${encodeURIComponent(f.version)}`;

function truthText(f) {
  if (!f.trueLabel) return null;
  const correct = f.trueLabel.toLowerCase() === f.prediction.label.toLowerCase();
  return {
    correct,
    text: `true label: ${f.trueLabel} ${correct ? "✓" : "✗"}`,
    title: correct ? "The model's prediction matches the true label." : `The model predicted ${f.prediction.label}, the true label is ${f.trueLabel}.`,
  };
}

function camFigures(f) {
  const cams = el("div", "cams");
  for (const [kind, caption] of [["gradcam", "Grad-CAM"], ["gradcampp", "Grad-CAM++"]]) {
    if (!f.images.includes(kind)) continue;
    const fig = el("figure");
    const im = el("img");
    im.src = imgUrl(f, kind);
    im.alt = `${caption} heatmap`;
    im.loading = "lazy";
    fig.append(im, caption);
    cams.append(fig);
  }
  return cams;
}

function classRows(p) {
  return p.probabilities.map((row, i) => {
    const li = el("li", `class-row${i === 0 ? " top" : ""}`);
    const [dotClass, hex] = COLORS[row.label.toLowerCase()] || ["d1", "#34c38f"];
    const mini = el("div", "mini");
    const fill = el("span");
    fill.style.width = pct(row.probability);
    fill.style.background = hex;
    mini.append(fill);
    li.append(el("i", `dot ${dotClass}`), el("span", "", row.label), el("span", "pct", pct(row.probability)), mini);
    return li;
  });
}

// The newest featured result fills the big demo card.
function renderMain(f) {
  const p = f.prediction;
  document.querySelector(".demo").classList.add("real");
  const tag = document.getElementById("demo-tag");
  const truth = truthText(f);
  if (truth) {
    tag.textContent = `Real model output on a test image (${truth.text})`;
    tag.title = truth.title;
    tag.classList.add(truth.correct ? "ok" : "miss");
  } else {
    tag.textContent = "Real model output";
  }
  if (f.images.includes("original")) {
    const ear = document.getElementById("demo-ear");
    ear.src = imgUrl(f, "original");
    ear.alt = "Otoscopic ear image analysed by the model";
  }
  document.getElementById("pred-label").textContent = p.label;
  document.getElementById("pred-conf").textContent = pct(p.confidence);
  document.getElementById("pred-bar").style.width = pct(p.confidence);
  if (p.lowConfidence) {
    document.getElementById("pred-label").after(el("p", "low-note", "Low confidence: the doctor's examination decides."));
  }
  const cams = camFigures(f);
  if (cams.children.length) document.getElementById("cam-box").replaceWith(cams);
  document.getElementById("class-list").replaceChildren(...classRows(p));
  document.getElementById("demo-note").textContent =
    "Real result from our model (DenseNet121 + DeiT-S ensemble) on an otoscopic image. Patient details are hidden. Preliminary screening only: the doctor makes the diagnosis.";
}

// The other featured results: compact cards, shown after "See more".
function resultCard(f) {
  const p = f.prediction;
  const card = el("article", "card more-card");
  const truth = truthText(f);
  const tag = el("span", `more-tag${truth ? (truth.correct ? " ok" : " miss") : ""}`, truth ? truth.text : "Real model output");
  if (truth) tag.title = truth.title;

  const pics = el("div", "more-pics");
  for (const [kind, caption] of [["original", "Image"], ["gradcam", "Grad-CAM"], ["gradcampp", "Grad-CAM++"]]) {
    if (!f.images.includes(kind)) continue;
    const fig = el("figure");
    const im = el("img");
    im.src = imgUrl(f, kind);
    im.alt = kind === "original" ? "Otoscopic ear image" : `${caption} heatmap`;
    im.loading = "lazy";
    fig.append(im, caption);
    pics.append(fig);
  }

  const head = el("div", "conf");
  head.append(el("h3", "", p.label), el("b", "", pct(p.confidence)));
  const bar = el("div", "bar");
  const fill = el("span");
  fill.style.width = pct(p.confidence);
  bar.append(fill);
  const list = el("ul", "more-classes");
  list.append(...classRows(p));
  card.append(tag, pics, head, bar, list);
  if (p.lowConfidence) card.append(el("p", "low-note", "Low confidence: the doctor's examination decides."));
  return card;
}

fetch("/api/public/featured")
  .then((r) => (r.ok ? r.json() : null))
  .then((data) => {
    const items = (data?.items || []).filter((f) => f?.prediction);
    if (!items.length) return;
    renderMain(items[0]);
    const rest = items.slice(1);
    if (!rest.length) return;

    const wrap = document.getElementById("more-results");
    const grid = document.getElementById("more-grid");
    const btn = document.getElementById("see-more");
    grid.replaceChildren(...rest.map(resultCard));
    wrap.classList.remove("hidden");
    const label = () => {
      const open = !grid.classList.contains("hidden");
      btn.textContent = open ? "Show less" : `See more results (${rest.length})`;
      btn.setAttribute("aria-expanded", String(open));
    };
    label();
    btn.addEventListener("click", () => {
      const opening = grid.classList.contains("hidden");
      grid.classList.toggle("hidden");
      label();
      if (!opening) document.getElementById("ai-detection").scrollIntoView({ behavior: "smooth" });
    });
  })
  .catch(() => {});
