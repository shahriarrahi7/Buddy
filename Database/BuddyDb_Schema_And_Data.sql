-- =========================================================================
-- Buddy Social Application - Complete Database Schema and Seed Script
-- Target Database: Microsoft SQL Server (LocalDB / Express / Standard / Azure SQL)
-- Database Name: BuddyDb
-- =========================================================================

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'BuddyDb')
BEGIN
    CREATE DATABASE BuddyDb;
END
GO

USE BuddyDb;
GO

-- 1. Create Users Table
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Email NVARCHAR(150) NOT NULL UNIQUE,
        PasswordHash NVARCHAR(256) NOT NULL,
        FullName NVARCHAR(100) NOT NULL,
        Title NVARCHAR(150) NULL,
        AvatarUrl NVARCHAR(500) NULL,
        IsOnline BIT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END
GO

-- 2. Create Posts Table
IF OBJECT_ID(N'dbo.Posts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Posts (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Title NVARCHAR(200) NULL,
        Content NVARCHAR(MAX) NOT NULL,
        ImageUrl NVARCHAR(500) NULL,
        Privacy NVARCHAR(50) NOT NULL DEFAULT 'Public',
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UserId INT NOT NULL,
        CONSTRAINT FK_Posts_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
END
GO

-- 3. Create Comments Table
IF OBJECT_ID(N'dbo.Comments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Comments (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Content NVARCHAR(MAX) NOT NULL,
        LikesCount INT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        PostId INT NOT NULL,
        UserId INT NOT NULL,
        CONSTRAINT FK_Comments_Posts FOREIGN KEY (PostId) REFERENCES dbo.Posts(Id) ON DELETE CASCADE,
        CONSTRAINT FK_Comments_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE NO ACTION
    );
END
GO

-- 4. Create Reactions Table
IF OBJECT_ID(N'dbo.Reactions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Reactions (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        ReactionType NVARCHAR(50) NOT NULL DEFAULT 'Like',
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        PostId INT NOT NULL,
        UserId INT NOT NULL,
        CONSTRAINT FK_Reactions_Posts FOREIGN KEY (PostId) REFERENCES dbo.Posts(Id) ON DELETE CASCADE,
        CONSTRAINT FK_Reactions_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE NO ACTION
    );
END
GO

-- 5. Create Stories Table
IF OBJECT_ID(N'dbo.Stories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Stories (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        ImageUrl NVARCHAR(500) NOT NULL,
        UserName NVARCHAR(100) NOT NULL,
        UserAvatarUrl NVARCHAR(500) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UserId INT NOT NULL,
        CONSTRAINT FK_Stories_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
END
GO

-- 6. Create Notifications Table
IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        SenderName NVARCHAR(100) NOT NULL,
        AvatarUrl NVARCHAR(500) NULL,
        Message NVARCHAR(300) NOT NULL,
        HighlightText NVARCHAR(150) NULL,
        TimeAgo NVARCHAR(50) NOT NULL DEFAULT 'just now',
        IsRead BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UserId INT NOT NULL,
        CONSTRAINT FK_Notifications_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
END
GO

-- 7. Create Friendships Table
IF OBJECT_ID(N'dbo.Friendships', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Friendships (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        UserId INT NOT NULL,
        FriendId INT NOT NULL,
        Status NVARCHAR(50) NOT NULL DEFAULT 'Accepted',
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_Friendships UNIQUE (UserId, FriendId)
    );
END
GO

-- 8. Create SavedPosts Table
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
END
GO

-- 9. Create Messages Table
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
END
GO

-- Seed sample data if empty
IF NOT EXISTS (SELECT 1 FROM dbo.Users)
BEGIN
    -- Base64 SHA-256 hashes (upgraded automatically to PBKDF2 on login):
    --   'password123' => '75K3eLr+dx6JJFuJ7LwIpEpOFmwGZZkRiB84PURz6U8='
    --   'password'    => 'XohImNooBHFR0OVvjcYpJ3NgPQ1qq73WKhHvch0VQtg='
    INSERT INTO dbo.Users (Email, PasswordHash, FullName, Title, AvatarUrl, IsOnline)
    VALUES
    ('dylan@figma.com', '75K3eLr+dx6JJFuJ7LwIpEpOFmwGZZkRiB84PURz6U8=', 'Dylan Field', 'CEO of Figma', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80', 1),
    ('admin@buddy.com', 'XohImNooBHFR0OVvjcYpJ3NgPQ1qq73WKhHvch0VQtg=', 'System Admin', 'Platform Administrator', 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80', 1),
    ('steve@apple.com', '75K3eLr+dx6JJFuJ7LwIpEpOFmwGZZkRiB84PURz6U8=', 'Steve Jobs', 'CEO of Apple', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80', 0),
    ('ryan@linkedin.com', '75K3eLr+dx6JJFuJ7LwIpEpOFmwGZZkRiB84PURz6U8=', 'Ryan Roslansky', 'CEO of Linkedin', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80', 1),
    ('karim@buddy.com', '75K3eLr+dx6JJFuJ7LwIpEpOFmwGZZkRiB84PURz6U8=', 'Karim Saif', 'Senior Product Designer', 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80', 1),
    ('radovan@trophy.com', '75K3eLr+dx6JJFuJ7LwIpEpOFmwGZZkRiB84PURz6U8=', 'Radovan SkillArena', 'Founder & CEO at Trophy', 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80', 1);

    DECLARE @DylanId INT = (SELECT Id FROM dbo.Users WHERE Email = 'dylan@figma.com');
    DECLARE @AdminId INT = (SELECT Id FROM dbo.Users WHERE Email = 'admin@buddy.com');
    DECLARE @SteveId INT = (SELECT Id FROM dbo.Users WHERE Email = 'steve@apple.com');
    DECLARE @RyanId INT = (SELECT Id FROM dbo.Users WHERE Email = 'ryan@linkedin.com');
    DECLARE @KarimId INT = (SELECT Id FROM dbo.Users WHERE Email = 'karim@buddy.com');
    DECLARE @RadovanId INT = (SELECT Id FROM dbo.Users WHERE Email = 'radovan@trophy.com');

    -- Insert Stories
    INSERT INTO dbo.Stories (UserId, UserName, UserAvatarUrl, ImageUrl)
    VALUES
    (@DylanId, 'Dylan Field', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=600&auto=format&fit=crop&q=80'),
    (@RyanId, 'Ryan Roslansky', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=600&auto=format&fit=crop&q=80'),
    (@SteveId, 'Steve Jobs', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80'),
    (@RadovanId, 'Radovan SkillArena', 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=600&auto=format&fit=crop&q=80');

    -- Insert Posts
    INSERT INTO dbo.Posts (UserId, Title, Content, ImageUrl, Privacy)
    VALUES
    (@KarimId, 'Healthy Tracking App', 'Super excited to share our latest prototype for the Healthy Tracking mobile application! The UI focuses on clean analytics and seamless daily habits tracking. Let me know your thoughts!', 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=900&auto=format&fit=crop&q=80', 'Public'),
    (@DylanId, 'Designing Design Systems at Scale', 'Consistency and velocity go hand-in-hand when you invest properly into design tokens, accessible components, and collaborative workflows. We are shipping a massive update this week!', 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=900&auto=format&fit=crop&q=80', 'Public');

    DECLARE @Post1Id INT = (SELECT TOP 1 Id FROM dbo.Posts WHERE Title = 'Healthy Tracking App');
    DECLARE @Post2Id INT = (SELECT TOP 1 Id FROM dbo.Posts WHERE Title = 'Designing Design Systems at Scale');

    -- Insert Comments
    INSERT INTO dbo.Comments (PostId, UserId, Content, LikesCount)
    VALUES
    (@Post1Id, @RadovanId, 'It is a long established fact that a reader will be distracted by the readable content of a page when looking at its layout. Incredible work on the contrast and visual hierarchy!', 198),
    (@Post1Id, @RyanId, 'The UX flow looks incredibly smooth. Looking forward to testing the beta version!', 45),
    (@Post2Id, @SteveId, 'Simplicity is the ultimate sophistication. Keep pushing on typography and spacing details.', 312);

    -- Insert Reactions
    INSERT INTO dbo.Reactions (PostId, UserId, ReactionType)
    VALUES
    (@Post1Id, @DylanId, 'Haha'),
    (@Post1Id, @RyanId, 'Like'),
    (@Post1Id, @SteveId, 'Heart'),
    (@Post2Id, @KarimId, 'Heart'),
    (@Post2Id, @RadovanId, 'Like');

    -- Insert Notifications
    INSERT INTO dbo.Notifications (UserId, SenderName, AvatarUrl, Message, HighlightText, TimeAgo, IsRead)
    VALUES
    (@DylanId, 'Steve Jobs', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80', 'posted a link in your timeline.', 'Design Summit', '42 minutes ago', 0),
    (@DylanId, 'Admin', 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80', 'changed the name of the group to', 'Freelancer USA', '1 hour ago', 0),
    (@DylanId, 'Ryan Roslansky', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80', 'reacted to your status update.', 'Design Systems', '2 hours ago', 1);

    -- Insert Friendships
    INSERT INTO dbo.Friendships (UserId, FriendId, Status)
    VALUES
    (@DylanId, @SteveId, 'Accepted'),
    (@DylanId, @RyanId, 'Accepted'),
    (@DylanId, @KarimId, 'Accepted'),
    (@DylanId, @RadovanId, 'Accepted');

    -- Insert Messages
    INSERT INTO dbo.Messages (SenderId, ReceiverId, Content, IsRead)
    VALUES
    (@KarimId, @DylanId, 'Hey Dylan! Did you get a chance to check out the Healthy Tracking prototype?', 0),
    (@RyanId, @DylanId, 'Loved your post on design systems at scale. Let''s catch up soon!', 0);
END
GO
