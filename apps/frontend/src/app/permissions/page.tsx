'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, X } from 'lucide-react';
import type {
  WorkspacePermission,
  WorkspaceRole,
  WorkspaceSummary,
} from '@slack-mcp/shared';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, LoadingState } from '@/components/ui/primitives';

const ROLES: WorkspaceRole[] = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'];
const ALL_PERMISSIONS: { id: WorkspacePermission; label: string; desc: string }[] = [
  { id: 'read', label: 'Read', desc: 'List channels, read history & threads' },
  { id: 'search', label: 'Search', desc: 'Search messages across workspace' },
  { id: 'write', label: 'Write', desc: 'Send, reply, and edit messages' },
  { id: 'delete', label: 'Delete', desc: 'Delete messages' },
  { id: 'admin', label: 'Admin', desc: 'Connect, disable, or disconnect workspace' },
];

export default function PermissionsPage() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftRole, setDraftRole] = useState<WorkspaceRole>('OWNER');
  const [draftPerms, setDraftPerms] = useState<WorkspacePermission[]>([]);

  const { data: workspaces, isLoading } = useQuery({
    queryKey: ['workspaces', true],
    queryFn: () => apiFetch<WorkspaceSummary[]>('/api/workspaces?includeInactive=true'),
  });

  const updatePermissionsMutation = useMutation({
    mutationFn: ({
      id,
      role,
      permissions,
    }: {
      id: string;
      role: WorkspaceRole;
      permissions: WorkspacePermission[];
    }) =>
      apiFetch(`/api/workspaces/${id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ role, permissions }),
      }),
    onSuccess: () => {
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });

  const startEditing = (ws: WorkspaceSummary) => {
    setEditingId(ws.id);
    setDraftRole(ws.role);
    setDraftPerms(ws.permissions);
  };

  const togglePerm = (perm: WorkspacePermission) => {
    setDraftPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  if (isLoading) return <LoadingState label="Loading workspace permissions..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Workspace Permissions</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Control exact MCP capabilities (read, search, write, delete, admin) for each workspace.
        </p>
      </div>

      <div className="space-y-4">
        {workspaces?.map((ws) => {
          const isEditing = editingId === ws.id;

          return (
            <Card key={ws.id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-semibold tracking-tight">{ws.teamName}</h3>
                    <Badge tone="neutral">{ws.role}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ws.permissions.map((p) => (
                      <Badge key={p} tone="info">
                        {p}
                      </Badge>
                    ))}
                  </div>
                </div>

                {!isEditing && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => startEditing(ws)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                )}
              </div>

              {isEditing && (
                <div className="space-y-4 border-t border-zinc-200/70 pt-4 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <label
                        htmlFor={`role-${ws.id}`}
                        className="text-xs font-medium text-zinc-500 dark:text-zinc-400"
                      >
                        Role
                      </label>
                      <select
                        id={`role-${ws.id}`}
                        value={draftRole}
                        onChange={(e) => setDraftRole(e.target.value as WorkspaceRole)}
                        className="glass-input rounded-xl px-3 py-1.5 text-sm"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDraftPerms(['read', 'search'])}
                      >
                        Read-Only
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDraftPerms(['read', 'search', 'write'])}
                      >
                        Read & Write
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setDraftPerms(['read', 'search', 'write', 'delete', 'admin'])
                        }
                      >
                        Full Access
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {ALL_PERMISSIONS.map((perm) => {
                      const checked = draftPerms.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200/70 bg-white/40 p-3 transition-colors hover:border-white/25 dark:border-white/[0.07] dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePerm(perm.id)}
                            className="mt-0.5 h-4 w-4 rounded accent-emerald-500"
                          />
                          <div>
                            <p className="text-sm font-medium">{perm.label}</p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {perm.desc}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={updatePermissionsMutation.isPending}
                      onClick={() =>
                        updatePermissionsMutation.mutate({
                          id: ws.id,
                          role: draftRole,
                          permissions: draftPerms,
                        })
                      }
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {updatePermissionsMutation.isPending ? 'Saving...' : 'Save Changes'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
