"use client";

import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { io, Socket } from "socket.io-client";
import { RootState } from "@/store/store";
import {
  addAnnouncement,
  updateAgent,
  updatePresence,
  updateTeam,
  refreshLeaderboard,
} from "@/store/leaderboardSlice";

interface UseSocketOptions {
  room?: string;
  requireAuth?: boolean;
}

/**
 * Socket hook – connects to the /telestation namespace on your backend.
 * IMPORTANT:
 * - Set NEXT_PUBLIC_SOCKET_URL in your .env (e.g. http://localhost:8000)
 * - We send the raw JWT (no "Bearer " prefix). Server strips "Bearer " if present.
 */
export const useSocket = ({ room = "tv", requireAuth = false }: UseSocketOptions = {}) => {
  const socket = useRef<Socket | null>(null);
  const dispatch = useDispatch();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (requireAuth && !isAuthenticated) return;

    // Raw JWT from cookie (no "Bearer " prefix)
    const rawToken = document.cookie.split("token=")[1]?.split(";")[0];
    const token = requireAuth && user ? rawToken : undefined;

    // for Vite
const WS_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:8000";


    const s = io(`${WS_URL}/telestation`, {
      path: "/socket.io",          // must match server
      transports: ["websocket"],   // prefer websocket
      withCredentials: true,       // if you use cookies
      auth: { token },             // send raw token (server can also accept Bearer)
      query: { room },             // "tv" or others
    });

    socket.current = s;

    // Listeners
    s.on("connect", () => {
      console.log("Connected to Socket.IO server", s.id);
    });

    s.on("disconnect", (reason) => {
      console.log("Disconnected from Socket.IO server:", reason);
    });

    s.on("announcement:new", (announcement) => {
      dispatch(addAnnouncement(announcement));
    });

    s.on("agent:update", (data) => {
      dispatch(updateAgent(data));
    });

    s.on("presence:update", (data) => {
      dispatch(updatePresence(data));
    });

    s.on("team:update", (data) => {
      dispatch(updateTeam(data));
    });

    s.on("leaderboard:refresh", () => {
      dispatch(refreshLeaderboard());
    });
 
    return () => {
      s.disconnect();
      socket.current = null;
    };
  }, [isAuthenticated, user, room, requireAuth, dispatch]);

  const emit = (event: string, data: any) => {
    if (socket.current?.connected) {
      socket.current.emit(event, data);
    }
  };

  return { emit, connected: Boolean(socket.current?.connected) };
};
