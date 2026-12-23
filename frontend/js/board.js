// ============================================================
// board.js — the Kanban board: draws the columns and moves tasks
// ============================================================

// Search text can come from the address bar (board.html?q=...)
document.getElementById("search").value = new URLSearchParams(location.search).get("q") || "";
document.getElementById("label-filter").innerHTML += LABELS.map((l) => `<option>${l}</option>`).join("");

// Draws one task card
function cardHtml(t) {
  const canReview = (isManager() || isTester()) && t.status === "Testing";
  return `
    <div class="card" draggable="true" ondragstart="event.dataTransfer.setData('text', ${t.id})">
      <div class="card-top">
        <span class="tag t-${slug(t.label)}">${t.label}</span>
        <button class="icon-btn" onclick="toggleCardMenu(${t.id})" aria-label="More options">${icon("more")}</button>
      </div>
      <div class="card-menu" id="menu-${t.id}" hidden>
        ${STATUSES.map((s) => `<button onclick="moveTask(${t.id}, '${s}')">Move to ${s}</button>`).join("")}
        <button class="manager-only danger" onclick="deleteTask(${t.id})">Delete task</button>
      </div>
      <h3>${safe(t.title)}</h3>
      <p>${safe(t.description)}</p>
      <div class="meta">
        <span>${t.key}</span>
        <span class="${isLate(t.dueDate) && t.status !== "Done" ? "late" : ""}">${icon("calendar")} ${shortDate(t.dueDate)}</span>
      </div>
      <div class="card-foot">
        ${avatar(t.assignee, true)}
        <span class="priority p-${t.priority.toLowerCase()}">${t.priority}</span>
        <small>${icon("check")} ${t.subtasks}</small>
      </div>
      ${canReview ? `<div class="review">
        <button class="pass" onclick="moveTask(${t.id}, 'Done')">Pass</button>
        <button class="back" onclick="moveTask(${t.id}, 'In progress')">Send back</button>
      </div>` : ""}
      <select class="mobile-status" onchange="moveTask(${t.id}, this.value)">
        ${STATUSES.map((s) => `<option ${s === t.status ? "selected" : ""}>${s}</option>`).join("")}
      </select>
    </div>`;
}

// Draws the five columns with the tasks that match the search and filters
function drawBoard() {
  const text = document.getElementById("search").value.toLowerCase();
  const priority = document.getElementById("priority-filter").value;
  const label = document.getElementById("label-filter").value;

  const shown = tasks.filter((t) =>
    (t.title + " " + t.key + " " + t.label).toLowerCase().includes(text) &&
    (priority === "All priorities" || t.priority === priority) &&
    (label === "All labels" || t.label === label));

  setText("results", shown.length + " tasks");

  let html = "";
  for (const status of STATUSES) {
    const columnTasks = shown.filter((t) => t.status === status);
    html += `
      <div class="column" data-status="${status}" ondragover="event.preventDefault()" ondrop="dropTask(event, '${status}')">
        <h2><span class="dot s-${slug(status)}"></span>${status} <b>${columnTasks.length}</b></h2>
        ${columnTasks.map(cardHtml).join("") || `<div class="empty-column">Drop a task here</div>`}
      </div>`;
  }
  document.getElementById("kanban").innerHTML = html;
}

// ---------- Actions ----------
function toggleCardMenu(id) {
  document.getElementById("menu-" + id).hidden = !document.getElementById("menu-" + id).hidden;
}

function dropTask(event, status) {
  moveTask(Number(event.dataTransfer.getData("text")), status);
}

async function moveTask(id, status) {
  try {
    const task = await api("PATCH", `/api/tasks/${id}/status`, { status: status });
    if (status === "Testing" && task.assignee) toast(task.key + " sent to " + task.assignee.name + " for testing");
  } catch (error) {
    toast(error.message, true);
  }
  loadTasks();
}

async function deleteTask(id) {
  if (!confirm("Delete this task?")) return;
  await api("DELETE", "/api/tasks/" + id);
  toast("Task deleted");
  loadTasks();
}

// Asks the server for the tasks as XML, reads the XML and lists them
async function showXmlReport() {
  try {
    const rows = await fetchTasksAsXml(workspaceId);
    document.getElementById("xml-list").innerHTML = rows.map((t) =>
      `<li><div><b>${safe(t.key)} · ${safe(t.title)}</b><small>${safe(t.status)} · ${safe(t.priority)} · ${safe(t.assignee)}</small></div></li>`
    ).join("") || `<li class="empty">No tasks.</li>`;
    document.getElementById("xml-modal").hidden = false;
  } catch (error) {
    toast(error.message, true);
  }
}

// Redraw while typing in either search box or changing a filter
document.getElementById("search").oninput = drawBoard;
document.getElementById("priority-filter").onchange = drawBoard;
document.getElementById("label-filter").onchange = drawBoard;

startPage(drawBoard);
