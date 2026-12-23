// =========================================================================
// Buddy Social Network - Main App Logic (Pure Vanilla JavaScript)
// =========================================================================

let currentUser = null;
let currentView = 'all'; // 'all' | 'mine' | 'saved' | 'friends' | 'insights'
let allPosts = [];
let allStories = [];
let allFriends = [];
let allSuggested = [];
let ignoredSuggestedIds = new Set();
let activeViewedStory = null;
let activeChatPeer = null;

const REACTION_META = {
    Like: { emoji: '👍', label: 'Like' },
    Heart: { emoji: '❤️', label: 'Heart' },
    Haha: { emoji: '😆', label: 'Haha' }
};

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Require authenticated user
    currentUser = Auth.getUser();
    if (!currentUser) {
        window.location.replace('login.html');
        return;
    }

    // Refresh user profile from DB (and verify user still exists)
    try {
        const res = await fetch(`/api/auth/me?userId=${currentUser.id}`);
        if (res.status === 404) {
            Auth.clearUser();
            window.location.replace('login.html');
            return;
        }
        if (res.ok) {
            currentUser = await res.json();
            Auth.setUser(currentUser);
        }
    } catch (e) {
        console.warn('Could not refresh profile:', e);
    }

    renderUserHeader();
    initEventRsvp();
    setupEventListeners();

    await Promise.all([
        loadStories(),
        loadPosts(),
        loadNotifications(),
        loadFriends(),
        loadSuggested(),
        loadUnreadMessagesCount()
    ]);

    // Scroll to post if linked via #post-123
    if (window.location.hash.startsWith('#post-')) {
        const target = document.querySelector(window.location.hash);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // Periodic live refresh for notifications, unread messages, and open chat thread
    setInterval(() => {
        if (document.hidden || !currentUser) return;
        loadNotifications();
        loadUnreadMessagesCount();
    }, 15000);

    setInterval(() => {
        if (document.hidden || !currentUser || !activeChatPeer) return;
        const modal = document.getElementById('messagesModal');
        if (modal && modal.classList.contains('show')) {
            loadChatThread(activeChatPeer, true);
        }
    }, 5000);
});

function renderUserHeader() {
    if (!currentUser) return;
    const avatar = safeUrl(currentUser.avatarUrl) || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
    document.querySelectorAll('.current-user-avatar').forEach(el => { el.src = avatar; });
    document.querySelectorAll('.current-user-name').forEach(el => { el.textContent = currentUser.fullName || 'Buddy Member'; });
    document.querySelectorAll('.current-user-title').forEach(el => { el.textContent = currentUser.title || 'Buddy Member'; });
}

// =========================================================================
// Toast Notifications
// =========================================================================
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 250);
    }, 3200);
}

// =========================================================================
// View Switching (Feed / My Posts / Bookmarks / Friends / Insights)
// =========================================================================
async function switchFeedView(view) {
    currentView = view;

    document.querySelectorAll('.explore-link[data-view]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === view);
    });
    document.getElementById('navFeedBtn')?.classList.toggle('active', view === 'all');
    document.getElementById('navFriendsBtn')?.classList.toggle('active', view === 'friends');

    const banner = document.getElementById('viewBanner');
    const creator = document.getElementById('postCreatorBox');
    const stories = document.getElementById('storiesContainer');
    const postsContainer = document.getElementById('postsContainer');
    const secondary = document.getElementById('secondaryViewContainer');

    if (view === 'all') {
        banner.style.display = 'none';
        creator.style.display = '';
        stories.style.display = '';
        secondary.style.display = 'none';
        postsContainer.style.display = '';
        await loadPosts();
    } else if (view === 'mine') {
        banner.style.display = 'flex';
        banner.innerHTML = `<div><h3>My Posts</h3><p>Posts you have published on Buddy</p></div>`;
        creator.style.display = '';
        stories.style.display = 'none';
        secondary.style.display = 'none';
        postsContainer.style.display = '';
        await loadPosts();
    } else if (view === 'saved') {
        banner.style.display = 'flex';
        banner.innerHTML = `<div><h3>Saved Bookmarks</h3><p>Posts you bookmarked for later</p></div>`;
        creator.style.display = 'none';
        stories.style.display = 'none';
        secondary.style.display = 'none';
        postsContainer.style.display = '';
        await loadPosts();
    } else if (view === 'friends') {
        banner.style.display = 'flex';
        banner.innerHTML = `<div><h3>Friends &amp; People</h3><p>Manage your connections and discover members</p></div>`;
        creator.style.display = 'none';
        stories.style.display = 'none';
        postsContainer.style.display = 'none';
        secondary.style.display = '';
        await Promise.all([loadFriends(), loadSuggested()]);
        renderFriendsDirectory();
    } else if (view === 'insights') {
        banner.style.display = 'flex';
        banner.innerHTML = `<div><h3>Activity Insights</h3><p>Live engagement stats from SQL Server</p></div>`;
        creator.style.display = 'none';
        stories.style.display = 'none';
        postsContainer.style.display = 'none';
        secondary.style.display = '';
        await renderInsightsView();
    }
}

async function renderInsightsView() {
    const secondary = document.getElementById('secondaryViewContainer');
    secondary.innerHTML = `<div class="sidebar-box"><p class="muted-small">Loading insights...</p></div>`;
    try {
        const res = await fetch(`/api/users/${currentUser.id}/stats`);
        if (!res.ok) throw new Error('Failed to load insights');
        const stats = await res.json();

        secondary.innerHTML = `
            <div class="insights-grid">
                <div class="insight-card">
                    <span class="insight-value">${stats.postsCount}</span>
                    <span class="insight-label">Posts Published</span>
                </div>
                <div class="insight-card">
                    <span class="insight-value">${stats.reactionsReceived}</span>
                    <span class="insight-label">Reactions Received</span>
                </div>
                <div class="insight-card">
                    <span class="insight-value">${stats.commentsReceived}</span>
                    <span class="insight-label">Comments Received</span>
                </div>
                <div class="insight-card">
                    <span class="insight-value">${stats.friendsCount}</span>
                    <span class="insight-label">Friends Connected</span>
                </div>
                <div class="insight-card">
                    <span class="insight-value">${stats.savedCount}</span>
                    <span class="insight-label">Saved Bookmarks</span>
                </div>
            </div>
        `;
    } catch (e) {
        secondary.innerHTML = `<div class="sidebar-box"><p class="muted-small">Could not load insights right now.</p></div>`;
    }
}

function renderFriendsDirectory() {
    const secondary = document.getElementById('secondaryViewContainer');
    const friendsHtml = allFriends.length === 0
        ? `<p class="muted-small">You haven't connected with anyone yet. Add people from Discover below!</p>`
        : allFriends.map(f => `
            <div class="user-card-item">
                <div class="user-card-left clickable-user" onclick="openUserProfile(${f.id})">
                    <div class="user-card-avatar">
                        <img src="${safeUrl(f.avatarUrl)}" alt="${escapeHtml(f.fullName)}">
                        <span class="status-dot ${f.isOnline ? 'online' : ''}"></span>
                    </div>
                    <div class="user-card-meta">
                        <h4>${escapeHtml(f.fullName)}</h4>
                        <p>${escapeHtml(f.title || 'Buddy Member')} &bull; ${f.isOnline ? 'Active now' : 'Offline'}</p>
                    </div>
                </div>
                <div class="btn-row">
                    <button type="button" class="btn-sm-connect" onclick="openMessagesModal(${f.id})">Message</button>
                    <button type="button" class="btn-sm-muted" onclick="removeFriend(${f.id})">Remove</button>
                </div>
            </div>
        `).join('');

    const suggestedHtml = allSuggested.length === 0
        ? `<p class="muted-small">You're connected with everyone on Buddy right now!</p>`
        : allSuggested.map(s => `
            <div class="user-card-item">
                <div class="user-card-left clickable-user" onclick="openUserProfile(${s.id})">
                    <div class="user-card-avatar">
                        <img src="${safeUrl(s.avatarUrl)}" alt="${escapeHtml(s.fullName)}">
                        <span class="status-dot ${s.isOnline ? 'online' : ''}"></span>
                    </div>
                    <div class="user-card-meta">
                        <h4>${escapeHtml(s.fullName)}</h4>
                        <p>${escapeHtml(s.title || 'Buddy Member')}</p>
                    </div>
                </div>
                <div class="btn-row">
                    <button type="button" class="btn-sm-connect" onclick="connectUser(${s.id})">Connect</button>
                </div>
            </div>
        `).join('');

    secondary.innerHTML = `
        <div class="sidebar-box">
            <h3 class="sidebar-title">Your Friends (${allFriends.length})</h3>
            ${friendsHtml}
        </div>
        <div class="sidebar-box">
            <h3 class="sidebar-title">Discover People (${allSuggested.length})</h3>
            ${suggestedHtml}
        </div>
    `;
}

// =========================================================================
// Stories
// =========================================================================
async function loadStories() {
    const container = document.getElementById('storiesContainer');
    if (!container) return;

    try {
        const res = await fetch('/api/stories');
        allStories = await res.json();

        let html = `
            <div class="story-card create-story-card" onclick="openCreateStoryModal()">
                <img src="${safeUrl(currentUser?.avatarUrl)}" class="story-bg-img" alt="Your Story">
                <div class="story-overlay">
                    <div class="add-story-btn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                    </div>
                    <span class="story-name">Your Story</span>
                </div>
            </div>
        `;

        allStories.forEach(s => {
            html += `
                <div class="story-card" onclick="openStoryViewer(${s.id})">
                    <img src="${safeUrl(s.imageUrl)}" class="story-bg-img" alt="${escapeHtml(s.userName)}">
                    <div class="story-overlay">
                        <img src="${safeUrl(s.userAvatarUrl)}" class="story-user-avatar" alt="${escapeHtml(s.userName)}">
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

function openCreateStoryModal() {
    document.getElementById('storyImageUrlInput').value = '';
    document.getElementById('storyPreviewWrap').style.display = 'none';
    openModal('createStoryModal');
}

function setStoryPreset(url) {
    const input = document.getElementById('storyImageUrlInput');
    input.value = url;
    updateStoryPreview(url);
}

function updateStoryPreview(url) {
    const wrap = document.getElementById('storyPreviewWrap');
    const img = document.getElementById('storyPreviewImg');
    const clean = safeUrl(url);
    if (clean) {
        img.src = clean;
        wrap.style.display = 'block';
    } else {
        wrap.style.display = 'none';
    }
}

async function handleCreateStory(e) {
    e.preventDefault();
    const url = document.getElementById('storyImageUrlInput').value.trim();
    if (!url) return;

    try {
        const res = await fetch(`/api/stories?userId=${currentUser.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageUrl: url })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Could not publish story.');

        closeModal('createStoryModal');
        showToast('Story published!', 'success');
        await loadStories();
    } catch (err) {
        showToast(err.message || 'Failed to add story.', 'error');
    }
}

function openStoryViewer(storyId) {
    const story = allStories.find(s => s.id === storyId);
    if (!story) return;
    activeViewedStory = story;

    document.getElementById('viewerStoryAvatar').src = safeUrl(story.userAvatarUrl);
    document.getElementById('viewerStoryName').textContent = story.userName;
    document.getElementById('viewerStoryTime').textContent = formatTimeAgo(story.createdAt);
    document.getElementById('viewerStoryImg').src = safeUrl(story.imageUrl);

    const deleteBtn = document.getElementById('viewerDeleteStoryBtn');
    deleteBtn.style.display = story.userId === currentUser.id ? 'inline-flex' : 'none';
    openModal('viewStoryModal');
}

async function deleteCurrentViewedStory() {
    if (!activeViewedStory) return;
    try {
        const res = await fetch(`/api/stories/${activeViewedStory.id}?userId=${currentUser.id}`, {
            method: 'DELETE'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to delete story.');

        closeModal('viewStoryModal');
        showToast('Story deleted.', 'success');
        await loadStories();
    } catch (err) {
        showToast(err.message || 'Failed to delete story.', 'error');
    }
}

// =========================================================================
// Posts Feed
// =========================================================================
async function loadPosts() {
    const container = document.getElementById('postsContainer');
    if (!container) return;

    const params = new URLSearchParams({ currentUserId: currentUser.id });
    if (currentView === 'saved') params.set('savedOnly', 'true');
    if (currentView === 'mine') params.set('mineOnly', 'true');

    try {
        const res = await fetch(`/api/posts?${params.toString()}`);
        if (!res.ok) throw new Error('Failed to load posts');
        allPosts = await res.json();
        applySearchAndRenderPosts();
    } catch (err) {
        container.innerHTML = `<div class="post-card empty-state-card"><p>Failed to load posts feed. Please ensure the backend and database are running.</p></div>`;
    }
}

function applySearchAndRenderPosts() {
    const q = (document.getElementById('headerSearchInput')?.value || '').trim().toLowerCase();
    const filtered = q
        ? allPosts.filter(p =>
            (p.title && p.title.toLowerCase().includes(q)) ||
            (p.content && p.content.toLowerCase().includes(q)) ||
            (p.user && p.user.fullName.toLowerCase().includes(q)))
        : allPosts;
    renderPosts(filtered);
}

function renderEmojiCluster(breakdown) {
    const keys = Object.keys(breakdown || {}).filter(k => breakdown[k] > 0);
    if (keys.length === 0) return '';
    return keys.map(k => `<span>${REACTION_META[k]?.emoji || '👍'}</span>`).join('');
}

function formatReactionTooltip(breakdown) {
    const keys = Object.keys(breakdown || {}).filter(k => breakdown[k] > 0);
    if (keys.length === 0) return '';
    return keys.map(k => `${REACTION_META[k]?.emoji || '👍'} ${breakdown[k]}`).join('  ');
}

function renderPosts(posts) {
    const container = document.getElementById('postsContainer');
    if (!container) return;

    if (posts.length === 0) {
        const msg = currentView === 'saved'
            ? 'No saved bookmarks yet. Click the menu on any post to save it here.'
            : currentView === 'mine'
                ? 'You have not published any posts yet.'
                : 'No matching posts found.';
        container.innerHTML = `
            <div class="post-card empty-state-card">
                <h3>Nothing here yet</h3>
                <p>${escapeHtml(msg)}</p>
            </div>
        `;
        return;
    }

    container.innerHTML = posts.map(p => {
        const timeAgo = formatTimeAgo(p.createdAt);
        const hasReacted = p.hasReacted;
        const userReaction = p.userReaction || 'Like';
        const reactionInfo = REACTION_META[userReaction] || REACTION_META.Like;
        const reactionClass = hasReacted ? `active ${userReaction.toLowerCase()}` : '';
        const imageUrl = safeUrl(p.imageUrl);
        const isOwner = p.user?.id === currentUser?.id;

        return `
            <article class="post-card" id="post-${p.id}">
                <header class="post-header">
                    <div class="post-author clickable-user" onclick="openUserProfile(${p.user?.id || 0})">
                        <img src="${safeUrl(p.user?.avatarUrl)}" alt="${escapeHtml(p.user?.fullName || 'User')}">
                        <div>
                            <h4>${escapeHtml(p.user?.fullName || 'User')}</h4>
                            <p>${timeAgo} &bull; <span>${escapeHtml(p.privacy || 'Public')}</span></p>
                        </div>
                    </div>
                    <div class="user-menu-wrapper">
                        <button type="button" class="nav-icon-btn" onclick="togglePostDropdown(${p.id})" title="Post options">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                        </button>
                        <div class="dropdown-menu post-options-dropdown" id="post-dropdown-${p.id}">
                            <button type="button" class="dropdown-item" onclick="toggleSavePost(${p.id})">
                                ${p.isSaved ? 'Remove Bookmark' : 'Save Post'}
                            </button>
                            <button type="button" class="dropdown-item" onclick="copyPostLink(${p.id})">Copy Link</button>
                            ${isOwner ? `
                                <button type="button" class="dropdown-item" onclick="openEditPostModal(${p.id})">Edit Post</button>
                                <button type="button" class="dropdown-item danger" onclick="deletePost(${p.id})">Delete Post</button>
                            ` : ''}
                        </div>
                    </div>
                </header>

                <div class="post-body">
                    ${p.title ? `<h3 class="post-title">${escapeHtml(p.title)}</h3>` : ''}
                    <p class="post-text">${escapeHtml(p.content)}</p>
                    ${imageUrl ? `
                        <div class="post-media">
                            <img src="${imageUrl}" alt="Post media" loading="lazy">
                        </div>
                    ` : ''}
                </div>

                <div class="post-stats">
                    <div class="post-stats-left" title="${escapeHtml(formatReactionTooltip(p.reactionBreakdown))}">
                        <div class="emoji-cluster" id="emoji-cluster-${p.id}">
                            ${renderEmojiCluster(p.reactionBreakdown)}
                        </div>
                        <span id="reactions-count-${p.id}">${p.reactionsCount} ${p.reactionsCount === 1 ? 'Reaction' : 'Reactions'}</span>
                    </div>
                    <div class="post-stats-right">
                        <span id="comments-count-${p.id}">${p.commentsCount} ${p.commentsCount === 1 ? 'Comment' : 'Comments'}</span>
                        ${p.isSaved ? ' &bull; <span class="saved-tag">Saved</span>' : ''}
                    </div>
                </div>

                <div class="post-actions-bar">
                    <div class="reaction-picker-wrap">
                        <div class="reaction-picker-popup">
                            <button type="button" title="Like" onclick="handleReaction(${p.id}, 'Like')">👍</button>
                            <button type="button" title="Heart" onclick="handleReaction(${p.id}, 'Heart')">❤️</button>
                            <button type="button" title="Haha" onclick="handleReaction(${p.id}, 'Haha')">😆</button>
                        </div>
                        <button type="button" class="reaction-btn ${reactionClass}" id="react-btn-${p.id}" onclick="handleReaction(${p.id}, '${hasReacted ? userReaction : 'Like'}')">
                            <span id="react-emoji-${p.id}">${hasReacted ? reactionInfo.emoji : '👍'}</span>
                            <span id="react-text-${p.id}">${hasReacted ? reactionInfo.label : 'Like'}</span>
                        </button>
                    </div>

                    <button type="button" class="reaction-btn" onclick="focusCommentInput(${p.id})">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                        <span>Comment</span>
                    </button>

                    <button type="button" class="reaction-btn" onclick="copyPostLink(${p.id})">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                        <span>Share</span>
                    </button>
                </div>

                <div class="comments-section">
                    <form class="comment-input-box" onsubmit="handleCommentSubmit(event, ${p.id})">
                        <img src="${safeUrl(currentUser?.avatarUrl)}" alt="${escapeHtml(currentUser?.fullName || 'You')}">
                        <div class="comment-input-wrapper">
                            <input type="text" class="comment-input" id="comment-input-${p.id}" placeholder="Write a comment..." required>
                            <button type="submit" class="comment-submit-btn" title="Post comment">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                            </button>
                        </div>
                    </form>

                    <div id="comments-list-${p.id}">
                        ${(p.comments || []).map(c => renderCommentHtml(p.id, c)).join('')}
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

function renderCommentHtml(postId, c) {
    const isCommentOwner = c.user?.id === currentUser?.id;
    return `
        <div class="comment-item" id="comment-${c.id}">
            <img class="clickable-user" onclick="openUserProfile(${c.user?.id || 0})" src="${safeUrl(c.user?.avatarUrl)}" alt="${escapeHtml(c.user?.fullName || 'User')}">
            <div style="flex:1;">
                <div class="comment-content">
                    <h5 class="comment-author-name clickable-user" onclick="openUserProfile(${c.user?.id || 0})">${escapeHtml(c.user?.fullName || 'User')}</h5>
                    <p class="comment-body">${escapeHtml(c.content)}</p>
                </div>
                <div class="comment-meta">
                    <span onclick="likeComment(${c.id})">Like &bull; <b id="comment-likes-${c.id}">${c.likesCount || 0}</b></span>
                    <span onclick="focusCommentInput(${postId})">Reply</span>
                    ${isCommentOwner ? `<span class="danger-text" onclick="deleteComment(${c.id}, ${postId})">Delete</span>` : ''}
                    <span>${formatTimeAgo(c.createdAt)}</span>
                </div>
            </div>
        </div>
    `;
}

// Post Creation
async function handleCreatePost(e) {
    e.preventDefault();
    const contentInput = document.getElementById('postContentInput');
    const imageInput = document.getElementById('postImageUrlInput');
    const titleInput = document.getElementById('postTitleInput');
    const privacySelect = document.getElementById('postPrivacySelect');
    const btn = document.getElementById('publishPostBtn');

    const content = contentInput.value.trim();
    if (!content) return;

    const payload = {
        title: titleInput ? titleInput.value.trim() : '',
        content,
        imageUrl: imageInput ? imageInput.value.trim() || null : null,
        privacy: privacySelect ? privacySelect.value : 'Public'
    };

    btn.disabled = true;
    try {
        const res = await fetch(`/api/posts?userId=${currentUser.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to publish post.');

        contentInput.value = '';
        if (imageInput) imageInput.value = '';
        if (titleInput) titleInput.value = '';
        clearPostImagePreview();
        document.getElementById('imageInputRow')?.classList.remove('show');
        showToast('Post published!', 'success');
        await loadPosts();
    } catch (err) {
        showToast(err.message || 'Failed to publish post.', 'error');
    } finally {
        btn.disabled = false;
    }
}

function applyPostTemplate(kind) {
    const title = document.getElementById('postTitleInput');
    const content = document.getElementById('postContentInput');
    if (kind === 'event') {
        title.value = title.value || 'Upcoming Community Meetup';
        content.value = content.value || 'Join us this weekend to share ideas, projects, and network with fellow builders!';
    } else if (kind === 'article') {
        title.value = title.value || 'Quick Thought / Article';
        content.value = content.value || 'Here are 3 key lessons I learned this week:\n1. \n2. \n3. ';
    }
    content.focus();
}

function clearPostImagePreview() {
    const input = document.getElementById('postImageUrlInput');
    const wrap = document.getElementById('postImagePreview');
    if (input) input.value = '';
    if (wrap) wrap.style.display = 'none';
}

// Edit / Delete / Bookmark Posts
function openEditPostModal(postId) {
    closeAllDropdowns();
    const post = allPosts.find(p => p.id === postId);
    if (!post) return;

    document.getElementById('editPostId').value = post.id;
    document.getElementById('editPostTitleInput').value = post.title || '';
    document.getElementById('editPostContentInput').value = post.content || '';
    document.getElementById('editPostImageInput').value = post.imageUrl || '';
    document.getElementById('editPostPrivacySelect').value = post.privacy || 'Public';
    openModal('editPostModal');
}

async function handleEditPostSubmit(e) {
    e.preventDefault();
    const postId = Number(document.getElementById('editPostId').value);
    const payload = {
        userId: currentUser.id,
        title: document.getElementById('editPostTitleInput').value.trim(),
        content: document.getElementById('editPostContentInput').value.trim(),
        imageUrl: document.getElementById('editPostImageInput').value.trim() || null,
        privacy: document.getElementById('editPostPrivacySelect').value
    };

    try {
        const res = await fetch(`/api/posts/${postId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to update post.');

        closeModal('editPostModal');
        showToast('Post updated.', 'success');
        await loadPosts();
    } catch (err) {
        showToast(err.message || 'Failed to update post.', 'error');
    }
}

async function deletePost(postId) {
    closeAllDropdowns();
    if (!confirm('Delete this post permanently?')) return;

    try {
        const res = await fetch(`/api/posts/${postId}?userId=${currentUser.id}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to delete post.');

        allPosts = allPosts.filter(p => p.id !== postId);
        document.getElementById(`post-${postId}`)?.remove();
        showToast('Post deleted.', 'success');
        if (allPosts.length === 0) applySearchAndRenderPosts();
    } catch (err) {
        showToast(err.message || 'Failed to delete post.', 'error');
    }
}

async function toggleSavePost(postId) {
    closeAllDropdowns();
    try {
        const res = await fetch(`/api/posts/${postId}/save?userId=${currentUser.id}`, { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to update bookmark.');

        showToast(data.message, 'success');
        await loadPosts();
    } catch (err) {
        showToast(err.message || 'Failed to bookmark post.', 'error');
    }
}

async function copyPostLink(postId) {
    closeAllDropdowns();
    const url = `${window.location.origin}${window.location.pathname}#post-${postId}`;
    try {
        await navigator.clipboard.writeText(url);
        showToast('Post link copied to clipboard!', 'success');
    } catch (_) {
        showToast(`Link ready: ${url}`, 'info');
    }
}

// Reactions
async function handleReaction(postId, type = 'Like') {
    try {
        const res = await fetch(`/api/posts/${postId}/reactions?userId=${currentUser.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reactionType: type })
        });
        if (!res.ok) return;

        const data = await res.json();
        const btn = document.getElementById(`react-btn-${postId}`);
        const emoji = document.getElementById(`react-emoji-${postId}`);
        const text = document.getElementById(`react-text-${postId}`);
        const count = document.getElementById(`reactions-count-${postId}`);
        const cluster = document.getElementById(`emoji-cluster-${postId}`);

        if (count) count.textContent = `${data.totalReactions} ${data.totalReactions === 1 ? 'Reaction' : 'Reactions'}`;
        if (cluster) cluster.innerHTML = renderEmojiCluster(data.reactionBreakdown);

        if (data.hasReacted) {
            const info = REACTION_META[data.userReaction] || REACTION_META.Like;
            btn.className = `reaction-btn active ${data.userReaction.toLowerCase()}`;
            emoji.textContent = info.emoji;
            text.textContent = info.label;
            btn.setAttribute('onclick', `handleReaction(${postId}, '${data.userReaction}')`);
        } else {
            btn.className = 'reaction-btn';
            emoji.textContent = '👍';
            text.textContent = 'Like';
            btn.setAttribute('onclick', `handleReaction(${postId}, 'Like')`);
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
        const res = await fetch(`/api/posts/${postId}/comments?userId=${currentUser.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });
        const comment = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(comment.message || 'Failed to post comment.');

        input.value = '';
        const list = document.getElementById(`comments-list-${postId}`);
        list.insertAdjacentHTML('beforeend', renderCommentHtml(postId, comment));
        const countEl = document.getElementById(`comments-count-${postId}`);
        if (countEl && typeof comment.commentsCount === 'number') {
            countEl.textContent = `${comment.commentsCount} ${comment.commentsCount === 1 ? 'Comment' : 'Comments'}`;
        }
    } catch (err) {
        showToast(err.message || 'Failed to post comment.', 'error');
    }
}

async function likeComment(commentId) {
    try {
        const res = await fetch(`/api/comments/${commentId}/like`, { method: 'POST' });
        if (!res.ok) return;
        const data = await res.json();
        const el = document.getElementById(`comment-likes-${commentId}`);
        if (el) el.textContent = data.likesCount;
    } catch (e) {
        console.error('Comment like failed', e);
    }
}

async function deleteComment(commentId, postId) {
    try {
        const res = await fetch(`/api/comments/${commentId}?userId=${currentUser.id}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to delete comment.');

        document.getElementById(`comment-${commentId}`)?.remove();
        const countEl = document.getElementById(`comments-count-${postId}`);
        if (countEl && typeof data.commentsCount === 'number') {
            countEl.textContent = `${data.commentsCount} ${data.commentsCount === 1 ? 'Comment' : 'Comments'}`;
        }
        showToast('Comment deleted.', 'success');
    } catch (err) {
        showToast(err.message || 'Failed to delete comment.', 'error');
    }
}

function focusCommentInput(postId) {
    document.getElementById(`comment-input-${postId}`)?.focus();
}

// =========================================================================
// Notifications
// =========================================================================
async function loadNotifications() {
    try {
        const res = await fetch(`/api/notifications?userId=${currentUser.id}`);
        if (!res.ok) return;
        const data = await res.json();

        const badge = document.getElementById('notificationBadge');
        if (badge) {
            badge.textContent = data.unreadCount || 0;
            badge.style.display = data.unreadCount > 0 ? 'inline-block' : 'none';
        }

        const list = document.getElementById('notificationList');
        if (list) {
            if (!data.notifications || data.notifications.length === 0) {
                list.innerHTML = `<div class="empty-state-sm">All caught up! No notifications yet.</div>`;
                return;
            }
            list.innerHTML = data.notifications.map(n => `
                <div class="notification-item ${n.isRead ? '' : 'unread'}">
                    <img src="${safeUrl(n.avatarUrl)}" alt="Avatar">
                    <div class="notification-text">
                        <strong>${escapeHtml(n.senderName)}</strong> ${escapeHtml(n.message)} <strong>${escapeHtml(n.highlightText || '')}</strong>
                        <span class="notification-time">${escapeHtml(formatTimeAgo(n.createdAt) || n.timeAgo || '')}</span>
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
        const res = await fetch(`/api/notifications/mark-read?userId=${currentUser.id}`, { method: 'POST' });
        if (!res.ok) throw new Error('Failed');
        showToast('Notifications marked as read.', 'success');
        await loadNotifications();
    } catch (e) {
        showToast('Could not mark notifications as read.', 'error');
    }
}

// =========================================================================
// Friends & Suggestions
// =========================================================================
async function loadFriends() {
    try {
        const res = await fetch(`/api/users/friends?userId=${currentUser.id}`);
        if (!res.ok) return;
        allFriends = await res.json();
        const pill = document.getElementById('friendsCountPill');
        if (pill) pill.textContent = allFriends.length;
        renderFriends(allFriends);
    } catch (e) {
        console.error('Failed to load friends', e);
    }
}

function renderFriends(friends) {
    const container = document.getElementById('friendsContainer');
    if (!container) return;

    if (friends.length === 0) {
        container.innerHTML = `<p class="muted-small">No friends found.</p>`;
        return;
    }

    container.innerHTML = friends.map(f => `
        <div class="user-card-item">
            <div class="user-card-left clickable-user" onclick="openUserProfile(${f.id})">
                <div class="user-card-avatar">
                    <img src="${safeUrl(f.avatarUrl)}" alt="${escapeHtml(f.fullName)}">
                    <span class="status-dot ${f.isOnline ? 'online' : ''}"></span>
                </div>
                <div class="user-card-meta">
                    <h4>${escapeHtml(f.fullName)}</h4>
                    <p>${escapeHtml(f.title || 'Buddy Member')}</p>
                </div>
            </div>
            <button type="button" class="btn-icon-tiny" title="Message ${escapeHtml(f.fullName)}" onclick="openMessagesModal(${f.id})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </button>
        </div>
    `).join('');
}

async function loadSuggested() {
    try {
        const res = await fetch(`/api/users/suggested?userId=${currentUser.id}`);
        if (!res.ok) return;
        allSuggested = await res.json();
        renderSuggestedSidebar();
        renderYouMightLike();
    } catch (e) {
        console.error('Failed to load suggested users', e);
    }
}

function renderSuggestedSidebar() {
    const container = document.getElementById('suggestedContainer');
    if (!container) return;

    const visible = allSuggested.filter(s => !ignoredSuggestedIds.has(s.id)).slice(0, 4);
    if (visible.length === 0) {
        container.innerHTML = `<p class="muted-small">No new suggestions right now.</p>`;
        return;
    }

    container.innerHTML = visible.map(s => `
        <div class="user-card-item">
            <div class="user-card-left clickable-user" onclick="openUserProfile(${s.id})">
                <div class="user-card-avatar">
                    <img src="${safeUrl(s.avatarUrl)}" alt="${escapeHtml(s.fullName)}">
                </div>
                <div class="user-card-meta">
                    <h4>${escapeHtml(s.fullName)}</h4>
                    <p>${escapeHtml(s.title || 'Suggested')}</p>
                </div>
            </div>
            <button type="button" class="btn-sm-connect" onclick="connectUser(${s.id})">Connect</button>
        </div>
    `).join('');
}

function renderYouMightLike() {
    const box = document.getElementById('youMightLikeBox');
    const container = document.getElementById('youMightLikeContainer');
    if (!container || !box) return;

    const pick = allSuggested.find(s => !ignoredSuggestedIds.has(s.id));
    if (!pick) {
        box.style.display = 'none';
        return;
    }

    box.style.display = '';
    container.innerHTML = `
        <div class="user-card-item" style="flex-direction:column; align-items:stretch; gap:10px;">
            <div class="user-card-left clickable-user" onclick="openUserProfile(${pick.id})">
                <div class="user-card-avatar">
                    <img src="${safeUrl(pick.avatarUrl)}" alt="${escapeHtml(pick.fullName)}">
                </div>
                <div class="user-card-meta">
                    <h4>${escapeHtml(pick.fullName)}</h4>
                    <p>${escapeHtml(pick.title || 'Buddy Member')}</p>
                </div>
            </div>
            <div class="btn-row">
                <button type="button" class="btn-sm-muted" style="flex:1;" onclick="ignoreSuggested(${pick.id})">Ignore</button>
                <button type="button" class="btn-sm-connect" style="flex:1;" onclick="connectUser(${pick.id})">Follow</button>
            </div>
        </div>
    `;
}

function ignoreSuggested(userId) {
    ignoredSuggestedIds.add(userId);
    renderSuggestedSidebar();
    renderYouMightLike();
}

async function connectUser(friendId) {
    try {
        const res = await fetch('/api/users/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.id, friendId })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Could not connect.');

        showToast(data.message || 'Connected!', 'success');
        await Promise.all([loadFriends(), loadSuggested()]);
        if (currentView === 'friends') renderFriendsDirectory();
    } catch (err) {
        showToast(err.message || 'Failed to connect.', 'error');
    }
}

async function removeFriend(friendId) {
    if (!confirm('Remove this person from your friends list?')) return;
    try {
        const res = await fetch(`/api/users/friends/${friendId}?userId=${currentUser.id}`, {
            method: 'DELETE'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to remove friend.');

        showToast('Removed from friends.', 'info');
        await Promise.all([loadFriends(), loadSuggested()]);
        if (currentView === 'friends') renderFriendsDirectory();
    } catch (err) {
        showToast(err.message || 'Failed to remove friend.', 'error');
    }
}

// =========================================================================
// Direct Messages
// =========================================================================
async function loadUnreadMessagesCount() {
    try {
        const res = await fetch(`/api/messages/unread-count?userId=${currentUser.id}`);
        if (!res.ok) return;
        const data = await res.json();
        const badge = document.getElementById('messagesBadge');
        if (badge) {
            badge.textContent = data.unreadCount || 0;
            badge.style.display = data.unreadCount > 0 ? 'inline-block' : 'none';
        }
    } catch (e) {
        console.error('Messages unread count error', e);
    }
}

async function openMessagesModal(peerId = null) {
    closeAllDropdowns();
    openModal('messagesModal');
    await loadMessageContacts(peerId);
}

async function loadMessageContacts(selectPeerId = null) {
    const list = document.getElementById('messagesContactsList');
    list.innerHTML = `<div class="empty-state-sm">Loading contacts...</div>`;

    try {
        const res = await fetch(`/api/messages/contacts?userId=${currentUser.id}`);
        const contacts = await res.json();
        if (!Array.isArray(contacts) || contacts.length === 0) {
            list.innerHTML = `<div class="empty-state-sm">No other members yet.</div>`;
            return;
        }

        list.innerHTML = contacts.map(c => `
            <button type="button" class="msg-contact-item ${activeChatPeer?.id === c.id ? 'active' : ''}" data-peer-id="${c.id}" onclick="selectChatPeer(${c.id}, this)">
                <div class="user-card-avatar">
                    <img src="${safeUrl(c.avatarUrl)}" alt="${escapeHtml(c.fullName)}">
                    <span class="status-dot ${c.isOnline ? 'online' : ''}"></span>
                </div>
                <div class="msg-contact-meta">
                    <div class="msg-contact-top">
                        <strong>${escapeHtml(c.fullName)}</strong>
                        ${c.unreadCount > 0 ? `<span class="count-pill danger">${c.unreadCount}</span>` : ''}
                    </div>
                    <p>${escapeHtml(c.lastMessage || c.title || 'Say hi!')}</p>
                </div>
            </button>
        `).join('');

        const targetId = selectPeerId || activeChatPeer?.id || contacts[0].id;
        const target = contacts.find(c => c.id === targetId);
        if (target) {
            activeChatPeer = target;
            await loadChatThread(target);
        }
    } catch (err) {
        list.innerHTML = `<div class="empty-state-sm">Failed to load contacts.</div>`;
    }
}

async function selectChatPeer(peerId, btnEl) {
    document.querySelectorAll('.msg-contact-item').forEach(b => b.classList.remove('active'));
    btnEl?.classList.add('active');
    const name = btnEl?.querySelector('strong')?.textContent || 'Chat';
    activeChatPeer = { id: peerId, fullName: name };
    await loadChatThread(activeChatPeer);
}

async function loadChatThread(peer, silent = false) {
    const header = document.getElementById('messagesThreadHeader');
    const body = document.getElementById('messagesThreadBody');
    const input = document.getElementById('messageContentInput');
    const sendBtn = document.getElementById('sendMessageBtn');

    header.textContent = peer.fullName;
    input.disabled = false;
    sendBtn.disabled = false;
    if (!silent) {
        body.innerHTML = `<div class="empty-state-sm">Loading conversation...</div>`;
    }

    try {
        const res = await fetch(`/api/messages/${peer.id}?userId=${currentUser.id}`);
        const messages = await res.json();
        if (!Array.isArray(messages) || messages.length === 0) {
            body.innerHTML = `<div class="empty-state-sm">No messages yet. Say hello to ${escapeHtml(peer.fullName)}!</div>`;
        } else {
            const wasAtBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 60;
            body.innerHTML = messages.map(m => `
                <div class="msg-bubble-row ${m.senderId === currentUser.id ? 'mine' : 'theirs'}">
                    <div class="msg-bubble">
                        <p>${escapeHtml(m.content)}</p>
                        <span>${formatTimeAgo(m.createdAt)}</span>
                    </div>
                </div>
            `).join('');
            if (!silent || wasAtBottom) {
                body.scrollTop = body.scrollHeight;
            }
        }
        await loadUnreadMessagesCount();
        // Clear unread pill on active contact
        const pill = document.querySelector(`.msg-contact-item[data-peer-id="${peer.id}"] .count-pill`);
        if (pill) pill.remove();
    } catch (e) {
        body.innerHTML = `<div class="empty-state-sm">Failed to load messages.</div>`;
    }
}

async function handleSendMessage(e) {
    e.preventDefault();
    if (!activeChatPeer) return;
    const input = document.getElementById('messageContentInput');
    const content = input.value.trim();
    if (!content) return;

    try {
        const res = await fetch('/api/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                senderId: currentUser.id,
                receiverId: activeChatPeer.id,
                content
            })
        });
        if (!res.ok) throw new Error('Failed to send message.');

        input.value = '';
        await loadChatThread(activeChatPeer);
    } catch (err) {
        showToast(err.message || 'Could not send message.', 'error');
    }
}

// =========================================================================
// Profile Settings
// =========================================================================
function openProfileModal() {
    closeAllDropdowns();
    document.getElementById('profilePreviewImg').src = safeUrl(currentUser.avatarUrl);
    document.getElementById('profilePreviewEmail').textContent = currentUser.email || '';
    document.getElementById('profileFullNameInput').value = currentUser.fullName || '';
    document.getElementById('profileTitleInput').value = currentUser.title || '';
    document.getElementById('profileAvatarInput').value = currentUser.avatarUrl || '';
    document.getElementById('profileModal') && (document.getElementById('currentPasswordInput').value = '');
    document.getElementById('newPasswordInput') && (document.getElementById('newPasswordInput').value = '');
    document.getElementById('confirmNewPasswordInput') && (document.getElementById('confirmNewPasswordInput').value = '');
    openModal('profileModal');
}

async function handleChangePassword(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPasswordInput').value;
    const newPassword = document.getElementById('newPasswordInput').value;
    const confirmPassword = document.getElementById('confirmNewPasswordInput').value;

    if (newPassword !== confirmPassword) {
        showToast('New passwords do not match.', 'error');
        return;
    }

    try {
        const res = await fetch('/api/users/password', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: currentUser.id,
                currentPassword,
                newPassword
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Could not update password.');

        document.getElementById('changePasswordForm').reset();
        showToast('Password updated successfully!', 'success');
    } catch (err) {
        showToast(err.message || 'Could not update password.', 'error');
    }
}

async function openUserProfile(targetUserId) {
    if (!targetUserId || targetUserId <= 0) return;
    closeAllDropdowns();
    const body = document.getElementById('userProfileModalBody');
    body.innerHTML = `<p class="muted-small">Loading profile...</p>`;
    openModal('userProfileModal');

    try {
        const [profRes, postsRes] = await Promise.all([
            fetch(`/api/users/${targetUserId}/profile?viewerId=${currentUser.id}`),
            fetch(`/api/posts?currentUserId=${currentUser.id}&authorId=${targetUserId}`)
        ]);
        if (!profRes.ok) throw new Error('User not found');
        const profile = await profRes.json();
        const userPosts = postsRes.ok ? await postsRes.json() : [];

        const isSelf = profile.id === currentUser.id;
        const actionButtons = isSelf
            ? `<button type="button" class="btn-sm-connect" onclick="closeModal('userProfileModal'); openProfileModal();">Edit Profile</button>`
            : `
                <div class="btn-row">
                    <button type="button" class="btn-sm-connect" onclick="closeModal('userProfileModal'); openMessagesModal(${profile.id});">Message</button>
                    ${profile.isFriend
                        ? `<button type="button" class="btn-sm-muted" onclick="removeFriend(${profile.id}).then(() => openUserProfile(${profile.id}))">Remove Friend</button>`
                        : `<button type="button" class="btn-sm-connect" onclick="connectUser(${profile.id}).then(() => openUserProfile(${profile.id}))">Connect</button>`
                    }
                </div>
            `;

        const postsHtml = userPosts.length === 0
            ? `<p class="muted-small">No visible posts yet.</p>`
            : userPosts.slice(0, 5).map(p => `
                <div class="user-profile-post-item">
                    ${p.title ? `<h5>${escapeHtml(p.title)}</h5>` : ''}
                    <p>${escapeHtml(p.content)}</p>
                    <span>${formatTimeAgo(p.createdAt)} &bull; ${p.reactionsCount} reactions &bull; ${p.commentsCount} comments</span>
                </div>
            `).join('');

        body.innerHTML = `
            <div class="user-profile-hero">
                <div class="user-profile-hero-left">
                    <div class="user-profile-hero-avatar">
                        <img src="${safeUrl(profile.avatarUrl)}" alt="${escapeHtml(profile.fullName)}">
                        <span class="status-dot ${profile.isOnline ? 'online' : ''}"></span>
                    </div>
                    <div>
                        <h4>${escapeHtml(profile.fullName)}</h4>
                        <p class="muted-small">${escapeHtml(profile.title || 'Buddy Member')} &bull; ${profile.isOnline ? 'Active now' : 'Offline'}</p>
                    </div>
                </div>
                ${actionButtons}
            </div>
            <div class="user-profile-stats">
                <div class="user-profile-stat"><strong>${profile.stats.postsCount}</strong><span>Posts</span></div>
                <div class="user-profile-stat"><strong>${profile.stats.friendsCount}</strong><span>Friends</span></div>
                <div class="user-profile-stat"><strong>${profile.stats.reactionsReceived}</strong><span>Reactions</span></div>
                <div class="user-profile-stat"><strong>${profile.stats.commentsReceived}</strong><span>Comments</span></div>
            </div>
            <div>
                <h4 class="modal-subtitle" style="margin-bottom:8px;">Recent Posts</h4>
                <div class="user-profile-posts">${postsHtml}</div>
            </div>
        `;
    } catch (e) {
        body.innerHTML = `<p class="muted-small">Could not load user profile.</p>`;
    }
}

async function uploadImageFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Image upload failed.');
    return data.url;
}

async function handleProfileSubmit(e) {
    e.preventDefault();
    const payload = {
        userId: currentUser.id,
        fullName: document.getElementById('profileFullNameInput').value.trim(),
        title: document.getElementById('profileTitleInput').value.trim(),
        avatarUrl: document.getElementById('profileAvatarInput').value.trim()
    };

    try {
        const res = await fetch('/api/users/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Failed to update profile.');

        currentUser = data.user;
        Auth.setUser(currentUser);
        renderUserHeader();
        closeModal('profileModal');
        showToast('Profile updated!', 'success');
        await Promise.all([loadPosts(), loadStories()]);
    } catch (err) {
        showToast(err.message || 'Failed to update profile.', 'error');
    }
}

// =========================================================================
// Event RSVP (local persistence)
// =========================================================================
function initEventRsvp() {
    const key = `buddy_rsvp_${currentUser.id}`;
    const going = localStorage.getItem(key) === 'true';
    renderEventRsvp(going);
}

function toggleEventRsvp() {
    const key = `buddy_rsvp_${currentUser.id}`;
    const next = localStorage.getItem(key) !== 'true';
    localStorage.setItem(key, String(next));
    renderEventRsvp(next);
    showToast(next ? 'You are marked as Going!' : 'RSVP removed.', 'info');
}

function renderEventRsvp(going) {
    const btn = document.getElementById('eventRsvpBtn');
    const count = document.getElementById('eventCountText');
    if (btn) {
        btn.textContent = going ? 'Going ✓' : 'Mark Going';
        btn.classList.toggle('active', going);
    }
    if (count) {
        count.textContent = `${going ? 18 : 17} People Going`;
    }
}

// =========================================================================
// Help & Modals & Dropdowns
// =========================================================================
function openHelpModal() {
    closeAllDropdowns();
    openModal('helpModal');
}

function openModal(id) {
    document.getElementById(id)?.classList.add('show');
}

function closeModal(id) {
    document.getElementById(id)?.classList.remove('show');
}

function closeAllDropdowns() {
    document.querySelectorAll('.dropdown-menu.show').forEach(d => d.classList.remove('show'));
}

function toggleNotificationDropdown() {
    const drop = document.getElementById('notificationDropdown');
    const wasOpen = drop.classList.contains('show');
    closeAllDropdowns();
    if (!wasOpen) drop.classList.add('show');
}

function toggleProfileDropdown() {
    const drop = document.getElementById('profileDropdown');
    const wasOpen = drop.classList.contains('show');
    closeAllDropdowns();
    if (!wasOpen) drop.classList.add('show');
}

function togglePostDropdown(id) {
    const drop = document.getElementById(`post-dropdown-${id}`);
    const wasOpen = drop?.classList.contains('show');
    closeAllDropdowns();
    if (drop && !wasOpen) drop.classList.add('show');
}

function togglePhotoInput() {
    const row = document.getElementById('imageInputRow');
    row?.classList.toggle('show');
    if (row?.classList.contains('show')) {
        document.getElementById('postImageUrlInput')?.focus();
    }
}

function setupEventListeners() {
    document.getElementById('postCreatorForm')?.addEventListener('submit', handleCreatePost);
    document.getElementById('createStoryForm')?.addEventListener('submit', handleCreateStory);
    document.getElementById('editPostForm')?.addEventListener('submit', handleEditPostSubmit);
    document.getElementById('profileForm')?.addEventListener('submit', handleProfileSubmit);
    document.getElementById('changePasswordForm')?.addEventListener('submit', handleChangePassword);
    document.getElementById('sendMessageForm')?.addEventListener('submit', handleSendMessage);

    document.getElementById('postImageFileInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const url = await uploadImageFile(file);
            const urlInput = document.getElementById('postImageUrlInput');
            urlInput.value = url;
            urlInput.dispatchEvent(new Event('input'));
            showToast('Image uploaded!', 'success');
        } catch (err) {
            showToast(err.message || 'Upload failed.', 'error');
        } finally {
            e.target.value = '';
        }
    });

    document.getElementById('storyImageFileInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const url = await uploadImageFile(file);
            document.getElementById('storyImageUrlInput').value = url;
            updateStoryPreview(url);
            showToast('Story image uploaded!', 'success');
        } catch (err) {
            showToast(err.message || 'Upload failed.', 'error');
        } finally {
            e.target.value = '';
        }
    });

    document.getElementById('profileAvatarFileInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const url = await uploadImageFile(file);
            document.getElementById('profileAvatarInput').value = url;
            document.getElementById('profilePreviewImg').src = safeUrl(url);
            showToast('Avatar uploaded!', 'success');
        } catch (err) {
            showToast(err.message || 'Upload failed.', 'error');
        } finally {
            e.target.value = '';
        }
    });

    document.getElementById('storyImageUrlInput')?.addEventListener('input', (e) => {
        updateStoryPreview(e.target.value);
    });

    document.getElementById('postImageUrlInput')?.addEventListener('input', (e) => {
        const clean = safeUrl(e.target.value);
        const wrap = document.getElementById('postImagePreview');
        const img = document.getElementById('postImagePreviewImg');
        if (clean) {
            img.src = clean;
            wrap.style.display = 'block';
        } else {
            wrap.style.display = 'none';
        }
    });

    document.getElementById('profileAvatarInput')?.addEventListener('input', (e) => {
        const clean = safeUrl(e.target.value);
        if (clean) document.getElementById('profilePreviewImg').src = clean;
    });

    document.getElementById('friendSearchInput')?.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        renderFriends(allFriends.filter(f => f.fullName.toLowerCase().includes(q)));
    });

    document.getElementById('headerSearchInput')?.addEventListener('input', () => {
        if (currentView !== 'all' && currentView !== 'mine' && currentView !== 'saved') {
            switchFeedView('all');
        } else {
            applySearchAndRenderPosts();
        }
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.user-menu-wrapper')) {
            closeAllDropdowns();
        }
    });

    // Close modals when clicking backdrop
    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) backdrop.classList.remove('show');
        });
    });

    // Escape closes dropdowns & modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllDropdowns();
            document.querySelectorAll('.modal-backdrop.show').forEach(m => m.classList.remove('show'));
        }
    });
}

// =========================================================================
// Utilities
// =========================================================================
function formatTimeAgo(dateString) {
    if (!dateString) return '';
    let normalized = String(dateString).trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(normalized)) {
        normalized += 'Z';
    }
    const date = new Date(normalized);
    if (isNaN(date.getTime())) return '';
    const diffSecs = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));

    if (diffSecs < 60) return 'Just now';
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
}

function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/"/g, '&quot;');
    if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) return trimmed.replace(/"/g, '&quot;');
    return '';
}
