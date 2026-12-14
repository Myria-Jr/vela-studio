import type { PlanTier, BillingInterval } from '../billing/plans';
import type { SavedProjectSummary, UserPreferences } from '../types/authAndProjects';
import type { StyleDNABlueprint } from '../types/edl';

const CLOUD_TOKEN_KEY = 'vela_cloud_token_v1';

export interface CloudWorkspacePayload {
  syncedAtMs: number;
  email?: string;
  projects: SavedProjectSummary[];
  styleVault: StyleDNABlueprint[];
  preferences: UserPreferences;
  currentPlan: PlanTier;
  billingInterval: BillingInterval;
}

export function resolveApiBase(): string {
  if (typeof window !== 'undefined') {
    const p = window.location.protocol;
    if (p === 'http:' || p === 'https:') return '';
  }
  return 'https://vela-studio-ten.vercel.app';
}

export function getStoredCloudToken(): string | null {
  try {
    return localStorage.getItem(CLOUD_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredCloudToken(token: string | null) {
  try {
    if (token) localStorage.setItem(CLOUD_TOKEN_KEY, token);
    else localStorage.removeItem(CLOUD_TOKEN_KEY);
  } catch {
    // Ignore storage error
  }
}

export async function loadCloudWorkspace(email: string): Promise<CloudWorkspacePayload | null> {
  const token = getStoredCloudToken();
  if (!token || !email || email === 'demo@vela.studio') return null;
  try {
    const res = await fetch(`${resolveApiBase()}/api/cloud-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'load', email, cloudToken: token }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; workspace?: CloudWorkspacePayload | null };
    return data.workspace || null;
  } catch {
    return null;
  }
}

export async function saveCloudWorkspace(
  email: string,
  workspace: Omit<CloudWorkspacePayload, 'syncedAtMs' | 'email'>
): Promise<{ ok: boolean; syncedAtMs?: number }> {
  const token = getStoredCloudToken();
  if (!token || !email || email === 'demo@vela.studio') {
    return { ok: false };
  }
  try {
    // Keep synced thumbnails compact while preserving full non-destructive timelines & CutPlans
    const slimProjects = workspace.projects.slice(0, 20).map((p) => ({
      ...p,
      thumbnail: p.thumbnail && p.thumbnail.length > 85_000 ? '' : p.thumbnail,
    }));

    const res = await fetch(`${resolveApiBase()}/api/cloud-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save',
        email,
        cloudToken: token,
        workspace: {
          ...workspace,
          projects: slimProjects,
        },
      }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { ok?: boolean; syncedAtMs?: number };
    return { ok: Boolean(data.ok), syncedAtMs: data.syncedAtMs };
  } catch {
    return { ok: false };
  }
}

export async function deleteCloudWorkspace(email: string): Promise<boolean> {
  const token = getStoredCloudToken();
  if (!token || !email) return false;
  try {
    const res = await fetch(`${resolveApiBase()}/api/cloud-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', email, cloudToken: token }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
