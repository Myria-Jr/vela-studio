import {
  AspectRatio,
  HeadlineBadge,
  ReframeSettings,
  TimelineMarker,
  TimelineTrack,
} from './editor';

export type AppRoute = 'landing' | 'auth' | 'hub' | 'studio' | 'account';

export interface UserPreferences {
  defaultAspectRatio: AspectRatio;
  defaultCaptionPreset: 'tiktok-storyteller' | 'gaming-news' | 'clean-vlog' | 'viral-shorts';
  defaultModelId: 'vela-core' | 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen' | 'gemini-4-neon' | 'gemini-4-argon' | 'gemini-4-carbon';
  autoClarity: boolean;
  autoDucking: boolean;
  cloudAutoSync: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isGuest?: boolean;
  provider?: 'email' | 'google' | 'guest';
  avatarUrl?: string;
  createdAt: string;
}

export interface PendingVerification {
  email: string;
  name: string;
  code: string;
  challengeToken?: string;
  delivered?: boolean;
  provider?: 'brevo' | 'resend' | 'sandbox';
  sentAt: number;
  resendCount: number;
}

export interface SavedProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  updatedAtMs: number;
  aspectRatio: AspectRatio;
  durationSec: number;
  thumbnail: string;
  aiSummary: string;
  tracks?: TimelineTrack[];
  headlineBadge?: HeadlineBadge;
  markers?: TimelineMarker[];
  reframe?: ReframeSettings;
  audioClarity?: boolean;
  autoDucking?: boolean;
}

export interface AuthProviderAdapter {
  signUp(name: string, email: string, password: string): Promise<{
    user: UserAccount;
    verification: PendingVerification;
  }>;
  verifyEmailCode(email: string, code: string): Promise<UserAccount>;
  resendVerificationCode(email: string): Promise<PendingVerification>;
  signIn(email: string, password: string): Promise<{
    user: UserAccount;
    needsVerification: boolean;
    verification?: PendingVerification;
  }>;
  signInWithGoogle(profileOverride?: { name: string; email: string }): Promise<UserAccount>;
  signOut(): Promise<void>;
  getCurrentSession(): UserAccount | null;
}
