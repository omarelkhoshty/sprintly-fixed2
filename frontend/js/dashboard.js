// ============================================================
// dashboard.js — fills in the Overview page
// ============================================================

function drawDashboard() {
  const open = tasks.filter((t) => t.status !== "Done");
  const done = tasks.length - open.length;
  const percent = Math.round((done / (tasks.length || 1)) * 100);

  // Heading
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  setText("greeting", (isManager() ? greeting : "Welcome back") + ", " + firstName(me.name));
  setText("today", isManager() ? new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "Your personal workspace");

  // The four number cards
  setText("stat-total", tasks.length);
  setText("stat-progress", tasks.filter((t) => t.status === "In progress").length);
  setText("stat-done", done);
  setText("stat-done-note", percent + "% of all tasks");
  setText("stat-urgent", open.filter((t) => t.priority === "High").length);

  // Progress ring: CSS draws it from the --percent value
  document.getElementById("ring").style.setProperty("--percent", percent + "%");
  setText("ring-text", percent + "%");

  // One row per status with a small bar
  let html = "";
  for (const status of STATUSES) {
    const count = tasks.filter((t) => t.status === status).length;
    const width = Math.round((count / (tasks.length || 1)) * 100);
    html += `<li><span class="dot s-${slug(status)}"></span>${status}<b>${count}</b>
             <span class="bar"><i class="s-${slug(status)}" style="width:${width}%"></i></span></li>`;
  }
  document.getElementById("status-list").innerHTML = html;

  // Next three deadlines
  const soon = open.filter((t) => t.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);
  document.getElementById("deadlines").innerHTML = soon.map((t) => `
    <li>
      <span class="date-tile ${isLate(t.dueDate) ? "late" : ""}">${shortDate(t.dueDate)}</span>
      <div><b>${safe(t.title)}</b><small><span class="tag t-${slug(t.label)}">${t.label}</span> ${t.key}</small></div>
      ${avatar(t.assignee, true)}
    </li>`).join("") || `<li class="empty">Nothing due — nice work!</li>`;

  // Team workload (managers only)
  document.getElementById("workload").innerHTML = members.map((m) => {
    const count = tasks.filter((t) => t.assignee?.id === m.id && t.status !== "Done").length;
    return `<li>${avatar(m)}<div><b>${safe(m.name)}</b><small>${safe(m.role)}</small></div>
            <span class="bar"><i class="${count > 2 ? "busy" : ""}" style="width:${Math.min(count * 25, 100)}%"></i></span>
            <small>${count} tasks</small></li>`;
  }).join("");

  // Managers: recent tasks · Employees: their next tasks, high priority first
  const order = { High: 0, Medium: 1, Low: 2 };
  const list = isManager() ? tasks.slice(0, 3) : open.sort((a, b) => order[a.priority] - order[b.priority]).slice(0, 3);
  document.getElementById("activity").innerHTML = list.map((t) => `
    <li>${avatar(t.assignee, true)}
      <p><b>${safe(t.title)}</b><small>${t.key} · ${t.status} · ${shortDate(t.dueDate)}</small></p>
      <span class="priority p-${t.priority.toLowerCase()}">${t.priority}</span>
    </li>`).join("") || `<li class="empty">No tasks yet.</li>`;
}

startPage(drawDashboard);
