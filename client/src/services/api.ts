import { apiRequest } from "@/lib/queryClient";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "TL" | "AGENT";
  teamId?: string;
  avatarUrl?: string;
}

export interface LeaderboardSummary {
  topAgent: {
    name: string;
    pointsMTD: number;
    avatarUrl?: string;
  } | null;
  topTeam: {
    name: string;
    activationsMTD: number;
  } | null;
  totals: {
    submissionsToday: number;
    activationsMTD: number;
  };
}

export interface Team {
  id: string;
  name: string;
  tlId: string;
  targetActivations: number;
  totalActivationsMTD: number;
  agents: Agent[];
}

export interface Agent {
  id: string;
  name: string;
  avatarUrl?: string;
  pointsMTD: number;
  activationsMTD: number;
  submissionsToday: number;
  targetPoints: number;
  presenceToday: { present: boolean; dateISO: string };
}

/** Media for announcements */
export interface AnnouncementMedia {
  type: "image" | "video" | "audio";
  url: string;
  alt?: string;
  poster?: string;       // for video
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;       // mostly for video
  controls?: boolean;    // usually true for audio
}

export interface Announcement {
  id: string;
  message?: string;
  severity: "info" | "danger";
  expiresAt: string;
  active: boolean;
  media?: AnnouncementMedia[];
}

// lib/queryClient.ts (or wherever apiRequest lives)
export async function apiRequest(
  method: string,
  url: string,
  body?: any
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    credentials: "include", // 🔑 send/receive HttpOnly cookie every time
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Request failed: ${res.status}`);
  }

  return res;
}

// Auth API
export const login = async (credentials: LoginCredentials): Promise<{ user: User }> => {
  const response = await apiRequest("POST", "/api/v1/auth/login", credentials);
  return response.json();
};

export const logout = async (): Promise<void> => {
  await apiRequest("POST", "/api/v1/auth/logout");
};

export const getCurrentUser = async (): Promise<{ user: User }> => {
  const response = await apiRequest("GET", "/api/v1/auth/me");
  return response.json();
};

// Leaderboard API
export const getLeaderboardSummary = async (): Promise<LeaderboardSummary> => {
  const response = await apiRequest("GET", "/api/v1/leaderboard/summary");
  return response.json();
};

export const getTeams = async (): Promise<Team[]> => {
  const response = await apiRequest("GET", "/api/v1/leaderboard/teams");
  return response.json();
};

export const getAnnouncements = async (): Promise<Announcement[]> => {
  const response = await apiRequest("GET", "/api/v1/announcements");
  return response.json();
};

// Admin API
export const createTeamLeader = async (data: {
  name: string;
  email: string;
  passwordHash: string;
  role: "TL";
  avatarUrl?: string;
}): Promise<User> => {
  const response = await apiRequest("POST", "/api/v1/admin/tl", data);
  return response.json();
};

// services/api.ts
export async function createTlWithTeam(payload: {
  tl: { name: string; email: string; password: string; avatarUrl?: string; isActive?: boolean };
  team: { name: string; targetActivations?: number };
}) {
  const res = await fetch("/api/v1/admin/tl-with-team", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include", // send auth cookie
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Failed to create TL & Team");
  }
  return res.json();
}

export const updateTeamTarget = async (teamId: string, targetActivations: number): Promise<Team> => {
  const response = await apiRequest("PATCH", `/api/v1/admin/team/${teamId}/target`, { targetActivations });
  return response.json();
};

/** UPDATED: createAnnouncement now supports media[] */
export const createAnnouncement = async (data: {
  message?: string;                       // optional if you send media
  severity: "info" | "danger";
  ttl: number;                            // seconds
  media?: AnnouncementMedia[];            // image/video/audio
}): Promise<Announcement> => {
  const response = await apiRequest("POST", "/api/v1/admin/announcement", data);
  return response.json();
};

// Team Leader API
export const createAgent = async (data: {
  name: string;
  email: string;
  passwordHash: string;
  role: "AGENT";
  avatarUrl?: string;
  targetPoints?: number;
  teamId: string;
}): Promise<User> => {
  const response = await apiRequest("POST", "/api/v1/tl/agent", data);
  return response.json();
};

export const updateAgentStats = async (agentId: string, stats: {
  activationsDelta?: number;
  submissionsDelta?: number;
  pointsDelta?: number;
  teamId: string;
}): Promise<Agent> => {
  const response = await apiRequest("PATCH", `/api/v1/tl/agent/${agentId}/stats`, stats);
  return response.json();
};

export const updateAgentPresence = async (agentId: string, present: boolean, teamId: string): Promise<Agent> => {
  const response = await apiRequest("PATCH", `/api/v1/tl/agent/${agentId}/presence`, { present, teamId });
  return response.json();
};

export const getTeamData = async (): Promise<{ team: Team; agents: Agent[] }> => {
  const response = await apiRequest("GET", "/api/v1/tl/team");
  return response.json();
};
