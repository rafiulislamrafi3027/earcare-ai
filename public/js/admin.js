import { api, el, fmtDate, initPage, showAlert } from "./common.js";

const me = await initPage("admin", { adminOnly: true });

const rows = document.getElementById("rows");
const listMsg = document.getElementById("list-msg");
const form = document.getElementById("user-form");
const formMsg = document.getElementById("form-msg");
const dialog = document.getElementById("pw-dialog");
const pwInput = document.getElementById("new-pw");
const pwMsg = document.getElementById("pw-msg");
let resetFor = null;

async function load() {
  try {
    const { users } = await api("/api/admin/users");
    rows.replaceChildren(
      ...users.map((u) => {
        const self = u.id === me.id;
        return el(
          "tr",
          {},
          el("td", {}, u.name, u.specialty ? el("div", { class: "small muted", text: u.specialty }) : null),
          el("td", { text: u.email }),
          el("td", {}, el("span", { class: "tag", text: u.role })),
          el("td", {}, el("span", { class: `tag ${u.active ? "" : "off"}`, text: u.active ? "Active" : "Deactivated" })),
          el("td", { class: "small", text: u.lastLoginAt ? fmtDate(u.lastLoginAt) : "Never" }),
          el(
            "td",
            {},
            el("button", { class: "btn secondary small", onclick: () => openReset(u) }, "Reset password"),
            " ",
            self ? null : el("button", { class: "btn secondary small", onclick: () => toggle(u) }, u.active ? "Deactivate" : "Activate")
          )
        );
      })
    );
  } catch (err) {
    showAlert(listMsg, err.message);
  }
}

async function toggle(u) {
  if (u.active && !window.confirm(`Deactivate ${u.name}? They will not be able to log in until you activate the account again.`)) return;
  try {
    await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: { active: !u.active } });
    load();
  } catch (err) {
    showAlert(listMsg, err.message);
  }
}

function openReset(u) {
  resetFor = u;
  pwInput.value = "";
  pwMsg.replaceChildren();
  document.getElementById("pw-for").textContent = `${u.name} (${u.email})`;
  dialog.showModal();
}

document.getElementById("pw-save").addEventListener("click", async (e) => {
  e.preventDefault();
  if (pwInput.value.length < 8) return showAlert(pwMsg, "At least 8 characters.");
  try {
    await api(`/api/admin/users/${resetFor.id}`, { method: "PATCH", body: { password: pwInput.value } });
    dialog.close();
    showAlert(listMsg, `Password changed for ${resetFor.name}.`, "success");
  } catch (err) {
    showAlert(pwMsg, err.message);
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = {
    name: document.getElementById("name").value.trim(),
    email: form.email.value.trim(),
    specialty: form.specialty.value.trim(),
    password: form.password.value,
    role: form.role.value,
  };
  try {
    const { user } = await api("/api/admin/users", { method: "POST", body });
    form.reset();
    showAlert(formMsg, `Account created for ${user.name}. Give them their email and password.`, "success");
    load();
  } catch (err) {
    showAlert(formMsg, err.message);
  }
});

load();
