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

interface TVTopBarProps {
  topAgent: TopAgent | null;
  topTeam: TopTeam | null;
  totals: Totals;
}

export default function TVTopBar({ topAgent, topTeam, totals }: TVTopBarProps) {
  return (
    <div className="grid grid-cols-4 gap-6 mb-8">
      {/* Top Agent Tile */}
      <div className="tv-surface border rounded-lg p-6 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-3">
            <i className="fas fa-trophy text-yellow-500 text-2xl"></i>
            <h3 className="text-lg font-semibold text-gray-300">Top Agent</h3>
          </div>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-1 rounded">MTD</span>
        </div>
        <div className="flex items-center space-x-4">
          {topAgent ? (
            <>
              <img
                src={topAgent.avatarUrl || "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face"}
                alt="Top performing agent avatar"
                className="w-12 h-12 rounded-full object-cover"
              />
              <div>
                <p className="text-xl font-bold text-white">{topAgent.name}</p>
                <p className="text-sm text-yellow-500 font-semibold">{topAgent.pointsMTD.toLocaleString()} pts</p>
              </div>
            </>
          ) : (
            <div className="text-gray-400">No data available</div>
          )}
        </div>
      </div>

      {/* Top Team Tile */}
      <div className="tv-surface border rounded-lg p-6 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-3">
            <i className="fas fa-crown text-yellow-500 text-2xl"></i>
            <h3 className="text-lg font-semibold text-gray-300">Top Team</h3>
          </div>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-1 rounded">MTD</span>
        </div>
        <div>
          {topTeam ? (
            <>
              <p className="text-xl font-bold text-white">{topTeam.name}</p>
              <p className="text-sm text-green-500 font-semibold">{topTeam.activationsMTD} activations</p>
            </>
          ) : (
            <div className="text-gray-400">No data available</div>
          )}
        </div>
      </div>

      {/* Total Submissions Today */}
      <div className="tv-surface border rounded-lg p-6 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-3">
            <i className="fas fa-file-alt text-blue-500 text-2xl"></i>
            <h3 className="text-lg font-semibold text-gray-300">Submissions</h3>
          </div>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-1 rounded">Today</span>
        </div>
        <div>
          <p className="text-3xl font-bold text-white">{totals.submissionsToday}</p>
          <p className="text-sm text-gray-400">Total today</p>
        </div>
      </div>

      {/* Total Activations MTD */}
      <div className="tv-surface border rounded-lg p-6 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-3">
            <i className="fas fa-chart-line text-green-500 text-2xl"></i>
            <h3 className="text-lg font-semibold text-gray-300">Activations</h3>
          </div>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-1 rounded">MTD</span>
        </div>
        <div>
          <p className="text-3xl font-bold text-white">{totals.activationsMTD}</p>
          <p className="text-sm text-gray-400">This month</p>
        </div>
      </div>
    </div>
  );
}
