import mongoose, { Schema, Document } from 'mongoose';
import { z } from 'zod';

/** ───────────────────────────────── Shared enums & helpers */
export type MongoId = string;
export type Role = 'ADMIN' | 'TL' | 'AGENT';
export type Severity = 'info' | 'danger';

export const roleEnum = z.enum(['ADMIN', 'TL', 'AGENT']);
export const severityEnum = z.enum(['info', 'danger']);

export type PresenceToday = { present: boolean; dateISO: string };
export type AgentStatsDelta = {
  activationsDelta?: number;
  submissionsDelta?: number;
  pointsDelta?: number;
};
export type TodayTotals = { submissionsToday: number; activationsMTD: number };

/** Common toJSON transform so lean docs and model docs serialize with id (string) */
function applyBaseToJSON(schema: Schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret) {
      ret.id = ret._id?.toString?.();
      delete ret._id;
      return ret;
    },
  });
}

/** ───────────────────────────────── Mongoose Schemas */
// User Schema
const userSchema = new Schema(
  {
    role: { type: String, enum: ['ADMIN', 'TL', 'AGENT'], required: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
applyBaseToJSON(userSchema);

// Team Schema
const teamSchema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    tlId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetActivations: { type: Number, default: 0 },
    totalActivationsMTD: { type: Number, default: 0 },
  },
  { timestamps: true }
);
applyBaseToJSON(teamSchema);

// Agent Profile Schema
const agentProfileSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, ref: 'User' },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', required: true },
    targetPoints: { type: Number, default: 0 },
    pointsMTD: { type: Number, default: 0 },
    activationsMTD: { type: Number, default: 0 },
    submissionsToday: { type: Number, default: 0 },
    presenceToday: {
      present: { type: Boolean, default: false },
      dateISO: { type: String, default: () => new Date().toISOString() },
    },
  },
  { timestamps: true }
);
applyBaseToJSON(agentProfileSchema);

/** Media subdocument for announcements */
const mediaItemSchema = new Schema(
  {
    type: { type: String, enum: ['image', 'video', 'audio'], required: true },
    url: { type: String, required: true },
    alt: { type: String },
    poster: { type: String },     // for videos
    autoplay: { type: Boolean },
    loop: { type: Boolean },
    muted: { type: Boolean },     // mostly for video autoplay
    controls: { type: Boolean },  // usually true for audio
  },
  { _id: false }
);

// Announcement Schema
const announcementSchema = new Schema(
  {
    message: { type: String, default: '' }, // not required → supports media-only announcements
    severity: { type: String, enum: ['info', 'danger'], required: true, default: 'info' },
    expiresAt: { type: Date, required: true },
    active: { type: Boolean, default: true },
    media: { type: [mediaItemSchema], default: [] }, // NEW
  },
  { timestamps: true }
);
announcementSchema.index({ active: 1, expiresAt: 1 });
applyBaseToJSON(announcementSchema);

/** ───────────────────────────────── TS Document interfaces */
export interface IUser extends Document {
  id?: string;
  _id: mongoose.Types.ObjectId;
  role: Role;
  name: string;
  email: string;
  passwordHash: string;
  avatarUrl?: string;
  teamId?: mongoose.Types.ObjectId | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITeam extends Document {
  id?: string;
  _id: mongoose.Types.ObjectId;
  name: string;
  tlId: mongoose.Types.ObjectId;
  targetActivations: number;
  totalActivationsMTD: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAgentProfile extends Document {
  id?: string;
  _id: mongoose.Types.ObjectId;
  teamId: mongoose.Types.ObjectId;
  targetPoints: number;
  pointsMTD: number;
  activationsMTD: number;
  submissionsToday: number;
  presenceToday: PresenceToday;
  createdAt: Date;
  updatedAt: Date;
}

/** Media TS type */
export type MediaItem = {
  type: 'image' | 'video' | 'audio';
  url: string;
  alt?: string;
  poster?: string;
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
};

export interface IAnnouncement extends Document {
  id?: string;
  _id: mongoose.Types.ObjectId;
  message: string;         // may be empty string
  severity: Severity;
  expiresAt: Date;
  active: boolean;
  media?: MediaItem[];     // NEW
  createdAt: Date;
  updatedAt: Date;
}

/** ───────────────────────────────── Models */
export const User = mongoose.model<IUser>('User', userSchema);
export const Team = mongoose.model<ITeam>('Team', teamSchema);
export const AgentProfile = mongoose.model<IAgentProfile>('AgentProfile', agentProfileSchema);
export const Announcement = mongoose.model<IAnnouncement>('Announcement', announcementSchema);

/** ───────────────────────────────── Validation Schemas (Zod) */
// Reusable media item Zod schema
export const mediaItemZ = z.object({
  type: z.enum(['image', 'video', 'audio']),
  url: z.string().url('Provide a valid URL'),
  alt: z.string().optional(),
  poster: z.string().url('Poster must be a valid URL').optional(),
  autoplay: z.boolean().optional(),
  loop: z.boolean().optional(),
  muted: z.boolean().optional(),
  controls: z.boolean().optional(),
});

// Inserts
export const insertUserSchema = z.object({
  role: roleEnum,
  name: z.string(),
  email: z.string().email(),
  passwordHash: z.string(),
  avatarUrl: z.string().optional(),
  teamId: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const insertTeamSchema = z.object({
  name: z.string(),
  tlId: z.string(),
  targetActivations: z.number().optional(),
});

export const insertAgentProfileSchema = z.object({
  id: z.string(), // maps to _id in Mongo layer
  teamId: z.string(),
  targetPoints: z.number().optional(),
  pointsMTD: z.number().optional(),
  activationsMTD: z.number().optional(),
  submissionsToday: z.number().optional(),
  presenceToday: z
    .object({
      present: z.boolean(),
      dateISO: z.string(),
    })
    .optional(),
});

/**
 * DB insert shape for announcements.
 * - Accepts Date or ISO for expiresAt
 * - message optional (defaults to '')
 * - media optional
 */
export const insertAnnouncementSchema = z.object({
  message: z.string().optional().transform((v) => (v ?? '').trim()),
  severity: severityEnum.default('info'),
  expiresAt: z.preprocess(
    (v) => (v instanceof Date ? v : new Date(String(v))),
    z.date()
  ),
  active: z.boolean().optional(),
  media: z.array(mediaItemZ).optional(),
});

// Auth & updates
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const updateAgentStatsSchema = z.object({
  activationsDelta: z.number().optional(),
  submissionsDelta: z.number().optional(),
  pointsDelta: z.number().optional(),
});

export const updatePresenceSchema = z.object({
  present: z.boolean(),
});

/**
 * Admin create announcement (TTL path used by your route):
 * - Either message OR at least one media item is required.
 */
export const createAnnouncementSchema = z
  .object({
    message: z.string().optional().transform((v) => (v ?? '').trim()),
    severity: severityEnum.default('info'),
    ttl: z.number().int().positive(), // seconds
    media: z.array(mediaItemZ).optional(),
  })
  .refine(
    (v) => (v.message && v.message.length > 0) || (v.media && v.media.length > 0),
    { message: 'Provide a message or at least one media item.', path: ['message'] }
  );

/** Optional shared schema+type for TL-with-Team */
export const createTlWithTeamSchema = z.object({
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
export type CreateTlWithTeamInput = z.infer<typeof createTlWithTeamSchema>;

/** ───────────────────────────────── Insert types */
export type InsertUser = z.infer<typeof insertUserSchema>;
export type UserDoc = IUser;
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type TeamDoc = ITeam;
export type InsertAgentProfile = z.infer<typeof insertAgentProfileSchema>;
export type AgentProfileDoc = IAgentProfile;
export type InsertAnnouncement = z.infer<typeof insertAnnouncementSchema>;
export type AnnouncementDoc = IAnnouncement;
export type LoginCredentials = z.infer<typeof loginSchema>;
export type UpdateAgentStats = z.infer<typeof updateAgentStatsSchema>;
export type UpdatePresence = z.infer<typeof updatePresenceSchema>;
export type CreateAnnouncement = z.infer<typeof createAnnouncementSchema>;
export type CreateTlWithTeam = CreateTlWithTeamInput;

/** Back-compat exports if you already import these names elsewhere */
export type User = IUser;
export type Team = ITeam;
export type AgentProfile = IAgentProfile;
export type Announcement = IAnnouncement;
export type MediaItemZ = z.infer<typeof mediaItemZ>;
