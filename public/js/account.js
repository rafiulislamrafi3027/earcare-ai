import { addPasswordToggles, api, initPage, showAlert } from "./common.js";

addPasswordToggles();

const user = await initPage("account");
document.getElementById("who").textContent = `${user.name} · ${user.email} · ${user.role}`;

const form = document.getElementById("pw-form");
const msg = document.getElementById("msg");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const current = form.current.value;
  const new1 = form.new1.value;
  if (new1.length < 8) return showAlert(msg, "The new password must have at least 8 characters.");
  if (new1 !== form.new2.value) return showAlert(msg, "The two new passwords are not the same.");
  try {
    await api("/api/auth/change-password", { method: "POST", body: { currentPassword: current, newPassword: new1 } });
    form.reset();
    showAlert(msg, "Password changed.", "success");
  } catch (err) {
    showAlert(msg, err.message);
  }
});
