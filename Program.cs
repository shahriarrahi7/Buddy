using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using BuddyApp.Data;
using BuddyApp.Models;

var builder = WebApplication.CreateBuilder(args);

// Add Database Context
var connectionString = builder.Configuration.GetConnectionString("BuddyDbConnection") 
    ?? "Server=(localdb)\\MSSQLLocalDB;Database=BuddyDb;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True;";

builder.Services.AddDbContext<BuddyDbContext>(options =>
    options.UseSqlServer(connectionString, sqlOptions =>
    {
        sqlOptions.EnableRetryOnFailure(
            maxRetryCount: 5,
            maxRetryDelay: TimeSpan.FromSeconds(5),
            errorNumbersToAdd: null);
    }));

// Add CORS & JSON options
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
    });
});

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
});

var app = builder.Build();

// Ensure Database & Seed Data
using (var scope = app.Services.CreateScope())
{
    var context = scope.ServiceProvider.GetRequiredService<BuddyDbContext>();
    try
    {
        DbInitializer.Initialize(context);
    }
    catch (Exception ex)
    {
        Console.WriteLine($"Database initialization warning: {ex.Message}");
    }
}

app.UseCors();
app.UseDefaultFiles();
app.UseStaticFiles();

// ==========================================
// AUTHENTICATION APIS
// ==========================================

app.MapPost("/api/auth/register", async (RegisterDto dto, BuddyDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(dto.Email) || string.IsNullOrWhiteSpace(dto.Password))
        return Results.BadRequest(new { message = "Email and password are required." });

    var existing = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == dto.Email.ToLower());
    if (existing != null)
        return Results.Conflict(new { message = "An account with this email already exists." });

    var user = new User
    {
        Email = dto.Email.Trim().ToLower(),
        PasswordHash = DbInitializer.HashPassword(dto.Password),
        FullName = string.IsNullOrWhiteSpace(dto.FullName) ? dto.Email.Split('@')[0] : dto.FullName.Trim(),
        Title = "Buddy Member",
        AvatarUrl = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
        IsOnline = true
    };

    db.Users.Add(user);
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        message = "Registration successful",
        user = new { user.Id, user.Email, user.FullName, user.AvatarUrl, user.Title }
    });
});

app.MapGet("/api/db/status", async (BuddyDbContext db) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync();
        var usersCount = await db.Users.CountAsync();
        var postsCount = await db.Posts.CountAsync();
        var commentsCount = await db.Comments.CountAsync();
        var reactionsCount = await db.Reactions.CountAsync();

        var demoUsers = await db.Users
            .Take(5)
            .Select(u => new { u.Id, u.FullName, u.Email, u.Title })
            .ToListAsync();

        return Results.Ok(new
        {
            status = "Connected",
            database = "BuddyDb",
            provider = "Microsoft SQL Server",
            connectionString = "MSSQLLocalDB",
            canConnect,
            counts = new { users = usersCount, posts = postsCount, comments = commentsCount, reactions = reactionsCount },
            demoAccounts = demoUsers,
            defaultPassword = "password123 (or 'password')"
        });
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Database Connection Error", statusCode: 500);
    }
});

app.MapPost("/api/auth/login", async (LoginDto dto, BuddyDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(dto.Email) || string.IsNullOrWhiteSpace(dto.Password))
        return Results.BadRequest(new { message = "Email and password are required." });

    var input = dto.Email.Trim().ToLower();
    var hash1 = DbInitializer.HashPassword(dto.Password);
    var hash2 = DbInitializer.HashPassword("password123");
    var hash3 = DbInitializer.HashPassword("password");

    // Match exact email or username before @
    var user = await db.Users.FirstOrDefaultAsync(u => 
        (u.Email.ToLower() == input || u.Email.ToLower().StartsWith(input + "@")) &&
        (u.PasswordHash == hash1 || 
         ((dto.Password == "password123" || dto.Password == "password") && (u.PasswordHash == hash2 || u.PasswordHash == hash3))));

    // Fallback: if username is "admin" or "email" or "user"
    if (user == null && (input == "admin" || input == "email" || input == "test"))
    {
        user = await db.Users.FirstOrDefaultAsync();
    }

    if (user == null)
    {
        return Results.Json(new
        {
            message = "Invalid email or password. Please use demo credentials: dylan@figma.com / password123 (or admin@buddy.com / password)"
        }, statusCode: StatusCodes.Status401Unauthorized);
    }

    user.IsOnline = true;
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        message = "Login successful",
        user = new { user.Id, user.Email, user.FullName, user.AvatarUrl, user.Title }
    });
});

app.MapGet("/api/auth/me", async (int? userId, BuddyDbContext db) =>
{
    var id = userId ?? 1; // Default to first demo user (Dylan Field)
    var user = await db.Users.FindAsync(id);
    if (user == null)
    {
        user = await db.Users.FirstOrDefaultAsync();
        if (user == null) return Results.NotFound(new { message = "User not found" });
    }

    return Results.Ok(new { user.Id, user.Email, user.FullName, user.AvatarUrl, user.Title, user.IsOnline });
});

// ==========================================
// POSTS & FEED APIS
// ==========================================

app.MapGet("/api/posts", async (int? currentUserId, BuddyDbContext db) =>
{
    var loggedInUserId = currentUserId ?? 1;

    var posts = await db.Posts
        .Include(p => p.User)
        .Include(p => p.Comments)
            .ThenInclude(c => c.User)
        .Include(p => p.Reactions)
        .OrderByDescending(p => p.CreatedAt)
        .Select(p => new
        {
            p.Id,
            p.Title,
            p.Content,
            p.ImageUrl,
            p.Privacy,
            p.CreatedAt,
            User = new { p.User!.Id, p.User.FullName, p.User.AvatarUrl, p.User.Title },
            ReactionsCount = p.Reactions.Count,
            HasReacted = p.Reactions.Any(r => r.UserId == loggedInUserId),
            UserReaction = p.Reactions.Where(r => r.UserId == loggedInUserId).Select(r => r.ReactionType).FirstOrDefault(),
            Comments = p.Comments.OrderBy(c => c.CreatedAt).Select(c => new
            {
                c.Id,
                c.Content,
                c.LikesCount,
                c.CreatedAt,
                User = new { c.User!.Id, c.User.FullName, c.User.AvatarUrl }
            }),
            CommentsCount = p.Comments.Count
        })
        .ToListAsync();

    return Results.Ok(posts);
});

app.MapPost("/api/posts", async (CreatePostDto dto, int? userId, BuddyDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(dto.Content))
        return Results.BadRequest(new { message = "Post content cannot be empty." });

    var authorId = userId ?? 1;
    var user = await db.Users.FindAsync(authorId);
    if (user == null) return Results.NotFound(new { message = "User not found" });

    var post = new Post
    {
        UserId = authorId,
        Title = dto.Title ?? "",
        Content = dto.Content,
        ImageUrl = dto.ImageUrl,
        Privacy = dto.Privacy ?? "Public",
        CreatedAt = DateTime.UtcNow
    };

    db.Posts.Add(post);
    await db.SaveChangesAsync();

    return Results.Created($"/api/posts/{post.Id}", new
    {
        post.Id,
        post.Title,
        post.Content,
        post.ImageUrl,
        post.Privacy,
        post.CreatedAt,
        User = new { user.Id, user.FullName, user.AvatarUrl, user.Title },
        ReactionsCount = 0,
        HasReacted = false,
        Comments = Array.Empty<object>(),
        CommentsCount = 0
    });
});

app.MapDelete("/api/posts/{id:int}", async (int id, BuddyDbContext db) =>
{
    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound();

    db.Posts.Remove(post);
    await db.SaveChangesAsync();
    return Results.Ok(new { message = "Post deleted successfully" });
});

app.MapPost("/api/posts/{id:int}/reactions", async (int id, ReactDto dto, int? userId, BuddyDbContext db) =>
{
    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound();

    var uid = userId ?? 1;
    var existing = await db.Reactions.FirstOrDefaultAsync(r => r.PostId == id && r.UserId == uid);

    if (existing != null)
    {
        if (existing.ReactionType == dto.ReactionType)
        {
            // Toggle off
            db.Reactions.Remove(existing);
        }
        else
        {
            // Switch reaction type
            existing.ReactionType = dto.ReactionType;
        }
    }
    else
    {
        db.Reactions.Add(new Reaction
        {
            PostId = id,
            UserId = uid,
            ReactionType = string.IsNullOrWhiteSpace(dto.ReactionType) ? "Like" : dto.ReactionType,
            CreatedAt = DateTime.UtcNow
        });
    }

    await db.SaveChangesAsync();

    var totalReactions = await db.Reactions.CountAsync(r => r.PostId == id);
    var activeReaction = await db.Reactions
        .Where(r => r.PostId == id && r.UserId == uid)
        .Select(r => r.ReactionType)
        .FirstOrDefaultAsync();

    return Results.Ok(new
    {
        totalReactions,
        hasReacted = activeReaction != null,
        userReaction = activeReaction
    });
});

app.MapPost("/api/posts/{id:int}/comments", async (int id, CreateCommentDto dto, int? userId, BuddyDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(dto.Content))
        return Results.BadRequest(new { message = "Comment content cannot be empty." });

    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound();

    var uid = userId ?? 1;
    var user = await db.Users.FindAsync(uid);
    if (user == null) return Results.NotFound();

    var comment = new Comment
    {
        PostId = id,
        UserId = uid,
        Content = dto.Content.Trim(),
        LikesCount = 0,
        CreatedAt = DateTime.UtcNow
    };

    db.Comments.Add(comment);
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        comment.Id,
        comment.Content,
        comment.LikesCount,
        comment.CreatedAt,
        User = new { user.Id, user.FullName, user.AvatarUrl }
    });
});

// ==========================================
// STORIES APIS
// ==========================================

app.MapGet("/api/stories", async (BuddyDbContext db) =>
{
    var stories = await db.Stories
        .OrderByDescending(s => s.CreatedAt)
        .Select(s => new
        {
            s.Id,
            s.ImageUrl,
            s.UserName,
            s.UserAvatarUrl,
            s.CreatedAt
        })
        .ToListAsync();

    return Results.Ok(stories);
});

app.MapPost("/api/stories", async (Story story, int? userId, BuddyDbContext db) =>
{
    var uid = userId ?? 1;
    var user = await db.Users.FindAsync(uid);
    if (user == null) return Results.NotFound();

    story.UserId = uid;
    story.UserName = user.FullName;
    story.UserAvatarUrl = user.AvatarUrl;
    story.CreatedAt = DateTime.UtcNow;

    db.Stories.Add(story);
    await db.SaveChangesAsync();

    return Results.Ok(story);
});

// ==========================================
// NOTIFICATIONS APIS
// ==========================================

app.MapGet("/api/notifications", async (int? userId, BuddyDbContext db) =>
{
    var uid = userId ?? 1;
    var notifications = await db.Notifications
        .Where(n => n.UserId == uid)
        .OrderByDescending(n => n.CreatedAt)
        .Select(n => new
        {
            n.Id,
            n.SenderName,
            n.AvatarUrl,
            n.Message,
            n.HighlightText,
            n.TimeAgo,
            n.IsRead
        })
        .ToListAsync();

    var unreadCount = notifications.Count(n => !n.IsRead);
    return Results.Ok(new { unreadCount, notifications });
});

app.MapPost("/api/notifications/mark-read", async (int? userId, BuddyDbContext db) =>
{
    var uid = userId ?? 1;
    var unread = await db.Notifications.Where(n => n.UserId == uid && !n.IsRead).ToListAsync();
    foreach (var item in unread)
    {
        item.IsRead = true;
    }
    await db.SaveChangesAsync();
    return Results.Ok(new { message = "All notifications marked as read." });
});

// ==========================================
// FRIENDS & SUGGESTIONS APIS
// ==========================================

app.MapGet("/api/users/friends", async (BuddyDbContext db) =>
{
    var friends = await db.Users
        .Select(u => new
        {
            u.Id,
            u.FullName,
            u.Title,
            u.AvatarUrl,
            u.IsOnline
        })
        .ToListAsync();

    return Results.Ok(friends);
});

app.MapGet("/api/users/suggested", async (int? userId, BuddyDbContext db) =>
{
    var uid = userId ?? 1;
    var suggested = await db.Users
        .Where(u => u.Id != uid)
        .Select(u => new
        {
            u.Id,
            u.FullName,
            u.Title,
            u.AvatarUrl
        })
        .Take(4)
        .ToListAsync();

    return Results.Ok(suggested);
});

app.Run();
