import { api, el, initPage, renderLiveResult, renderResult, showAlert } from "./common.js";

await initPage("new");

const $ = (id) => document.getElementById(id);
const form = $("exam-form");
const fileInput = $("image");
const dropzone = $("dropzone");
const preview = $("preview");
const dropText = $("drop-text");
const formMsg = $("form-msg");
const result = $("result");
const actions = $("result-actions");
const btn = $("analyse");
const statusBox = $("model-status");

let file = null;

// ---------------------------------------------------------------- model status
// Wake the model up early: it may need a moment to start.
async function checkModel() {
  try {
    const s = await api("/api/exams/model-status");
    statusBox.replaceChildren(
      el("span", { class: `status-dot ${s.ready ? "ok" : "bad"}` }),
      s.ready ? "Model ready" : "Model is starting… (try again in a minute)"
    );
    if (!s.ready) setTimeout(checkModel, 20000);
  } catch {
    statusBox.replaceChildren(el("span", { class: "status-dot bad" }), "Model unreachable");
  }
}
checkModel();

// ---------------------------------------------------------------- upload tab
function showPreview(f, label) {
  file = f;
  formMsg.replaceChildren();
  if (preview.src) URL.revokeObjectURL(preview.src);
  preview.src = URL.createObjectURL(f);
  preview.classList.remove("hidden");
  dropText.replaceChildren(el("span", { class: "small muted", text: label }));
}

function setFile(f) {
  if (!f) return;
  if (!/^image\/(jpeg|png|webp|bmp)$/.test(f.type)) {
    showAlert(formMsg, "Please choose a JPG, PNG, WEBP or BMP image.");
    return;
  }
  showPreview(f, `${f.name} · click to change`);
}

dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});
fileInput.addEventListener("change", () => setFile(fileInput.files[0]));
for (const ev of ["dragenter", "dragover"]) {
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.add("drag");
  });
}
for (const ev of ["dragleave", "drop"]) {
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.remove("drag");
  });
}
dropzone.addEventListener("drop", (e) => setFile(e.dataTransfer.files[0]));

// ---------------------------------------------------------------- tabs
const tabUpload = $("tab-upload");
const tabLive = $("tab-live");
const panelUpload = $("panel-upload");
const panelLive = $("panel-live");

function selectTab(live) {
  tabUpload.classList.toggle("active", !live);
  tabLive.classList.toggle("active", live);
  tabUpload.setAttribute("aria-selected", String(!live));
  tabLive.setAttribute("aria-selected", String(live));
  panelUpload.classList.toggle("hidden", live);
  panelLive.classList.toggle("hidden", !live);
  if (!live) stopCamera();
}
tabUpload.addEventListener("click", () => selectTab(false));
tabLive.addEventListener("click", () => selectTab(true));

// ---------------------------------------------------------------- live camera
const video = $("live-video");
const videoEmpty = $("video-empty");
const overlay = $("video-overlay");
const camSelect = $("camera-select");
const startBtn = $("live-start");
const stopBtn = $("live-stop");
const captureBtn = $("live-capture");
const autoBox = $("live-auto");
const intervalSel = $("live-interval");

let stream = null;
let liveTimer = null;
let liveBusy = false;
let liveRunId = 0;

async function listCameras() {
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    const current = camSelect.value;
    camSelect.replaceChildren(
      ...devices.map((d, i) => el("option", { value: d.deviceId, text: d.label || `Camera ${i + 1}` }))
    );
    if (!devices.length) camSelect.replaceChildren(el("option", { value: "", text: "No camera found" }));
    if (current && devices.some((d) => d.deviceId === current)) camSelect.value = current;
  } catch {
    /* the list stays as it is */
  }
}

async function startCamera() {
  formMsg.replaceChildren();
  if (!navigator.mediaDevices?.getUserMedia) {
    showAlert(formMsg, "This browser cannot use the camera here. Use a recent Chrome or Edge, and open the site as http://localhost or over https.");
    return;
  }
  stopCamera();
  const video_ = { width: { ideal: 1280 }, height: { ideal: 960 } };
  if (camSelect.value) video_.deviceId = { exact: camSelect.value };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: video_, audio: false });
  } catch (err) {
    const msg =
      err.name === "NotAllowedError"
        ? "Camera access was blocked. Allow the camera for this site in the browser's address bar and try again."
        : err.name === "NotFoundError"
          ? "No camera was found."
          : `The camera could not be started (${err.name}).`;
    showAlert(formMsg, msg);
    return;
  }
  video.srcObject = stream;
  videoEmpty.classList.add("hidden");
  startBtn.disabled = true;
  stopBtn.disabled = false;
  captureBtn.disabled = false;
  await listCameras(); // labels are only visible after permission was given
  const track = stream.getVideoTracks()[0];
  const id = track?.getSettings().deviceId;
  if (id) camSelect.value = id;
  scheduleLive(500);
}

function stopCamera() {
  liveRunId += 1;
  clearTimeout(liveTimer);
  liveTimer = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  videoEmpty.classList.remove("hidden");
  overlay.classList.add("hidden");
  startBtn.disabled = false;
  stopBtn.disabled = true;
  captureBtn.disabled = true;
}

function grabFrame(type = "image/jpeg", quality = 0.92) {
  return new Promise((resolve) => {
    if (!video.videoWidth) return resolve(null);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob(resolve, type, quality);
  });
}

function scheduleLive(delay) {
  clearTimeout(liveTimer);
  if (!stream || !autoBox.checked) return;
  const run = liveRunId;
  liveTimer = setTimeout(() => liveStep(run), delay);
}

// One frame at a time: the next frame is only sent after the previous answer arrived.
async function liveStep(run) {
  if (run !== liveRunId || !stream || liveBusy) return;
  liveBusy = true;
  const started = performance.now();
  try {
    const blob = await grabFrame();
    if (blob) {
      const data = new FormData();
      data.append("image", blob, "frame.jpg");
      const res = await api("/api/exams/live", { method: "POST", form: data });
      if (run === liveRunId) {
        const seconds = (performance.now() - started) / 1000;
        renderLiveResult(res, result, seconds);
        actions.classList.add("hidden");
        overlay.textContent = `${res.prediction.label} · ${(res.prediction.confidence * 100).toFixed(0)}%`;
        overlay.classList.toggle("low", res.prediction.lowConfidence);
        overlay.classList.remove("hidden");
      }
    }
  } catch (err) {
    if (run === liveRunId) showAlert(result, err.message);
  } finally {
    liveBusy = false;
    const waited = performance.now() - started;
    scheduleLive(Math.max(300, Number(intervalSel.value) - waited));
  }
}

startBtn.addEventListener("click", startCamera);
stopBtn.addEventListener("click", stopCamera);
camSelect.addEventListener("change", () => { if (stream) startCamera(); });
autoBox.addEventListener("change", () => scheduleLive(200));
intervalSel.addEventListener("change", () => scheduleLive(200));

captureBtn.addEventListener("click", async () => {
  const blob = await grabFrame("image/jpeg", 0.95);
  if (!blob) return;
  const f = new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" });
  stopCamera();
  selectTab(false);
  showPreview(f, "Frame captured from the camera · click to choose another image");
  showAlert(formMsg, 'Frame captured. Fill in the patient details and press "Analyse & save".', "success");
  form.patientName.focus();
});

window.addEventListener("pagehide", stopCamera);
if (navigator.mediaDevices?.addEventListener) navigator.mediaDevices.addEventListener("devicechange", listCameras);
listCameras();

// ---------------------------------------------------------------- analyse & save
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formMsg.replaceChildren();
  if (!form.patientName.value.trim()) return showAlert(formMsg, "Enter the patient's name.");
  const age = Number(form.patientAge.value);
  if (form.patientAge.value === "" || !Number.isInteger(age) || age < 0 || age > 120) return showAlert(formMsg, "Enter a valid age (0 to 120).");
  if (!form.patientSex.value) return showAlert(formMsg, "Choose the patient's sex.");
  if (!file) return showAlert(formMsg, 'Choose an ear image, or capture one from the live camera.');

  stopCamera();
  const data = new FormData();
  data.append("patientName", form.patientName.value.trim());
  data.append("patientAge", String(age));
  data.append("patientSex", form.patientSex.value);
  data.append("ear", form.ear.value);
  data.append("notes", form.notes.value);
  data.append("image", file);

  btn.disabled = true;
  btn.replaceChildren(el("span", { class: "spinner" }), "Analysing…");
  actions.classList.add("hidden");
  result.replaceChildren(
    el("div", { class: "loading-box" }, el("div", { class: "spinner" }), "The model is analysing the image. This usually takes a few seconds.")
  );

  try {
    const { exam } = await api("/api/exams", { method: "POST", form: data });
    renderResult(exam, result);
    $("open-exam").href = `/exam?id=${exam.id}`;
    actions.classList.remove("hidden");
    if (window.innerWidth < 900) $("result-card").scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    showAlert(result, err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Analyse & save";
  }
});

$("print").addEventListener("click", () => window.print());
