// Creates an admin account (or resets the password of an existing one).
// Usage: npm run create-admin
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { User } from "../src/models/User.js";

const rl = readline.createInterface({ input, output });
const name = (await rl.question("Admin name: ")).trim() || "Administrator";
const email = (await rl.question("Admin email: ")).trim().toLowerCase();
const password = await rl.question("Password (at least 8 characters): ");
rl.close();

if (!email || password.length < 8) {
  console.error("An email and a password of at least 8 characters are required.");
  process.exit(1);
}

await mongoose.connect(config.mongoUri);
let user = await User.findOne({ email });
if (user) {
  user.role = "admin";
  user.active = true;
} else {
  user = new User({ name, email, role: "admin" });
}
await user.setPassword(password);
await user.save();
console.log(`Admin account ready: ${email}`);
await mongoose.disconnect();
