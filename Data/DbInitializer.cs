using System;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using BuddyApp.Models;

namespace BuddyApp.Data
{
    public static class DbInitializer
    {
        private const int Pbkdf2Iterations = 100_000;
        private const int SaltSize = 16;
        private const int KeySize = 32;

        public static string HashPassword(string password)
        {
            var salt = RandomNumberGenerator.GetBytes(SaltSize);
            var hash = Rfc2898DeriveBytes.Pbkdf2(
                Encoding.UTF8.GetBytes(password),
                salt,
                Pbkdf2Iterations,
                HashAlgorithmName.SHA256,
                KeySize);

            return $"pbkdf2${Pbkdf2Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
        }

        public static string HashPasswordLegacySha256(string password)
        {
            var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password));
            return Convert.ToBase64String(bytes);
        }

        public static bool VerifyPassword(string password, string storedHash)
        {
            if (string.IsNullOrEmpty(password) || string.IsNullOrEmpty(storedHash))
                return false;

            if (storedHash.StartsWith("pbkdf2$", StringComparison.Ordinal))
            {
                var parts = storedHash.Split('$');
                if (parts.Length != 4) return false;
                if (!int.TryParse(parts[1], out var iterations) || iterations < 10_000) return false;

                try
                {
                    var salt = Convert.FromBase64String(parts[2]);
                    var expectedHash = Convert.FromBase64String(parts[3]);
                    var actualHash = Rfc2898DeriveBytes.Pbkdf2(
                        Encoding.UTF8.GetBytes(password),
                        salt,
                        iterations,
                        HashAlgorithmName.SHA256,
                        expectedHash.Length);

                    return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
                }
                catch
                {
                    return false;
                }
            }

            // Backward compatibility with legacy Base64 SHA-256 hashes (existing BuddyDb seed)
            var legacyBase64 = HashPasswordLegacySha256(password);
            if (CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(legacyBase64),
                Encoding.UTF8.GetBytes(storedHash)))
            {
                return true;
            }

            return false;
        }

        public static void Initialize(BuddyDbContext context)
        {
            context.Database.EnsureCreated();

            // Ensure newer tables exist on previously created BuddyDb databases
            EnsureAdditionalTables(context);

            if (!context.Users.Any())
            {
                SeedInitialData(context);
            }

            if (!context.Messages.Any())
            {
                SeedInitialMessages(context);
            }
        }

        private static void EnsureAdditionalTables(BuddyDbContext context)
        {
            const string sql = @"
IF OBJECT_ID(N'dbo.SavedPosts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SavedPosts (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        UserId INT NOT NULL,
        PostId INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_SavedPosts_UserPost UNIQUE (UserId, PostId),
        CONSTRAINT FK_SavedPosts_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE NO ACTION,
        CONSTRAINT FK_SavedPosts_Posts FOREIGN KEY (PostId) REFERENCES dbo.Posts(Id) ON DELETE CASCADE
    );
END;

IF OBJECT_ID(N'dbo.Messages', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Messages (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        SenderId INT NOT NULL,
        ReceiverId INT NOT NULL,
        Content NVARCHAR(MAX) NOT NULL,
        IsRead BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Messages_Sender FOREIGN KEY (SenderId) REFERENCES dbo.Users(Id) ON DELETE NO ACTION,
        CONSTRAINT FK_Messages_Receiver FOREIGN KEY (ReceiverId) REFERENCES dbo.Users(Id) ON DELETE NO ACTION
    );
END;";
            context.Database.ExecuteSqlRaw(sql);
        }

        private static void SeedInitialData(BuddyDbContext context)
        {
            var dylan = new User
            {
                Email = "dylan@figma.com",
                PasswordHash = HashPassword("password123"),
                FullName = "Dylan Field",
                Title = "CEO of Figma",
                AvatarUrl = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-30)
            };

            var admin = new User
            {
                Email = "admin@buddy.com",
                PasswordHash = HashPassword("password"),
                FullName = "System Admin",
                Title = "Platform Administrator",
                AvatarUrl = "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-30)
            };

            var steve = new User
            {
                Email = "steve@apple.com",
                PasswordHash = HashPassword("password123"),
                FullName = "Steve Jobs",
                Title = "CEO of Apple",
                AvatarUrl = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
                IsOnline = false,
                CreatedAt = DateTime.UtcNow.AddDays(-28)
            };

            var ryan = new User
            {
                Email = "ryan@linkedin.com",
                PasswordHash = HashPassword("password123"),
                FullName = "Ryan Roslansky",
                Title = "CEO of Linkedin",
                AvatarUrl = "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-25)
            };

            var karim = new User
            {
                Email = "karim@buddy.com",
                PasswordHash = HashPassword("password123"),
                FullName = "Karim Saif",
                Title = "Senior Product Designer",
                AvatarUrl = "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-20)
            };

            var radovan = new User
            {
                Email = "radovan@trophy.com",
                PasswordHash = HashPassword("password123"),
                FullName = "Radovan SkillArena",
                Title = "Founder & CEO at Trophy",
                AvatarUrl = "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-15)
            };

            context.Users.AddRange(dylan, admin, steve, ryan, karim, radovan);
            context.SaveChanges();

            // Seed Stories
            context.Stories.AddRange(
                new Story
                {
                    UserId = dylan.Id,
                    UserName = dylan.FullName,
                    UserAvatarUrl = dylan.AvatarUrl,
                    ImageUrl = "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=600&auto=format&fit=crop&q=80",
                    CreatedAt = DateTime.UtcNow.AddHours(-2)
                },
                new Story
                {
                    UserId = ryan.Id,
                    UserName = ryan.FullName,
                    UserAvatarUrl = ryan.AvatarUrl,
                    ImageUrl = "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=600&auto=format&fit=crop&q=80",
                    CreatedAt = DateTime.UtcNow.AddHours(-4)
                },
                new Story
                {
                    UserId = steve.Id,
                    UserName = steve.FullName,
                    UserAvatarUrl = steve.AvatarUrl,
                    ImageUrl = "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80",
                    CreatedAt = DateTime.UtcNow.AddHours(-6)
                },
                new Story
                {
                    UserId = radovan.Id,
                    UserName = radovan.FullName,
                    UserAvatarUrl = radovan.AvatarUrl,
                    ImageUrl = "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=600&auto=format&fit=crop&q=80",
                    CreatedAt = DateTime.UtcNow.AddHours(-8)
                }
            );

            // Seed Posts
            var post1 = new Post
            {
                UserId = karim.Id,
                Title = "Healthy Tracking App",
                Content = "Super excited to share our latest prototype for the Healthy Tracking mobile application! The UI focuses on clean analytics and seamless daily habits tracking. Let me know your thoughts!",
                ImageUrl = "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=900&auto=format&fit=crop&q=80",
                Privacy = "Public",
                CreatedAt = DateTime.UtcNow.AddMinutes(-5)
            };

            var post2 = new Post
            {
                UserId = dylan.Id,
                Title = "Designing Design Systems at Scale",
                Content = "Consistency and velocity go hand-in-hand when you invest properly into design tokens, accessible components, and collaborative workflows. We are shipping a massive update this week!",
                ImageUrl = "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=900&auto=format&fit=crop&q=80",
                Privacy = "Public",
                CreatedAt = DateTime.UtcNow.AddHours(-3)
            };

            context.Posts.AddRange(post1, post2);
            context.SaveChanges();

            // Seed Reactions
            context.Reactions.AddRange(
                new Reaction { PostId = post1.Id, UserId = dylan.Id, ReactionType = "Haha" },
                new Reaction { PostId = post1.Id, UserId = ryan.Id, ReactionType = "Like" },
                new Reaction { PostId = post1.Id, UserId = steve.Id, ReactionType = "Heart" },
                new Reaction { PostId = post2.Id, UserId = karim.Id, ReactionType = "Heart" },
                new Reaction { PostId = post2.Id, UserId = radovan.Id, ReactionType = "Like" }
            );

            // Seed Comments
            context.Comments.AddRange(
                new Comment
                {
                    PostId = post1.Id,
                    UserId = radovan.Id,
                    Content = "It is a long established fact that a reader will be distracted by the readable content of a page when looking at its layout. Incredible work on the contrast and visual hierarchy!",
                    LikesCount = 198,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-21)
                },
                new Comment
                {
                    PostId = post1.Id,
                    UserId = ryan.Id,
                    Content = "The UX flow looks incredibly smooth. Looking forward to testing the beta version!",
                    LikesCount = 45,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-10)
                },
                new Comment
                {
                    PostId = post2.Id,
                    UserId = steve.Id,
                    Content = "Simplicity is the ultimate sophistication. Keep pushing on typography and spacing details.",
                    LikesCount = 312,
                    CreatedAt = DateTime.UtcNow.AddHours(-1)
                }
            );

            // Seed Notifications for Dylan Field (the primary demo user)
            context.Notifications.AddRange(
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Steve Jobs",
                    AvatarUrl = steve.AvatarUrl,
                    Message = "posted a link in your timeline.",
                    HighlightText = "Design Summit",
                    TimeAgo = "42 minutes ago",
                    IsRead = false
                },
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Admin",
                    AvatarUrl = admin.AvatarUrl,
                    Message = "changed the name of the group to",
                    HighlightText = "Freelancer USA",
                    TimeAgo = "1 hour ago",
                    IsRead = false
                },
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Ryan Roslansky",
                    AvatarUrl = ryan.AvatarUrl,
                    Message = "reacted to your latest status update.",
                    HighlightText = "Design Systems",
                    TimeAgo = "2 hours ago",
                    IsRead = true
                },
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Karim Saif",
                    AvatarUrl = karim.AvatarUrl,
                    Message = "commented on",
                    HighlightText = "Healthy Tracking App",
                    TimeAgo = "3 hours ago",
                    IsRead = true
                }
            );

            // Seed Friendships
            context.Friendships.AddRange(
                new Friendship { UserId = dylan.Id, FriendId = steve.Id, Status = "Accepted" },
                new Friendship { UserId = dylan.Id, FriendId = ryan.Id, Status = "Accepted" },
                new Friendship { UserId = dylan.Id, FriendId = karim.Id, Status = "Accepted" },
                new Friendship { UserId = dylan.Id, FriendId = radovan.Id, Status = "Accepted" }
            );

            context.SaveChanges();
        }

        private static void SeedInitialMessages(BuddyDbContext context)
        {
            var dylan = context.Users.FirstOrDefault(u => u.Email == "dylan@figma.com");
            var karim = context.Users.FirstOrDefault(u => u.Email == "karim@buddy.com");
            var ryan = context.Users.FirstOrDefault(u => u.Email == "ryan@linkedin.com");

            if (dylan == null || karim == null) return;

            context.Messages.AddRange(
                new Message
                {
                    SenderId = karim.Id,
                    ReceiverId = dylan.Id,
                    Content = "Hey Dylan! Did you get a chance to check out the Healthy Tracking prototype?",
                    IsRead = false,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-35)
                },
                new Message
                {
                    SenderId = ryan?.Id ?? karim.Id,
                    ReceiverId = dylan.Id,
                    Content = "Loved your post on design systems at scale. Let's catch up soon!",
                    IsRead = false,
                    CreatedAt = DateTime.UtcNow.AddMinutes(-18)
                }
            );

            context.SaveChanges();
        }
    }
}
