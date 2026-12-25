import { Router } from "express";
import mongoose from "mongoose";
import { Examination } from "../models/Examination.js";
import { migrateOldFeatured } from "../services/featured.js";

// Public (no login) data for the landing page. Only the AI result and the images are sent:
// never the patient's name, age, sex, notes or the doctor.
const router = Router();
const KINDS = ["original", "preprocessed", "gradcam", "gradcampp"];
const MAX_ITEMS = 30;

router.get("/featured", async (req, res) => {
  await migrateOldFeatured();
  const exams = await Examination.find({ "featured.on": true })
    .sort({ "featured.at": -1 })
    .limit(MAX_ITEMS)
    .select("prediction modelName featured updatedAt images.original.contentType images.preprocessed.contentType images.gradcam.contentType images.gradcampp.contentType");
  res.set("Cache-Control", "no-store");
  res.json({
    items: exams.map((exam) => ({
      id: exam._id.toString(),
      version: String(exam.updatedAt ? exam.updatedAt.getTime() : 0),
      prediction: exam.prediction,
      modelName: exam.modelName,
      trueLabel: exam.featured?.trueLabel || null,
      images: KINDS.filter((k) => exam.images?.[k]?.contentType),
    })),
  });
});

router.get("/featured/:id/images/:kind", async (req, res) => {
  const { id, kind } = req.params;
  if (!KINDS.includes(kind) || !mongoose.isValidObjectId(id)) return res.status(404).end();
  // Only examinations an admin chose for the landing page can be read here.
  const exam = await Examination.findOne({ _id: id, "featured.on": true }).select(`images.${kind}`);
  const img = exam?.images?.[kind];
  if (!img?.data) return res.status(404).end();
  res.set("Content-Type", img.contentType || "image/png");
  res.set("Cache-Control", "public, max-age=300");
  res.send(img.data);
});

export default router;
