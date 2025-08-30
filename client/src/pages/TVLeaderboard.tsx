import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { RootState } from "@/store/store";
import { setSummary, setTeams, setAnnouncements } from "@/store/leaderboardSlice";
import { getLeaderboardSummary, getTeams, getAnnouncements } from "@/services/api";
import { useSocket } from "@/hooks/useSocket";
import TVTopBar from "@/components/TVTopBar";
import TeamCard from "@/components/TeamCard";
import AnnouncementTicker from "@/components/AnnouncementTicker";

export default function TVLeaderboard() {
  const dispatch = useDispatch();
  const { topAgent, topTeam, totals, teams, announcements, lastUpdated } = useSelector(
    (state: RootState) => state.leaderboard
  );

  // Connect to Socket.IO for real-time updates
  useSocket({ room: "tv" });

  // Fetch initial data
  const { data: summaryData } = useQuery({
    queryKey: ["/api/v1/leaderboard/summary"],
    queryFn: getLeaderboardSummary,
    refetchInterval: 30000,
  });

  const { data: teamsData } = useQuery({
    queryKey: ["/api/v1/leaderboard/teams"],
    queryFn: getTeams,
    refetchInterval: 30000,
  });

  const { data: announcementsData } = useQuery({
    queryKey: ["/api/v1/announcements"],
    queryFn: getAnnouncements,
    refetchInterval: 10000,
  });

  useEffect(() => {
    if (summaryData) {
      dispatch(setSummary(summaryData));
    }
  }, [summaryData, dispatch]);

  useEffect(() => {
    if (teamsData) {
      dispatch(setTeams(teamsData));
    }
  }, [teamsData, dispatch]);

  useEffect(() => {
    if (announcementsData) {
      dispatch(setAnnouncements(announcementsData));
    }
  }, [announcementsData, dispatch]);

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Sort teams by total activations for proper ranking
  const sortedTeams = [...teams].sort((a, b) => b.totalActivationsMTD - a.totalActivationsMTD);

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="h-screen flex flex-col p-6 overflow-hidden">
        {/* Top Bar */}
        <TVTopBar
          topAgent={topAgent}
          topTeam={topTeam}
          totals={totals}
        />

        {/* Announcements */}
        {announcements.length > 0 && (
          <AnnouncementTicker announcements={announcements} />
        )}

        {/* Team Grid */}
        <div className="flex-1 grid grid-cols-3 gap-6 overflow-hidden mt-8">
          {sortedTeams.slice(0, 4).map((team, index) => (
            <TeamCard key={team.id} team={team} rank={index + 1} />
          ))}
        </div>

        {/* Real-time indicator */}
        <div className="absolute top-6 right-6 flex items-center space-x-2 text-sm text-gray-400">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          <span>Live</span>
          <span>Updated {lastUpdated ? formatTime(lastUpdated) : 'Now'} IST</span>
        </div>
      </div>

      <style jsx>{`
        @keyframes marquee {
          0% { transform: translateX(100%); }
          100% { transform: translateX(-100%); }
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.8; }
        }
        .animate-marquee {
          animation: marquee 20s linear infinite;
        }
        .animate-pulse-slow {
          animation: pulse-slow 3s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}