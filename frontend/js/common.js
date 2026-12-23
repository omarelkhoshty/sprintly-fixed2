// ============================================================
// common.js — shared by every signed-in page
// (dashboard, board, team, settings). Load it before the page's own script.
// ============================================================

// ---------- Fixed lists ----------
const STATUSES = ["To do", "In progress", "In review", "Testing", "Done"];
const LABELS = ["Design", "Frontend", "Backend", "Research", "Business Analysis", "Bug Fix", "Software Testing"];
const DEPARTMENTS = ["Frontend", "Backend", "Bug fix", "Data analyst", "Data engineer", "Business analyst", "Software Testing", "Other"];

// ---------- Client-side Regex Validation ----------
const VALIDATION = {
  username: /^[a-zA-Z0-9._-]{3,20}$/,
  name: /^[a-zA-Z\s'-]{2,50}$/,
  password: /^(?=.*[A-Za-z])(?=.*\d).{4,}$/,
  title: /^.{3,100}$/
};

// ---------- Data loaded from the server ----------
let me = null;        // the signed-in user
let workspaces = [];
let tasks = [];       // tasks of the current workspace
let members = [];     // team members (managers only)
let workspaceId = Number(localStorage.getItem("workspace")) || 0;
let renderPage = function () {}; // each page sets its own draw function

// ---------- Talking to the server ----------
// Sends a request to the API and returns the JSON answer.
// If the server answers with an error, it throws an Error with the server's message.
async function api(method, url, body) {
  const response = await fetch(url, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401 && !url.endsWith("/login")) location.href = "index.html"; // not signed in
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || "Something went wrong.");
  return data;
}

// ---------- XML-based AJAX helper ----------
async function fetchTasksAsXml(wsId) {
  const response = await fetch(`/api/workspaces/${wsId}/tasks.xml`);
  if (!response.ok) throw new Error("Failed to load XML tasks.");
  const xmlText = await response.text();
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  return Array.from(xmlDoc.getElementsByTagName("task")).map((node) => ({
    id: Number(node.getAttribute("id")),
    key: node.getElementsByTagName("key")[0]?.textContent || "",
    title: node.getElementsByTagName("title")[0]?.textContent || "",
    status: node.getElementsByTagName("status")[0]?.textContent || "",
    priority: node.getElementsByTagName("priority")[0]?.textContent || "",
    label: node.getElementsByTagName("label")[0]?.textContent || "",
    assignee: node.getElementsByTagName("assignee")[0]?.textContent || "Unassigned"
  }));
}

// ---------- Small helpers ----------
function isManager() { return me.accountRole === "manager"; }
function isTester() { return me.accountRole === "employee" && me.department === "Software Testing"; }
function firstName(name) { return name.split(" ")[0]; }
function currentWorkspace() { return workspaces.find((w) => w.id === workspaceId) || workspaces[0]; }

// "In progress" -> "in-progress" (used to build CSS class names)
function slug(text) { return text.toLowerCase().replaceAll(" ", "-"); }

// Makes user text safe to put inside HTML
function safe(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

// Avatar square with initials; its colour comes from a CSS class like "c-8b5cf6"
function avatar(person, small) {
  if (!person) return `<span class="avatar ${small ? "small" : ""}">?</span>`;
  return `<span class="avatar ${small ? "small" : ""} c-${person.avatar.slice(1)}" title="${safe(person.name)}">${person.initials}</span>`;
}

// Dates arrive as "2026-11-20"
function today() { return new Date().toLocaleDateString("en-CA"); } // "YYYY-MM-DD" in local time
function isLate(date) { return date && date <= today(); }
function shortDate(date) {
  if (!date) return "No date";
  if (date === today()) return "Today";
  return new Date(date + "T00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Puts text into the element with this id (if the page has it)
function setText(id, text) {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
}

// Small message at the bottom of the screen
function toast(message, isError) {
  const box = document.getElementById("toast");
  box.textContent = message;
  box.className = isError ? "error" : "";
  box.hidden = false;
  setTimeout(() => (box.hidden = true), 3000);
}

// ---------- Icons (drawn into every <span class="icon i-name">) ----------
const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  users: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
};
function icon(name) {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}
function drawIcons() {
  document.querySelectorAll(".icon").forEach((span) => (span.innerHTML = icon(span.className.match(/i-(\w+)/)[1])));
}

// ---------- Sidebar ----------
function toggleSidebar() { document.body.classList.toggle("menu-open"); }
function toggleWorkspaceMenu() { document.getElementById("ws-menu").hidden = !document.getElementById("ws-menu").hidden; }

function drawSidebar() {
  const ws = currentWorkspace();
  setText("ws-name", ws.name);
  setText("ws-initial", ws.name[0].toUpperCase());
  setText("task-count", tasks.length);
  document.querySelectorAll(".ws-label").forEach((el) => (el.textContent = ws.name));

  // Workspace list (Rename / Delete / Add are hidden from employees by CSS)
  let html = "";
  for (const w of workspaces) {
    html += `
      <div class="ws-item">
        <button onclick="switchWorkspace(${w.id})">${safe(w.name)}</button>
        <button class="manager-only" onclick="renameWorkspace(${w.id})">Rename</button>
        <button class="manager-only" onclick="deleteWorkspace(${w.id})">Delete</button>
      </div>`;
  }
  document.getElementById("ws-menu").innerHTML = html + `<button class="manager-only" onclick="addWorkspace()">+ Add workspace</button>`;
}

// ---------- Workspaces ----------
async function switchWorkspace(id) {
  workspaceId = id;
  document.getElementById("ws-menu").hidden = true;
  await loadTasks();
}

async function addWorkspace() {
  const name = prompt("Name of the new workspace:");
  if (!name) return;
  const ws = await api("POST", "/api/workspaces", { name: name });
  workspaces = await api("GET", "/api/workspaces");
  switchWorkspace(ws.id);
}

async function renameWorkspace(id) {
  const name = prompt("New name:", workspaces.find((w) => w.id === id).name);
  if (!name) return;
  await api("PUT", "/api/workspaces/" + id, { name: name });
  workspaces = await api("GET", "/api/workspaces");
  switchWorkspace(workspaceId);
}

async function deleteWorkspace(id) {
  if (!confirm("Delete this workspace and all of its tasks?")) return;
  try {
    await api("DELETE", "/api/workspaces/" + id);
    workspaces = await api("GET", "/api/workspaces");
    switchWorkspace(workspaces[0].id);
  } catch (error) {
    toast(error.message, true);
  }
}

// ---------- Loading data ----------
// Loads the tasks (and team, for managers) of the current workspace, then redraws the page
async function loadTasks() {
  workspaceId = currentWorkspace().id;
  localStorage.setItem("workspace", workspaceId);
  tasks = await api("GET", `/api/workspaces/${workspaceId}/tasks`);
  if (isManager()) members = await api("GET", "/api/users");
  drawSidebar();
  renderPage();
}

// Every signed-in page calls this once with its own draw function
async function startPage(drawFunction) {
  renderPage = drawFunction;
  drawIcons();
  me = await api("GET", "/api/me");

  // CSS uses these classes to show or hide .manager-only / .employee-only parts
  document.body.classList.add(isManager() ? "manager" : "employee");
  if (isTester()) document.body.classList.add("tester");

  document.getElementById("profile-avatar").outerHTML = avatar(me);
  document.getElementById("topbar-avatar").outerHTML = avatar(me);
  setText("profile-name", me.name);
  setText("profile-role", isManager() ? "Product manager" : me.department);

  workspaces = await api("GET", "/api/workspaces");
  await loadTasks();
  document.body.classList.remove("loading");
}

// ---------- Dialogs (create task / add member) ----------
function openModal(id) { document.getElementById(id).hidden = false; }
function closeModal(id) {
  document.getElementById(id).hidden = true;
  document.querySelector(`#${id} form`)?.reset();
  const error = document.querySelector(`#${id} .form-error`);
  if (error) error.hidden = true;
}

function openTaskModal() {
  // Testers can't be given tasks directly; they get them when a task moves to Testing
  const people = members.filter((m) => !(m.accountRole === "employee" && m.department === "Software Testing"));
  document.getElementById("task-assignee").innerHTML = people.map((m) => `<option value="${m.id}">${safe(m.name)}</option>`).join("");
  document.getElementById("task-label").innerHTML = LABELS.map((l) => `<option>${l}</option>`).join("");
  openModal("task-modal");
}

async function createTask(event) {
  event.preventDefault(); // stop the browser from reloading the page
  const form = event.target;
  const title = form.title.value.trim();
  const box = form.querySelector(".form-error");

  if (!VALIDATION.title.test(title)) {
    box.textContent = "Task title must be between 3 and 100 characters.";
    box.hidden = false;
    return;
  }

  try {
    await api("POST", `/api/workspaces/${workspaceId}/tasks`, {
      title: title,
      description: form.description.value,
      assigneeId: Number(form.assigneeId.value),
      priority: form.priority.value,
      label: form.label.value,
      dueDate: form.dueDate.value || null,
    });
    closeModal("task-modal");
    toast("Task created");
    loadTasks();
  } catch (error) {
    box.textContent = error.message;
    box.hidden = false;
  }
}

// ---------- Search box + keyboard shortcuts ----------
// On other pages, pressing Enter in the search box opens the board with that search
document.addEventListener("keydown", (event) => {
  const search = document.getElementById("search");
  if (event.key === "Enter" && event.target === search && !location.pathname.endsWith("board.html")) {
    location.href = "board.html?q=" + encodeURIComponent(search.value);
  }
  if (event.ctrlKey && event.key === "k") { // Ctrl + K focuses the search box
    event.preventDefault();
    search.focus();
  }
  if (event.key === "Escape") { // Escape closes dialogs and menus
    document.querySelectorAll(".modal-bg:not([hidden])").forEach((m) => closeModal(m.id));
    document.body.classList.remove("menu-open");
  }
});
