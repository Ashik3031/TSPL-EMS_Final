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

interface AgentRowProps {
  agent: Agent;
  isLast?: boolean;
}

export default function AgentRow({ agent, isLast = false }: AgentRowProps) {
  const progressPercentage = agent.targetPoints > 0 ? Math.min(100, (agent.pointsMTD / agent.targetPoints) * 100) : 0;

  return (
    <div className={`flex items-center justify-between py-3 ${!isLast ? 'border-b border-gray-700' : ''}`}>
      <div className="flex items-center space-x-3 flex-1">
        {/* Presence Indicator */}
        <div
          className={`w-3 h-3 rounded-full ${
            agent.presenceToday.present ? 'bg-green-500' : 'bg-gray-500'
          }`}
          title={agent.presenceToday.present ? 'Present' : 'Absent'}
        />
        
        {/* Agent Avatar */}
        <img
          src={agent.avatarUrl || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face"}
          alt="Agent avatar"
          className="w-8 h-8 rounded-full object-cover"
        />
        
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-white truncate">{agent.name}</p>
          <div className="flex items-center space-x-4 text-sm text-gray-400">
            <span>{agent.submissionsToday} sub</span>
            <span>{agent.activationsMTD} act</span>
          </div>
        </div>
      </div>

      <div className="text-right min-w-[120px]">
        <div className="text-sm font-semibold text-white mb-1">
          <span>{agent.pointsMTD.toLocaleString()}</span> / <span>{agent.targetPoints.toLocaleString()}</span>
        </div>
        {/* Progress Bar */}
        <div className="w-full bg-gray-700 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all duration-300 ${
              progressPercentage >= 100 ? 'bg-green-500' : 'bg-yellow-500'
            }`}
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </div>
    </div>
  );
}
