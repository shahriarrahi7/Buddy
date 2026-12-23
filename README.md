# Buddy - Full-Stack Social Network Platform

A social networking web platform inspired by modern social media interfaces ("Buddy Script"). Built with pure **HTML5, Vanilla CSS, and Vanilla JavaScript** on the frontend, an **ASP.NET Core (C#)** Minimal API backend, and **Microsoft SQL Server (MS SQL)** for persistence.

---

## Key Features

1. **Authentication & Profile Management**
   - **Registration & Login**: Email/password validation, duplicate email protection, PBKDF2 password hashing (with automatic upgrade for legacy seeded accounts), and persistent online status.
   - **Profile Settings Modal**: Edit display name, bio/title, and avatar URL with live preview.
   - **Demo Credentials**: One-click demo fill on `login.html` (`dylan@figma.com` / `password123` or `admin@buddy.com` / `password`).

2. **Interactive Timeline & News Feed**
   - **Post Creation & Editing**: Publish posts with optional title, privacy setting (`Public`, `Friends`, `Only Me`), image URL with live preview, and quick templates. Edit or delete your own posts.
   - **Multi-Reaction Picker**: Switch or toggle between **Like**, **Heart**, and **Haha** with live emoji clusters and counts.
   - **Comments**: Add comments, persist comment likes, and delete your own comments.
   - **Bookmarks**: Save/unsave posts to SQL Server and view them under **Bookmarks**.
   - **Share Link**: Copy direct `#post-{id}` links with non-blocking toast confirmation.

3. **Stories Carousel & Viewer**
   - View stories in a full modal viewer (and delete your own stories).
   - Share new stories with custom image URLs or quick presets.

4. **Direct Messages & Notifications**
   - **Messages Modal**: Live contact list, unread counts, full conversation history, and message sending backed by SQL Server.
   - **Notifications Center**: Automatic notifications for reactions, comments, and new friend connections with unread badge and "Mark all as read".

5. **Friends Network & Insights**
   - **Friendships**: Real connect/remove actions backed by the `Friendships` table, live search filter, and quick message buttons.
   - **Activity Insights**: Live dashboard showing published posts, reactions received, comments received, friends connected, and bookmarks.
   - **Light & Dark Themes**: Toggle seamlessly with preference saved in `localStorage`.

---

## Technology Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend** | HTML5, Vanilla CSS, Vanilla JS | Clean CSS variables for Light/Dark theming, modals, toasts, and Fetch API |
| **Backend** | C# / ASP.NET Core (.NET 10) | Minimal APIs, Entity Framework Core 10, CORS, static files middleware |
| **Database** | Microsoft SQL Server | LocalDB / SQL Express / Standard / Azure SQL via EF Core SQL Server |

---

## API Reference

### Health & Status
- `GET /api/db/status` - Check SQL Server connectivity and table counts.

### Authentication & Profile
- `POST /api/auth/register` - Register a new user account.
- `POST /api/auth/login` - Authenticate with email & password.
- `POST /api/auth/logout` - Mark user offline on sign-out.
- `GET /api/auth/me?userId={id}` - Fetch user profile.
- `PUT /api/users/profile` - Update full name, title, and avatar URL.
- `GET /api/users/{userId}/stats` - Fetch live engagement stats.

### Posts, Reactions, Comments & Bookmarks
- `GET /api/posts?currentUserId={id}&savedOnly={bool}&mineOnly={bool}` - Retrieve feed posts.
- `POST /api/posts?userId={id}` - Create a post.
- `PUT /api/posts/{id}` - Edit your own post.
- `DELETE /api/posts/{id}?userId={id}` - Delete your own post.
- `POST /api/posts/{id}/save?userId={id}` - Toggle bookmark.
- `POST /api/posts/{id}/reactions?userId={id}` - Toggle/switch `Like`, `Heart`, or `Haha`.
- `POST /api/posts/{id}/comments?userId={id}` - Add a comment.
- `POST /api/comments/{id}/like` - Increment comment likes.
- `DELETE /api/comments/{id}?userId={id}` - Delete your own comment.

### Stories, Notifications, Friends & Messages
- `GET /api/stories` / `POST /api/stories?userId={id}` / `DELETE /api/stories/{id}?userId={id}`
- `GET /api/notifications?userId={id}` / `POST /api/notifications/mark-read?userId={id}`
- `GET /api/users/friends?userId={id}` / `GET /api/users/suggested?userId={id}`
- `POST /api/users/connect` / `DELETE /api/users/friends/{friendId}?userId={id}`
- `GET /api/messages/unread-count?userId={id}` / `GET /api/messages/contacts?userId={id}`
- `GET /api/messages/{peerId}?userId={id}` / `POST /api/messages`

---

## Running Locally

> **Important:** Open the app through the ASP.NET Core server (not VS Code Live Server on port 5501), otherwise `/api/*` requests will not reach the backend.

Double-click `run.bat` or run:
```bash
dotnet run --urls "http://127.0.0.1:5188"
Local host link -- http://localhost:5188.
```
Then open **`http://127.0.0.1:5188`** in your browser. (Running via Visual Studio / `launchSettings.json` uses **`http://localhost:5055`**.)

### Default Demo Accounts
- **Dylan Field**: `dylan@figma.com` / `password123`
- **System Admin**: `admin@buddy.com` / `password`

---

## Production Publish & Docker

```bash
deploy.bat
# or
dotnet publish Buddy.csproj -c Release -o ./publish
```

```bash
docker build -t buddy-app .
docker run -d -p 8080:8080 -e "ConnectionStrings__BuddyDbConnection=<YOUR_SQL_CONNECTION_STRING>" buddy-app
```
