using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace BuddyApp.Models
{
    public class User
    {
        public int Id { get; set; }
        public string Email { get; set; } = string.Empty;
        public string PasswordHash { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string AvatarUrl { get; set; } = string.Empty;
        public bool IsOnline { get; set; } = true;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        [JsonIgnore]
        public List<Post> Posts { get; set; } = new();
        [JsonIgnore]
        public List<Comment> Comments { get; set; } = new();
        [JsonIgnore]
        public List<Reaction> Reactions { get; set; } = new();
        [JsonIgnore]
        public List<Story> Stories { get; set; } = new();
        [JsonIgnore]
        public List<Notification> Notifications { get; set; } = new();
    }

    public class Post
    {
        public int Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Content { get; set; } = string.Empty;
        public string? ImageUrl { get; set; }
        public string Privacy { get; set; } = "Public";
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public int UserId { get; set; }
        public User? User { get; set; }

        public List<Comment> Comments { get; set; } = new();
        public List<Reaction> Reactions { get; set; } = new();
    }

    public class Comment
    {
        public int Id { get; set; }
        public string Content { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public int LikesCount { get; set; } = 0;

        public int PostId { get; set; }
        [JsonIgnore]
        public Post? Post { get; set; }

        public int UserId { get; set; }
        public User? User { get; set; }
    }

    public class Reaction
    {
        public int Id { get; set; }
        public string ReactionType { get; set; } = "Like"; // "Like", "Haha", "Heart"
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public int PostId { get; set; }
        [JsonIgnore]
        public Post? Post { get; set; }

        public int UserId { get; set; }
        public User? User { get; set; }
    }

    public class Story
    {
        public int Id { get; set; }
        public string ImageUrl { get; set; } = string.Empty;
        public string UserAvatarUrl { get; set; } = string.Empty;
        public string UserName { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public int UserId { get; set; }
        public User? User { get; set; }
    }

    public class Notification
    {
        public int Id { get; set; }
        public string SenderName { get; set; } = string.Empty;
        public string AvatarUrl { get; set; } = string.Empty;
        public string Message { get; set; } = string.Empty;
        public string HighlightText { get; set; } = string.Empty;
        public string TimeAgo { get; set; } = "just now";
        public bool IsRead { get; set; } = false;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public int UserId { get; set; }
        [JsonIgnore]
        public User? User { get; set; }
    }

    public class Friendship
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public int FriendId { get; set; }
        public string Status { get; set; } = "Accepted"; // "Pending", "Accepted"
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class SavedPost
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public int PostId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        [JsonIgnore]
        public User? User { get; set; }
        [JsonIgnore]
        public Post? Post { get; set; }
    }

    public class Message
    {
        public int Id { get; set; }
        public int SenderId { get; set; }
        public int ReceiverId { get; set; }
        public string Content { get; set; } = string.Empty;
        public bool IsRead { get; set; } = false;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        [JsonIgnore]
        public User? Sender { get; set; }
        [JsonIgnore]
        public User? Receiver { get; set; }
    }

    // DTOs
    public record RegisterDto(string Email, string Password, string? FullName);
    public record LoginDto(string Email, string Password);
    public record LogoutDto(int? UserId);
    public record UpdateProfileDto(int UserId, string FullName, string? Title, string? AvatarUrl);
    public record ChangePasswordDto(int UserId, string CurrentPassword, string NewPassword);
    public record CreatePostDto(string? Title, string Content, string? ImageUrl, string? Privacy);
    public record UpdatePostDto(int UserId, string? Title, string Content, string? ImageUrl, string? Privacy);
    public record CreateCommentDto(string Content);
    public record ReactDto(string? ReactionType);
    public record CreateStoryDto(string ImageUrl);
    public record FriendActionDto(int UserId, int FriendId);
    public record SendMessageDto(int SenderId, int ReceiverId, string Content);
}
