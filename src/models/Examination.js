import mongoose from "mongoose";

const imageSchema = new mongoose.Schema(
  { data: Buffer, contentType: String },
  { _id: false }
);

const examinationSchema = new mongoose.Schema(
  {
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    patient: {
      name: { type: String, required: true, trim: true, maxlength: 100 },
      age: { type: Number, required: true, min: 0, max: 120 },
      sex: { type: String, required: true, enum: ["Male", "Female", "Other"] },
    },
    ear: { type: String, enum: ["Left", "Right", "Not specified"], default: "Not specified" },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
    prediction: {
      label: String,
      confidence: Number,
      probabilities: [{ _id: false, label: String, probability: Number }],
      lowConfidence: Boolean,
    },
    modelName: String,
    images: {
      original: imageSchema,
      preprocessed: imageSchema,
      gradcam: imageSchema,
      gradcampp: imageSchema,
    },
    // Shown on the public landing page (admin's choice). Only the AI result and images go public.
    featured: {
      on: { type: Boolean, default: false },
      trueLabel: { type: String, default: "" },
      at: Date,
    },
  },
  { timestamps: true }
);

examinationSchema.index({ "patient.name": "text" });
examinationSchema.index({ createdAt: -1 });
examinationSchema.index({ "featured.on": 1, "featured.at": -1 });

export const Examination = mongoose.model("Examination", examinationSchema);
