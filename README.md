# Buddy - Full-Stack Social Network Platform

A social networking web platform inspired by modern social media interfaces ("Buddy Script"). Built with pure **HTML5, Vanilla CSS, and Basic JavaScript** on the frontend, an **ASP.NET Core (C#)** backend, and **Microsoft SQL Server (MS SQL)** for persistence.

---

## 🚀 Key Features

1. **Authentication & Session Management**
   - **User Registration**: Real-time validation, password confirmation, terms acceptance, duplicate email check.
   - **User Login**: Secure password hashing with SHA-256, demo credentials prefill button, session persistence.
   - **User Profile**: Profile dropdown with avatar, role/title, and logout functionality.

2. **Interactive Timeline & News Feed**
   - **Post Creation**: Create posts with topics, descriptions, and optional media/image URLs.
   - **Reactions & Likes**: Dynamic reaction engine with support for **Like**, **Haha**, and **Heart**, with instant reaction counters and state toggling.
   - **Comments System**: Threaded discussions under each post with instant live comment posting and reply indicators.
   - **Post Management**: Post options menu with Bookmark and Delete capabilities.

3. **Stories Carousel**
   - Interactive user stories carousel for desktop and mobile devices.
   - "Your Story" button enabling users to publish new visual stories instantly.

4. **Notifications Center**
   - Real-time notification badge displaying unread count.
   - Interactive notification dropdown with instant "Mark all as read" capability.

5. **Friendship & Suggestions Network**
   - **Active Friends List**: Real-time status indicators (green active dots for online friends) with instant search filter.
   - **Suggested Connections**: "Connect" / "Follow" action cards.
   - **Events Widget**: Upcoming community events with attendee counters and RSVP.

6. **Design System & Aesthetics**
   - **Dark Mode & Light Mode**: Seamless theme switcher persisted in `localStorage`.
   - **Responsive Layout**: Three-column desktop layout that gracefully adapts to tablet and single-column mobile viewports.

---

## 🛠️ Technology Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend** | HTML5, Vanilla CSS, Vanilla JS | No external heavyweight frontend frameworks required. Uses clean CSS variables for theming and pure Fetch API for backend communication. |
| **Backend** | C# / ASP.NET Core | High-performance Minimal APIs, Entity Framework Core 10, Dependency Injection, CORS, Static Files middleware. |
| **Database** | Microsoft SQL Server | LocalDB / SQL Express / SQL Server Standard / Azure SQL via `Microsoft.EntityFrameworkCore.SqlServer`. Automatic schema migration and rich initial seed data. |
| **Deployment** | Self-Hosted / Docker / IIS | Production publish bundle ready, Windows execution scripts (`run.bat`, `deploy.bat`), and multi-stage `Dockerfile`. |

---

## 📁 Project Structure

```
Buddy/
├── Program.cs                         # Application entrypoint, EF Core config, and REST APIs
├── appsettings.json                   # Database connection string configuration
├── Buddy.csproj                       # Project file with dependencies
├── Dockerfile                         # Production Docker container build
├── run.bat                            # One-click start script
├── deploy.bat                         # Release build publish script
├── Data/
│   ├── BuddyDbContext.cs              # Entity Framework Core DB Context
│   └── DbInitializer.cs               # Database creation and seed data generator
├── Models/
│   └── Models.cs                      # User, Post, Comment, Reaction, Story, Notification, DTOs
├── Database/
│   └── BuddyDb_Schema_And_Data.sql    # Standalone MS SQL Server DDL & DML script
└── wwwroot/
    ├── index.html                     # Root router / redirector
    ├── feed.html                      # Social feed dashboard
    ├── login.html                     # Login page
    ├── register.html                  # Registration page
    ├── css/
    │   ├── style.css                  # Main theme & responsive layout styles
    │   └── auth.css                   # Authentication views styles
    └── js/
        ├── app.js                     # Core application logic, feed rendering, API calls
        ├── auth.js                    # Session and auth API helpers
        └── theme.js                   # Theme switcher (Dark / Light)
```

---

## 🗄️ Database Architecture (MS SQL Server)

The database schema is managed automatically by Entity Framework Core (`context.Database.EnsureCreated()`) and can also be deployed directly using the standalone script `Database/BuddyDb_Schema_And_Data.sql`.

### Tables

1. **`Users`**: User accounts (`Id`, `Email`, `PasswordHash`, `FullName`, `Title`, `AvatarUrl`, `IsOnline`, `CreatedAt`).
2. **`Posts`**: User timeline posts (`Id`, `Title`, `Content`, `ImageUrl`, `Privacy`, `CreatedAt`, `UserId`).
3. **`Comments`**: Comments on posts (`Id`, `Content`, `LikesCount`, `CreatedAt`, `PostId`, `UserId`).
4. **`Reactions`**: Likes and emojis on posts (`Id`, `ReactionType`, `CreatedAt`, `PostId`, `UserId`).
5. **`Stories`**: Ephemeral stories (`Id`, `ImageUrl`, `UserName`, `UserAvatarUrl`, `CreatedAt`, `UserId`).
6. **`Notifications`**: User activity alerts (`Id`, `SenderName`, `AvatarUrl`, `Message`, `HighlightText`, `TimeAgo`, `IsRead`, `UserId`).
7. **`Friendships`**: Connection links between members (`Id`, `UserId`, `FriendId`, `Status`, `CreatedAt`).

---

## 🔌 API Reference

### Authentication
- `POST /api/auth/register` - Create a new user account.
- `POST /api/auth/login` - Authenticate with email & password.
- `GET /api/auth/me?userId={id}` - Fetch active user profile.

### Posts & Interactions
- `GET /api/posts?currentUserId={id}` - Retrieve posts feed ordered by date desc with author, reactions, and comments.
- `POST /api/posts?userId={id}` - Create a new post.
- `DELETE /api/posts/{id}` - Remove a post.
- `POST /api/posts/{id}/reactions?userId={id}` - Toggle or switch reactions (`Like`, `Haha`, `Heart`).
- `POST /api/posts/{id}/comments?userId={id}` - Post a new comment.

### Stories & Notifications
- `GET /api/stories` - Retrieve active stories list.
- `POST /api/stories?userId={id}` - Post a new story image.
- `GET /api/notifications?userId={id}` - Fetch user notifications and unread counter.
- `POST /api/notifications/mark-read?userId={id}` - Mark all notifications as read.

### Friends & Network
- `GET /api/users/friends` - List user connections with online status.
- `GET /api/users/suggested?userId={id}` - Discover suggested people to connect with.

---

## 🏃 Running the Project Locally

### Prerequisites
1. **.NET 10 SDK** (or .NET 8 / 9 SDK).
2. **MS SQL Server** or **SQL Server LocalDB** (`(localdb)\MSSQLLocalDB` comes pre-installed with Visual Studio).

### Step 1: Start the Server
Double-click `run.bat` or run in terminal:
```bash
dotnet run --urls "http://127.0.0.1:5188"
```
The application will automatically:
1. Connect to `(localdb)\MSSQLLocalDB`.
2. Create the `BuddyDb` database if it doesn't already exist.
3. Seed sample accounts (e.g., *Dylan Field*, *Steve Jobs*, *Ryan Roslansky*, *Karim Saif*, *Radovan SkillArena*), demo stories, posts with images, reactions, and notifications.
4. Serve the static frontend assets and REST APIs on `http://127.0.0.1:5188`.

### Step 2: Open in Browser
Visit **`http://127.0.0.1:5188`** in your browser.
- **Default Demo Account**:
  - Email: `dylan@figma.com`
  - Password: `password123`

---

## 🚢 Production Deployment

### Option 1: Standard Release Publish
Execute:
```bash
deploy.bat
```
or run:
```bash
dotnet publish Buddy.csproj -c Release -o ./publish
```
The contents of `./publish` can be copied to any IIS server, Windows Server (running as a Windows Service), or Linux VM with the .NET runtime.

### Option 2: Docker Container
Build and run the Docker image:
```bash
docker build -t buddy-app .
docker run -d -p 8080:8080 -e "ConnectionStrings__BuddyDbConnection=<YOUR_SQL_CONNECTION_STRING>" buddy-app
```
Then access the app on `http://localhost:8080`.


Log with this details: 
<img width="495" height="215" alt="image" src="https://github.com/user-attachments/assets/cf1781a6-4d85-4ffa-a3cc-3d77700232cd" />


Project link : https://term-firewire-worthy-elect.trycloudflare.com
