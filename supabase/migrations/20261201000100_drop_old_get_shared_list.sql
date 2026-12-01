-- Claims on request, step 2 of 2. Apply only after the app that calls
-- get_shared_list(p_share_id, p_show_claims) is deployed: the old app calls
-- the one-argument version and breaks without it.
--
-- Until this runs, the one-argument version still returns claims to anyone
-- who calls it directly.

drop function if exists public.get_shared_list(text);

notify pgrst, 'reload schema';
