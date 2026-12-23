// ============================================================
// setup.js — adds the settings that XHTML 1.0 Strict has no attributes for.
// Every page loads it first.
// ============================================================

// Hide menus, dialogs and messages until they are needed
document.querySelectorAll(".start-hidden").forEach((element) => {
  element.hidden = true;
  element.classList.remove("start-hidden");
});

// Date picker and search box
document.querySelectorAll(".date-field").forEach((input) => (input.type = "date"));
document.querySelectorAll("#search").forEach((input) => {
  input.type = "search";
  input.placeholder = "Search tasks...";
});

// Put the cursor in the username box on the sign-in page
document.querySelector("#login-form input")?.focus();
