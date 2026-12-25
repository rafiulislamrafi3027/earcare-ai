import { api, initPage, renderResult, showAlert } from "./common.js";

const user = await initPage("history");
const id = new URLSearchParams(location.search).get("id");
const result = document.getElementById("result");

try {
  const { exam } = await api(`/api/exams/${encodeURIComponent(id || "")}`);
  renderResult(exam, result);
  document.title = `${exam.patient.name} | Otoscopic AI Portal`;
  if (user.role === "admin") {
    setupFeature(exam);
    const del = document.getElementById("delete");
    del.classList.remove("hidden");
    del.addEventListener("click", async () => {
      if (!window.confirm("Delete this examination permanently? This cannot be undone.")) return;
      try {
        await api(`/api/exams/${exam.id}`, { method: "DELETE" });
        location.href = "/history";
      } catch (err) {
        showAlert(result, err.message);
      }
    });
  }
} catch (err) {
  showAlert(result, err.message);
}

document.getElementById("print").addEventListener("click", () => window.print());

// Admin: choose this examination as the real example on the public landing page.
// Only the AI result and the images are shown there, never the patient's details.
async function setupFeature(exam) {
  const examId = exam.id;
  const url = `/api/admin/featured/${encodeURIComponent(examId)}`;
  const btn = document.getElementById("feature");
  const msg = document.getElementById("feature-msg");
  // Choice of the true (known) label, e.g. the dataset folder the image came from.
  const labels = (exam.prediction?.probabilities || []).map((p) => p.label).sort();
  const select = document.createElement("select");
  select.className = "truth-select";
  select.title = "True label of this image (if known)";
  select.append(new Option("True label: unknown", ""));
  for (const l of labels) select.append(new Option(`True label: ${l}`, l));
  btn.before(select);

  let featured = false;
  const paint = () => {
    btn.textContent = featured ? "✓ Shown on landing page · remove" : "Show on landing page";
    btn.classList.toggle("active-feature", featured);
  };
  try {
    const cur = await api(url);
    featured = cur.featured;
    if (cur.trueLabel) {
      if (![...select.options].some((o) => o.value === cur.trueLabel)) select.append(new Option(`True label: ${cur.trueLabel}`, cur.trueLabel));
      select.value = cur.trueLabel;
    }
  } catch {
    select.remove();
    return;
  }
  btn.classList.remove("hidden");
  paint();

  // Changing the label while this result is shown updates the landing page right away.
  select.addEventListener("change", async () => {
    if (!featured) return;
    try {
      await api(url, { method: "PUT", body: { trueLabel: select.value } });
      showAlert(msg, select.value ? `True label saved: ${select.value}.` : "True label removed (unknown).", "success");
    } catch (err) {
      showAlert(msg, err.message);
    }
  });

  btn.addEventListener("click", async () => {
    if (!featured && !window.confirm(
      "Show this result on the public landing page?\n\nThe ear images, Grad-CAM and the prediction will be visible to everyone. " +
      "The patient's name, age, sex and notes are NOT shown.\n\n" +
      (select.value ? `True label shown: ${select.value}\n\n` : "True label: unknown (not shown)\n\n") +
      "Only do this if you are allowed to show this image publicly " +
      "(for example a dataset image, or with the patient's permission)."
    )) return;
    try {
      if (featured) await api(url, { method: "DELETE" });
      else await api(url, { method: "PUT", body: { trueLabel: select.value } });
      featured = !featured;
      paint();
      showAlert(msg, featured
        ? "Added to the landing page (patient details hidden). The newest one added is shown first; the rest are under \"See more\"."
        : "Removed from the landing page.", "success");
    } catch (err) {
      showAlert(msg, err.message);
    }
  });
}
