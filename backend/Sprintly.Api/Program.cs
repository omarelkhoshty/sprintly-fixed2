// ============================================================
// Program.cs — starts the server and defines every API route
//
// Routes (all under /api):
//   POST   /login, /logout            GET /me
//   PUT    /me/password                                               (own password)
//   GET    /workspaces                POST, PUT /{id}, DELETE /{id}   (managers)
//   GET    /workspaces/{id}/tasks     POST                            (managers)
//   GET    /workspaces/{id}/tasks.xml                                 (XML data interchange)
//   PATCH  /tasks/{id}/status         DELETE /tasks/{id}              (managers)
//   GET    /users                     POST, DELETE /{id}              (managers)
// ============================================================
using System.Security.Claims;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Sprintly;

var builder = WebApplication.CreateBuilder(args);

// Hosting platforms like Render tell the app which port to listen on through the PORT variable
if (Environment.GetEnvironmentVariable("PORT") is string port && port != "")
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// ---------- Services ----------
var supabase = builder.Configuration.GetConnectionString("Supabase");
if (!string.IsNullOrWhiteSpace(supabase))
{
    builder.Services.AddDbContext<AppDb>(o => o.UseNpgsql(AppDb.ToNpgsqlConnectionString(supabase)));
    builder.Services.AddDataProtection().SetApplicationName("Sprintly").PersistKeysToDbContext<AppDb>();
}
else
    builder.Services.AddDbContext<AppDb>(o => o.UseSqlite("Data Source=sprintly.db"));

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o =>
{
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
});
builder.Services.AddAuthorization();

var app = builder.Build();

// ---------- Database: create + demo data ----------
using (var scope = app.Services.CreateScope())
    scope.ServiceProvider.GetRequiredService<AppDb>().Seed();

// ---------- Website: serve the HTML/CSS/JS from ../../frontend ----------
var sitePath = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "frontend"));
if (Directory.Exists(sitePath))
{
    var site = new PhysicalFileProvider(sitePath);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = site });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = site });
}

app.UseAuthentication();
app.UseAuthorization();

// ---------- Helpers ----------
var hasher = new PasswordHasher<User>();
var usernameRegex = new Regex(@"^[a-zA-Z0-9._-]{3,20}$");
var nameRegex = new Regex(@"^[a-zA-Z\s'-]{2,50}$");
var passwordRegex = new Regex(@"^(?=.*[A-Za-z])(?=.*\d).{4,}$");
var titleRegex = new Regex(@"^.{3,100}$");

// The only values the server accepts (same lists as common.js)
string[] statuses = { "To do", "In progress", "In review", "Testing", "Done" };
string[] priorities = { "Low", "Medium", "High" };
string[] labels = { "Design", "Frontend", "Backend", "Research", "Business Analysis", "Bug Fix", "Software Testing" };
string[] departments = { "Frontend", "Backend", "Bug fix", "Data analyst", "Data engineer", "Business analyst", "Software Testing", "Other" };
string[] accountRoles = { "manager", "employee" };

async Task<User?> CurrentUser(HttpContext http, AppDb db) =>
    int.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? await db.Users.FindAsync(id) : null;

IResult Error(int status, string message) => Results.Json(new { message }, statusCode: status);

object UserJson(User u) => new { u.Id, u.Name, u.Username, u.AccountRole, u.Department, u.Role, u.Initials, u.Avatar };
object TaskJson(TaskItem t) => new
{
    t.Id, t.Key, t.Title, t.Description, t.Priority, t.Status, t.DueDate, t.Label, t.Comments, t.WorkspaceId,
    Subtasks = $"{t.SubtasksDone}/{t.SubtasksTotal}",
    Assignee = t.Assignee == null ? null : new { t.Assignee.Id, t.Assignee.Name, t.Assignee.Initials, t.Assignee.Avatar },
};

var api = app.MapGroup("/api").RequireAuthorization();
var manager = app.MapGroup("/api").RequireAuthorization(p => p.RequireRole("manager"));

// ============================================================
// Sign in / out
// ============================================================
app.MapPost("/api/login", async (LoginBody body, AppDb db, HttpContext http) =>
{
    var name = body.Username.Trim().ToLower();
    var user = await db.Users.FirstOrDefaultAsync(u => u.Username.ToLower() == name || u.Name.ToLower() == name);
    if (user == null || hasher.VerifyHashedPassword(user, user.PasswordHash, body.Password) == PasswordVerificationResult.Failed)
        return Error(401, "Incorrect username or password.");

    var claims = new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()), new Claim(ClaimTypes.Role, user.AccountRole) };
    await http.SignInAsync(new ClaimsPrincipal(new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme)));
    return Results.Ok(UserJson(user));
});

api.MapPost("/logout", async (HttpContext http) => { await http.SignOutAsync(); return Results.Ok(); });

api.MapGet("/me", async (HttpContext http, AppDb db) =>
    await CurrentUser(http, db) is User me ? Results.Ok(UserJson(me)) : Results.Unauthorized());

// Every signed-in user can change their own password
api.MapPut("/me/password", async (PasswordBody body, HttpContext http, AppDb db) =>
{
    var me = await CurrentUser(http, db);
    if (me == null) return Results.Unauthorized();
    // 400, not 401: the website treats 401 as "signed out"
    if (string.IsNullOrEmpty(body.CurrentPassword) || hasher.VerifyHashedPassword(me, me.PasswordHash, body.CurrentPassword) == PasswordVerificationResult.Failed)
        return Error(400, "Current password is incorrect.");
    if (string.IsNullOrEmpty(body.NewPassword) || !passwordRegex.IsMatch(body.NewPassword))
        return Error(400, "New password must be at least 4 characters and contain both letters and numbers.");

    me.PasswordHash = hasher.HashPassword(me, body.NewPassword);
    db.SaveChanges();
    return Results.Ok();
});

// ============================================================
// Workspaces
// ============================================================
api.MapGet("/workspaces", (AppDb db) => db.Workspaces.OrderBy(w => w.Id).ToList());

manager.MapPost("/workspaces", (NameBody body, AppDb db) =>
{
    if (string.IsNullOrWhiteSpace(body.Name)) return Error(400, "Workspace name is required.");
    var ws = new Workspace { Name = body.Name.Trim() };
    db.Workspaces.Add(ws);
    db.SaveChanges();
    return Results.Ok(ws);
});

manager.MapPut("/workspaces/{id}", (int id, NameBody body, AppDb db) =>
{
    var ws = db.Workspaces.Find(id);
    if (ws == null) return Results.NotFound();
    if (string.IsNullOrWhiteSpace(body.Name)) return Error(400, "Workspace name is required.");
    ws.Name = body.Name.Trim();
    db.SaveChanges();
    return Results.Ok(ws);
});

manager.MapDelete("/workspaces/{id}", (int id, AppDb db) =>
{
    if (db.Workspaces.Count() < 2) return Error(400, "You need at least one workspace.");
    db.Tasks.Where(t => t.WorkspaceId == id).ExecuteDelete();
    db.Workspaces.Where(w => w.Id == id).ExecuteDelete();
    return Results.Ok();
});

// ============================================================
// Tasks (JSON & XML)
// ============================================================
api.MapGet("/workspaces/{id}/tasks", async (int id, HttpContext http, AppDb db) =>
{
    var me = await CurrentUser(http, db);
    if (me == null) return Results.Unauthorized();

    var tasks = db.Tasks.Include(t => t.Assignee).Where(t => t.WorkspaceId == id);
    if (!me.IsManager) tasks = tasks.Where(t => t.AssigneeId == me.Id);
    if (me.IsTester) tasks = tasks.Where(t => t.Status == "Testing");
    return Results.Ok(tasks.OrderByDescending(t => t.Id).AsEnumerable().Select(TaskJson));
});

// XML endpoint for AJAX/XML data interchange requirement
api.MapGet("/workspaces/{id}/tasks.xml", async (int id, HttpContext http, AppDb db) =>
{
    var me = await CurrentUser(http, db);
    if (me == null) return Results.Unauthorized();

    var tasks = db.Tasks.Include(t => t.Assignee).Where(t => t.WorkspaceId == id);
    if (!me.IsManager) tasks = tasks.Where(t => t.AssigneeId == me.Id);
    if (me.IsTester) tasks = tasks.Where(t => t.Status == "Testing");

    var xml = new XElement("tasks",
        tasks.OrderByDescending(t => t.Id).AsEnumerable().Select(t =>
            new XElement("task",
                new XAttribute("id", t.Id),
                new XElement("key", t.Key),
                new XElement("title", t.Title),
                new XElement("status", t.Status),
                new XElement("priority", t.Priority),
                new XElement("label", t.Label),
                new XElement("assignee", t.Assignee?.Name ?? "Unassigned")
            )
        )
    );
    return Results.Content(xml.ToString(), "application/xml; charset=utf-8");
});

manager.MapPost("/workspaces/{id}/tasks", (int id, NewTaskBody body, AppDb db) =>
{
    if (string.IsNullOrWhiteSpace(body.Title) || !titleRegex.IsMatch(body.Title.Trim()))
        return Error(400, "Task title must be between 3 and 100 characters.");

    if (!priorities.Contains(body.Priority)) return Error(400, "Choose a valid priority.");
    if (!labels.Contains(body.Label)) return Error(400, "Choose a valid label.");
    if (db.Workspaces.Find(id) == null) return Error(404, "Workspace not found.");
    if (body.AssigneeId is int assigneeId)
    {
        var assignee = db.Users.Find(assigneeId);
        if (assignee == null || assignee.IsTester) return Error(400, "Choose a valid assignee.");
    }

    var next = db.Tasks.AsEnumerable().Select(t => int.TryParse(t.Key.Replace("SP-", ""), out var n) ? n : 0).DefaultIfEmpty(0).Max() + 1;
    var task = new TaskItem
    {
        Key = $"SP-{next}", Title = body.Title.Trim(), WorkspaceId = id,
        Description = string.IsNullOrWhiteSpace(body.Description) ? "New project task" : body.Description.Trim(),
        AssigneeId = body.AssigneeId, Priority = body.Priority, Label = body.Label, DueDate = body.DueDate,
    };
    db.Tasks.Add(task);
    db.SaveChanges();
    db.Entry(task).Reference(t => t.Assignee).Load();
    return Results.Ok(TaskJson(task));
});

api.MapPatch("/tasks/{id}/status", async (int id, StatusBody body, HttpContext http, AppDb db) =>
{
    var me = await CurrentUser(http, db);
    var task = await db.Tasks.Include(t => t.Assignee).FirstOrDefaultAsync(t => t.Id == id);
    if (me == null) return Results.Unauthorized();
    if (task == null) return Results.NotFound();
    if (!statuses.Contains(body.Status)) return Error(400, "Choose a valid status.");

    if (!me.IsManager && task.AssigneeId != me.Id) return Error(403, "You can only move tasks assigned to you.");
    if (me.IsTester && task.Status != "Testing") return Error(403, "Testers only work on tasks in Testing.");

    if (body.Status == "Testing" && task.Status != "Testing")
    {
        var testers = db.Users.Where(u => u.AccountRole == "employee" && u.Department == "Software Testing").ToList();
        var tester = testers.OrderBy(u => db.Tasks.Count(t => t.AssigneeId == u.Id && t.Status != "Done")).FirstOrDefault();
        if (tester != null)
        {
            task.PreviousAssigneeId = task.AssigneeId;
            task.AssigneeId = tester.Id;
        }
    }
    else if (task.Status == "Testing" && body.Status != "Done" && task.PreviousAssigneeId != null)
    {
        task.AssigneeId = task.PreviousAssigneeId;
    }

    task.Status = body.Status;
    db.SaveChanges();
    db.Entry(task).Reference(t => t.Assignee).Load();
    return Results.Ok(TaskJson(task));
});

manager.MapDelete("/tasks/{id}", (int id, AppDb db) =>
{
    db.Tasks.Where(t => t.Id == id).ExecuteDelete();
    return Results.Ok();
});

// ============================================================
// Team members (managers only)
// ============================================================
manager.MapGet("/users", (AppDb db) => db.Users.OrderBy(u => u.Id).AsEnumerable().Select(UserJson));

manager.MapPost("/users", (NewUserBody body, AppDb db) =>
{
    if (string.IsNullOrWhiteSpace(body.Name) || !nameRegex.IsMatch(body.Name.Trim()))
        return Error(400, "Full name must be 2–50 letters only.");
    if (string.IsNullOrWhiteSpace(body.Username) || !usernameRegex.IsMatch(body.Username.Trim()))
        return Error(400, "Username must be 3–20 characters (letters, numbers, ., _, -).");
    if (!accountRoles.Contains(body.AccountRole)) return Error(400, "Choose a valid account type.");
    if (!departments.Contains(body.Department)) return Error(400, "Choose a valid department.");
    if (string.IsNullOrEmpty(body.Password) || !passwordRegex.IsMatch(body.Password))
        return Error(400, "Password must be at least 4 characters and contain both letters and numbers.");
    if (db.Users.Any(u => u.Username.ToLower() == body.Username.Trim().ToLower()))
        return Error(409, "That username is already taken.");

    string[] colors = { "#8b5cf6", "#0ea5e9", "#f59e0b", "#ec4899", "#10b981", "#ef4444", "#14b8a6" };
    var name = body.Name.Trim();
    var user = new User
    {
        Name = name, Username = body.Username.Trim(), AccountRole = body.AccountRole, Department = body.Department,
        Role = body.AccountRole == "manager" ? "Product manager" : $"{body.Department} team",
        Initials = string.Concat(name.Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(w => w[0])).ToUpper(),
        Avatar = colors[db.Users.Count() % colors.Length],
    };
    user.PasswordHash = hasher.HashPassword(user, body.Password);
    db.Users.Add(user);
    db.SaveChanges();
    return Results.Ok(UserJson(user));
});

manager.MapDelete("/users/{id}", async (int id, HttpContext http, AppDb db) =>
{
    var me = await CurrentUser(http, db);
    if (me == null) return Results.Unauthorized();
    if (me.Id == id) return Error(400, "You can't delete your own account.");

    db.Tasks.Where(t => t.AssigneeId == id).ExecuteUpdate(s => s.SetProperty(t => t.AssigneeId, me.Id));
    db.Tasks.Where(t => t.PreviousAssigneeId == id).ExecuteUpdate(s => s.SetProperty(t => t.PreviousAssigneeId, (int?)null));
    db.Users.Where(u => u.Id == id).ExecuteDelete();
    return Results.Ok();
});

app.Run();
