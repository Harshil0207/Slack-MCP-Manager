export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export type WorkspacePermission = 'read' | 'search' | 'write' | 'delete' | 'admin';

export const ROLE_DEFAULT_PERMISSIONS: Record<WorkspaceRole, WorkspacePermission[]> = {
  OWNER: ['read', 'search', 'write', 'delete', 'admin'],
  ADMIN: ['read', 'search', 'write', 'delete', 'admin'],
  MEMBER: ['read', 'search', 'write'],
  VIEWER: ['read', 'search'],
};

export interface WorkspaceSummary {
  id: string;
  teamId: string;
  teamName: string;
  teamDomain: string | null;
  iconUrl: string | null;
  isActive: boolean;
  healthStatus: string;
  lastHealthCheckAt: string | null;
  botScopes: string[];
  userScopes: string[];
  isRevoked: boolean;
  role: WorkspaceRole;
  permissions: WorkspacePermission[];
  createdAt: string;
  updatedAt: string;
}

export interface NormalizedSlackMessage {
  workspaceId: string;
  workspaceName: string;
  teamId: string;
  channelId: string;
  channelName: string | null;
  userId: string | null;
  username: string | null;
  text: string;
  ts: string;
  threadTs: string | null;
  permalink: string | null;
}

export interface WorkspaceExecutionError {
  workspaceId: string;
  workspaceName: string;
  code: string;
  message: string;
}

export interface MultiWorkspaceResult<T> {
  results: T[];
  errors: WorkspaceExecutionError[];
  queriedWorkspaces: number;
  succeededWorkspaces: number;
  failedWorkspaces: number;
}
