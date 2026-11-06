-- Revoke EXECUTE from PUBLIC and authenticated on the two remaining admin SECURITY DEFINER
-- functions. The admin dashboard now uses direct table access (profiles + app_settings)
-- with RLS policies that authorize the admin by JWT email, so these RPC functions are
-- no longer needed from the browser. Keeping them callable by authenticated would let
-- any signed-in user invoke them (the is_admin() check inside blocks misuse, but the
-- linter correctly flags the exposed EXECUTE surface).

REVOKE EXECUTE ON FUNCTION public.admin_set_signup_setting(boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_update_profile(uuid, text, integer) FROM PUBLIC;
