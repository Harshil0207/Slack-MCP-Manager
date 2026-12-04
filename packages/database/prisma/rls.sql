-- Row-Level Security (RLS) policies for tenant isolation
-- Applied alongside initial schema migration.

ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Allow access when app.current_user_id matches user_id, or when not set (system/worker context)
CREATE POLICY workspace_members_isolation ON workspace_members
  USING (
    current_setting('app.current_user_id', true) IS NULL
    OR current_setting('app.current_user_id', true) = ''
    OR user_id::text = current_setting('app.current_user_id', true)
  );

CREATE POLICY mcp_sessions_isolation ON mcp_sessions
  USING (
    current_setting('app.current_user_id', true) IS NULL
    OR current_setting('app.current_user_id', true) = ''
    OR user_id::text = current_setting('app.current_user_id', true)
  );

CREATE POLICY audit_logs_isolation ON audit_logs
  USING (
    current_setting('app.current_user_id', true) IS NULL
    OR current_setting('app.current_user_id', true) = ''
    OR user_id::text = current_setting('app.current_user_id', true)
  );
