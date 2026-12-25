import mongoose from "mongoose";

// Small key/value settings, e.g. which examination is shown on the landing page.
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

export const Setting = mongoose.model("Setting", settingSchema);
