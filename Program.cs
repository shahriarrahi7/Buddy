using System.Net.Mail;
using System.Text.Json;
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
    options.SerializerOptions.Converters.Add(new UtcDateTimeConverter());
});

var app = builder.Build();

// Ensure Database & Seed Data
using (var scope = app.Services.CreateScope())
{
    var context = scope.ServiceProvider.GetRequiredService<BuddyDbContext>();
    try
    {
        DbInitializer.Initialize(context);
        Console.WriteLine("Database initialized and ready.");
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
// HELPERS
// ==========================================

static bool IsValidEmail(string email)
{
    if (string.IsNullOrWhiteSpace(email)) return false;
    try
    {
        var addr = new MailAddress(email.Trim());
        return addr.Address.Equals(email.Trim(), StringComparison.OrdinalIgnoreCase)
            && addr.Host.Contains('.');
    }
    catch
    {
        return false;
    }
}

static string? NormalizeSafeUrl(string? url)
{
    if (string.IsNullOrWhiteSpace(url)) return null;
    var trimmed = url.Trim();
    if (trimmed.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase) && !trimmed.Contains(".."))
    {
        return trimmed;
    }
    if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) &&
        (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
    {
        return uri.AbsoluteUri;
    }
    return null;
}

static string NormalizeReactionType(string? reactionType)
{
    return (reactionType?.Trim().ToLowerInvariant()) switch
    {
        "like" => "Like",
        "haha" => "Haha",
        "heart" => "Heart",
        "love" => "Heart",
        _ => "Like"
    };
}

static async Task AddNotificationAsync(BuddyDbContext db, int recipientId, User sender, string message, string highlightText)
{
    if (recipientId == sender.Id) return;
    db.Notifications.Add(new Notification
    {
        UserId = recipientId,
        SenderName = sender.FullName,
        AvatarUrl = sender.AvatarUrl,
        Message = message,
        HighlightText = highlightText,
        TimeAgo = string.Empty,
        IsRead = false,
        CreatedAt = DateTime.UtcNow
    });
    await db.SaveChangesAsync();
}

static object MapUserDto(User u) => new
{
    u.Id,
    u.Email,
    u.FullName,
    u.AvatarUrl,
    u.Title,
    u.IsOnline
};

const string DefaultAvatarUrl = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80";

// ==========================================
// HEALTH & DB STATUS
// ==========================================

app.MapGet("/api/db/status", async (BuddyDbContext db) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync();
        if (!canConnect)
        {
            return Results.Json(new
            {
                status = "Disconnected",
                database = db.Database.GetDbConnection().Database,
                provider = "Microsoft SQL Server",
                canConnect = false
            }, statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        var usersCount = await db.Users.CountAsync();
        var postsCount = await db.Posts.CountAsync();
        var commentsCount = await db.Comments.CountAsync();
        var reactionsCount = await db.Reactions.CountAsync();
        var messagesCount = await db.Messages.CountAsync();

        var demoUsers = await db.Users
            .OrderBy(u => u.Id)
            .Take(6)
            .Select(u => new { u.Id, u.FullName, u.Email, u.Title })
            .ToListAsync();

        return Results.Ok(new
        {
            status = "Connected",
            database = db.Database.GetDbConnection().Database,
            provider = "Microsoft SQL Server",
            canConnect,
            counts = new
            {
                users = usersCount,
                posts = postsCount,
                comments = commentsCount,
                reactions = reactionsCount,
                messages = messagesCount
            },
            demoAccounts = demoUsers,
            defaultDemoLogin = new { email = "dylan@figma.com", password = "password123" }
        });
    }
    catch (Exception ex)
    {
        return Results.Problem(detail: ex.Message, title: "Database Connection Error", statusCode: 503);
    }
});

// ==========================================
// AUTHENTICATION APIS
// ==========================================

app.MapPost("/api/auth/register", async (RegisterDto dto, BuddyDbContext db) =>
{
    var email = dto.Email?.Trim().ToLowerInvariant() ?? string.Empty;
    if (!IsValidEmail(email))
        return Results.BadRequest(new { message = "Please enter a valid email address." });

    if (string.IsNullOrEmpty(dto.Password) || dto.Password.Length < 6)
        return Results.BadRequest(new { message = "Password must be at least 6 characters long." });

    var existing = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
    if (existing != null)
        return Results.Conflict(new { message = "An account with this email already exists." });

    var fullName = string.IsNullOrWhiteSpace(dto.FullName)
        ? email.Split('@')[0]
        : dto.FullName.Trim();

    if (fullName.Length > 100)
        fullName = fullName[..100];

    var user = new User
    {
        Email = email,
        PasswordHash = DbInitializer.HashPassword(dto.Password),
        FullName = fullName,
        Title = "Buddy Member",
        AvatarUrl = DefaultAvatarUrl,
        IsOnline = true,
        CreatedAt = DateTime.UtcNow
    };

    db.Users.Add(user);
    await db.SaveChangesAsync();

    // Welcome notification
    db.Notifications.Add(new Notification
    {
        UserId = user.Id,
        SenderName = "Buddy Team",
        AvatarUrl = "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
        Message = "Welcome to Buddy! Start connecting with",
        HighlightText = "your friends",
        TimeAgo = "Just now",
        IsRead = false,
        CreatedAt = DateTime.UtcNow
    });
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        message = "Registration successful",
        user = MapUserDto(user)
    });
});

app.MapPost("/api/auth/login", async (LoginDto dto, BuddyDbContext db) =>
{
    var email = dto.Email?.Trim().ToLowerInvariant() ?? string.Empty;
    if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(dto.Password))
        return Results.BadRequest(new { message = "Email and password are required." });

    var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
    if (user == null || !DbInitializer.VerifyPassword(dto.Password, user.PasswordHash))
    {
        return Results.Json(new
        {
            message = "Invalid email or password. Demo account: dylan@figma.com / password123"
        }, statusCode: StatusCodes.Status401Unauthorized);
    }

    // Smoothly upgrade legacy SHA-256 hash to PBKDF2 on successful login
    if (!user.PasswordHash.StartsWith("pbkdf2$", StringComparison.Ordinal))
    {
        user.PasswordHash = DbInitializer.HashPassword(dto.Password);
    }

    user.IsOnline = true;
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        message = "Login successful",
        user = MapUserDto(user)
    });
});

app.MapPost("/api/auth/logout", async (LogoutDto? dto, BuddyDbContext db) =>
{
    if (dto?.UserId is > 0)
    {
        var user = await db.Users.FindAsync(dto.UserId.Value);
        if (user != null)
        {
            user.IsOnline = false;
            await db.SaveChangesAsync();
        }
    }
    return Results.Ok(new { message = "Logged out successfully." });
});

app.MapGet("/api/auth/me", async (int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var user = await db.Users.FindAsync(userId.Value);
    if (user == null)
        return Results.NotFound(new { message = "User not found." });

    return Results.Ok(MapUserDto(user));
});

app.MapPut("/api/users/profile", async (UpdateProfileDto dto, BuddyDbContext db) =>
{
    var user = await db.Users.FindAsync(dto.UserId);
    if (user == null) return Results.NotFound(new { message = "User not found." });

    if (string.IsNullOrWhiteSpace(dto.FullName))
        return Results.BadRequest(new { message = "Full name is required." });

    user.FullName = dto.FullName.Trim();
    if (user.FullName.Length > 100) user.FullName = user.FullName[..100];

    user.Title = string.IsNullOrWhiteSpace(dto.Title) ? "Buddy Member" : dto.Title.Trim();
    if (!string.IsNullOrWhiteSpace(dto.AvatarUrl))
    {
        var safeAvatar = NormalizeSafeUrl(dto.AvatarUrl);
        if (safeAvatar == null)
            return Results.BadRequest(new { message = "Avatar URL must be a valid http(s) URL." });
        user.AvatarUrl = safeAvatar;
    }

    // Keep story snapshot name/avatar in sync for this user
    var userStories = await db.Stories.Where(s => s.UserId == user.Id).ToListAsync();
    foreach (var story in userStories)
    {
        story.UserName = user.FullName;
        story.UserAvatarUrl = user.AvatarUrl;
    }

    await db.SaveChangesAsync();

    return Results.Ok(new { message = "Profile updated.", user = MapUserDto(user) });
});

app.MapGet("/api/users/{userId:int}/stats", async (int userId, BuddyDbContext db) =>
{
    var exists = await db.Users.AnyAsync(u => u.Id == userId);
    if (!exists) return Results.NotFound();

    var postsCount = await db.Posts.CountAsync(p => p.UserId == userId);
    var reactionsReceived = await db.Reactions.CountAsync(r => r.Post != null && r.Post.UserId == userId);
    var commentsReceived = await db.Comments.CountAsync(c => c.Post != null && c.Post.UserId == userId);
    var savedCount = await db.SavedPosts.CountAsync(s => s.UserId == userId);
    var friendsCount = await db.Friendships.CountAsync(f =>
        f.Status == "Accepted" && (f.UserId == userId || f.FriendId == userId));

    return Results.Ok(new
    {
        postsCount,
        reactionsReceived,
        commentsReceived,
        savedCount,
        friendsCount
    });
});

app.MapPut("/api/users/password", async (ChangePasswordDto dto, BuddyDbContext db) =>
{
    if (dto.UserId <= 0)
        return Results.BadRequest(new { message = "Invalid user." });

    if (string.IsNullOrEmpty(dto.CurrentPassword) || string.IsNullOrEmpty(dto.NewPassword))
        return Results.BadRequest(new { message = "Current and new passwords are required." });

    if (dto.NewPassword.Length < 6)
        return Results.BadRequest(new { message = "New password must be at least 6 characters long." });

    var user = await db.Users.FindAsync(dto.UserId);
    if (user == null)
        return Results.NotFound(new { message = "User not found." });

    if (!DbInitializer.VerifyPassword(dto.CurrentPassword, user.PasswordHash))
        return Results.Json(new { message = "Current password is incorrect." }, statusCode: StatusCodes.Status401Unauthorized);

    user.PasswordHash = DbInitializer.HashPassword(dto.NewPassword);
    await db.SaveChangesAsync();

    return Results.Ok(new { message = "Password updated successfully." });
});

app.MapGet("/api/users/{targetUserId:int}/profile", async (int targetUserId, int? viewerId, BuddyDbContext db) =>
{
    var user = await db.Users.FindAsync(targetUserId);
    if (user == null)
        return Results.NotFound(new { message = "User not found." });

    var vid = viewerId ?? 0;
    var isFriend = vid > 0 && vid != targetUserId && await db.Friendships.AnyAsync(f =>
        f.Status == "Accepted" &&
        ((f.UserId == vid && f.FriendId == targetUserId) || (f.UserId == targetUserId && f.FriendId == vid)));

    var postsCount = await db.Posts.CountAsync(p => p.UserId == targetUserId);
    var reactionsReceived = await db.Reactions.CountAsync(r => r.Post != null && r.Post.UserId == targetUserId);
    var commentsReceived = await db.Comments.CountAsync(c => c.Post != null && c.Post.UserId == targetUserId);
    var friendsCount = await db.Friendships.CountAsync(f =>
        f.Status == "Accepted" && (f.UserId == targetUserId || f.FriendId == targetUserId));

    return Results.Ok(new
    {
        user.Id,
        user.FullName,
        user.Title,
        user.AvatarUrl,
        user.IsOnline,
        user.CreatedAt,
        isFriend,
        stats = new
        {
            postsCount,
            reactionsReceived,
            commentsReceived,
            friendsCount
        }
    });
});

app.MapPost("/api/upload", async (HttpRequest request, IWebHostEnvironment env) =>
{
    if (!request.HasFormContentType)
        return Results.BadRequest(new { message = "Multipart form data expected." });

    var form = await request.ReadFormAsync();
    var file = form.Files["file"];
    if (file == null || file.Length == 0)
        return Results.BadRequest(new { message = "No file uploaded." });

    const long maxBytes = 5 * 1024 * 1024;
    if (file.Length > maxBytes)
        return Results.BadRequest(new { message = "Image must be 5 MB or smaller." });

    var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
    var allowed = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
    if (!allowed.Contains(ext))
        return Results.BadRequest(new { message = "Only .jpg, .jpeg, .png, .gif, and .webp images are allowed." });

    var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
    var uploadsDir = Path.Combine(webRoot, "uploads");
    Directory.CreateDirectory(uploadsDir);

    var fileName = $"{Guid.NewGuid():N}{ext}";
    var filePath = Path.Combine(uploadsDir, fileName);

    await using (var stream = File.Create(filePath))
    {
        await file.CopyToAsync(stream);
    }

    return Results.Ok(new { url = $"/uploads/{fileName}" });
});

// ==========================================
// POSTS & FEED APIS
// ==========================================

app.MapGet("/api/posts", async (int? currentUserId, bool? savedOnly, bool? mineOnly, int? authorId, BuddyDbContext db) =>
{
    var loggedInUserId = currentUserId ?? 0;

    var savedPostIds = loggedInUserId > 0
        ? await db.SavedPosts.Where(s => s.UserId == loggedInUserId).Select(s => s.PostId).ToListAsync()
        : new List<int>();

    var friendIds = loggedInUserId > 0
        ? await db.Friendships
            .Where(f => f.Status == "Accepted" && (f.UserId == loggedInUserId || f.FriendId == loggedInUserId))
            .Select(f => f.UserId == loggedInUserId ? f.FriendId : f.UserId)
            .Distinct()
            .ToListAsync()
        : new List<int>();

    var query = db.Posts
        .Include(p => p.User)
        .Include(p => p.Comments)
            .ThenInclude(c => c.User)
        .Include(p => p.Reactions)
        .AsQueryable();

    // Enforce post privacy: Public for all, Friends for owner + friends, Only Me for owner only
    query = query.Where(p =>
        p.UserId == loggedInUserId ||
        p.Privacy == "Public" ||
        (p.Privacy == "Friends" && friendIds.Contains(p.UserId)));

    if (savedOnly == true)
    {
        query = query.Where(p => savedPostIds.Contains(p.Id));
    }

    if (mineOnly == true && loggedInUserId > 0)
    {
        query = query.Where(p => p.UserId == loggedInUserId);
    }

    if (authorId is > 0)
    {
        query = query.Where(p => p.UserId == authorId.Value);
    }

    var posts = await query
        .OrderByDescending(p => p.CreatedAt)
        .ToListAsync();

    var savedSet = savedPostIds.ToHashSet();

    var result = posts.Select(p => new
    {
        p.Id,
        p.Title,
        p.Content,
        p.ImageUrl,
        p.Privacy,
        p.CreatedAt,
        User = new { p.User!.Id, p.User.FullName, p.User.AvatarUrl, p.User.Title },
        ReactionsCount = p.Reactions.Count,
        ReactionBreakdown = p.Reactions
            .GroupBy(r => r.ReactionType)
            .ToDictionary(g => g.Key, g => g.Count()),
        HasReacted = loggedInUserId > 0 && p.Reactions.Any(r => r.UserId == loggedInUserId),
        UserReaction = loggedInUserId > 0
            ? p.Reactions.Where(r => r.UserId == loggedInUserId).Select(r => r.ReactionType).FirstOrDefault()
            : null,
        IsSaved = savedSet.Contains(p.Id),
        Comments = p.Comments.OrderBy(c => c.CreatedAt).Select(c => new
        {
            c.Id,
            c.Content,
            c.LikesCount,
            c.CreatedAt,
            User = new { c.User!.Id, c.User.FullName, c.User.AvatarUrl }
        }),
        CommentsCount = p.Comments.Count
    });

    return Results.Ok(result);
});

app.MapPost("/api/posts", async (CreatePostDto dto, int? userId, BuddyDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(dto.Content))
        return Results.BadRequest(new { message = "Post content cannot be empty." });

    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var user = await db.Users.FindAsync(userId.Value);
    if (user == null) return Results.NotFound(new { message = "User not found." });

    string? safeImage = null;
    if (!string.IsNullOrWhiteSpace(dto.ImageUrl))
    {
        safeImage = NormalizeSafeUrl(dto.ImageUrl);
        if (safeImage == null)
            return Results.BadRequest(new { message = "Image URL must be a valid http(s) URL." });
    }

    var privacy = dto.Privacy is "Public" or "Friends" or "Only Me" ? dto.Privacy : "Public";

    var post = new Post
    {
        UserId = user.Id,
        Title = dto.Title?.Trim() ?? string.Empty,
        Content = dto.Content.Trim(),
        ImageUrl = safeImage,
        Privacy = privacy,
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
        ReactionBreakdown = new Dictionary<string, int>(),
        HasReacted = false,
        IsSaved = false,
        Comments = Array.Empty<object>(),
        CommentsCount = 0
    });
});

app.MapPut("/api/posts/{id:int}", async (int id, UpdatePostDto dto, BuddyDbContext db) =>
{
    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound(new { message = "Post not found." });

    if (post.UserId != dto.UserId)
        return Results.Json(new { message = "You can only edit your own posts." }, statusCode: StatusCodes.Status403Forbidden);

    if (string.IsNullOrWhiteSpace(dto.Content))
        return Results.BadRequest(new { message = "Post content cannot be empty." });

    string? safeImage = null;
    if (!string.IsNullOrWhiteSpace(dto.ImageUrl))
    {
        safeImage = NormalizeSafeUrl(dto.ImageUrl);
        if (safeImage == null)
            return Results.BadRequest(new { message = "Image URL must be a valid http(s) URL." });
    }

    post.Title = dto.Title?.Trim() ?? string.Empty;
    post.Content = dto.Content.Trim();
    post.ImageUrl = safeImage;
    post.Privacy = dto.Privacy is "Public" or "Friends" or "Only Me" ? dto.Privacy : post.Privacy;

    await db.SaveChangesAsync();
    return Results.Ok(new { message = "Post updated successfully." });
});

app.MapDelete("/api/posts/{id:int}", async (int id, int? userId, BuddyDbContext db) =>
{
    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound(new { message = "Post not found." });

    if (userId is null || post.UserId != userId.Value)
        return Results.Json(new { message = "You can only delete your own posts." }, statusCode: StatusCodes.Status403Forbidden);

    db.Posts.Remove(post);
    await db.SaveChangesAsync();
    return Results.Ok(new { message = "Post deleted successfully." });
});

app.MapPost("/api/posts/{id:int}/save", async (int id, int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var postExists = await db.Posts.AnyAsync(p => p.Id == id);
    if (!postExists) return Results.NotFound(new { message = "Post not found." });

    var existing = await db.SavedPosts.FirstOrDefaultAsync(s => s.PostId == id && s.UserId == userId.Value);
    bool isSaved;
    if (existing != null)
    {
        db.SavedPosts.Remove(existing);
        isSaved = false;
    }
    else
    {
        db.SavedPosts.Add(new SavedPost { PostId = id, UserId = userId.Value, CreatedAt = DateTime.UtcNow });
        isSaved = true;
    }

    await db.SaveChangesAsync();
    return Results.Ok(new { isSaved, message = isSaved ? "Post saved to bookmarks." : "Post removed from bookmarks." });
});

app.MapPost("/api/posts/{id:int}/reactions", async (int id, ReactDto dto, int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound(new { message = "Post not found." });

    var actor = await db.Users.FindAsync(userId.Value);
    if (actor == null) return Results.NotFound(new { message = "User not found." });

    var normalizedType = NormalizeReactionType(dto.ReactionType);
    var existing = await db.Reactions.FirstOrDefaultAsync(r => r.PostId == id && r.UserId == actor.Id);

    bool addedOrChanged = false;
    if (existing != null)
    {
        if (string.Equals(existing.ReactionType, normalizedType, StringComparison.OrdinalIgnoreCase))
        {
            db.Reactions.Remove(existing);
        }
        else
        {
            existing.ReactionType = normalizedType;
            addedOrChanged = true;
        }
    }
    else
    {
        db.Reactions.Add(new Reaction
        {
            PostId = id,
            UserId = actor.Id,
            ReactionType = normalizedType,
            CreatedAt = DateTime.UtcNow
        });
        addedOrChanged = true;
    }

    await db.SaveChangesAsync();

    if (addedOrChanged)
    {
        var label = string.IsNullOrWhiteSpace(post.Title) ? "your post" : post.Title;
        await AddNotificationAsync(db, post.UserId, actor, $"reacted ({normalizedType}) to", label);
    }

    var reactions = await db.Reactions.Where(r => r.PostId == id).ToListAsync();
    var activeReaction = reactions.FirstOrDefault(r => r.UserId == actor.Id)?.ReactionType;
    var breakdown = reactions
        .GroupBy(r => r.ReactionType)
        .ToDictionary(g => g.Key, g => g.Count());

    return Results.Ok(new
    {
        totalReactions = reactions.Count,
        reactionBreakdown = breakdown,
        hasReacted = activeReaction != null,
        userReaction = activeReaction
    });
});

app.MapPost("/api/posts/{id:int}/comments", async (int id, CreateCommentDto dto, int? userId, BuddyDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(dto.Content))
        return Results.BadRequest(new { message = "Comment content cannot be empty." });

    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var post = await db.Posts.FindAsync(id);
    if (post == null) return Results.NotFound(new { message = "Post not found." });

    var user = await db.Users.FindAsync(userId.Value);
    if (user == null) return Results.NotFound(new { message = "User not found." });

    var comment = new Comment
    {
        PostId = id,
        UserId = user.Id,
        Content = dto.Content.Trim(),
        LikesCount = 0,
        CreatedAt = DateTime.UtcNow
    };

    db.Comments.Add(comment);
    await db.SaveChangesAsync();

    var label = string.IsNullOrWhiteSpace(post.Title) ? "your post" : post.Title;
    await AddNotificationAsync(db, post.UserId, user, "commented on", label);

    var commentsCount = await db.Comments.CountAsync(c => c.PostId == id);

    return Results.Ok(new
    {
        comment.Id,
        comment.Content,
        comment.LikesCount,
        comment.CreatedAt,
        commentsCount,
        User = new { user.Id, user.FullName, user.AvatarUrl }
    });
});

app.MapPost("/api/comments/{id:int}/like", async (int id, BuddyDbContext db) =>
{
    var comment = await db.Comments.FindAsync(id);
    if (comment == null) return Results.NotFound(new { message = "Comment not found." });

    comment.LikesCount += 1;
    await db.SaveChangesAsync();
    return Results.Ok(new { comment.Id, comment.LikesCount });
});

app.MapDelete("/api/comments/{id:int}", async (int id, int? userId, BuddyDbContext db) =>
{
    var comment = await db.Comments.FindAsync(id);
    if (comment == null) return Results.NotFound(new { message = "Comment not found." });

    if (userId is null || comment.UserId != userId.Value)
        return Results.Json(new { message = "You can only delete your own comments." }, statusCode: StatusCodes.Status403Forbidden);

    var postId = comment.PostId;
    db.Comments.Remove(comment);
    await db.SaveChangesAsync();

    var commentsCount = await db.Comments.CountAsync(c => c.PostId == postId);
    return Results.Ok(new { message = "Comment deleted.", commentsCount });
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
            s.UserId,
            s.ImageUrl,
            s.UserName,
            s.UserAvatarUrl,
            s.CreatedAt
        })
        .ToListAsync();

    return Results.Ok(stories);
});

app.MapPost("/api/stories", async (CreateStoryDto dto, int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var safeImage = NormalizeSafeUrl(dto.ImageUrl);
    if (safeImage == null)
        return Results.BadRequest(new { message = "Please provide a valid http(s) image URL." });

    var user = await db.Users.FindAsync(userId.Value);
    if (user == null) return Results.NotFound(new { message = "User not found." });

    var story = new Story
    {
        UserId = user.Id,
        UserName = user.FullName,
        UserAvatarUrl = user.AvatarUrl,
        ImageUrl = safeImage,
        CreatedAt = DateTime.UtcNow
    };

    db.Stories.Add(story);
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        story.Id,
        story.UserId,
        story.ImageUrl,
        story.UserName,
        story.UserAvatarUrl,
        story.CreatedAt
    });
});

app.MapDelete("/api/stories/{id:int}", async (int id, int? userId, BuddyDbContext db) =>
{
    var story = await db.Stories.FindAsync(id);
    if (story == null) return Results.NotFound(new { message = "Story not found." });

    if (userId is null || story.UserId != userId.Value)
        return Results.Json(new { message = "You can only delete your own story." }, statusCode: StatusCodes.Status403Forbidden);

    db.Stories.Remove(story);
    await db.SaveChangesAsync();
    return Results.Ok(new { message = "Story deleted." });
});

// ==========================================
// NOTIFICATIONS APIS
// ==========================================

app.MapGet("/api/notifications", async (int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.Ok(new { unreadCount = 0, notifications = Array.Empty<object>() });

    var notifications = await db.Notifications
        .Where(n => n.UserId == userId.Value)
        .OrderByDescending(n => n.CreatedAt)
        .Take(30)
        .Select(n => new
        {
            n.Id,
            n.SenderName,
            n.AvatarUrl,
            n.Message,
            n.HighlightText,
            n.TimeAgo,
            n.CreatedAt,
            n.IsRead
        })
        .ToListAsync();

    var unreadCount = notifications.Count(n => !n.IsRead);
    return Results.Ok(new { unreadCount, notifications });
});

app.MapPost("/api/notifications/mark-read", async (int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var unread = await db.Notifications.Where(n => n.UserId == userId.Value && !n.IsRead).ToListAsync();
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

app.MapGet("/api/users/friends", async (int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
    {
        var allUsers = await db.Users
            .Select(u => new { u.Id, u.FullName, u.Title, u.AvatarUrl, u.IsOnline })
            .ToListAsync();
        return Results.Ok(allUsers);
    }

    var uid = userId.Value;
    var friendIds = await db.Friendships
        .Where(f => f.Status == "Accepted" && (f.UserId == uid || f.FriendId == uid))
        .Select(f => f.UserId == uid ? f.FriendId : f.UserId)
        .Distinct()
        .ToListAsync();

    var friends = await db.Users
        .Where(u => friendIds.Contains(u.Id))
        .OrderByDescending(u => u.IsOnline)
        .ThenBy(u => u.FullName)
        .Select(u => new { u.Id, u.FullName, u.Title, u.AvatarUrl, u.IsOnline })
        .ToListAsync();

    return Results.Ok(friends);
});

app.MapGet("/api/users/suggested", async (int? userId, BuddyDbContext db) =>
{
    var uid = userId ?? 0;

    var friendIds = uid > 0
        ? await db.Friendships
            .Where(f => f.Status == "Accepted" && (f.UserId == uid || f.FriendId == uid))
            .Select(f => f.UserId == uid ? f.FriendId : f.UserId)
            .Distinct()
            .ToListAsync()
        : new List<int>();

    var suggested = await db.Users
        .Where(u => u.Id != uid && !friendIds.Contains(u.Id))
        .OrderBy(u => u.Id)
        .Select(u => new { u.Id, u.FullName, u.Title, u.AvatarUrl, u.IsOnline })
        .ToListAsync();

    return Results.Ok(suggested);
});

app.MapPost("/api/users/connect", async (FriendActionDto dto, BuddyDbContext db) =>
{
    if (dto.UserId <= 0 || dto.FriendId <= 0 || dto.UserId == dto.FriendId)
        return Results.BadRequest(new { message = "Invalid friendship request." });

    var user = await db.Users.FindAsync(dto.UserId);
    var friend = await db.Users.FindAsync(dto.FriendId);
    if (user == null || friend == null)
        return Results.NotFound(new { message = "User not found." });

    var existing = await db.Friendships.FirstOrDefaultAsync(f =>
        (f.UserId == dto.UserId && f.FriendId == dto.FriendId) ||
        (f.UserId == dto.FriendId && f.FriendId == dto.UserId));

    if (existing != null)
        return Results.Ok(new { message = "Already connected." });

    db.Friendships.Add(new Friendship
    {
        UserId = dto.UserId,
        FriendId = dto.FriendId,
        Status = "Accepted",
        CreatedAt = DateTime.UtcNow
    });
    await db.SaveChangesAsync();

    await AddNotificationAsync(db, friend.Id, user, "connected with you as a", "new friend");

    return Results.Ok(new { message = $"You are now connected with {friend.FullName}." });
});

app.MapDelete("/api/users/friends/{friendId:int}", async (int friendId, int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var friendship = await db.Friendships.FirstOrDefaultAsync(f =>
        (f.UserId == userId.Value && f.FriendId == friendId) ||
        (f.UserId == friendId && f.FriendId == userId.Value));

    if (friendship == null)
        return Results.NotFound(new { message = "Friendship not found." });

    db.Friendships.Remove(friendship);
    await db.SaveChangesAsync();
    return Results.Ok(new { message = "Removed from friends." });
});

// ==========================================
// DIRECT MESSAGES APIS
// ==========================================

app.MapGet("/api/messages/unread-count", async (int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.Ok(new { unreadCount = 0 });

    var count = await db.Messages.CountAsync(m => m.ReceiverId == userId.Value && !m.IsRead);
    return Results.Ok(new { unreadCount = count });
});

app.MapGet("/api/messages/contacts", async (int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var uid = userId.Value;
    var users = await db.Users
        .Where(u => u.Id != uid)
        .OrderByDescending(u => u.IsOnline)
        .ThenBy(u => u.FullName)
        .Select(u => new { u.Id, u.FullName, u.Title, u.AvatarUrl, u.IsOnline })
        .ToListAsync();

    var myMessages = await db.Messages
        .Where(m => m.SenderId == uid || m.ReceiverId == uid)
        .OrderByDescending(m => m.CreatedAt)
        .ToListAsync();

    var contacts = users.Select(u =>
    {
        var thread = myMessages.Where(m => m.SenderId == u.Id || m.ReceiverId == u.Id).ToList();
        var latest = thread.FirstOrDefault();
        var unread = thread.Count(m => m.SenderId == u.Id && m.ReceiverId == uid && !m.IsRead);
        return new
        {
            u.Id,
            u.FullName,
            u.Title,
            u.AvatarUrl,
            u.IsOnline,
            LastMessage = latest?.Content,
            LastMessageAt = latest?.CreatedAt,
            UnreadCount = unread
        };
    })
    .OrderByDescending(c => c.LastMessageAt ?? DateTime.MinValue)
    .ThenByDescending(c => c.IsOnline)
    .ToList();

    return Results.Ok(contacts);
});

app.MapGet("/api/messages/{peerId:int}", async (int peerId, int? userId, BuddyDbContext db) =>
{
    if (userId is null or <= 0)
        return Results.BadRequest(new { message = "A valid userId is required." });

    var uid = userId.Value;
    var unread = await db.Messages
        .Where(m => m.SenderId == peerId && m.ReceiverId == uid && !m.IsRead)
        .ToListAsync();

    if (unread.Count > 0)
    {
        foreach (var msg in unread) msg.IsRead = true;
        await db.SaveChangesAsync();
    }

    var messages = await db.Messages
        .Where(m => (m.SenderId == uid && m.ReceiverId == peerId) ||
                    (m.SenderId == peerId && m.ReceiverId == uid))
        .OrderBy(m => m.CreatedAt)
        .Select(m => new
        {
            m.Id,
            m.SenderId,
            m.ReceiverId,
            m.Content,
            m.IsRead,
            m.CreatedAt
        })
        .ToListAsync();

    return Results.Ok(messages);
});

app.MapPost("/api/messages", async (SendMessageDto dto, BuddyDbContext db) =>
{
    if (dto.SenderId <= 0 || dto.ReceiverId <= 0 || dto.SenderId == dto.ReceiverId)
        return Results.BadRequest(new { message = "Invalid sender or receiver." });

    if (string.IsNullOrWhiteSpace(dto.Content))
        return Results.BadRequest(new { message = "Message cannot be empty." });

    var sender = await db.Users.FindAsync(dto.SenderId);
    var receiver = await db.Users.FindAsync(dto.ReceiverId);
    if (sender == null || receiver == null)
        return Results.NotFound(new { message = "User not found." });

    var message = new Message
    {
        SenderId = sender.Id,
        ReceiverId = receiver.Id,
        Content = dto.Content.Trim(),
        IsRead = false,
        CreatedAt = DateTime.UtcNow
    };

    db.Messages.Add(message);
    await db.SaveChangesAsync();

    return Results.Ok(new
    {
        message.Id,
        message.SenderId,
        message.ReceiverId,
        message.Content,
        message.IsRead,
        message.CreatedAt
    });
});

app.Run();

sealed class UtcDateTimeConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        => reader.GetDateTime();

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
    {
        var utc = value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime();
        writer.WriteStringValue(utc);
    }
}
