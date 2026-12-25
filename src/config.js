import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === "production",
  mongoUri: required("MONGODB_URI"),
  jwtSecret: required("JWT_SECRET"),
  sessionHours: Number(process.env.SESSION_HOURS) || 12,
  // Hugging Face Space that runs the model, e.g. "rafi3027/otoscopic-ear-classifier"
  hfSpace: required("HF_SPACE"),
  // Only needed if the Space is private
  hfToken: process.env.HF_TOKEN || undefined,
  modelTimeoutMs: Number(process.env.MODEL_TIMEOUT_MS) || 180000,
  lowConfidence: Number(process.env.LOW_CONFIDENCE) || 0.6,
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 8,
  // Optional: creates the first admin on start if no admin exists yet
  seedAdmin: {
    name: process.env.ADMIN_NAME || "Administrator",
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  },
};
