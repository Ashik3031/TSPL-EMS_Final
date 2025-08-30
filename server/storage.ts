import mongoose from "mongoose";
import bcrypt from "bcrypt";
import {
  User,            // Mongoose model
  Team,            // Mongoose model
  AgentProfile,    // Mongoose model
  Announcement,    // Mongoose model
  type IUser,
  type ITeam,
  type IAgentProfile,
  type IAnnouncement,
  type InsertUser,
  type InsertTeam,
  type InsertAgentProfile,
  type InsertAnnouncement,
} from "@shared/schema";

type CreateTlWithTeamInput = {
  tl: {
    name: string;
    email: string;
    password: string;
    avatarUrl?: string;
    isActive?: boolean;
  };
  team: {
    name: string;
    targetActivations?: number;
  };
};

/** Local extension so we can accept media without changing @shared/schema immediately */
export type MediaItem = {
  type: "image" | "video" | "audio";
  url: string;
  alt?: string;
  poster?: string;      // video
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;      // mostly for video
  controls?: boolean;   // usually true for audio
};

type InsertAnnouncementExtended = InsertAnnouncement & {
  media?: MediaItem[];
};

type IAnnouncementExtended = IAnnouncement & {
  media?: MediaItem[];
};

export interface IStorage {
  // Users
  getUser(id: string): Promise<IUser | undefined>;
  getUserByEmail(email: string): Promise<IUser | undefined>;
  createUser(user: InsertUser): Promise<IUser>;
  updateUser(id: string, updates: Partial<IUser>): Promise<IUser>;

  // Teams
  getTeam(id: string): Promise<ITeam | undefined>;
  getTeams(): Promise<ITeam[]>;
  createTeam(team: InsertTeam): Promise<ITeam>;
  updateTeam(id: string, updates: Partial<ITeam>): Promise<ITeam>;
  getTeamsByTL(tlId: string): Promise<ITeam[]>;

  // 🔹 Atomic TL + Team creation
  createTlWithTeamAtomic(
    input: CreateTlWithTeamInput,
    opts?: { session?: mongoose.ClientSession }
  ): Promise<{
    tl: { id: string; name: string; email: string; role: string; teamId?: string };
    team: {
      id: string;
      name: string;
      tlId: string;
      targetActivations: number;
      totalActivationsMTD: number;
      createdAt: Date;
    };
  }>;

  // Agent Profiles
  getAgentProfile(userId: string): Promise<IAgentProfile | undefined>;
  createAgentProfile(profile: InsertAgentProfile): Promise<IAgentProfile>;
  updateAgentProfile(userId: string, updates: Partial<IAgentProfile>): Promise<IAgentProfile>;
  getAgentsByTeam(teamId: string): Promise<(IAgentProfile & { user: IUser })[]>;

  // Announcements
  getActiveAnnouncements(): Promise<IAnnouncementExtended[]>;
  createAnnouncement(announcement: InsertAnnouncementExtended): Promise<IAnnouncementExtended>;
  expireAnnouncement(id: string): Promise<void>;

  // Leaderboard queries
  getTopAgent(): Promise<(IAgentProfile & { user: IUser }) | undefined>;
  getTopTeam(): Promise<ITeam | undefined>;
  getTodayTotals(): Promise<{ submissionsToday: number; activationsMTD: number }>;
  getTeamsWithAgents(): Promise<(ITeam & { agents: (IAgentProfile & { user: IUser })[] })[]>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<IUser | undefined> {
    try {
      const user = await User.findById(id).lean<IUser>().exec();
      return user || undefined;
    } catch (error) {
      console.error("Error getting user:", error);
      return undefined;
    }
  }

  async getUserByEmail(email: string): Promise<IUser | undefined> {
    try {
      const user = await User.findOne({ email }).lean<IUser>().exec();
      return user || undefined;
    } catch (error) {
      console.error("Error getting user by email:", error);
      return undefined;
    }
  }

  async createUser(insertUser: InsertUser): Promise<IUser> {
    const doc: any = { ...insertUser };
    if (doc.teamId) doc.teamId = new mongoose.Types.ObjectId(doc.teamId);
    const user = new User(doc);
    return await user.save();
  }

  async updateUser(id: string, updates: Partial<IUser>): Promise<IUser> {
    // Support unsetting teamId when explicitly null
    const update: any = { ...updates };
    const updateOps: any = { $set: {}, $unset: {} };

    for (const [k, v] of Object.entries(update)) {
      if (k === "teamId") {
        if (v === null) updateOps.$unset.teamId = "";
        else if (v) updateOps.$set.teamId = new mongoose.Types.ObjectId(v as any);
      } else {
        updateOps.$set[k] = v;
      }
    }
    if (!Object.keys(updateOps.$unset).length) delete updateOps.$unset;

    const user = await User.findByIdAndUpdate(id, updateOps, { new: true }).exec();
    if (!user) throw new Error("User not found");
    return user;
  }

  // ───────────────────────────────── Teams

  async createTlWithTeamAtomic(
    input: CreateTlWithTeamInput,
    opts?: { session?: mongoose.ClientSession }
  ) {
    const session = opts?.session ?? undefined;

    // 1) Guard: unique email + unique team name
    const [emailExists, teamExists] = await Promise.all([
      User.findOne({ email: input.tl.email }).session(session).lean().exec(),
      Team.findOne({ name: input.team.name }).session(session).lean().exec(),
    ]);
    if (emailExists) throw new Error("Email already in use");
    if (teamExists) throw new Error("Team name already exists");

    // 2) Hash password
    const passwordHash = await bcrypt.hash(input.tl.password, 10);

    // 3) Create TL user
    const tlUser = await User.create(
      [
        {
          role: "TL",
          name: input.tl.name,
          email: input.tl.email,
          passwordHash,
          avatarUrl: input.tl.avatarUrl,
          isActive: input.tl.isActive ?? true,
        },
      ],
      { session }
    ).then((r) => r[0]);

    // 4) Create Team pointing to TL
    const team = await Team.create(
      [
        {
          name: input.team.name,
          tlId: tlUser._id,
          targetActivations: input.team.targetActivations ?? 0,
          totalActivationsMTD: 0,
        },
      ],
      { session }
    ).then((r) => r[0]);

    // 5) Back-link team on TL
    tlUser.teamId = team._id;
    await tlUser.save({ session });

    // 6) Shape response
    return {
      tl: {
        id: tlUser._id.toString(),
        name: tlUser.name,
        email: tlUser.email,
        role: tlUser.role,
        teamId: tlUser.teamId?.toString(),
      },
      team: {
        id: team._id.toString(),
        name: team.name,
        tlId: team.tlId.toString(),
        targetActivations: team.targetActivations,
        totalActivationsMTD: team.totalActivationsMTD,
        createdAt: team.createdAt,
      },
    };
  }

  async getTeam(id: string): Promise<ITeam | undefined> {
    try {
      const team = await Team.findById(id).lean<ITeam>().exec();
      return team || undefined;
    } catch (error) {
      console.error("Error getting team:", error);
      return undefined;
    }
  }

  async getTeams(): Promise<ITeam[]> {
    return await Team.find().sort({ totalActivationsMTD: -1 }).lean<ITeam[]>().exec();
  }

  async createTeam(insertTeam: InsertTeam): Promise<ITeam> {
    const doc = {
      ...insertTeam,
      tlId: new mongoose.Types.ObjectId(insertTeam.tlId),
    };
    const team = new Team(doc);
    return await team.save();
  }

  async updateTeam(id: string, updates: Partial<ITeam>): Promise<ITeam> {
    const updateData: any = { ...updates };
    if (updateData.tlId) {
      updateData.tlId = new mongoose.Types.ObjectId(updateData.tlId);
    }
    const team = await Team.findByIdAndUpdate(id, updateData, { new: true }).exec();
    if (!team) throw new Error("Team not found");
    return team;
  }

  async getTeamsByTL(tlId: string): Promise<ITeam[]> {
    return await Team.find({ tlId: new mongoose.Types.ObjectId(tlId) }).lean<ITeam[]>().exec();
  }

  // ───────────────────────────────── Agent Profiles

  async getAgentProfile(userId: string): Promise<IAgentProfile | undefined> {
    try {
      const profile = await AgentProfile.findById(userId).lean<IAgentProfile>().exec();
      return profile || undefined;
    } catch (error) {
      console.error("Error getting agent profile:", error);
      return undefined;
    }
  }

  async createAgentProfile(profile: InsertAgentProfile): Promise<IAgentProfile> {
    const doc = {
      _id: new mongoose.Types.ObjectId(profile.id),
      teamId: new mongoose.Types.ObjectId(profile.teamId),
      targetPoints: profile.targetPoints || 0,
      pointsMTD: profile.pointsMTD || 0,
      activationsMTD: profile.activationsMTD || 0,
      submissionsToday: profile.submissionsToday || 0,
      presenceToday:
        profile.presenceToday || { present: false, dateISO: new Date().toISOString() },
    };
    const agentProfile = new AgentProfile(doc);
    return await agentProfile.save();
  }

  async updateAgentProfile(userId: string, updates: Partial<IAgentProfile>): Promise<IAgentProfile> {
    const updateData: any = { ...updates };
    if (updateData.teamId) {
      updateData.teamId = new mongoose.Types.ObjectId(updateData.teamId);
    }
    const profile = await AgentProfile.findByIdAndUpdate(userId, updateData, { new: true }).exec();
    if (!profile) throw new Error("Agent profile not found");
    return profile;
  }

  async getAgentsByTeam(teamId: string): Promise<(IAgentProfile & { user: IUser })[]> {
    const profiles = await AgentProfile.find({
      teamId: new mongoose.Types.ObjectId(teamId),
    })
      .lean<IAgentProfile[]>()
      .exec();

    // Parallel user lookups for speed
    const users = await User.find({
      _id: { $in: profiles.map((p) => p._id) },
    })
      .lean<IUser[]>()
      .exec();

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    return profiles
      .map((p) => {
        const u = userMap.get(p._id.toString());
        return u ? ({ ...p, user: u } as any) : undefined;
      })
      .filter(Boolean) as any;
  }

  // ───────────────────────────────── Announcements (with media)

  async getActiveAnnouncements(): Promise<IAnnouncementExtended[]> {
    const now = new Date();
    // Ensure your Mongoose schema for Announcement includes `media: [ { type, url, ... } ]`
    return await Announcement.find({
      active: true,
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .lean<IAnnouncementExtended[]>()
      .exec();
  }

  async createAnnouncement(announcement: InsertAnnouncementExtended): Promise<IAnnouncementExtended> {
    // Pass media through as-is (Mongoose schema must have the field)
    const ann = new Announcement(announcement as any);
    return await ann.save() as unknown as IAnnouncementExtended;
  }

  async expireAnnouncement(id: string): Promise<void> {
    await Announcement.findByIdAndUpdate(id, { active: false }).exec();
  }

  // ───────────────────────────────── Leaderboard

  async getTopAgent(): Promise<(IAgentProfile & { user: IUser }) | undefined> {
    const topProfile = await AgentProfile.findOne().sort({ pointsMTD: -1 }).lean<IAgentProfile>().exec();
    if (!topProfile) return undefined;

    const user = await User.findById(topProfile._id).lean<IUser>().exec();
    if (!user) return undefined;

    return { ...topProfile, user } as any;
  }

  async getTopTeam(): Promise<ITeam | undefined> {
    const topTeam = await Team.findOne().sort({ totalActivationsMTD: -1 }).lean<ITeam>().exec();
    return topTeam || undefined;
  }

  async getTodayTotals(): Promise<{ submissionsToday: number; activationsMTD: number }> {
    const result = await AgentProfile.aggregate([
      {
        $group: {
          _id: null,
          submissionsToday: { $sum: "$submissionsToday" },
          activationsMTD: { $sum: "$activationsMTD" },
        },
      },
    ]);
    return result[0] || { submissionsToday: 0, activationsMTD: 0 };
  }

  async getTeamsWithAgents(): Promise<(ITeam & { agents: (IAgentProfile & { user: IUser })[] })[]> {
    const teams = await this.getTeams();
    const agentsByTeam = await Promise.all(
      teams.map((t) => this.getAgentsByTeam((t as any)._id.toString()))
    );
    return teams.map((t, i) => ({ ...(t as any), agents: agentsByTeam[i] }));
  }
}

export const storage = new DatabaseStorage();