import {
  AuthProviderAdapter,
  PendingVerification,
  UserAccount,
} from '../types/authAndProjects';

const USERS_KEY = 'vela_studio_users_v1';
const SESSION_KEY = 'vela_studio_session_v1';
const PENDING_KEY = 'vela_studio_pending_otp_v1';

interface StoredRecord {
  user: UserAccount;
  passwordHash: string;
}

function simpleHash(pw: string): string {
  let h = 2166136261;
  for (let i = 0; i < pw.length; i++) {
    h ^= pw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function readUsers(): Record<string, StoredRecord> {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredRecord>) : {};
  } catch {
    return {};
  }
}

function writeUsers(map: Record<string, StoredRecord>) {
  localStorage.setItem(USERS_KEY, JSON.stringify(map));
}

const localAuthAdapter: AuthProviderAdapter = {
  async signUp(name, email, password) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim() || cleanEmail.split('@')[0];
    if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
      throw new Error('Please enter a valid email address.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const users = readUsers();
    if (users[cleanEmail] && users[cleanEmail].user.emailVerified) {
      throw new Error('An account with this email already exists. Please sign in.');
    }

    const user: UserAccount = {
      id: `usr-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      emailVerified: false,
      provider: 'email',
      createdAt: new Date().toISOString(),
    };

    users[cleanEmail] = { user, passwordHash: simpleHash(password) };
    writeUsers(users);

    const verification: PendingVerification = {
      email: cleanEmail,
      name: cleanName,
      code: generateSixDigitCode(),
      sentAt: Date.now(),
      resendCount: 0,
    };
    localStorage.setItem(PENDING_KEY, JSON.stringify(verification));
    return { user, verification };
  },

  async verifyEmailCode(email, code) {
    const cleanEmail = email.trim().toLowerCase();
    const pendingRaw = localStorage.getItem(PENDING_KEY);
    const pending: PendingVerification | null = pendingRaw ? JSON.parse(pendingRaw) : null;

    if (!pending || pending.email !== cleanEmail) {
      throw new Error('Verification session expired. Please resend a new code.');
    }
    if (pending.code !== code.trim()) {
      throw new Error('Invalid 6-digit verification code. Check your demo inbox banner.');
    }

    const users = readUsers();
    const rec = users[cleanEmail];
    if (!rec) {
      throw new Error('Account record not found.');
    }
    rec.user.emailVerified = true;
    users[cleanEmail] = rec;
    writeUsers(users);
    localStorage.setItem(SESSION_KEY, JSON.stringify(rec.user));
    localStorage.removeItem(PENDING_KEY);
    return rec.user;
  },

  async resendVerificationCode(email) {
    const cleanEmail = email.trim().toLowerCase();
    const users = readUsers();
    const rec = users[cleanEmail];
    const pendingRaw = localStorage.getItem(PENDING_KEY);
    const prev: PendingVerification | null = pendingRaw ? JSON.parse(pendingRaw) : null;

    const next: PendingVerification = {
      email: cleanEmail,
      name: rec?.user.name || cleanEmail.split('@')[0],
      code: generateSixDigitCode(),
      sentAt: Date.now(),
      resendCount: (prev?.resendCount ?? 0) + 1,
    };
    localStorage.setItem(PENDING_KEY, JSON.stringify(next));
    return next;
  },

  async signIn(email, password) {
    const cleanEmail = email.trim().toLowerCase();
    const users = readUsers();
    const rec = users[cleanEmail];
    if (!rec) {
      throw new Error('No account found for this email. Create an account first.');
    }
    if (rec.passwordHash !== simpleHash(password)) {
      throw new Error('Incorrect password. Please try again.');
    }
    if (!rec.user.emailVerified) {
      const verification = await this.resendVerificationCode(cleanEmail);
      return { user: rec.user, needsVerification: true, verification };
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(rec.user));
    return { user: rec.user, needsVerification: false };
  },

  async signInWithGoogle(profileOverride) {
    const name = profileOverride?.name?.trim() || 'Creator Studio';
    const email = profileOverride?.email?.trim().toLowerCase() || 'creator@gmail.com';
    const user: UserAccount = {
      id: `google-${email.replace(/[^a-z0-9]/g, '-')}`,
      name,
      email,
      emailVerified: true,
      provider: 'google',
      avatarUrl: undefined,
      createdAt: new Date().toISOString(),
    };

    const users = readUsers();
    users[email] = { user, passwordHash: 'google-oauth-session' };
    writeUsers(users);
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    localStorage.removeItem(PENDING_KEY);
    return user;
  },

  async signOut() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(PENDING_KEY);
  },

  getCurrentSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as UserAccount) : null;
    } catch {
      return null;
    }
  },
};

let activeAdapter: AuthProviderAdapter = localAuthAdapter;

/**
 * Adapter hook allowing drop-in replacement with Firebase Auth or Supabase Auth
 * (including Google OAuth credentials) without changing UI or store code.
 */
export function configureExternalAuthAdapter(adapter: AuthProviderAdapter) {
  activeAdapter = adapter;
}

export function getAuthService(): AuthProviderAdapter {
  return activeAdapter;
}
