import { z } from 'zod';

// Auth schemas
export const RegisterSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(100),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Workspace REST schemas
export const UpdateWorkspaceStatusSchema = z.object({
  isActive: z.boolean(),
});

export const UpdateMemberPermissionsSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']),
  permissions: z.array(z.enum(['read', 'search', 'write', 'delete', 'admin'])).optional(),
});

// Search REST schemas
export const SingleWorkspaceSearchSchema = z.object({
  workspaceId: z.string().uuid(),
  query: z.string().min(1).max(500),
  channel: z.string().optional(),
  user: z.string().optional(),
  after: z.string().optional(),
  before: z.string().optional(),
  count: z.number().int().min(1).max(100).default(20),
  page: z.number().int().min(1).max(100).default(1),
});

export const MultiWorkspaceSearchSchema = z.object({
  workspaceIds: z.array(z.string().uuid()).optional(),
  query: z.string().min(1).max(500),
  channel: z.string().optional(),
  user: z.string().optional(),
  after: z.string().optional(),
  before: z.string().optional(),
  count: z.number().int().min(1).max(50).default(20),
});

// MCP Tool Input Schemas (all 21 tools)
export const McpListWorkspacesSchema = z.object({
  include_inactive: z.boolean().optional().default(false),
});

export const McpWorkspaceIdSchema = z.object({
  workspace_id: z.string().uuid().describe('Target workspace UUID'),
});

export const McpConnectWorkspaceSchema = z.object({
  label: z.string().max(100).optional().describe('Optional label for the connection prompt'),
});

export const McpDisconnectWorkspaceSchema = z.object({
  workspace_id: z.string().uuid().describe('Target workspace UUID'),
  confirm: z.literal(true).describe('Must be true to confirm workspace disconnection'),
});

export const McpListChannelsSchema = z.object({
  workspace_id: z.string().uuid(),
  types: z.string().optional().default('public_channel,private_channel'),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(200).optional().default(100),
});

export const McpChannelIdSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
});

export const McpReadChannelHistorySchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  oldest: z.string().optional(),
  latest: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional().default(25),
});

export const McpListChannelMembersSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(200).optional().default(100),
});

export const McpSearchMessagesSchema = z.object({
  workspace_id: z.string().uuid(),
  query: z.string().min(1).max(500),
  channel: z.string().optional(),
  user: z.string().optional(),
  after: z.string().optional(),
  before: z.string().optional(),
  count: z.number().int().min(1).max(100).optional().default(20),
  page: z.number().int().min(1).max(100).optional().default(1),
});

export const McpSearchAllWorkspacesSchema = z.object({
  query: z.string().min(1).max(500),
  workspace_ids: z.array(z.string().uuid()).optional(),
  channel: z.string().optional(),
  user: z.string().optional(),
  after: z.string().optional(),
  before: z.string().optional(),
  count: z.number().int().min(1).max(50).optional().default(20),
});

export const McpGetMessageDetailsSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  ts: z.string().min(1),
});

export const McpGetThreadRepliesSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  thread_ts: z.string().min(1),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional().default(50),
});

export const McpSendMessageSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  text: z.string().min(1).max(40000),
  idempotency_key: z.string().max(128).optional(),
});

export const McpReplyToThreadSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  thread_ts: z.string().min(1),
  text: z.string().min(1).max(40000),
  idempotency_key: z.string().max(128).optional(),
});

export const McpEditMessageSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  ts: z.string().min(1),
  text: z.string().min(1).max(40000),
});

export const McpDeleteMessageSchema = z.object({
  workspace_id: z.string().uuid(),
  channel_id: z.string().min(1),
  ts: z.string().min(1),
  confirm: z.literal(true).describe('Must be true to confirm message deletion'),
});

export const McpSearchUsersSchema = z.object({
  workspace_id: z.string().uuid(),
  query: z.string().min(1).max(100),
});

export const McpGetUserInfoSchema = z.object({
  workspace_id: z.string().uuid(),
  user_id: z.string().min(1),
});

export const McpGetWorkspaceActivitySchema = z.object({
  workspace_id: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(100).optional().default(25),
});

export const McpGetConnectionStatusSchema = z.object({
  workspace_id: z.string().uuid().optional(),
});

export const McpGetUsageSchema = z.object({
  days: z.number().int().min(1).max(90).optional().default(7),
});
