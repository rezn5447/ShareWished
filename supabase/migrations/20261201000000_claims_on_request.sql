-- Claims on request: a share link no longer shows what's been claimed until
-- the visitor asks to see it.
--
-- Why: an owner who opens their own link while signed out (iMessage's in-app
-- browser, a private window) looks exactly like a friend, so the database
-- can't tell it's them. Instead of sending claims to everyone, the page asks
-- for them only after the visitor taps "Show what's taken", which an owner
-- has no reason to do. This is a guard against spoiling the surprise by
-- accident, not a security boundary: anyone can ask for claims, as before.
--
-- Step 1 of 2, additive: a two-argument get_shared_list next to the old one,
-- so the deployed app keeps working until the new one ships. There's no
-- default on p_show_claims on purpose: with a default, a one-argument call
-- would match both versions and PostgREST would refuse it as ambiguous.
-- Step 2 (20261201000100_drop_old_get_shared_list.sql) drops the old version.

create or replace function public.get_shared_list(p_share_id text, p_show_claims boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_list public.wishlists;
  v_is_owner boolean;
begin
  select * into v_list from public.wishlists where share_id = p_share_id;
  if not found then
    return null;
  end if;

  v_is_owner := coalesce(v_list.owner_id = (auth.jwt() ->> 'sub'), false);

  return jsonb_build_object(
    'list', to_jsonb(v_list),
    'is_owner', v_is_owner,
    'items', coalesce(
      (
        select jsonb_agg(
          to_jsonb(i) || jsonb_build_object(
            'purchase',
            case
              -- The owner never gets claims, even when asking for them.
              when v_is_owner or not coalesce(p_show_claims, false) or p.id is null then null
              else jsonb_build_object(
                'gifter_name', p.gifter_name,
                'purchased_at', p.purchased_at
              )
            end
          )
          order by i.added_at desc
        )
        from public.wishlist_items i
        left join public.purchases p on p.item_id = i.id
        where i.wishlist_id = v_list.id
      ),
      '[]'::jsonb
    )
  );
end;
$$;

revoke all on function public.get_shared_list(text, boolean) from public;
grant execute on function public.get_shared_list(text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
