# Sprintly — Project Management Platform

Sprintly is a team task manager with a Kanban board. It has an **HTML / CSS / JavaScript** frontend, built from the Figma design, and an **ASP.NET Core Web API** backend. Online the data is stored in **Supabase** (Postgres); on your own computer it uses a local **SQLite** file.

```
Sprintly/
├─ frontend/                 ← the website (plain HTML, CSS and JavaScript)
│  ├─ index.html             ← sign-in page
│  ├─ dashboard.html         ← overview
│  ├─ board.html             ← Kanban board
│  ├─ team.html              ← team (managers only)
│  ├─ settings.html          ← account, help, log out
│  ├─ css/styles.css         ← all styles
│  └─ js/
│     ├─ common.js           ← shared by all pages: server calls, sidebar, helpers
│     └─ login.js, dashboard.js, board.js, team.js, settings.js  ← one per page
├─ backend/Sprintly.Api/     ← ASP.NET Core 8 Web API
│  ├─ Program.cs             ← starts the server + every API route
│  ├─ Models.cs              ← User, Workspace, TaskItem
│  └─ Database.cs            ← database setup (Supabase or SQLite) + demo data
├─ docs/                     ← project documentation (requirements + UML)
├─ vscode-config/            ← rename to .vscode for F5 run settings
└─ Sprintly.sln
```

## 1. Install once

1. **.NET 8 SDK**: https://dotnet.microsoft.com/download/dotnet/8.0. To check it worked, run `dotnet --version` in a terminal. It should print 8.x.
2. **VS Code extensions**: when you open the folder, VS Code suggests them. Click **Install all**.
   - C# Dev Kit (for running and debugging the backend)
   - Claude Code (optional, to chat with Claude inside VS Code)

## 2. Run it

Open the `Sprintly` folder in VS Code, then use one of these:

**Option A: press `F5`.** It builds the API, starts it, and opens http://localhost:5000 in your browser.

**Option B: use the terminal** (`Ctrl + ``):
```bash
cd backend/Sprintly.Api
dotnet run
```
Then open **http://localhost:5000**.

The same server hosts both the website and the API. The first run creates the database file `backend/Sprintly.Api/sprintly.db` and fills it with demo data.

To reset the demo data, stop the server, delete `sprintly.db`, and run it again.

## 3. Demo accounts

| Role | Username | Password | What they see |
|---|---|---|---|
| Product manager | `omar` | `manager123` | Everything: all tasks, team page, workspaces, create/delete |
| Employee (designer) | `judy` | `judy123` | Only tasks assigned to them |
| Employee (frontend) | `lina` | `lina123` | Only tasks assigned to them |
| Employee (backend) | `carole` | `carole123` | Only tasks assigned to them |
| Tester | `sara` | `sara123` | Only their tasks in **Testing**, with Pass / Send back buttons |

## 4. Put it online (GitHub → Vercel + Render, data in Supabase)

Vercel can't run .NET, so the app is split in three. All the services below have free plans:

- **Website** (`frontend/`) on **Vercel**. `frontend/vercel.json` forwards every `/api/...` request to the API, so the browser only ever talks to the Vercel address and sign-in cookies work normally.
- **API** (`backend/Sprintly.Api`) on **Render**, built from `backend/Sprintly.Api/Dockerfile` and set up by `render.yaml`.
- **Database** on **Supabase** (Postgres). The API uses it whenever `ConnectionStrings__Supabase` is set. Without it (on your own computer) it keeps using the local `sprintly.db`.
  - The first time the API starts, it creates its tables in Supabase and adds the demo data.
  - The login-cookie keys are stored there too, so people stay signed in when Render restarts the API.

Accounts you need: https://github.com, https://supabase.com, https://render.com, https://vercel.com. On Render and Vercel you can sign up with your GitHub account.

Steps:

1. **Put the code on GitHub.** Create an empty **private** repository on github.com (no README). Then, in the `Sprintly` folder:
   ```bash
   git remote add origin https://github.com/<you>/sprintly.git
   ```
   ```bash
   git push -u origin main
   ```
   The first push opens a browser window to sign in to GitHub.
2. **Database.** In Supabase, create a project and save its database password. Click **Connect**, choose **Session pooler**, and copy the connection string (it starts with `postgresql://postgres.`). Replace `[YOUR-PASSWORD]` in it with your password. If the password contains `@ # / : ?`, write it URL-encoded (e.g. `@` → `%40`). Keep this string private.
3. **API on Render.**
   - Choose **New → Blueprint** and pick the repository.
   - When it asks for `ConnectionStrings__Supabase`, paste the connection string, then click **Apply**.
   - When it's live, open `<render-address>/api/me`. A 401 answer means it's working.
4. **Point the website at it.** If your Render address isn't `https://sprintly-api.onrender.com`, put yours in `frontend/vercel.json`, then commit and push.
5. **Website on Vercel.** Go to https://vercel.com/new and import the repository. Set **Root Directory** to `frontend`, leave Framework as **Other**, and click **Deploy**.

After that, every `git push` redeploys both automatically. Your data stays in Supabase.

Limits of the free plans:
- Render's free API sleeps after about 15 minutes without visitors. The first request after that takes about a minute.
- Supabase pauses free projects after about a week with no activity. Resume it from the Supabase dashboard.

## Features (from the Figma design)

- Sign in and sign out with secure cookies. Passwords are stored hashed.
- **Overview dashboard**: stats, sprint progress ring, upcoming deadlines, team workload, recent activity.
- **Kanban board**: To do → In progress → Review → Testing → Done. Move cards by dragging them or with the ••• menu. On mobile, each card has a status dropdown instead.
- **Testing workflow**: when a task moves to *Testing*, it's assigned automatically to the tester with the fewest open tasks. *Send back* returns it to the person who worked on it before.
- **Team page** (managers only): workload per person, add members, delete members. A deleted member's tasks go to the manager who deleted them.
- **Workspaces** (managers only): add, rename, delete. Each workspace has its own tasks.
- Search (`Ctrl + K`), plus filters by priority and label.
- Responsive layout for desktop, tablet and phone.

## API reference

All endpoints except login require you to be signed in.

| Method | URL | Who | Purpose |
|---|---|---|---|
| POST | `/api/login` | anyone | `{ username, password }` |
| POST | `/api/logout` | signed in | |
| GET | `/api/me` | signed in | current user |
| PUT | `/api/me/password` | signed in | `{ currentPassword, newPassword }` |
| GET | `/api/workspaces` | signed in | |
| POST / PUT / DELETE | `/api/workspaces[/{id}]` | manager | `{ name }` |
| GET | `/api/workspaces/{id}/tasks` | signed in | filtered by role |
| POST | `/api/workspaces/{id}/tasks` | manager | `{ title, description, assigneeId, priority, label, dueDate }` |
| PATCH | `/api/tasks/{id}/status` | signed in | `{ status }` |
| DELETE | `/api/tasks/{id}` | manager | |
| GET / POST | `/api/users` | manager | `{ name, username, password, accountRole, department }` |
| DELETE | `/api/users/{id}` | manager | |
