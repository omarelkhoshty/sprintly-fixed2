// ============================================================
// Database.cs — the database (Supabase Postgres online, SQLite locally) and its demo data
// ============================================================
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace Sprintly;

public class AppDb : DbContext, IDataProtectionKeyContext
{
    public AppDb(DbContextOptions<AppDb> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Workspace> Workspaces => Set<Workspace>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();

    // The keys that sign the login cookies. Online they're kept in Supabase, so people stay
    // signed in when the server restarts or wakes up from sleep.
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    // Supabase shows its connection string as a URL (postgresql://user:password@host:5432/postgres).
    // Npgsql needs "Host=...;Username=..." instead, so convert it. Strings already in that form pass through.
    public static string ToNpgsqlConnectionString(string value)
    {
        value = value.Trim();
        if (!value.StartsWith("postgres://") && !value.StartsWith("postgresql://")) return value;

        var uri = new Uri(value);
        var login = uri.UserInfo.Split(':', 2);
        var database = uri.AbsolutePath.Trim('/');
        return new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Username = Uri.UnescapeDataString(login[0]),
            Password = login.Length > 1 ? Uri.UnescapeDataString(login[1]) : "",
            Database = database == "" ? "postgres" : database,
            SslMode = SslMode.Require, // Supabase only accepts encrypted connections
        }.ConnectionString;
    }

    // Creates the tables and fills them with demo data the first time the app runs
    public void Seed()
    {
        // EnsureCreated() isn't used: a Supabase database already contains Supabase's own tables,
        // so EnsureCreated() would think everything exists and skip creating Sprintly's tables.
        var creator = Database.GetService<IRelationalDatabaseCreator>();
        if (!creator.Exists()) creator.Create();
        try { Users.Any(); }
        catch { creator.CreateTables(); } // Sprintly's tables aren't there yet

        if (Users.Any()) return; // already has data

        var hasher = new PasswordHasher<User>();
        User Person(string name, string role, string initials, string color, string username,
                    string password, string accountRole, string department)
        {
            var user = new User { Name = name, Role = role, Initials = initials, Avatar = color,
                                  Username = username, AccountRole = accountRole, Department = department };
            user.PasswordHash = hasher.HashPassword(user, password);
            return user;
        }

        var judy = Person("Judy Mohamed", "Product designer", "JM", "#8b5cf6", "judy", "judy123", "employee", "Other");
        var carole = Person("Carole Adel", "Backend engineer", "CA", "#0ea5e9", "carole", "carole123", "employee", "Backend");
        var omar = Person("Omar Mohamed", "Product manager", "OM", "#f59e0b", "omar", "manager123", "manager", "Business analyst");
        var sara = Person("Sara Hassan", "Software tester", "SH", "#10b981", "sara", "sara123", "employee", "Software Testing");
        var lina = Person("Lina Samir", "Frontend engineer", "LS", "#ec4899", "lina", "lina123", "employee", "Frontend");
        Users.AddRange(judy, carole, omar, sara, lina);

        var workspace = new Workspace { Name = "Nova workspace" };
        Workspaces.Add(workspace);
        SaveChanges(); // gives the workspace its Id

        // Due dates are counted from today so the dashboard always looks current
        var today = DateOnly.FromDateTime(DateTime.Today);
        TaskItem Task(string key, string title, string description, User who, string priority,
                      string status, int dueInDays, string label, int done, int total, int comments) => new()
        {
            Key = key, Title = title, Description = description, Assignee = who, Priority = priority,
            Status = status, DueDate = today.AddDays(dueInDays), Label = label,
            SubtasksDone = done, SubtasksTotal = total, Comments = comments, WorkspaceId = workspace.Id,
        };

        Tasks.AddRange(
            Task("SP-42", "Refine dashboard navigation", "Simplify the global navigation and align states across screens.", judy, "High", "In progress", 2, "Design", 3, 5, 4),
            Task("SP-37", "Competitor feature analysis", "Review onboarding and reporting patterns across leading tools.", omar, "Low", "To do", 4, "Research", 1, 4, 2),
            Task("SP-39", "Create project API schema", "Define task, project and member entities for the first release.", carole, "High", "In progress", 1, "Backend", 4, 7, 6),
            Task("SP-44", "Build responsive board", "Implement mobile and desktop behavior for the Kanban workspace.", lina, "Medium", "In review", 0, "Frontend", 6, 6, 3),
            Task("SP-31", "Map the employee journey", "Document the shortest path from assignment to task completion.", judy, "Medium", "Done", -4, "Design", 5, 5, 5),
            Task("SP-34", "Authentication flow prototype", "Validate sign-in and role switching with the product team.", lina, "Medium", "Done", -5, "Frontend", 4, 4, 1),
            Task("SP-46", "Prepare usability test", "Write five short scenarios for first-time employee testing.", judy, "High", "To do", 6, "Research", 0, 3, 0),
            Task("SP-28", "Set up component tokens", "Create reusable color, spacing and typography foundations.", judy, "Low", "Done", -7, "Design", 6, 6, 2));
        SaveChanges();
    }
}
