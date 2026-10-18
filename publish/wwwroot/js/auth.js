// =========================================================================
// Authentication Helpers (Login, Register, Session)
// =========================================================================

const Auth = {
    getUser() {
        try {
            const stored = localStorage.getItem('buddy_user');
            if (stored) return JSON.parse(stored);
        } catch (e) {
            console.error('Error parsing stored user', e);
        }
        return null;
    },

    setUser(user) {
        localStorage.setItem('buddy_user', JSON.stringify(user));
    },

    logout() {
        localStorage.removeItem('buddy_user');
        window.location.href = 'login.html';
    },

    async login(email, password) {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Invalid email or password.');
        }

        const data = await response.json();
        this.setUser(data.user);
        return data.user;
    },

    async register(email, password, fullName) {
        const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, fullName })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Registration failed.');
        }

        const data = await response.json();
        this.setUser(data.user);
        return data.user;
    }
};

window.Auth = Auth;
