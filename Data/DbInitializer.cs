using System;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using BuddyApp.Models;

namespace BuddyApp.Data
{
    public static class DbInitializer
    {
        public static string HashPassword(string password)
        {
            using var sha256 = SHA256.Create();
            var bytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(password));
            return Convert.ToBase64String(bytes);
        }

        public static void Initialize(BuddyDbContext context)
        {
            context.Database.EnsureCreated();

            if (context.Users.Any())
            {
                return; // DB has already been seeded
            }

            var defaultPassword = HashPassword("password123");
            var simplePassword = HashPassword("password");

            var dylan = new User
            {
                Email = "dylan@figma.com",
                PasswordHash = defaultPassword,
                FullName = "Dylan Field",
                Title = "CEO of Figma",
                AvatarUrl = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-30)
            };

            var admin = new User
            {
                Email = "admin@buddy.com",
                PasswordHash = simplePassword,
                FullName = "System Admin",
                Title = "Platform Administrator",
                AvatarUrl = "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-30)
            };

            var steve = new User
            {
                Email = "steve@apple.com",
                PasswordHash = defaultPassword,
                FullName = "Steve Jobs",
                Title = "CEO of Apple",
                AvatarUrl = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
                IsOnline = false,
                CreatedAt = DateTime.UtcNow.AddDays(-28)
            };

            var ryan = new User
            {
                Email = "ryan@linkedin.com",
                PasswordHash = defaultPassword,
                FullName = "Ryan Roslansky",
                Title = "CEO of Linkedin",
                AvatarUrl = "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-25)
            };

            var karim = new User
            {
                Email = "karim@buddy.com",
                PasswordHash = defaultPassword,
                FullName = "Karim Saif",
                Title = "Senior Product Designer",
                AvatarUrl = "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-20)
            };

            var radovan = new User
            {
                Email = "radovan@trophy.com",
                PasswordHash = defaultPassword,
                FullName = "Radovan SkillArena",
                Title = "Founder & CEO at Trophy",
                AvatarUrl = "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80",
                IsOnline = true,
                CreatedAt = DateTime.UtcNow.AddDays(-15)
            };

            context.Users.AddRange(dylan, admin, steve, ryan, karim, radovan);
            context.SaveChanges();

            // Seed Stories
            var stories = new[]
            {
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
            };
            context.Stories.AddRange(stories);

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

            // Seed Notifications for Dylan Field (the primary logged in demo user)
            context.Notifications.AddRange(
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Steve Jobs",
                    AvatarUrl = steve.AvatarUrl,
                    Message = "posted a link in your timeline.",
                    HighlightText = "Steve Jobs",
                    TimeAgo = "42 minutes ago",
                    IsRead = false
                },
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Admin",
                    AvatarUrl = "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
                    Message = "An admin changed the name of the group",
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
                    HighlightText = "Ryan Roslansky",
                    TimeAgo = "2 hours ago",
                    IsRead = true
                },
                new Notification
                {
                    UserId = dylan.Id,
                    SenderName = "Karim Saif",
                    AvatarUrl = karim.AvatarUrl,
                    Message = "commented on Healthy Tracking App post.",
                    HighlightText = "Karim Saif",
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
    }
}
