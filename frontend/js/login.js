// ============================================================
// login.js — the sign-in page (index.html)
// ============================================================

// A username, or a full name (letters and spaces)
const USERNAME_REGEX = /^([a-zA-Z0-9._-]{3,20}|[a-zA-Z\s'-]{2,50})$/;

async function login(event) {
  event.preventDefault(); // stop the form from reloading the page
  const form = event.target;
  const error = document.getElementById("login-error");
  const username = form.username.value.trim();
  const password = form.password.value;

  if (!USERNAME_REGEX.test(username)) {
    error.textContent = "Enter your username or full name.";
    error.hidden = false;
    return;
  }
  if (password.length < 4) {
    error.textContent = "Password must be at least 4 characters.";
    error.hidden = false;
    return;
  }

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) throw new Error((await response.json()).message);
    location.href = "dashboard.html"; // signed in
  } catch (e) {
    error.textContent = e.message || "Can't reach the server. Is it running?";
    error.hidden = false;
  }
}
