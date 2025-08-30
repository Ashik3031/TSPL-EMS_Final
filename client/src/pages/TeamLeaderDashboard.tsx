import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { 
  createAgent, 
  updateAgentStats, 
  updateAgentPresence, 
  getTeamData,
  type Agent,
  type Team 
} from "@/services/api";
import { useSocket } from "@/hooks/useSocket";
import { getCurrentUser } from "@/services/api";



const agentSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  targetPoints: z.number().min(1, "Target points must be at least 1"),
  avatarUrl: z.string().url().optional().or(z.literal("")),
});

const statsUpdateSchema = z.object({
  activationsDelta: z.number().optional(),
  submissionsDelta: z.number().optional(),
  pointsDelta: z.number().optional(),
});

type AgentForm = z.infer<typeof agentSchema>;
type StatsUpdateForm = z.infer<typeof statsUpdateSchema>;

export default function TeamLeaderDashboard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"team" | "agents" | "updates">("team");
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);

  
  // Connect to Socket.IO for real-time updates
  
  const { data: teamData, isLoading } = useQuery({
    queryKey: ["/api/v1/tl/team"],
    queryFn: getTeamData,
    refetchInterval: 30000,
  });
  
  const { data: me, isLoading: isLoadingMe } = useQuery({
    queryKey: ["/api/v1/auth/me"],
    queryFn: getCurrentUser,
  });
  const teamId = me?.user.teamId; //lunu
  const { emit } = useSocket({ room: teamId ? `team:${teamId}` : "team", requireAuth: true });

  const agentForm = useForm<AgentForm>({
    resolver: zodResolver(agentSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      targetPoints: 1000,
      avatarUrl: "",
    },
  });

  const statsForm = useForm<StatsUpdateForm>({
    resolver: zodResolver(statsUpdateSchema),
    defaultValues: {
      activationsDelta: 0,
      submissionsDelta: 0,
      pointsDelta: 0,
    },
  });



  const createAgentMutation = useMutation({
    mutationFn: (data: AgentForm) =>
      createAgent({
        ...data,
        role: "AGENT" as const,
        passwordHash: data.password,
        avatarUrl: data.avatarUrl || undefined,
        targetPoints: data.targetPoints,
        teamId: teamId!,
      }),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Agent created successfully",
      });
      agentForm.reset();
      queryClient.invalidateQueries({ queryKey: ["/api/v1/tl/team"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create agent",
        variant: "destructive",
      });
    },
  });

  type StatsUpdatePayload = StatsUpdateForm & { teamId: string }; //lunu


  const updateStatsMutation = useMutation({
    mutationFn: ({ agentId, stats }: { agentId: string; stats: StatsUpdatePayload  }) => //edited
      updateAgentStats(agentId, stats),
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Agent stats updated successfully",
      });
      statsForm.reset();
      setSelectedAgent(null);
      queryClient.invalidateQueries({ queryKey: ["/api/v1/tl/team"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update agent stats",
        variant: "destructive",
      });
    },
  });

  const updatePresenceMutation = useMutation({  //edited
    mutationFn: ({ agentId, present,teamId  }: { agentId: string; present: boolean; teamId: string  }) =>
      updateAgentPresence(agentId, present,teamId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/tl/team"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update presence",
        variant: "destructive",
      });
    },
  });

  const handlePresenceToggle = (agent: Agent, present: boolean) => {
  if (!teamId) return;
  updatePresenceMutation.mutate({ agentId: agent.id, present, teamId });
  emit("presence:set", { agentId: agent.id, present, teamId });
};  

  const onCreateAgent = (data: AgentForm) => {
    createAgentMutation.mutate(data);
  };

const onUpdateStats = (data: StatsUpdateForm) => {
  if (!selectedAgent || !teamId) return;
  updateStatsMutation.mutate({
    agentId: selectedAgent.id,
    stats: { ...data, teamId },
  });
  emit("agent:stats:update", { agentId: selectedAgent.id, teamId, ...data });
};

if (isLoading) {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
    </div>
  );
}

if (!teamId) {
  return (
    <div className="min-h-screen flex items-center justify-center text-red-600">
      Team not found for this user.
    </div>
  );
}
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Team Leader Dashboard</h1>
          <p className="text-gray-600">Manage your team and track performance</p>
          {teamData?.team && (
            <div className="mt-2 text-sm text-gray-500">
              Team: {teamData.team.name} | Target: {teamData.team.targetActivations} activations | 
              Current: {teamData.team.totalActivationsMTD} activations
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6">
          <nav className="flex space-x-8">
            <button
              onClick={() => setActiveTab("team")}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === "team"
                  ? "border-primary text-primary"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              Team Overview
            </button>
            <button
              onClick={() => setActiveTab("agents")}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === "agents"
                  ? "border-primary text-primary"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              Create Agent
            </button>
            <button
              onClick={() => setActiveTab("updates")}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === "updates"
                  ? "border-primary text-primary"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              Update Stats
            </button>
          </nav>
        </div>

        {/* Tab Content */}
        {activeTab === "team" && (
          <div className="space-y-6">
            {/* Team Performance Card */}
            {teamData?.team && (
              <Card>
                <CardHeader>
                  <CardTitle>Team Performance</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-sm font-medium text-gray-500">Target Activations</p>
                      <p className="text-2xl font-bold text-gray-900">{teamData.team.targetActivations}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500">Current Activations</p>
                      <p className="text-2xl font-bold text-blue-600">{teamData.team.totalActivationsMTD}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500">Progress</p>
                      <p className="text-2xl font-bold text-green-600">
                        {teamData.team.targetActivations > 0 
                          ? Math.round((teamData.team.totalActivationsMTD / teamData.team.targetActivations) * 100)
                          : 0}%
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-500">Team Members</p>
                      <p className="text-2xl font-bold text-gray-900">{teamData.agents?.length || 0}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Agents Table */}
            <Card>
              <CardHeader>
                <CardTitle>Team Members</CardTitle>
                <CardDescription>Manage agent presence and view performance</CardDescription>
              </CardHeader>
              <CardContent>
                {teamData?.agents && teamData.agents.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Agent</TableHead>
                        <TableHead>Present Today</TableHead>
                        <TableHead>Points MTD</TableHead>
                        <TableHead>Activations MTD</TableHead>
                        <TableHead>Submissions Today</TableHead>
                        <TableHead>Progress</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {teamData.agents.map((agent) => (
                        <TableRow key={agent.id}>
                          <TableCell className="flex items-center space-x-3">
                            <img
                              src={agent.avatarUrl || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face"}
                              alt={agent.name}
                              className="w-8 h-8 rounded-full object-cover"
                            />
                            <span className="font-medium">{agent.name}</span>
                          </TableCell>
                          <TableCell>
                            <Switch
                              checked={agent.presenceToday.present}
                              onCheckedChange={(checked) => handlePresenceToggle(agent, checked)}
                              disabled={updatePresenceMutation.isPending}
                            />
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold">{agent.pointsMTD.toLocaleString()}</span>
                            <span className="text-gray-500"> / {agent.targetPoints.toLocaleString()}</span>
                          </TableCell>
                          <TableCell>{agent.activationsMTD}</TableCell>
                          <TableCell>{agent.submissionsToday}</TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <div className="w-16 bg-gray-200 rounded-full h-2">
                                <div
                                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                                  style={{
                                    width: `${Math.min(100, (agent.pointsMTD / agent.targetPoints) * 100)}%`
                                  }}
                                />
                              </div>
                              <span className="text-xs text-gray-500">
                                {Math.round((agent.pointsMTD / agent.targetPoints) * 100)}%
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    No agents in your team yet. Create some agents to get started.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {activeTab === "agents" && (
          <Card>
            <CardHeader>
              <CardTitle>Create New Agent</CardTitle>
              <CardDescription>Add a new agent to your team</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...agentForm}>
                <form onSubmit={agentForm.handleSubmit(onCreateAgent)} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={agentForm.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Full Name</FormLabel>
                          <FormControl>
                            <Input placeholder="Enter agent's full name" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={agentForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email Address</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="Enter email address" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={agentForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Password</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="Enter password" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={agentForm.control}
                      name="targetPoints"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Target Points</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              placeholder="1000"
                              {...field}
                              onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={agentForm.control}
                    name="avatarUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Avatar URL (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Enter avatar image URL" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <Button type="submit" disabled={createAgentMutation.isPending} className="w-full">
                    {createAgentMutation.isPending ? "Creating..." : "Create Agent"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        )}

        {activeTab === "updates" && (
          <div className="space-y-6">
            {/* Agent Selection */}
            <Card>
              <CardHeader>
                <CardTitle>Select Agent</CardTitle>
                <CardDescription>Choose an agent to update their statistics</CardDescription>
              </CardHeader>
              <CardContent>
                {teamData?.agents && teamData.agents.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {teamData.agents.map((agent) => (
                      <div
                        key={agent.id}
                        className={`p-4 border-2 rounded-lg cursor-pointer transition-all ${
                          selectedAgent?.id === agent.id
                            ? "border-primary bg-primary/5"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                        onClick={() => setSelectedAgent(agent)}
                      >
                        <div className="flex items-center space-x-3">
                          <img
                            src={agent.avatarUrl || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face"}
                            alt={agent.name}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                          <div>
                            <p className="font-semibold">{agent.name}</p>
                            <p className="text-sm text-gray-500">{agent.pointsMTD} points</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    No agents available to update
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Stats Update Form */}
            {selectedAgent && (
              <Card>
                <CardHeader>
                  <CardTitle>Update Statistics for {selectedAgent.name}</CardTitle>
                  <CardDescription>
                    Enter positive or negative values to adjust the agent's statistics
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <p className="text-sm font-medium text-gray-500">Current Points</p>
                        <p className="text-lg font-bold text-blue-600">{selectedAgent.pointsMTD}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500">Activations MTD</p>
                        <p className="text-lg font-bold text-green-600">{selectedAgent.activationsMTD}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500">Submissions Today</p>
                        <p className="text-lg font-bold text-orange-600">{selectedAgent.submissionsToday}</p>
                      </div>
                    </div>
                  </div>

                  <Form {...statsForm}>
                    <form onSubmit={statsForm.handleSubmit(onUpdateStats)} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField
                          control={statsForm.control}
                          name="pointsDelta"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Points Change</FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  placeholder="0"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={statsForm.control}
                          name="activationsDelta"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Activations Change</FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  placeholder="0"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={statsForm.control}
                          name="submissionsDelta"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Submissions Change</FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  placeholder="0"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      
                      <Button type="submit" disabled={updateStatsMutation.isPending} className="w-full">
                        {updateStatsMutation.isPending ? "Updating..." : "Update Statistics"}
                      </Button>
                    </form>
                  </Form>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
