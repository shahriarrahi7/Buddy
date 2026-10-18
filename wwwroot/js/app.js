// =========================================================================
// Buddy Social Network - Main App Logic (Pure Vanilla JavaScript)
// =========================================================================

let currentUser = null;
let allPosts = [];
let allFriends = [];

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Resolve current user
    currentUser = Auth.getUser();
    if (!currentUser) {
        // Fetch default demo user (Dylan Field)
        try {
            const res = await fetch('/api/auth/me?userId=1');
            if (res.ok) {
                currentUser = await res.json();
                Auth.setUser(currentUser);
            }
        } catch (e) {
            console.error('Failed to load user', e);
        }
    }

    renderUserHeader();
    await Promise.all([
        loadStories(),
        loadPosts(),
        loadNotifications(),
        loadFriends(),
        loadSuggested()
    ]);

    setupEventListeners();
});

function renderUserHeader() {
    if (!currentUser) return;
    const avatars = document.querySelectorAll('.current-user-avatar');
    const names = document.querySelectorAll('.current-user-name');
    const titles = document.querySelectorAll('.current-user-title');

    avatars.forEach(el => el.src = currentUser.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80');
    names.forEach(el => el.textContent = currentUser.fullName || 'Dylan Field');
    titles.forEach(el => el.textContent = currentUser.title || 'Buddy Member');
}

// =========================================================================
// Stories
// =========================================================================
async function loadStories() {
    const container = document.getElementById('storiesContainer');
    if (!container) return;

    try {
        const res = await fetch('/api/stories');
        const stories = await res.json();

        let html = `
            <div class="story-card create-story-card" onclick="promptAddStory()">
                <img src="${currentUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" class="story-bg-img" alt="Your Story">
                <div class="story-overlay">
                    <div class="add-story-btn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                    </div>
                    <span class="story-name">Your Story</span>
                </div>
            </div>
        `;

        stories.forEach(s => {
            html += `
                <div class="story-card" onclick="alert('Viewing story by ${escapeHtml(s.userName)}')">
                    <img src="${s.imageUrl}" class="story-bg-img" alt="${escapeHtml(s.userName)}">
                    <div class="story-overlay">
                        <img src="${s.userAvatarUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'}" class="story-user-avatar" alt="${escapeHtml(s.userName)}">
                        <span class="story-name">${escapeHtml(s.userName)}</span>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    } catch (err) {
        console.error('Failed to load stories', err);
    }
}

async function promptAddStory() {
    const url = prompt('Enter image URL for your new story:', 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=600&auto=format&fit=crop&q=80');
    if (!url) return;

    try {
        const res = await fetch(`/api/stories?userId=${currentUser?.id || 1}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageUrl: url })
        });
        if (res.ok) {
            loadStories();
        }
    } catch (e) {
        alert('Failed to add story.');
    }
}

// =========================================================================
// Posts Feed
// =========================================================================
async function loadPosts() {
    const container = document.getElementById('postsContainer');
    if (!container) return;

    try {
        const res = await fetch(`/api/posts?currentUserId=${currentUser?.id || 1}`);
        allPosts = await res.json();
        renderPosts(allPosts);
    } catch (err) {
        container.innerHTML = `<p style="padding: 20px; text-align: center; color: var(--text-muted);">Failed to load posts feed.</p>`;
    }
}

function renderPosts(posts) {
    const container = document.getElementById('postsContainer');
    if (!container) return;

    if (posts.length === 0) {
        container.innerHTML = `
            <div class="post-card" style="padding: 30px; text-align: center; color: var(--text-secondary);">
                <h3>No posts yet</h3>
                <p>Be the first one to share an update with your friends!</p>
            </div>
        `;
        return;
    }

    container.innerHTML = posts.map(p => {
        const timeAgo = formatTimeAgo(p.createdAt);
        const hasReacted = p.hasReacted;
        const userReaction = p.userReaction || 'Like';
        const reactionClass = hasReacted ? `active ${userReaction.toLowerCase()}` : '';

        return `
            <article class="post-card" id="post-${p.id}">
                <header class="post-header">
                    <div class="post-author">
                        <img src="${p.user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" alt="${escapeHtml(p.user?.fullName || 'User')}">
                        <div>
                            <h4>${escapeHtml(p.user?.fullName || 'User')}</h4>
                            <p>${timeAgo} &bull; <span>${p.privacy || 'Public'}</span></p>
                        </div>
                    </div>
                    <div class="user-menu-wrapper">
                        <button class="nav-icon-btn" onclick="togglePostDropdown(${p.id})" title="Post options">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                        </button>
                        <div class="dropdown-menu" id="post-dropdown-${p.id}" style="width: 170px;">
                            <button class="dropdown-item" onclick="alert('Post saved to bookmarks!')">Save Post</button>
                            ${p.user?.id === currentUser?.id ? `
                                <button class="dropdown-item danger" onclick="deletePost(${p.id})">Delete Post</button>
                            ` : ''}
                        </div>
                    </div>
                </header>

                <div class="post-body">
                    ${p.title ? `<h3 class="post-title">${escapeHtml(p.title)}</h3>` : ''}
                    <p class="post-text">${escapeHtml(p.content)}</p>
                    ${p.imageUrl ? `
                        <div class="post-media">
                            <img src="${p.imageUrl}" alt="Post media">
                        </div>
                    ` : ''}
                </div>

                <div class="post-stats">
                    <div class="post-stats-left">
                        <div class="emoji-cluster">
                            <span>👍</span>
                            <span>❤️</span>
                            <span>😆</span>
                        </div>
                        <span id="reactions-count-${p.id}">${p.reactionsCount} Reactions</span>
                    </div>
                    <div class="post-stats-right">
                        <span>${p.commentsCount} Comments &bull; 12 Shares</span>
                    </div>
                </div>

                <div class="post-actions-bar">
                    <button class="reaction-btn ${reactionClass}" id="react-btn-${p.id}" onclick="handleReaction(${p.id}, 'Haha')">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8 0-.29.02-.58.05-.86 2.36-1.05 4.23-2.98 5.21-5.37C11.07 8.33 14.05 10 17.42 10c.78 0 1.53-.09 2.25-.26.21.71.33 1.47.33 2.26 0 4.41-3.59 8-8 8z"/></svg>
                        <span id="react-text-${p.id}">${hasReacted ? userReaction : 'Haha'}</span>
                    </button>

                    <button class="reaction-btn" onclick="focusCommentInput(${p.id})">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                        <span>Comment</span>
                    </button>

                    <button class="reaction-btn" onclick="alert('Post link copied to clipboard!')">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                        <span>Share</span>
                    </button>
                </div>

                <div class="comments-section">
                    <form class="comment-input-box" onsubmit="handleCommentSubmit(event, ${p.id})">
                        <img src="${currentUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" alt="${escapeHtml(currentUser?.fullName || 'You')}">
                        <div class="comment-input-wrapper">
                            <input type="text" class="comment-input" id="comment-input-${p.id}" placeholder="Write a comment..." required>
                            <button type="submit" class="comment-submit-btn" title="Post comment">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                            </button>
                        </div>
                    </form>

                    <div id="comments-list-${p.id}">
                        ${p.comments.map(c => `
                            <div class="comment-item">
                                <img src="${c.user?.avatarUrl || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150'}" alt="${escapeHtml(c.user?.fullName || 'User')}">
                                <div>
                                    <div class="comment-content">
                                        <h5 class="comment-author-name">${escapeHtml(c.user?.fullName || 'User')}</h5>
                                        <p class="comment-body">${escapeHtml(c.content)}</p>
                                    </div>
                                    <div class="comment-meta">
                                        <span onclick="alert('Liked comment!')">Like &bull; ${c.likesCount || 0}</span>
                                        <span onclick="focusCommentInput(${p.id})">Reply</span>
                                        <span>${formatTimeAgo(c.createdAt)}</span>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

// Post Creation
async function handleCreatePost(e) {
    e.preventDefault();
    const contentInput = document.getElementById('postContentInput');
    const imageInput = document.getElementById('postImageUrlInput');
    const titleInput = document.getElementById('postTitleInput');

    const content = contentInput.value.trim();
    if (!content) return;

    const payload = {
        title: titleInput ? titleInput.value.trim() : '',
        content: content,
        imageUrl: imageInput ? imageInput.value.trim() : null,
        privacy: 'Public'
    };

    try {
        const res = await fetch(`/api/posts?userId=${currentUser?.id || 1}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            contentInput.value = '';
            if (imageInput) imageInput.value = '';
            if (titleInput) titleInput.value = '';
            document.getElementById('imageInputRow')?.classList.remove('show');
            await loadPosts();
        }
    } catch (err) {
        alert('Failed to publish post.');
    }
}

// Reactions
async function handleReaction(postId, type = 'Haha') {
    try {
        const res = await fetch(`/api/posts/${postId}/reactions?userId=${currentUser?.id || 1}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reactionType: type })
        });

        if (res.ok) {
            const data = await res.json();
            const btn = document.getElementById(`react-btn-${postId}`);
            const text = document.getElementById(`react-text-${postId}`);
            const count = document.getElementById(`reactions-count-${postId}`);

            count.textContent = `${data.totalReactions} Reactions`;
            if (data.hasReacted) {
                btn.className = `reaction-btn active ${data.userReaction.toLowerCase()}`;
                text.textContent = data.userReaction;
            } else {
                btn.className = `reaction-btn`;
                text.textContent = 'Haha';
            }
        }
    } catch (e) {
        console.error('Reaction error', e);
    }
}

// Comments
async function handleCommentSubmit(e, postId) {
    e.preventDefault();
    const input = document.getElementById(`comment-input-${postId}`);
    const content = input.value.trim();
    if (!content) return;

    try {
        const res = await fetch(`/api/posts/${postId}/comments?userId=${currentUser?.id || 1}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });

        if (res.ok) {
            const comment = await res.json();
            input.value = '';
            const list = document.getElementById(`comments-list-${postId}`);
            const itemHtml = `
                <div class="comment-item">
                    <img src="${comment.user?.avatarUrl || currentUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}" alt="${escapeHtml(comment.user?.fullName || 'You')}">
                    <div>
                        <div class="comment-content">
                            <h5 class="comment-author-name">${escapeHtml(comment.user?.fullName || currentUser?.fullName || 'You')}</h5>
                            <p class="comment-body">${escapeHtml(comment.content)}</p>
                        </div>
                        <div class="comment-meta">
                            <span>Like &bull; 0</span>
                            <span onclick="focusCommentInput(${postId})">Reply</span>
                            <span>Just now</span>
                        </div>
                    </div>
                </div>
            `;
            list.insertAdjacentHTML('beforeend', itemHtml);
        }
    } catch (err) {
        alert('Failed to post comment.');
    }
}

function focusCommentInput(postId) {
    document.getElementById(`comment-input-${postId}`)?.focus();
}

async function deletePost(postId) {
    if (!confirm('Are you sure you want to delete this post?')) return;
    try {
        const res = await fetch(`/api/posts/${postId}`, { method: 'DELETE' });
        if (res.ok) {
            document.getElementById(`post-${postId}`)?.remove();
        }
    } catch (e) {
        alert('Failed to delete post.');
    }
}

// ==========================================
// Notifications
// ==========================================
async function loadNotifications() {
    try {
        const res = await fetch(`/api/notifications?userId=${currentUser?.id || 1}`);
        const data = await res.json();

        const badge = document.getElementById('notificationBadge');
        if (badge) {
            badge.textContent = data.unreadCount || 0;
            badge.style.display = data.unreadCount > 0 ? 'inline-block' : 'none';
        }

        const list = document.getElementById('notificationList');
        if (list) {
            list.innerHTML = data.notifications.map(n => `
                <div class="notification-item ${n.isRead ? '' : 'unread'}">
                    <img src="${n.avatarUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'}" alt="Avatar">
                    <div class="notification-text">
                        <strong>${escapeHtml(n.senderName)}</strong> ${escapeHtml(n.message)} <strong>${escapeHtml(n.highlightText || '')}</strong>
                        <span class="notification-time">${escapeHtml(n.timeAgo)}</span>
                    </div>
                </div>
            `).join('');
        }
    } catch (e) {
        console.error('Failed to load notifications', e);
    }
}

async function markAllNotificationsRead() {
    try {
        await fetch(`/api/notifications/mark-read?userId=${currentUser?.id || 1}`, { method: 'POST' });
        loadNotifications();
    } catch (e) {
        console.error('Mark read error', e);
    }
}

// ==========================================
// Friends & Suggestions
// ==========================================
async function loadFriends() {
    try {
        const res = await fetch('/api/users/friends');
        allFriends = await res.json();
        renderFriends(allFriends);
    } catch (e) {
        console.error('Failed to load friends', e);
    }
}

function renderFriends(friends) {
    const container = document.getElementById('friendsContainer');
    if (!container) return;

    container.innerHTML = friends.map(f => `
        <div class="user-card-item">
            <div class="user-card-left">
                <div class="user-card-avatar">
                    <img src="${f.avatarUrl || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150'}" alt="${escapeHtml(f.fullName)}">
                    <span class="status-dot ${f.isOnline ? 'online' : ''}"></span>
                </div>
                <div class="user-card-meta">
                    <h4>${escapeHtml(f.fullName)}</h4>
                    <p>${escapeHtml(f.title || 'Buddy Member')}</p>
                </div>
            </div>
            <span style="font-size: 0.75rem; color: var(--text-muted);">${f.isOnline ? 'Active' : 'Offline'}</span>
        </div>
    `).join('');
}

async function loadSuggested() {
    try {
        const res = await fetch(`/api/users/suggested?userId=${currentUser?.id || 1}`);
        const suggested = await res.json();
        const container = document.getElementById('suggestedContainer');
        if (!container) return;

        container.innerHTML = suggested.map(s => `
            <div class="user-card-item">
                <div class="user-card-left">
                    <div class="user-card-avatar">
                        <img src="${s.avatarUrl || 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150'}" alt="${escapeHtml(s.fullName)}">
                    </div>
                    <div class="user-card-meta">
                        <h4>${escapeHtml(s.fullName)}</h4>
                        <p>${escapeHtml(s.title || 'Suggested Connection')}</p>
                    </div>
                </div>
                <button class="btn-sm-connect" onclick="this.textContent = 'Connected'; this.disabled = true;">Connect</button>
            </div>
        `).join('');
    } catch (e) {
        console.error('Failed to load suggested users', e);
    }
}

// ==========================================
// UI Helpers & Dropdowns
// ==========================================
function toggleNotificationDropdown() {
    const drop = document.getElementById('notificationDropdown');
    drop.classList.toggle('show');
    document.getElementById('profileDropdown')?.classList.remove('show');
}

function toggleProfileDropdown() {
    const drop = document.getElementById('profileDropdown');
    drop.classList.toggle('show');
    document.getElementById('notificationDropdown')?.classList.remove('show');
}

function togglePostDropdown(id) {
    const drop = document.getElementById(`post-dropdown-${id}`);
    drop?.classList.toggle('show');
}

function togglePhotoInput() {
    const row = document.getElementById('imageInputRow');
    row?.classList.toggle('show');
}

function setupEventListeners() {
    // Post creator form
    document.getElementById('postCreatorForm')?.addEventListener('submit', handleCreatePost);

    // Filter friends
    document.getElementById('friendSearchInput')?.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        const filtered = allFriends.filter(f => f.fullName.toLowerCase().includes(q));
        renderFriends(filtered);
    });

    // Main header search
    document.getElementById('headerSearchInput')?.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        const filtered = allPosts.filter(p => 
            (p.title && p.title.toLowerCase().includes(q)) || 
            p.content.toLowerCase().includes(q) || 
            (p.user && p.user.fullName.toLowerCase().includes(q))
        );
        renderPosts(filtered);
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#notificationBtn') && !e.target.closest('#notificationDropdown')) {
            document.getElementById('notificationDropdown')?.classList.remove('show');
        }
        if (!e.target.closest('#profileBtn') && !e.target.closest('#profileDropdown')) {
            document.getElementById('profileDropdown')?.classList.remove('show');
        }
        if (!e.target.closest('.user-menu-wrapper')) {
            document.querySelectorAll('.dropdown-menu').forEach(d => {
                if (d.id !== 'notificationDropdown' && d.id !== 'profileDropdown') {
                    d.classList.remove('show');
                }
            });
        }
    });
}

function formatTimeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffSecs = Math.floor((now - date) / 1000);

    if (diffSecs < 60) return 'Just now';
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
}

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
