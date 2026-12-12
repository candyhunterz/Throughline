-- Fictional pre-life learning and social data for migration verification.
-- No real people. Emails use the reserved example.test domain.
INSERT INTO "User" (id, name, email, "weeklyDaysGoal", "createdAt", "updatedAt") VALUES
  ('legacy_user_ada', 'Ada Fictional', 'ada@example.test', 3, now(), now()),
  ('legacy_user_bo', 'Bo Fictional', 'bo@example.test', 0, now(), now());
INSERT INTO "Curriculum" (id, "userId", name, description, color, status, "weeklyHourGoal", "friendVisible", "shareToken", "createdAt", "updatedAt") VALUES
  (9001, 'legacy_user_ada', 'Tiny 2D Game in Godot', 'Ship a small playable game', '#14b8a6', 'active', 3, true, 'legacy-share-token', now(), now()),
  (9002, 'legacy_user_bo', 'Conversational French', NULL, '#6366f1', 'paused', 2, false, NULL, now(), now());
INSERT INTO "Phase" (id, "curriculumId", name, "phaseNumber", status, "createdAt", "updatedAt") VALUES
  (9101, 9001, 'Godot Basics', 1, 'in_progress', now(), now()),
  (9102, 9001, 'Core Gameplay', 2, 'not_started', now(), now()),
  (9103, 9002, 'Greetings', 1, 'complete', now(), now());
INSERT INTO "Topic" (id, "phaseId", name, completed, "sortOrder", tags, "createdAt", "updatedAt") VALUES
  (9201, 9101, 'Install Godot', true, 1, ARRAY['free'], now(), now()),
  (9202, 9101, 'Player movement', false, 2, ARRAY[]::text[], now(), now()),
  (9203, 9103, 'Basic greetings', true, 1, ARRAY[]::text[], now(), now());
INSERT INTO "Note" (id, "phaseId", content, pinned, "createdAt", "updatedAt") VALUES
  (9301, 9101, 'Scenes are composed of nodes.', true, now(), now());
INSERT INTO "TimeLog" (id, "curriculumId", "phaseId", date, minutes, description, "createdAt") VALUES
  (9401, 9001, 9101, now() - interval '2 days', 45, 'First scene', now()),
  (9402, 9002, NULL, now() - interval '20 days', 30, NULL, now());
INSERT INTO "Achievement" (id, "curriculumId", title, type, date, "createdAt", "updatedAt") VALUES
  (9501, 9001, 'First playable build', 'project', now(), now(), now());
INSERT INTO "Friendship" (id, "senderId", "receiverId", status, "createdAt", "updatedAt") VALUES
  (9601, 'legacy_user_ada', 'legacy_user_bo', 'accepted', now(), now());
INSERT INTO "Activity" (id, "userId", type, "curriculumId", "curriculumName", "targetName", "targetId", "createdAt") VALUES
  (9701, 'legacy_user_ada', 'topic_completed', 9001, 'Tiny 2D Game in Godot', 'Install Godot', 9201, now());
INSERT INTO "Kudos" (id, "fromUserId", "toUserId", "activityId", "createdAt") VALUES
  (9801, 'legacy_user_bo', 'legacy_user_ada', 9701, now());
INSERT INTO "ApiToken" (id, "userId", label, "tokenHash", scopes, "createdAt", "updatedAt") VALUES
  ('legacy_token', 'legacy_user_ada', 'Hermes', 'deadbeef', ARRAY['learning:write'], now(), now());
INSERT INTO "AgentRequest" (id, "userId", endpoint, "idempotencyKey", "requestHash", "resourceType", "resourceId", "createdAt", "updatedAt") VALUES
  ('legacy_req', 'legacy_user_ada', '/api/agent/curriculums/import', 'godot-sprint', 'abc', 'curriculum', 9001, now(), now());
