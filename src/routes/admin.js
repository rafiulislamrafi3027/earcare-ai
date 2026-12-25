import { Router } from "express";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Examination } from "../models/Examination.js";
import { migrateOldFeatured } from "../services/featured.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireAdmin);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get("/users", async (req, res) => {
  const users = await User.find().sort({ role: 1, name: 1 });
  res.json({ users: users.map((u) => u.toPublic()) });
});

router.post("/users", async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const specialty = String(req.body?.specialty || "").trim();
  const role = req.body?.role === "admin" ? "admin" : "doctor";

  if (!name) return res.status(400).json({ error: "Enter the doctor's name." });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (password.length < 8) return res.status(400).json({ error: "The password must have at least 8 characters." });
  if (await User.exists({ email })) return res.status(409).json({ error: "An account with this email already exists." });

  const user = new User({ name, email, specialty, role });
  await user.setPassword(password);
  await user.save();
  res.status(201).json({ user: user.toPublic() });
});

router.patch("/users/:id", async (req, res) => {
  const user = await User.findById(req.params.id).catch(() => null);
  if (!user) return res.status(404).json({ error: "Account not found." });
  const isSelf = user._id.equals(req.user._id);

  if (typeof req.body?.active === "boolean") {
    if (isSelf && !req.body.active) return res.status(400).json({ error: "You cannot deactivate your own account." });
    user.active = req.body.active;
  }
  if (req.body?.password) {
    if (String(req.body.password).length < 8) return res.status(400).json({ error: "The password must have at least 8 characters." });
    await user.setPassword(String(req.body.password));
  }
  if (typeof req.body?.specialty === "string") user.specialty = req.body.specialty.trim();
  if (typeof req.body?.name === "string" && req.body.name.trim()) user.name = req.body.name.trim();
  await user.save();
  res.json({ user: user.toPublic() });
});

// Which examination's AI result is shown on the public landing page (patient details are never shown).
// Landing-page examples: any number of examinations can be shown.
async function examOr404(req, res) {
  await migrateOldFeatured();
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ error: "Examination not found." });
    return null;
  }
  const exam = await Examination.findById(id).select("featured");
  if (!exam) res.status(404).json({ error: "Examination not found." });
  return exam;
}

router.get("/featured/:id", async (req, res) => {
  const exam = await examOr404(req, res);
  if (!exam) return;
  res.json({ featured: !!exam.featured?.on, trueLabel: exam.featured?.trueLabel || null });
});

router.put("/featured/:id", async (req, res) => {
  const exam = await examOr404(req, res);
  if (!exam) return;
  // Optional true (ground-truth) label, e.g. the dataset folder the image came from.
  const trueLabel = String(req.body?.trueLabel || "").trim().slice(0, 60);
  const at = exam.featured?.on && exam.featured.at ? exam.featured.at : new Date();
  await Examination.updateOne({ _id: exam._id }, { $set: { "featured.on": true, "featured.trueLabel": trueLabel, "featured.at": at } });
  res.json({ featured: true, trueLabel: trueLabel || null });
});

router.delete("/featured/:id", async (req, res) => {
  const exam = await examOr404(req, res);
  if (!exam) return;
  await Examination.updateOne({ _id: exam._id }, { $set: { "featured.on": false, "featured.trueLabel": "" }, $unset: { "featured.at": 1 } });
  res.json({ featured: false, trueLabel: null });
});

export default router;
