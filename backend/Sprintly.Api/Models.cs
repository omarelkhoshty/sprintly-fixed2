// ============================================================
// Models.cs — the three database tables and the request bodies
// ============================================================
using System.ComponentModel.DataAnnotations.Schema;

namespace Sprintly;

// A person who can sign in
public class User
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";     // never the real password
    public string AccountRole { get; set; } = "employee"; // "manager" or "employee"
    public string Department { get; set; } = "Other";
    public string Role { get; set; } = "";             // job title, e.g. "Backend engineer"
    public string Initials { get; set; } = "";
    public string Avatar { get; set; } = "#8b5cf6";    // avatar colour

    [NotMapped] public bool IsManager => AccountRole == "manager";
    [NotMapped] public bool IsTester => AccountRole == "employee" && Department == "Software Testing";
}

// A group of tasks (for example one team or product)
public class Workspace
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
}

// One card on the Kanban board
public class TaskItem
{
    public int Id { get; set; }
    public string Key { get; set; } = "";              // e.g. "SP-42"
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string Priority { get; set; } = "Medium";   // Low, Medium, High
    public string Status { get; set; } = "To do";      // To do, In progress, In review, Testing, Done
    public DateOnly? DueDate { get; set; }
    public string Label { get; set; } = "Design";
    public int SubtasksDone { get; set; }
    public int SubtasksTotal { get; set; }
    public int Comments { get; set; }

    public int WorkspaceId { get; set; }
    public int? AssigneeId { get; set; }
    public User? Assignee { get; set; }
    public int? PreviousAssigneeId { get; set; }       // who to return it to after "Send back"
}

// JSON bodies the website sends
public record LoginBody(string Username, string Password);
public record PasswordBody(string CurrentPassword, string NewPassword);
public record NameBody(string Name);
public record StatusBody(string Status);
public record NewTaskBody(string Title, string? Description, int? AssigneeId, string Priority, string Label, DateOnly? DueDate);
public record NewUserBody(string Name, string Username, string Password, string AccountRole, string Department);
