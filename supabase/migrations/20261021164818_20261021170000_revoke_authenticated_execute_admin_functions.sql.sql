-- REVOKE from PUBLIC removed the public grant, but authenticated has its own explicit
-- EXECUTE grant that must be revoked separately.
REVOKE EXECUTE ON FUNCTION public.admin_set_signup_setting(boolean) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_update_profile(uuid, text, integer) FROM authenticated;
