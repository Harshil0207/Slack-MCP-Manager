export interface McpToolMeta {
  name: string;
  category: 'Workspace' | 'Channel' | 'Message' | 'User' | 'Monitoring';
  description: string;
  requiredPermission: string;
}

export const MCP_TOOL_CATALOG: McpToolMeta[] = [
  {
    name: 'list_workspaces',
    category: 'Workspace',
    description: 'Returns all Slack workspaces the authenticated user is authorized to access.',
    requiredPermission: 'read',
  },
  {
    name: 'get_workspace_info',
    category: 'Workspace',
    description: 'Returns detailed information, granted scopes, and health for a selected workspace.',
    requiredPermission: 'read',
  },
  {
    name: 'connect_workspace',
    category: 'Workspace',
    description: 'Generates a secure Slack OAuth v2 authorization URL to connect a new workspace.',
    requiredPermission: 'admin',
  },
  {
    name: 'disconnect_workspace',
    category: 'Workspace',
    description: 'Disconnects an authorized workspace and deletes stored credentials after confirmation.',
    requiredPermission: 'admin',
  },
  {
    name: 'list_channels',
    category: 'Channel',
    description: 'Retrieves accessible public and private channels in a selected workspace.',
    requiredPermission: 'read',
  },
  {
    name: 'get_channel_info',
    category: 'Channel',
    description: 'Retrieves detailed metadata for a specific Slack channel.',
    requiredPermission: 'read',
  },
  {
    name: 'read_channel_history',
    category: 'Channel',
    description: 'Retrieves recent messages from a selected Slack channel.',
    requiredPermission: 'read',
  },
  {
    name: 'list_channel_members',
    category: 'Channel',
    description: 'Retrieves member user IDs of a selected Slack channel.',
    requiredPermission: 'read',
  },
  {
    name: 'search_messages',
    category: 'Message',
    description: 'Searches messages within a single selected Slack workspace.',
    requiredPermission: 'search',
  },
  {
    name: 'search_all_workspaces',
    category: 'Message',
    description: 'Searches messages concurrently across selected or all authorized Slack workspaces.',
    requiredPermission: 'search',
  },
  {
    name: 'get_message_details',
    category: 'Message',
    description: 'Retrieves a specific Slack message and its permalink.',
    requiredPermission: 'read',
  },
  {
    name: 'get_thread_replies',
    category: 'Message',
    description: 'Retrieves replies in a message thread.',
    requiredPermission: 'read',
  },
  {
    name: 'send_message',
    category: 'Message',
    description: 'Sends a message to a selected channel in a specific workspace.',
    requiredPermission: 'write',
  },
  {
    name: 'reply_to_thread',
    category: 'Message',
    description: 'Sends a reply to an existing thread in a selected workspace.',
    requiredPermission: 'write',
  },
  {
    name: 'edit_message',
    category: 'Message',
    description: 'Edits an authorized Slack message in a selected workspace.',
    requiredPermission: 'write',
  },
  {
    name: 'delete_message',
    category: 'Message',
    description: 'Deletes an authorized Slack message after explicit confirmation.',
    requiredPermission: 'delete',
  },
  {
    name: 'search_users',
    category: 'User',
    description: 'Searches for users by name or email in a selected workspace.',
    requiredPermission: 'read',
  },
  {
    name: 'get_user_info',
    category: 'User',
    description: 'Retrieves profile details for a user in a selected workspace.',
    requiredPermission: 'read',
  },
  {
    name: 'get_workspace_activity',
    category: 'Monitoring',
    description: 'Retrieves recent audit activity across workspaces.',
    requiredPermission: 'read',
  },
  {
    name: 'get_connection_status',
    category: 'Monitoring',
    description: 'Checks live connection and health status for one or all workspaces.',
    requiredPermission: 'read',
  },
  {
    name: 'get_mcp_usage',
    category: 'Monitoring',
    description: 'Returns MCP tool execution statistics and latency metrics.',
    requiredPermission: 'read',
  },
];
