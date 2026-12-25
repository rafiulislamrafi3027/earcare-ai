import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { config } from "./src/config.js";
import { User } from "./src/models/User.js";
import authRoutes from "./src/routes/auth.js";
import adminRoutes from "./src/routes/admin.js";
import examRoutes from "./src/routes/exams.js";
import publicRoutes from "./src/routes/public.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set("trust proxy", 1); // correct client IPs behind Render, Railway, Nginx etc. (used by the login rate limit)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "default-src": ["'self'"],
        "img-src": ["'self'", "data:", "blob:"],
        "script-src": ["'self'"],
        "style-src": ["'self'"],
      },
    },
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/public", publicRoutes);
app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

// errors that were not handled in a route
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

async function seedAdmin() {
  const { name, email, password } = config.seedAdmin;
  if (!email || !password) return;
  if (await User.exists({ role: "admin" })) return;
  const admin = new User({ name, email: email.toLowerCase(), role: "admin" });
  await admin.setPassword(password);
  await admin.save();
  console.log(`Created the first admin account: ${admin.email}. You can now remove ADMIN_PASSWORD from .env.`);
}

await mongoose.connect(config.mongoUri);
console.log("Connected to MongoDB");
await seedAdmin();
app.listen(config.port, () => {
  console.log(`Ear AI portal running at http://localhost:${config.port}`);
  console.log(`Model: Hugging Face Space ${config.hfSpace}`);
});
