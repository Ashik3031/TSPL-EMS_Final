import AgentRow from "./AgentRow";

export interface Agent {
  id: string;
  name: string;
  avatarUrl?: string;
  pointsMTD: number;
  activationsMTD: number;
  submissionsToday: number;
  targetPoints: number;
  presenceToday: { present: boolean; dateISO: string };
  // when coming from backend, the shape might include a nested user:
  // user?: { name: string; avatarUrl?: string; email: string; ... }
  // we’ll normalize it at runtime.
}

export interface TeamLeader {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  teamId?: string;
}

export interface Team {
  id: string;
  name: string;
  tlId: string;
  targetActivations: number;
  totalActivationsMTD: number;
  agents: Agent[];          // might contain nested .user per agent from server
  teamLeader?: TeamLeader;  // optional, if backend sends it
}

interface TeamCardProps {
  team: Team;
  rank: number; // 1..N
}

const RANK_GRADIENTS = [
  "from-yellow-500 to-yellow-600", // rank 1 (gold)
  "from-blue-600 to-blue-700",
  "from-green-600 to-green-700",
  "from-purple-600 to-purple-700",
];

export default function TeamCard({ team, rank }: TeamCardProps) {
  const isTopTeam = rank === 1;
  const isLastTeam = rank === 4; // adjust if you render more/less than 4

  const gradientClass = RANK_GRADIENTS[rank - 1] || RANK_GRADIENTS[1];

  const teamLeaderName =
    team.teamLeader?.name ||
    (team.tlId ? `TL #${team.tlId.slice(0, 6)}` : "Unknown TL");

  const teamLeaderAvatar =
    team.teamLeader?.avatarUrl ||
    "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150&h=150&fit=crop&crop=face";

  const progress =
    team.targetActivations > 0
      ? (team.totalActivationsMTD / team.targetActivations) * 100
      : 0;

  // 🔧 Normalize agents: make sure id/name/avatarUrl are top-level
  const normalizedAgents: Agent[] = (team.agents ?? []).map((a: any) => {
    const id =
      a.id ||
      a._id?.toString?.() ||
      (typeof a._id === "object" && a._id) ||
      ""; // last resort empty

    const name = a.name ?? a.user?.name ?? "Unknown Agent";
    const avatarUrl = a.avatarUrl ?? a.user?.avatarUrl;

    return {
      id,
      name,
      avatarUrl,
      pointsMTD: a.pointsMTD ?? 0,
      activationsMTD: a.activationsMTD ?? 0,
      submissionsToday: a.submissionsToday ?? 0,
      targetPoints: a.targetPoints ?? 0,
      presenceToday:
        a.presenceToday ?? { present: false, dateISO: new Date().toISOString() },
    };
  });

  return (
    <div
      className={`bg-gray-900 border ${
        isTopTeam
          ? "border-yellow-500 border-2 shadow-2xl shadow-yellow-500/20"
          : "border-gray-700"
      } rounded-lg shadow-lg overflow-hidden relative`}
    >
      {/* Top Team Crown */}
      {isTopTeam && (
        <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10">
          <div className="text-yellow-500 text-3xl">👑</div>
        </div>
      )}

      {/* Header */}
      <div
        className={`bg-gradient-to-r ${gradientClass} p-4 ${
          isTopTeam ? "animate-pulse-slow" : ""
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="relative">
              <img
                src={teamLeaderAvatar}
                alt="Team leader avatar"
                className={`w-12 h-12 rounded-full object-cover border-2 ${
                  isTopTeam ? "border-yellow-300" : "border-white"
                }`}
              />
              {isTopTeam && (
                <div className="absolute -bottom-1 -right-1 text-lg">😎</div>
              )}
            </div>

            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-xl font-bold text-white">{team.name}</h3>
                {isTopTeam && <div className="text-yellow-300 text-lg">🌟</div>}
              </div>
              <p className="text-blue-100 text-sm">TL: {teamLeaderName}</p>
            </div>
          </div>

          <div className="text-right">
            <div
              className={`text-2xl font-bold text-white ${
                isTopTeam ? "text-yellow-100" : ""
              }`}
            >
              {team.totalActivationsMTD}
            </div>
            <div className="text-blue-100 text-sm">
              / {team.targetActivations} target
            </div>
            <div className="text-xs text-blue-200 mt-1">
              {Math.round(progress)}% complete
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 w-full bg-black/20 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all duration-1000 ${
              isTopTeam
                ? "bg-gradient-to-r from-yellow-300 to-yellow-100"
                : "bg-white/80"
            }`}
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      </div>

      {/* Agents */}
      <div className="p-4 min-h-[200px]">
        {normalizedAgents.length > 0 ? (
          normalizedAgents.map((agent, index) => (
            <AgentRow
              key={agent.id || `${agent.name}-${index}`}
              agent={agent}
              isLast={index === normalizedAgents.length - 1}
            />
          ))
        ) : (
          <div className="text-gray-400 text-center py-8">
            No agents assigned
          </div>
        )}
      </div>

      {/* Fun badges */}
      <div className="absolute bottom-2 right-2">
        {isTopTeam && <div className="text-2xl animate-bounce">🚀</div>}
        {isLastTeam && <div className="text-2xl">🛌</div>}
      </div>

      {/* Rank */}
      <div
        className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm ${
          rank === 1
            ? "bg-yellow-500"
            : rank === 2
            ? "bg-gray-400"
            : rank === 3
            ? "bg-orange-600"
            : "bg-gray-600"
        }`}
      >
        {rank}
      </div>
    </div>
  );
}
