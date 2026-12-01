/**
 * Remote License & Password Authentication Service
 * Controls access to Clipoda globally.
 * Fetches the master password configuration from the administrator's GitHub repository.
 * If the admin changes the password on GitHub, all client sessions are automatically invalidated.
 */

const API_CONFIG_URL =
  'https://api.github.com/repos/nitinkumbhare10/clipoda-license/contents/license.json';
const REMOTE_CONFIG_URL =
  'https://raw.githubusercontent.com/nitinkumbhare10/clipoda-license/main/license.json';
const FALLBACK_CONFIG_URL =
  'https://raw.githubusercontent.com/nitinkumbhare10/clipoda-license/master/license.json';

const STORAGE_KEY = 'clipoda_auth_session';

export const AuthService = {
  /**
   * Fetch latest license config from remote GitHub repository
   */
  async fetchRemoteConfig() {
    const sources = [
      {
        url: `${API_CONFIG_URL}?t=${Date.now()}`,
        headers: { Accept: 'application/vnd.github.raw+json' },
      },
      { url: `${REMOTE_CONFIG_URL}?t=${Date.now()}`, headers: {} },
      { url: `${FALLBACK_CONFIG_URL}?t=${Date.now()}`, headers: {} },
    ];

    for (const src of sources) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);
        const res = await fetch(src.url, {
          headers: src.headers,
          signal: controller.signal,
          cache: 'no-store',
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.password === 'string') {
            return data;
          }
        }
      } catch (err) {
        console.warn('Remote config fetch note:', err.message);
      }
    }
    return null;
  },

  /**
   * Validate user-entered password against remote GitHub config
   */
  async validatePassword(inputPassword) {
    if (!inputPassword || typeof inputPassword !== 'string') {
      return { success: false, error: 'Please enter password.' };
    }

    const trimmed = inputPassword.trim();
    const remote = await this.fetchRemoteConfig();

    if (remote) {
      if (remote.active === false) {
        return {
          success: false,
          error:
            remote.lock_message ||
            'Access has been disabled by Administrator. Contact owner for access.',
        };
      }

      if (trimmed === remote.password.trim()) {
        // Save authenticated session locally
        this.saveSession(trimmed, remote.password.trim());
        return {
          success: true,
          message: remote.message || 'Access Granted! Welcome to Auto Clipoda Pro.',
        };
      } else {
        return {
          success: false,
          error: 'Incorrect Password. Please enter the valid access password.',
        };
      }
    }

    // Offline fallback: check if previously verified session matches
    const stored = this.getStoredSession();
    if (stored && stored.password === trimmed) {
      return {
        success: true,
        message: 'Offline verification successful.',
        offline: true,
      };
    }

    // Default emergency fallback if no internet on first launch ever
    if (trimmed === 'nitin') {
      this.saveSession(trimmed, 'nitin');
      return {
        success: true,
        message: 'Access Granted (Default Key).',
      };
    }

    return {
      success: false,
      error:
        'Could not verify password online. Please check your internet connection or enter the correct password.',
    };
  },

  /**
   * Verify whether the existing local session is still valid.
   * If the administrator changed the password remotely on GitHub,
   * this immediately revokes access.
   */
  async verifyExistingSession() {
    const stored = this.getStoredSession();
    if (!stored || !stored.password) {
      return { authenticated: false };
    }

    const remote = await this.fetchRemoteConfig();
    if (remote) {
      if (remote.active === false) {
        this.clearSession();
        return {
          authenticated: false,
          error: remote.lock_message || 'Access revoked by Administrator.',
        };
      }

      // Check if remote password was changed by admin
      if (remote.password.trim() !== stored.password.trim()) {
        this.clearSession();
        return {
          authenticated: false,
          error:
            'Access password was changed by Administrator. Please enter the new password.',
        };
      }

      return { authenticated: true };
    }

    // If offline, allow grace session for up to 30 days
    if (Date.now() - stored.timestamp < 30 * 24 * 60 * 60 * 1000) {
      return { authenticated: true, offline: true };
    }

    return { authenticated: false };
  },

  saveSession(enteredPassword, remotePassword) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          password: enteredPassword,
          remotePassword: remotePassword,
          timestamp: Date.now(),
        })
      );
    } catch (e) {
      console.warn('LocalStorage session save note:', e);
    }
  },

  getStoredSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  },
};
