-- Run as the project database owner AFTER creating the Auth user in Dashboard.
-- plsql variables (not secrets): auth_id, display_name, role_name (Admin or Viewer).
-- This does not send emails, set passwords, change Auth metadata or expose signup.
-- Only use must_change_password=false for a user whose permanent password is already set.
BEGIN;
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash,must_change_password)
SELECT id,id,email,upper(trim(email)),:'display_name','',false FROM auth.users WHERE id=:'auth_id'::uuid;
INSERT INTO mini_social.user_roles(user_id,role_id)
SELECT u.id,r.id FROM mini_social.users u CROSS JOIN mini_social.roles r
WHERE u.auth_user_id=:'23597c58-83ef-4ad9-9ae9-14bffdc05ac7'::uuid AND r.name=:'Admin';
-- Fail closed if the Auth account did not exist or a role was misspelled.
SELECT 1 / CASE WHEN EXISTS(
  SELECT 1 FROM mini_social.users u JOIN mini_social.user_roles ur ON ur.user_id=u.id
  WHERE u.auth_user_id=:'auth_id'::uuid
) THEN 1 ELSE 0 END AS provisioned;
COMMIT;
