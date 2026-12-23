// =========================================================================
// Authentication Helpers (Login, Register, Session)
// =========================================================================

const Auth = {
    getUser() {
        try {
            const stored = localStorage.getItem('buddy_user') || sessionStorage.getItem('buddy_user');
            if (!stored) return null;
            const parsed = JSON.parse(stored);
            return parsed && parsed.id ? parsed : null;
        } catch (e) {
            console.error('Error parsing stored user', e);
            localStorage.removeItem('buddy_user');
            sessionStorage.removeItem('buddy_user');
            return null;
        }
    },

    setUser(user, remember = null) {
        if (user && user.id) {
            const useLocal = remember !== null
                ? remember
                : (localStorage.getItem('buddy_user') !== null || sessionStorage.getItem('buddy_user') === null);
            if (useLocal) {
                localStorage.setItem('buddy_user', JSON.stringify(user));
                sessionStorage.removeItem('buddy_user');
            } else {
                sessionStorage.setItem('buddy_user', JSON.stringify(user));
                localStorage.removeItem('buddy_user');
            }
        }
    },

    clearUser() {
        localStorage.removeItem('buddy_user');
        sessionStorage.removeItem('buddy_user');
    },

    async logout() {
        const user = this.getUser();
        if (user?.id) {
            try {
                await fetch('/api/auth/logout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userId: user.id })
                });
            } catch (_) {
                // Best-effort logout update
            }
        }
        this.clearUser();
        window.location.href = 'login.html';
    },

    async parseJsonResponse(response) {
        const contentType = response.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');

        if (!isJson) {
            const isWrongServer = window.location.protocol === 'file:' ||
                window.location.port === '5500' ||
                window.location.port === '5501';

            if (isWrongServer) {
                throw new Error(
                    'This page is not running on the Buddy ASP.NET server. Please start run.bat and open http://127.0.0.1:5188 (or http://localhost:5055).'
                );
            }
            throw new Error(`Unexpected server response (HTTP ${response.status}). Ensure the Buddy backend and SQL LocalDB are running.`);
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || data.detail || `Request failed (HTTP ${response.status}).`);
        }
        return data;
    },

    async login(email, password, remember = true) {
        let response;
        try {
            response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
        } catch (err) {
            throw new Error('Cannot reach the Buddy server. Make sure the app is running (run.bat) and open http://127.0.0.1:5188.');
        }

        const data = await this.parseJsonResponse(response);
        this.setUser(data.user, remember);
        return data.user;
    },

    async register(email, password, fullName) {
        let response;
        try {
            response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password, fullName })
            });
        } catch (err) {
            throw new Error('Cannot reach the Buddy server. Make sure the app is running (run.bat) and open http://127.0.0.1:5188.');
        }

        const data = await this.parseJsonResponse(response);
        this.setUser(data.user);
        return data.user;
    },

    async checkServerStatus() {
        const res = await fetch('/api/db/status');
        return this.parseJsonResponse(res);
    }
};

window.Auth = Auth;
