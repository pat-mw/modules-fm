-- Bridges Supabase Auth (auth.users) to our application profile table
-- (public.profiles). Without this trigger, the first real signup would
-- write to auth.users but leave profiles empty; any RSC / oRPC call that
-- reads the profile (`auth.whoami`, platform-admin checks) would see a
-- missing row and error.
--
-- Runs with SECURITY DEFINER so it can write to public.profiles despite
-- being invoked from the auth schema's trigger context. `search_path` is
-- pinned to avoid the classic SECURITY DEFINER hijack vector.

-- SQL migrations don't support IF NOT EXISTS on functions in older
-- Postgres; CREATE OR REPLACE is idempotent and re-runnable.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(NEW.raw_user_meta_data ->> 'display_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- Drop first so re-running the migration doesn't trip the "trigger
-- already exists" error; Postgres has no CREATE OR REPLACE TRIGGER.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
