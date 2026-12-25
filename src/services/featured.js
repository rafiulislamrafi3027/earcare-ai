import mongoose from "mongoose";
import { Examination } from "../models/Examination.js";
import { Setting } from "../models/Setting.js";

// The first version kept one featured examination in Settings. Move it onto the examination once.
let done = false;
export async function migrateOldFeatured() {
  if (done) return;
  done = true;
  const [old, truth] = await Promise.all([
    Setting.findOne({ key: "featuredExamId" }),
    Setting.findOne({ key: "featuredTrueLabel" }),
  ]);
  if (old?.value && mongoose.isValidObjectId(old.value)) {
    await Examination.updateOne(
      { _id: old.value },
      { $set: { "featured.on": true, "featured.trueLabel": truth?.value || "", "featured.at": new Date() } }
    );
  }
  if (old || truth) await Setting.deleteMany({ key: { $in: ["featuredExamId", "featuredTrueLabel"] } });
}
