import { api, el, fmtDate, initPage, pct, showAlert } from "./common.js";

const user = await initPage("history");
const isAdmin = user.role === "admin";
if (isAdmin) document.getElementById("scope-text").textContent = "All examinations by all doctors.";

const rows = document.getElementById("rows");
const msg = document.getElementById("msg");
const count = document.getElementById("count");
const prev = document.getElementById("prev");
const next = document.getElementById("next");
let page = 1;

const headers = ["Date", "Patient", "Age / sex", "Ear", "AI result", "Confidence", ...(isAdmin ? ["Doctor"] : []), ""];
document.getElementById("thead").replaceChildren(el("tr", {}, headers.map((h) => el("th", { text: h }))));

async function load() {
  msg.replaceChildren();
  const params = new URLSearchParams({ page, limit: 20 });
  const q = document.getElementById("q").value.trim();
  const label = document.getElementById("label").value;
  if (q) params.set("q", q);
  if (label) params.set("label", label);
  try {
    const data = await api(`/api/exams?${params}`);
    if (!data.items.length) {
      rows.replaceChildren(el("tr", {}, el("td", { colspan: headers.length, class: "empty", text: "No examinations found." })));
    } else {
      rows.replaceChildren(
        ...data.items.map((x) =>
          el(
            "tr",
            {},
            el("td", { text: fmtDate(x.createdAt) }),
            el("td", { text: x.patient.name }),
            el("td", { text: `${x.patient.age} / ${x.patient.sex}` }),
            el("td", { text: x.ear }),
            el("td", {}, el("span", { class: `tag ${x.prediction.lowConfidence ? "warn" : ""}`, text: x.prediction.label })),
            el("td", { text: pct(x.prediction.confidence) }),
            isAdmin ? el("td", { text: x.doctor?.name || "" }) : null,
            el("td", {}, el("a", { href: `/exam?id=${x.id}` }, "Open"))
          )
        )
      );
    }
    count.textContent = `${data.total} examination${data.total === 1 ? "" : "s"} · page ${data.page} of ${data.pages}`;
    prev.disabled = data.page <= 1;
    next.disabled = data.page >= data.pages;
  } catch (err) {
    showAlert(msg, err.message);
  }
}

document.getElementById("filters").addEventListener("submit", (e) => {
  e.preventDefault();
  page = 1;
  load();
});
prev.addEventListener("click", () => { page -= 1; load(); });
next.addEventListener("click", () => { page += 1; load(); });
load();
