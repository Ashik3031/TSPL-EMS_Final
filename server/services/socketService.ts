import { Server as SocketIOServer } from "socket.io";
import { Server as HTTPServer } from "http";
import jwt from "jsonwebtoken";
import { storage } from "../storage";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

/**
 * IMPORTANT:
 * - CORS origins must include your real frontend URL(s)
 * - path MUST match the client ("path: /socket.io")
 * - We accept either raw JWT or "Bearer <jwt>" and strip the prefix if present
 */
export class SocketService {
  private io: SocketIOServer;

  constructor(server: HTTPServer) {
    const allowedOrigins = [
      process.env.CLIENT_URL || "http://localhost:3000", // your Next app
      "http://localhost:3000",
      "http://localhost:5000",                           // keep if used elsewhere
    ].filter(Boolean) as string[];

    this.io = new SocketIOServer(server, {
      cors: {
        origin: allowedOrigins,
        credentials: true,
      },
      path: "/socket.io",
    });

    this.setupNamespaces();
  }

  private setupNamespaces() {
    const telestation = this.io.of("/telestation");

    // Auth middleware (TV room allowed without auth)
    telestation.use(async (socket, next) => {
      try {
        const raw = socket.handshake.auth.token as string | undefined;
        const token = raw?.startsWith("Bearer ") ? raw.slice(7) : raw;

        if (!token && socket.handshake.query.room !== "tv") {
          return next(new Error("Authentication required"));
        }

        if (token) {
          const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
          const user = await storage.getUser(decoded.userId);
          if (!user || !user.isActive) {
            return next(new Error("Invalid token"));
          }
          (socket as any).user = user;
        }

        next();
      } catch (error) {
        next(new Error("Authentication failed"));
      }
    });

    telestation.on("connection", (socket) => {
      console.log("Client connected to telestation namespace:", socket.id);

      // Join rooms
      const room = socket.handshake.query.room as string;
      if (room === "tv") {
        socket.join("tv");
      } else if ((socket as any).user) {
        const user = (socket as any).user;
        if (user.role === "ADMIN") {
          socket.join("admin");
        } else if ((user.role === "TL" || user.role === "AGENT") && user.teamId) {
          socket.join(`team:${user.teamId}`);
        }
      }

      // ---- Client events ----
      socket.on("agent:stats:update", async (data) => {
        try {
          const user = (socket as any).user;
          if (!user || user.role !== "TL") return;

          const { agentId, activationsDelta, submissionsDelta, pointsDelta } = data;
          const agentProfile = await storage.getAgentProfile(agentId);
          if (!agentProfile || agentProfile.teamId !== user.teamId) return;

          const updates: any = {};
          if (activationsDelta !== undefined) {
            updates.activationsMTD = Math.max(0, agentProfile.activationsMTD + activationsDelta);
          }
          if (submissionsDelta !== undefined) {
            updates.submissionsToday = Math.max(0, agentProfile.submissionsToday + submissionsDelta);
          }
          if (pointsDelta !== undefined) {
            updates.pointsMTD = Math.max(0, agentProfile.pointsMTD + pointsDelta);
          }

          const updatedProfile = await storage.updateAgentProfile(agentId, updates);

          // Update team activations if needed
          if (activationsDelta !== undefined) {
            const team = await storage.getTeam(agentProfile.teamId.toString());
            if (team) {
              const newTotal = Math.max(0, team.totalActivationsMTD + activationsDelta);
              await storage.updateTeam(team.id, { totalActivationsMTD: newTotal });

              telestation.to("tv").emit("team:update", {
                teamId: team.id,
                totalActivationsMTD: newTotal,
                targetActivations: team.targetActivations,
              });
            }
          }

          // Emit updates
          const payload = {
            agentId,
            activationsMTD: updatedProfile.activationsMTD,
            submissionsToday: updatedProfile.submissionsToday,
            pointsMTD: updatedProfile.pointsMTD,
            targetPoints: updatedProfile.targetPoints,
          };

          telestation.to("tv").emit("agent:update", payload);
          if (user.teamId) telestation.to(`team:${user.teamId}`).emit("agent:update", payload);

          telestation.emit("leaderboard:refresh");
        } catch (error) {
          console.error("Error updating agent stats:", error);
        }
      });

      socket.on("presence:set", async (data) => {
        try {
          const user = (socket as any).user;
          if (!user || user.role !== "TL") return;

          const { agentId, present } = data;
          const agentProfile = await storage.getAgentProfile(agentId);
          if (!agentProfile || agentProfile.teamId !== user.teamId) return;

          const dateISO = new Date().toISOString();
          await storage.updateAgentProfile(agentId, { presenceToday: { present, dateISO } });

          const payload = { agentId, present, dateISO };
          telestation.to("tv").emit("presence:update", payload);
          if (user.teamId) telestation.to(`team:${user.teamId}`).emit("presence:update", payload);
        } catch (error) {
          console.error("Error updating presence:", error);
        }
      });

      socket.on("announcement:ack", async (data) => {
        try {
          const user = (socket as any).user;
          if (!user || user.role !== "ADMIN") return;
          const { announcementId } = data;
          await storage.expireAnnouncement(announcementId);
        } catch (error) {
          console.error("Error acknowledging announcement:", error);
        }
      });

      socket.on("disconnect", (reason) => {
        console.log("Client disconnected from telestation:", socket.id, reason);
      });
    });
  }

  public async broadcastAnnouncement(announcement: any) {
    this.io.of("/telestation").emit("announcement:new", announcement);
  }

  public async refreshLeaderboard() {
    this.io.of("/telestation").emit("leaderboard:refresh");
  }
}

let socketService: SocketService;

export const initializeSocketService = (server: HTTPServer): SocketService => {
  socketService = new SocketService(server);
  return socketService;
};

export const getSocketService = (): SocketService => {
  if (!socketService) throw new Error("Socket service not initialized");
  return socketService;
};
