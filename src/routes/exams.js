import { Router } from "express";
import multer from "multer";
import mongoose from "mongoose";
import { config } from "../config.js";
import { Examination } from "../models/Examination.js";
import { requireAuth } from "../middleware/auth.js";
import { classifyEarImage, modelStatus } from "../services/model.js";

const router = Router();
router.use(requireAuth);

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/bmp"];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Please upload a JPG, PNG, WEBP or BMP image."));
  },
});

function uploadSingle(req, res, next) {
  upload.single("image")(req, res, (err) => {
    if (!err) return next();
    const msg = err.code === "LIMIT_FILE_SIZE" ? `The image is larger than ${config.maxUploadMb} MB.` : err.message;
    res.status(400).json({ error: msg });
  });
}

// Doctors see their own examinations; the administrator sees all.
function scope(req) {
  return req.user.role === "admin" ? {} : { doctor: req.user._id };
}

function summary(exam) {
  return {
    id: exam._id.toString(),
    patient: exam.patient,
    ear: exam.ear,
    notes: exam.notes,
    prediction: exam.prediction,
    modelName: exam.modelName,
    doctor: exam.doctor?.name ? { id: exam.doctor._id.toString(), name: exam.doctor.name } : undefined,
    createdAt: exam.createdAt,
    images: ["original", "preprocessed", "gradcam", "gradcampp"].filter((k) => exam.images?.[k]?.contentType),
  };
}

router.get("/model-status", async (req, res) => {
  res.json(await modelStatus());
});

router.post("/", uploadSingle, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Please choose an ear image." });
  const name = String(req.body?.patientName || "").trim();
  const age = Number(req.body?.patientAge);
  const sex = String(req.body?.patientSex || "");
  const ear = ["Left", "Right"].includes(req.body?.ear) ? req.body.ear : "Not specified";
  const notes = String(req.body?.notes || "").trim().slice(0, 2000);

  if (!name) return res.status(400).json({ error: "Enter the patient's name." });
  if (!Number.isInteger(age) || age < 0 || age > 120) return res.status(400).json({ error: "Enter a valid age (0 to 120)." });
  if (!["Male", "Female", "Other"].includes(sex)) return res.status(400).json({ error: "Choose the patient's sex." });

  let result;
  try {
    result = await classifyEarImage(req.file.buffer, req.file.mimetype);
  } catch (err) {
    console.error("Model error:", err.message);
    return res.status(502).json({ error: `The model could not analyse the image: ${err.message}` });
  }

  const exam = await Examination.create({
    doctor: req.user._id,
    patient: { name, age, sex },
    ear,
    notes,
    prediction: result.prediction,
    modelName: "DenseNet121 + DeiT-S ensemble",
    images: {
      original: { data: req.file.buffer, contentType: req.file.mimetype },
      ...Object.fromEntries(Object.entries(result.images).filter(([, v]) => v)),
    },
  });
  await exam.populate("doctor", "name");
  res.status(201).json({ exam: summary(exam) });
});

// Live camera: analyse one frame and send the result back without saving anything.
router.post("/live", uploadSingle, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No camera frame received." });
  try {
    const result = await classifyEarImage(req.file.buffer, req.file.mimetype);
    const images = {};
    for (const [kind, img] of Object.entries(result.images)) {
      if (img) images[kind] = `data:${img.contentType};base64,${img.data.toString("base64")}`;
    }
    res.json({ prediction: result.prediction, images });
  } catch (err) {
    console.error("Model error (live):", err.message);
    res.status(502).json({ error: `The model could not analyse the frame: ${err.message}` });
  }
});

router.get("/", async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = { ...scope(req) };
  const q = String(req.query.q || "").trim();
  if (q) filter["patient.name"] = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (req.query.label) filter["prediction.label"] = String(req.query.label);

  const [items, total] = await Promise.all([
    Examination.find(filter).select("-images").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("doctor", "name"),
    Examination.countDocuments(filter),
  ]);
  res.json({ items: items.map(summary), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

async function findOwned(req) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return Examination.findOne({ _id: req.params.id, ...scope(req) });
}

router.get("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Examination not found." });
  const exam = await Examination.findOne({ _id: req.params.id, ...scope(req) })
    .select("-images.original.data -images.preprocessed.data -images.gradcam.data -images.gradcampp.data")
    .populate("doctor", "name");
  if (!exam) return res.status(404).json({ error: "Examination not found." });
  res.json({ exam: summary(exam) });
});

router.get("/:id/images/:kind", async (req, res) => {
  const kind = req.params.kind;
  if (!["original", "preprocessed", "gradcam", "gradcampp"].includes(kind)) return res.status(404).end();
  const exam = await findOwned(req);
  const img = exam?.images?.[kind];
  if (!img?.data) return res.status(404).end();
  res.set("Content-Type", img.contentType || "image/png");
  res.set("Cache-Control", "private, max-age=3600");
  res.send(img.data);
});

router.delete("/:id", async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Only an administrator can delete examinations." });
  const exam = await findOwned(req);
  if (!exam) return res.status(404).json({ error: "Examination not found." });
  await exam.deleteOne();
  res.json({ ok: true });
});

export default router;
