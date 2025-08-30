// src/server/registerRoutes.ts
import type { Express } from "express";
import { createServer, type Server } from "http";
import bcrypt from "bcrypt";
import cookieParser from "cookie-parser";
import { storage } from "./storage";
import {
  authenticateToken,
  requireRole,
  generateToken,
  AuthRequest,
} from "./middleware/auth";
import {
  loginSchema,
  updateAgentStatsSchema,
  updatePresenceSchema,
  // createAnnouncementSchema,   // <-- not using the shared one for this route anymore
  insertUserSchema,
  insertTeamSchema,
} from "@shared/schema";
import { initializeSocketService, getSocketService } from "./services/socketService";
import { seedDatabase } from "./seedData";
import { z } from "zod";
import mongoose from "mongoose";

export async function registerRoutes(app: Express): Promise<Server> {
  app.use(cookieParser());

  const httpServer = createServer(app);
  const idToString = (id: unknown) =>
    typeof id === "string" ? id : (id as any)?.toString?.();

  // Local schema for this endpoint (we accept a plain password)
  const createTlWithTeamSchema = z.object({
    tl: z.object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
      avatarUrl: z.string().url().optional(),
      isActive: z.boolean().optional(),
    }),
    team: z.object({
      name: z.string().min(2).max(60),
      targetActivations: z.number().int().min(0).optional(),
    }),
  });

  // NEW: Local announcement schema with media[]
  const createAnnouncementWithMediaSchema = z
    .object({
      message: z.string().optional().transform((v) => (v ?? "").trim()),
      severity: z.enum(["info", "danger"]).default("info"),
      ttl: z.number().int().positive(), // seconds
      media: z
        .array(
          z.object({
            type: z.enum(["image", "video", "audio"]),
            url: z.string().url(),
            alt: z.string().optional(),
            poster: z.string().url().optional(), // video
            autoplay: z.boolean().optional(),
            loop: z.boolean().optional(),
            muted: z.boolean().optional(),
            controls: z.boolean().optional(),
          })
        )
        .optional(),
    })
    .refine(
      (v) => (v.message && v.message.length > 0) || (v.media && v.media.length > 0),
      { message: "Provide a message or at least one media item." }
    );

  // Initialize Socket.IO service
  initializeSocketService(httpServer);

  // Seed database on startup (remove in production)
  if (process.env.NODE_ENV === "development") {
    setTimeout(seedDatabase, 1000); // Give database time to initialize
  }

  // -------- Public routes (unchanged) --------
  app.get("/api/v1/leaderboard/summary", async (req, res) => {
    try {
      const topAgent = await storage.getTopAgent();
      const topTeam = await storage.getTopTeam();
      const totals = await storage.getTodayTotals();

      res.json({
        topAgent: topAgent
          ? {
              name: topAgent.user.name,
              pointsMTD: topAgent.pointsMTD,
              avatarUrl: topAgent.user.avatarUrl,
            }
          : null,
        topTeam: topTeam
          ? {
              name: topTeam.name,
              activationsMTD: topTeam.totalActivationsMTD,
            }
          : null,
        totals,
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch leaderboard summary" });
    }
  });

  app.get("/api/v1/leaderboard/teams", async (req, res) => {
    try {
      const teams = await storage.getTeamsWithAgents();
      res.json(teams);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch teams" });
    }
  });

  app.get("/api/v1/announcements", async (req, res) => {
    try {
      const announcements = await storage.getActiveAnnouncements(); // should include `media`
      res.json(announcements);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch announcements" });
    }
  });

  // -------- Auth routes (unchanged) --------
  app.post("/api/v1/auth/login", async (req, res) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      const user = await storage.getUserByEmail(email);
      if (!user || !user.isActive) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      let userId: string | undefined;
      if (user.id) userId = String(user.id);
      else if ((user as any)._id) userId = String((user as any)._id);
      else if (typeof (user as any).toObject === "function") {
        const obj = (user as any).toObject();
        userId = String(obj.id || obj._id);
      } else if ((user as any)._doc && (user as any)._doc._id) {
        userId = String((user as any)._doc._id);
      }
      if (!userId || userId === "undefined") {
        return res.status(500).json({ message: "User ID not found" });
      }
      const token = generateToken(userId);
      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.json({
        user: {
          id: userId,
          name: user.name,
          email: user.email,
          role: user.role,
          teamId: user.teamId ? String(user.teamId) : undefined,
          avatarUrl: user.avatarUrl,
        },
      });
    } catch (error) {
      res.status(400).json({ message: "Invalid request" });
    }
  });

  app.post("/api/v1/auth/logout", (req, res) => {
    res.clearCookie("token");
    res.json({ message: "Logged out successfully" });
  });

  app.get("/api/v1/auth/me", authenticateToken, (req: AuthRequest, res) => {
    if (!req.user) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    const userId = String(req.user.id || (req.user as any)._id);
    res.json({
      user: {
        id: userId,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        teamId: req.user.teamId ? String(req.user.teamId) : undefined,
        avatarUrl: req.user.avatarUrl,
      },
    });
  });

  // -------- Admin routes (unchanged except announcement) --------
  app.post(
    "/api/v1/admin/tl",
    authenticateToken,
    requireRole(["ADMIN"]),
    async (req: AuthRequest, res) => {
      try {
        const userData = insertUserSchema.parse(req.body);
        if (userData.role !== "TL") {
          return res.status(400).json({ message: "Can only create Team Leaders" });
        }
        const hashedPassword = await bcrypt.hash(userData.passwordHash, 10);
        const tl = await storage.createUser({
          ...userData,
          passwordHash: hashedPassword,
        });
        res.status(201).json({
          id: tl.id,
          name: tl.name,
          email: tl.email,
          role: tl.role,
        });
      } catch (error) {
        res.status(400).json({ message: "Failed to create Team Leader" });
      }
    }
  );

  app.post(
    "/api/v1/admin/tl-with-team",
    authenticateToken,
    requireRole(["ADMIN"]),
    async (req: AuthRequest, res) => {
      try {
        const input = createTlWithTeamSchema.parse(req.body);
        const result = await storage.createTlWithTeamAtomic(input, {});
        return res.status(201).json(result);
      } catch (e: any) {
        return res.status(400).json({
          message: e?.message ?? "Failed to create TL and Team",
        });
      }
    }
  );

  app.patch(
    "/api/v1/admin/team/:id/target",
    authenticateToken,
    requireRole(["ADMIN"]),
    async (req: AuthRequest, res) => {
      try {
        const { id } = req.params;
        const { targetActivations } = req.body;
        if (typeof targetActivations !== "number" || targetActivations < 0) {
          return res.status(400).json({ message: "Invalid target activations" });
        }
        const team = await storage.updateTeam(id, { targetActivations });

        const io = getSocketService().io.of("/telestation");
        io.to("tv").emit("team:update", {
          teamId: team.id,
          totalActivationsMTD: team.totalActivationsMTD,
          targetActivations: team.targetActivations,
        });
        io.emit("leaderboard:refresh");
        res.json(team);
      } catch (error) {
        res.status(400).json({ message: "Failed to update team target" });
      }
    }
  );

  app.get(
    "/api/v1/admin/performance",
    authenticateToken,
    requireRole(["ADMIN"]),
    async (req: AuthRequest, res) => {
      try {
        const topAgent = await storage.getTopAgent();
        const topTeam = await storage.getTopTeam();
        const totals = await storage.getTodayTotals();
        const teams = await storage.getTeamsWithAgents();

        res.json({
          topAgent,
          topTeam,
          totals,
          teams,
        });
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch performance data" });
      }
    }
  );

  // >>> UPDATED: Admin create announcement with media <<<
  app.post(
    "/api/v1/admin/announcement",
    authenticateToken,
    requireRole(["ADMIN"]),
    async (req: AuthRequest, res) => {
      try {
        const { message, severity, ttl, media } =
          createAnnouncementWithMediaSchema.parse(req.body);

        const expiresAt = new Date(Date.now() + ttl * 1000);
        const announcement = await storage.createAnnouncement({
          message: message ?? "",
          severity,
          expiresAt,
          active: true,
          media: media ?? [], // <-- store media
        });

        // Payload shape for client (ISO date + media)
        const payload = {
          id: announcement.id,
          message: announcement.message || undefined,
          severity: announcement.severity as "info" | "danger",
          expiresAt: new Date(announcement.expiresAt).toISOString(),
          active: Boolean((announcement as any).active ?? true),
          media: (announcement as any).media ?? [],
        };

        const socketService = getSocketService();
        socketService.io.of("/telestation").to("tv").emit("announcement:new", payload);

        // return payload (not raw DB record) so client sees ISO + media
        res.status(201).json(payload);
      } catch (error) {
        console.error("Failed to create announcement:", error);
        res.status(400).json({ message: "Failed to create announcement" });
      }
    }
  );

  // -------- Team Leader routes (unchanged) --------
  app.post(
    "/api/v1/tl/agent",
    authenticateToken,
    requireRole(["TL"]),
    async (req: AuthRequest, res) => {
      try {
        const userData = insertUserSchema.parse(req.body);
        if (userData.role !== "AGENT") {
          return res.status(400).json({ message: "Can only create Agents" });
        }
        if (!req.user!.teamId) {
          return res.status(400).json({ message: "Team Leader must be assigned to a team" });
        }
        const hashedPassword = await bcrypt.hash(userData.passwordHash, 10);
        const agent = await storage.createUser({
          ...userData,
          passwordHash: hashedPassword,
          teamId: idToString(req.user!.teamId),
        });

        const { targetPoints = 1000 } = req.body;
        await storage.createAgentProfile({
          id: agent.id,
          teamId: idToString(req.user!.teamId),
          targetPoints,
          pointsMTD: 0,
          activationsMTD: 0,
          submissionsToday: 0,
          presenceToday: { present: false, dateISO: new Date().toISOString() },
        });

        res.status(201).json({
          id: agent.id,
          name: agent.name,
          email: agent.email,
          role: agent.role,
          teamId: agent.teamId,
        });
      } catch (error) {
        res.status(400).json({ message: "Failed to create Agent" });
      }
    }
  );

  app.patch(
    "/api/v1/tl/agent/:id/stats",
    authenticateToken,
    requireRole(["TL"]),
    async (req: AuthRequest, res) => {
      try {
        const { id } = req.params;
        const updates = updateAgentStatsSchema.parse(req.body);
        const reqTeamId = idToString(req.user!.teamId);

        const agentProfile = await storage.getAgentProfile(id);
        if (!agentProfile || idToString(agentProfile.teamId) !== reqTeamId) {
          return res.status(404).json({ message: "Agent not found in your team" });
        }

        const newUpdates: any = {};
        if (updates.activationsDelta !== undefined) {
          newUpdates.activationsMTD = Math.max(
            0,
            agentProfile.activationsMTD + updates.activationsDelta
          );
        }
        if (updates.submissionsDelta !== undefined) {
          newUpdates.submissionsToday = Math.max(
            0,
            agentProfile.submissionsToday + updates.submissionsDelta
          );
        }
        if (updates.pointsDelta !== undefined) {
          newUpdates.pointsMTD = Math.max(0, agentProfile.pointsMTD + updates.pointsDelta);
        }

        const updatedProfile = await storage.updateAgentProfile(id, newUpdates);

        // If activations changed, update team totals and emit
        let team;
        if (updates.activationsDelta !== undefined) {
          team = await storage.getTeam(idToString(agentProfile.teamId)!);
          if (team) {
            const newTotal = Math.max(
              0,
              team.totalActivationsMTD + updates.activationsDelta
            );
            team = await storage.updateTeam(team.id, {
              totalActivationsMTD: newTotal,
            });
          }
        }

        const io = getSocketService().io.of("/telestation");
        const payloadAgent = {
          agentId: id,
          activationsMTD: updatedProfile.activationsMTD,
          submissionsToday: updatedProfile.submissionsToday,
          pointsMTD: updatedProfile.pointsMTD,
          targetPoints: updatedProfile.targetPoints,
        };

        io.to("tv").emit("agent:update", payloadAgent);
        if (req.user!.teamId)
          io.to(`team:${req.user!.teamId}`).emit("agent:update", payloadAgent);

        if (team) {
          io.to("tv").emit("team:update", {
            teamId: team.id,
            totalActivationsMTD: team.totalActivationsMTD,
            targetActivations: team.targetActivations,
          });
        }

        io.emit("leaderboard:refresh");

        res.json(updatedProfile);
      } catch (error) {
        res.status(400).json({ message: "Failed to update agent stats" });
      }
    }
  );

  app.patch(
    "/api/v1/tl/agent/:id/presence",
    authenticateToken,
    requireRole(["TL"]),
    async (req: AuthRequest, res) => {
      try {
        const { id } = req.params;
        const { present } = updatePresenceSchema.parse(req.body);

        const agentProfile = await storage.getAgentProfile(id);
        const reqTeamId = idToString(req.user!.teamId);

        if (!agentProfile || idToString(agentProfile.teamId) !== reqTeamId) {
          return res.status(404).json({ message: "Agent not found in your team" });
        }

        const dateISO = new Date().toISOString();
        const updatedProfile = await storage.updateAgentProfile(id, {
          presenceToday: { present, dateISO },
        });

        res.json(updatedProfile);
      } catch (error) {
        res.status(400).json({ message: "Failed to update agent presence" });
      }
    }
  );

  app.get(
    "/api/v1/tl/team",
    authenticateToken,
    requireRole(["TL"]),
    async (req: AuthRequest, res) => {
      try {
        if (!req.user!.teamId) {
          return res.status(400).json({ message: "Team Leader not assigned to a team" });
        }
        const teamIdStr = idToString(req.user!.teamId)!;
        const team = await storage.getTeam(teamIdStr);
        const agents = await storage.getAgentsByTeam(teamIdStr);
        res.json({ team, agents });
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch team data" });
      }
    }
  );

  return httpServer;
}
