import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { User } from "../models/User.js";
import { issueSession, clearSession, requireAuth } from "../middleware/auth.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please wait 15 minutes and try again." },
});

router.post("/login", loginLimiter, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password) return res.status(400).json({ error: "Enter your email and password." });

  const user = await User.findOne({ email });
  const ok = user && (await user.checkPassword(password));
  if (!ok) return res.status(401).json({ error: "Wrong email or password." });
  if (!user.active) return res.status(403).json({ error: "This account has been deactivated. Contact the administrator." });

  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, user);
  res.json({ user: user.toPublic() });
});

router.post("/logout", (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});

router.post("/change-password", requireAuth, async (req, res) => {
  const current = String(req.body?.currentPassword || "");
  const next = String(req.body?.newPassword || "");
  if (!(await req.user.checkPassword(current))) return res.status(400).json({ error: "The current password is wrong." });
  if (next.length < 8) return res.status(400).json({ error: "The new password must have at least 8 characters." });
  await req.user.setPassword(next);
  await req.user.save();
  res.json({ ok: true });
});

export default router;
