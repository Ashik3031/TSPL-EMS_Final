// src/pages/AdminDashboard.tsx
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import {
  createTeamLeader,
  createAnnouncement,
  updateTeamTarget,
  getLeaderboardSummary,
  createTlWithTeam,
} from "@/services/api";
import { useSocket } from "@/hooks/useSocket";

// ----- TL + Team schema (unchanged) -----
const tlWithTeamSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  avatarUrl: z.string().url().optional().or(z.literal("")),
  teamName: z.string().trim().min(2, "Team name is required"),
  targetActivations: z.coerce.number().int().min(0).default(0),
});

// ----- Announcement (with media) -----
const mediaItemSchema = z.object({
  type: z.enum(["image", "video", "audio"]),
  url: z.string().url("Provide a valid URL"),
  alt: z.string().optional(), // a11y/label, most useful for images
  poster: z.string().url("Poster must be a valid URL").optional(), // for videos
  autoplay: z.boolean().optional(),
  loop: z.boolean().optional(),
  muted: z.boolean().optional(), // mostly for video autoplay
  controls: z.boolean().optional(),
});

const announcementSchema = z
  .object({
    message: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim()), // allow empty but trim
    severity: z.enum(["info", "danger"]),
    ttl: z.coerce.number().int().min(60, "TTL must be at least 60 seconds"),
    media: z.array(mediaItemSchema).optional(),
  })
  .refine(
    (v) => (v.message && v.message.length > 0) || (v.media && v.media.length > 0),
    {
      message: "Provide a message or at least one media item.",
      path: ["message"],
    }
  );

type TLWithTeamForm = z.infer<typeof tlWithTeamSchema>;
type AnnouncementForm = z.infer<typeof announcementSchema>;

export default function AdminDashboard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"overview" | "tl" | "announcements">(
    "overview"
  );

  // Connect to Socket.IO for real-time updates
  useSocket({ room: "admin", requireAuth: true });

  const { data: performanceData } = useQuery({
    queryKey: ["/api/v1/leaderboard/summary"],
    queryFn: getLeaderboardSummary,
    refetchInterval: 30000,
  });

  // ----- TL + Team form -----
  const tlForm = useForm<TLWithTeamForm>({
    resolver: zodResolver(tlWithTeamSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      avatarUrl: "",
      teamName: "",
      targetActivations: 0,
    },
  });

  // ----- Announcement form (with media[]) -----
  const announcementForm = useForm<AnnouncementForm>({
    resolver: zodResolver(announcementSchema),
    defaultValues: {
      message: "",
      severity: "info",
      ttl: 300, // 5 min
      media: [],
    },
  });

  const {
    fields: mediaFields,
    append: mediaAppend,
    remove: mediaRemove,
  } = useFieldArray({
    control: announcementForm.control,
    name: "media",
  });

  // ----- Mutations -----
  const createTLMutation = useMutation({
    mutationFn: (data: TLWithTeamForm) =>
      createTlWithTeam({
        tl: {
          name: data.name,
          email: data.email,
          password: data.password, // plain; server hashes
          avatarUrl: data.avatarUrl || undefined,
        },
        team: {
          name: data.teamName,
          targetActivations: data.targetActivations || 0,
        },
      }),
    onSuccess: (res) => {
      toast({
        title: "Success",
        description: `Created TL ${res.tl.name} and team ${res.team.name}`,
      });
      tlForm.reset();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create TL & Team",
        variant: "destructive",
      });
    },
  });

  const createAnnouncementMutation = useMutation({
    mutationFn: createAnnouncement, // now supports media[]
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Announcement created successfully",
      });
      announcementForm.reset({
        message: "",
        severity: "info",
        ttl: 300,
        media: [],
      });
      queryClient.invalidateQueries({ queryKey: ["/api/v1/announcements"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create announcement",
        variant: "destructive",
      });
    },
  });

  const onCreateTL = (data: TLWithTeamForm) => createTLMutation.mutate(data);
  const onCreateAnnouncement = (data: AnnouncementForm) =>
    createAnnouncementMutation.mutate(data);

  // ----- UI -----
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-gray-600">
            Manage teams, leaders, and system announcements
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6">
          <nav className="flex space-x-8">
            {(["overview", "tl", "announcements"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab
                    ? "border-primary text-primary"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                {tab === "overview"
                  ? "Overview"
                  : tab === "tl"
                  ? "Team Leaders"
                  : "Announcements"}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Top Agent</CardTitle>
              </CardHeader>
              <CardContent>
                {performanceData?.topAgent ? (
                  <div>
                    <p className="font-semibold">{performanceData.topAgent.name}</p>
                    <p className="text-sm text-gray-600">
                      {performanceData.topAgent.pointsMTD} points
                    </p>
                  </div>
                ) : (
                  <p className="text-gray-400">No data available</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Team</CardTitle>
              </CardHeader>
              <CardContent>
                {performanceData?.topTeam ? (
                  <div>
                    <p className="font-semibold">{performanceData.topTeam.name}</p>
                    <p className="text-sm text-gray-600">
                      {performanceData.topTeam.activationsMTD} activations
                    </p>
                  </div>
                ) : (
                  <p className="text-gray-400">No data available</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Today's Totals</CardTitle>
              </CardHeader>
              <CardContent>
                {performanceData?.totals ? (
                  <div>
                    <p className="text-sm">
                      Submissions: {performanceData.totals.submissionsToday}
                    </p>
                    <p className="text-sm">
                      Activations: {performanceData.totals.activationsMTD}
                    </p>
                  </div>
                ) : (
                  <p className="text-gray-400">No data available</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {activeTab === "tl" && (
          <Card>
            <CardHeader>
              <CardTitle>Create Team Leader + Team</CardTitle>
              <CardDescription>Create a TL and their team in one step</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...tlForm}>
                <form
                  onSubmit={tlForm.handleSubmit(onCreateTL)}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  {/* TL Fields */}
                  <div className="md:col-span-2">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Team Leader
                    </h3>
                  </div>

                  <FormField
                    control={tlForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Aisha Khan" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={tlForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="aisha@company.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={tlForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem className="md:col-span-1">
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Secret#123" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={tlForm.control}
                    name="avatarUrl"
                    render={({ field }) => (
                      <FormItem className="md:col-span-1">
                        <FormLabel>Avatar URL (optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="https://..." {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Team Fields */}
                  <div className="md:col-span-2 pt-2">
                    <h3 className="text-sm font-semibold text-muted-foreground">Team</h3>
                  </div>

                  <FormField
                    control={tlForm.control}
                    name="teamName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Team Name</FormLabel>
                        <FormControl>
                          <Input placeholder="FNE" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={tlForm.control}
                    name="targetActivations"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Target Activations</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="50"
                            value={field.value}
                            onChange={(e) =>
                              field.onChange(Number(e.target.value || 0))
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="md:col-span-2">
                    <Button
                      type="submit"
                      disabled={createTLMutation.isPending}
                      className="w-full md:w-auto"
                    >
                      {createTLMutation.isPending ? "Creating..." : "Create TL + Team"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        )}

        {activeTab === "announcements" && (
          <Card>
            <CardHeader>
              <CardTitle>Create Announcement</CardTitle>
              <CardDescription>
                Broadcast a message, image, video, or voice clip to all TV displays
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...announcementForm}>
                <form
                  onSubmit={announcementForm.handleSubmit(onCreateAnnouncement)}
                  className="space-y-6"
                >
                  <FormField
                    control={announcementForm.control}
                    name="message"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Message (optional if you add media)</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Enter announcement message"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <FormField
                      control={announcementForm.control}
                      name="severity"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Severity</FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select severity" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="info">Info</SelectItem>
                              <SelectItem value="danger">Danger</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={announcementForm.control}
                      name="ttl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Duration (seconds)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="300"
                              value={field.value}
                              onChange={(e) =>
                                field.onChange(parseInt(e.target.value) || 0)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {/* Media attachments */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-muted-foreground">
                        Media Attachments (optional)
                      </h3>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          mediaAppend({
                            type: "image",
                            url: "",
                            autoplay: undefined,
                            loop: undefined,
                            muted: undefined,
                            controls: undefined,
                          })
                        }
                      >
                        + Add Attachment
                      </Button>
                    </div>

                    {mediaFields.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        Add an image, video, or audio clip to display on TVs.
                      </p>
                    )}

                    {mediaFields.map((fieldItem, index) => {
                      const type = announcementForm.watch(
                        `media.${index}.type`
                      ) as "image" | "video" | "audio" | undefined;

                      return (
                        <div
                          key={fieldItem.id}
                          className="rounded-lg border p-4 space-y-3 bg-white"
                        >
                          <div className="flex items-center justify-between">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
                              {/* Type */}
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.type`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Type</FormLabel>
                                    <Select
                                      onValueChange={field.onChange}
                                      defaultValue={field.value}
                                    >
                                      <FormControl>
                                        <SelectTrigger>
                                          <SelectValue placeholder="Select type" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="image">Image</SelectItem>
                                        <SelectItem value="video">Video</SelectItem>
                                        <SelectItem value="audio">Audio</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />

                              {/* URL */}
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.url`}
                                render={({ field }) => (
                                  <FormItem className="md:col-span-2">
                                    <FormLabel>URL</FormLabel>
                                    <FormControl>
                                      <Input placeholder="https://cdn.example.com/asset" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>
                          </div>

                          {/* Conditional fields */}
                          {type === "image" && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.alt`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Alt (optional)</FormLabel>
                                    <FormControl>
                                      <Input placeholder="Banner alt text" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>
                          )}

                          {type === "video" && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.poster`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Poster (optional)</FormLabel>
                                    <FormControl>
                                      <Input placeholder="https://.../poster.jpg" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              {/* Video autoplay options */}
                              <div className="grid grid-cols-2 gap-3">
                                <FormField
                                  control={announcementForm.control}
                                  name={`media.${index}.autoplay`}
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Autoplay</FormLabel>
                                      <FormControl>
                                        <input
                                          type="checkbox"
                                          checked={!!field.value}
                                          onChange={(e) => field.onChange(e.target.checked)}
                                        />
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={announcementForm.control}
                                  name={`media.${index}.loop`}
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Loop</FormLabel>
                                      <FormControl>
                                        <input
                                          type="checkbox"
                                          checked={!!field.value}
                                          onChange={(e) => field.onChange(e.target.checked)}
                                        />
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={announcementForm.control}
                                  name={`media.${index}.muted`}
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Muted</FormLabel>
                                      <FormControl>
                                        <input
                                          type="checkbox"
                                          checked={!!field.value}
                                          onChange={(e) => field.onChange(e.target.checked)}
                                        />
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={announcementForm.control}
                                  name={`media.${index}.controls`}
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Controls</FormLabel>
                                      <FormControl>
                                        <input
                                          type="checkbox"
                                          checked={!!field.value}
                                          onChange={(e) => field.onChange(e.target.checked)}
                                        />
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </div>
                          )}

                          {type === "audio" && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.autoplay`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Autoplay (may be blocked by browser)</FormLabel>
                                    <FormControl>
                                      <input
                                        type="checkbox"
                                        checked={!!field.value}
                                        onChange={(e) => field.onChange(e.target.checked)}
                                      />
                                    </FormControl>
                                  </FormItem>
                                )}
                              />
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.controls`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Show Controls</FormLabel>
                                    <FormControl>
                                      <input
                                        type="checkbox"
                                        checked={field.value ?? true}
                                        onChange={(e) => field.onChange(e.target.checked)}
                                      />
                                    </FormControl>
                                  </FormItem>
                                )}
                              />
                              <FormField
                                control={announcementForm.control}
                                name={`media.${index}.loop`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Loop</FormLabel>
                                    <FormControl>
                                      <input
                                        type="checkbox"
                                        checked={!!field.value}
                                        onChange={(e) => field.onChange(e.target.checked)}
                                      />
                                    </FormControl>
                                  </FormItem>
                                )}
                              />
                            </div>
                          )}

                          <div className="flex justify-end">
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={() => mediaRemove(index)}
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="submit"
                      disabled={createAnnouncementMutation.isPending}
                    >
                      {createAnnouncementMutation.isPending
                        ? "Creating..."
                        : "Create Announcement"}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      Tip: Video autoplay usually requires <b>muted</b>. Audio autoplay
                      may be blocked on some displays unless kiosk policies allow it.
                    </p>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
