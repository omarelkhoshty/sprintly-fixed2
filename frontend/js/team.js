// ============================================================
// team.js — the Team page (product managers only)
// ============================================================

document.getElementById("department").innerHTML = DEPARTMENTS.map((d) => `<option>${d}</option>`).join("");

function drawTeam() {
  if (!isManager()) return (location.href = "dashboard.html"); // employees can't open this page

  const done = tasks.filter((t) => t.status === "Done").length;
  setText("team-size", members.length);
  setText("team-active", tasks.length - done);
  setText("team-done", Math.round((done / (tasks.length || 1)) * 100) + "%");

  // One card per member
  document.getElementById("team-grid").innerHTML = members.map((m) => {
    const mine = tasks.filter((t) => t.assignee?.id === m.id);
    const active = mine.filter((t) => t.status !== "Done").length;
    const urgent = mine.filter((t) => t.priority === "High" && t.status !== "Done").length;
    return `
      <div class="member">
        ${m.id === me.id ? "" : `<button class="icon-btn delete" onclick="deleteMember(${m.id})" title="Delete user">${icon("close")}</button>`}
        ${avatar(m)}
        <h3>${safe(m.name)}</h3>
        <p>${safe(m.role)}</p>
        <span class="role">${m.accountRole === "manager" ? "Product manager" : "Employee"}</span>
        <span class="role grey">${safe(m.department)}</span>
        <div class="capacity">Current workload <b class="${active > 2 ? "busy" : ""}">${active > 2 ? "At capacity" : "Available"}</b></div>
        <span class="bar"><i style="width:${Math.min(active * 28, 100)}%"></i></span>
        <div class="numbers">
          <span><b>${active}</b>Active</span>
          <span><b>${mine.length - active}</b>Done</span>
          <span><b>${urgent}</b>Urgent</span>
        </div>
      </div>`;
  }).join("");
}

async function addMember(event) {
  event.preventDefault();
  const form = event.target;
  const box = form.querySelector(".form-error");

  if (!VALIDATION.name.test(form.name.value.trim())) {
    box.textContent = "Full name must be 2–50 letters only.";
    box.hidden = false;
    return;
  }
  if (!VALIDATION.username.test(form.username.value.trim())) {
    box.textContent = "Username must be 3–20 characters (letters, numbers, ., _, -).";
    box.hidden = false;
    return;
  }
  if (!VALIDATION.password.test(form.password.value)) {
    box.textContent = "Password must be at least 4 characters and contain both letters and numbers.";
    box.hidden = false;
    return;
  }

  try {
    await api("POST", "/api/users", {
      name: form.name.value,
      username: form.username.value,
      password: form.password.value,
      accountRole: form.accountRole.value,
      department: form.department.value,
    });
    closeModal("member-modal");
    toast("Team member added");
    loadTasks();
  } catch (error) {
    box.textContent = error.message;
    box.hidden = false;
  }
}

async function deleteMember(id) {
  if (!confirm("Delete this user? Their tasks will be given to you.")) return;
  await api("DELETE", "/api/users/" + id);
  toast("User deleted");
  loadTasks();
}

startPage(drawTeam);
