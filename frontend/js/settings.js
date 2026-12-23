// ============================================================
// settings.js — account details, help and log out
// ============================================================

function drawSettings() {
  document.getElementById("account-avatar").innerHTML = avatar(me);
  setText("account-name", me.name);
  setText("account-details", "@" + me.username + " · " + (isManager() ? "Product manager" : "Employee") + " · " + me.department);
}

function toggleHelp() {
  document.getElementById("help").hidden = !document.getElementById("help").hidden;
}

function togglePasswordForm() {
  const form = document.getElementById("password-form");
  form.hidden = !form.hidden;
}

async function changePassword(event) {
  event.preventDefault(); // stop the form from reloading the page
  const form = event.target;
  const box = form.querySelector(".form-error");
  const showError = (message) => {
    box.textContent = message;
    box.hidden = false;
  };
  box.hidden = true;

  if (!form.currentPassword.value) return showError("Enter your current password.");
  if (!VALIDATION.password.test(form.newPassword.value)) return showError("New password must be at least 4 characters and contain both letters and numbers.");
  if (form.newPassword.value !== form.confirmPassword.value) return showError("The new passwords don't match.");

  try {
    await api("PUT", "/api/me/password", {
      currentPassword: form.currentPassword.value,
      newPassword: form.newPassword.value,
    });
    form.reset();
    form.hidden = true;
    toast("Password changed");
  } catch (error) {
    showError(error.message);
  }
}

async function logout() {
  await api("POST", "/api/logout");
  location.href = "index.html";
}

startPage(drawSettings);
