import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface TopAgent {
  name: string;
  pointsMTD: number;
  avatarUrl?: string;
}

interface TopTeam {
  name: string;
  activationsMTD: number;
}

interface Totals {
  submissionsToday: number;
  activationsMTD: number;
}

interface Agent {
  id: string;
  name: string;
  avatarUrl?: string;
  pointsMTD: number;
  activationsMTD: number;
  submissionsToday: number;
  targetPoints: number;
  presenceToday: { present: boolean; dateISO: string };
}

interface Team {
  id: string;
  name: string;
  tlId: string;
  targetActivations: number;
  totalActivationsMTD: number;
  agents: Agent[];
}

interface Announcement {
  id: string;
  message: string;
  severity: "info" | "danger";
  expiresAt: string;
  active: boolean;
}

interface LeaderboardState {
  topAgent: TopAgent | null;
  topTeam: TopTeam | null;
  totals: Totals;
  teams: Team[];
  announcements: Announcement[];
  lastUpdated: string;
}

const initialState: LeaderboardState = {
  topAgent: null,
  topTeam: null,
  totals: { submissionsToday: 0, activationsMTD: 0 },
  teams: [],
  announcements: [],
  lastUpdated: new Date().toISOString(),
};

const leaderboardSlice = createSlice({
  name: "leaderboard",
  initialState,
  reducers: {
    setSummary: (state, action: PayloadAction<{ topAgent: TopAgent | null; topTeam: TopTeam | null; totals: Totals }>) => {
      state.topAgent = action.payload.topAgent;
      state.topTeam = action.payload.topTeam;
      state.totals = action.payload.totals;
      state.lastUpdated = new Date().toISOString();
    },
    setTeams: (state, action: PayloadAction<Team[]>) => {
      state.teams = action.payload;
      state.lastUpdated = new Date().toISOString();
    },
    setAnnouncements: (state, action: PayloadAction<Announcement[]>) => {
      state.announcements = action.payload;
    },
    addAnnouncement: (state, action: PayloadAction<Announcement>) => {
      state.announcements.unshift(action.payload);
    },
    updateAgent: (state, action: PayloadAction<{ agentId: string; activationsMTD: number; submissionsToday: number; pointsMTD: number; targetPoints: number }>) => {
      const { agentId, activationsMTD, submissionsToday, pointsMTD, targetPoints } = action.payload;
      
      state.teams.forEach(team => {
        const agent = team.agents.find(a => a.id === agentId);
        if (agent) {
          agent.activationsMTD = activationsMTD;
          agent.submissionsToday = submissionsToday;
          agent.pointsMTD = pointsMTD;
          agent.targetPoints = targetPoints;
          
          // Resort agents within team
          team.agents.sort((a, b) => {
            if (b.pointsMTD !== a.pointsMTD) return b.pointsMTD - a.pointsMTD;
            if (b.activationsMTD !== a.activationsMTD) return b.activationsMTD - a.activationsMTD;
            if (b.submissionsToday !== a.submissionsToday) return b.submissionsToday - a.submissionsToday;
            return a.name.localeCompare(b.name);
          });
        }
      });
      
      state.lastUpdated = new Date().toISOString();
    },
    updatePresence: (state, action: PayloadAction<{ agentId: string; present: boolean; dateISO: string }>) => {
      const { agentId, present, dateISO } = action.payload;
      
      state.teams.forEach(team => {
        const agent = team.agents.find(a => a.id === agentId);
        if (agent) {
          agent.presenceToday = { present, dateISO };
        }
      });
      
      state.lastUpdated = new Date().toISOString();
    },
    updateTeam: (state, action: PayloadAction<{ teamId: string; totalActivationsMTD: number; targetActivations: number }>) => {
      const { teamId, totalActivationsMTD, targetActivations } = action.payload;
      
      const team = state.teams.find(t => t.id === teamId);
      if (team) {
        team.totalActivationsMTD = totalActivationsMTD;
        team.targetActivations = targetActivations;
        
        // Resort teams
        state.teams.sort((a, b) => {
          if (b.totalActivationsMTD !== a.totalActivationsMTD) return b.totalActivationsMTD - a.totalActivationsMTD;
          const aPointsSum = a.agents.reduce((sum, agent) => sum + agent.pointsMTD, 0);
          const bPointsSum = b.agents.reduce((sum, agent) => sum + agent.pointsMTD, 0);
          if (bPointsSum !== aPointsSum) return bPointsSum - aPointsSum;
          return a.name.localeCompare(b.name);
        });
      }
      
      state.lastUpdated = new Date().toISOString();
    },
    refreshLeaderboard: (state) => {
      // Resort teams and agents
      state.teams.forEach(team => {
        team.agents.sort((a, b) => {
          if (b.pointsMTD !== a.pointsMTD) return b.pointsMTD - a.pointsMTD;
          if (b.activationsMTD !== a.activationsMTD) return b.activationsMTD - a.activationsMTD;
          if (b.submissionsToday !== a.submissionsToday) return b.submissionsToday - a.submissionsToday;
          return a.name.localeCompare(b.name);
        });
      });
      
      state.teams.sort((a, b) => {
        if (b.totalActivationsMTD !== a.totalActivationsMTD) return b.totalActivationsMTD - a.totalActivationsMTD;
        const aPointsSum = a.agents.reduce((sum, agent) => sum + agent.pointsMTD, 0);
        const bPointsSum = b.agents.reduce((sum, agent) => sum + agent.pointsMTD, 0);
        if (bPointsSum !== aPointsSum) return bPointsSum - aPointsSum;
        return a.name.localeCompare(b.name);
      });
      
      state.lastUpdated = new Date().toISOString();
    },
  },
});

export const {
  setSummary,
  setTeams,
  setAnnouncements,
  addAnnouncement,
  updateAgent,
  updatePresence,
  updateTeam,
  refreshLeaderboard,
} = leaderboardSlice.actions;

export default leaderboardSlice.reducer;
