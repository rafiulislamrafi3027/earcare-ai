import { addPasswordToggles, api, showAlert, themeToggleButton } from "./common.js";

addPasswordToggles();
document.body.append(themeToggleButton("floating"));

const form = document.getElementById("login-form");
const msg = document.getElementById("msg");
const btn = document.getElementById("submit");
const next = new URLSearchParams(location.search).get("next");
const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/new";

// already logged in -> go straight to the portal
api("/api/auth/me").then(() => location.replace(target)).catch(() => {});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  btn.disabled = true;
  btn.textContent = "Logging in…";
  try {
    await api("/api/auth/login", {
      method: "POST",
      body: { email: form.email.value, password: form.password.value },
    });
    location.replace(target);
  } catch (err) {
    showAlert(msg, err.message);
    btn.disabled = false;
    btn.textContent = "Log in";
  }
});
