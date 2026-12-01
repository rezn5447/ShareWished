-- Saved lists: a signed-in gifter keeps someone else's list so they can reopen
-- it from the Lists tab instead of finding the share link again.
--
-- Same shape as purchases: RLS on, no policies, no grants. Everything goes
-- through the security definer functions below, which only ever act on the
-- caller's own rows and never read purchases (surprise mode).
-- Re-runnable.

create table if not exists public.saved_lists (
  user_id text not null default (auth.jwt() ->> 'sub'),
  -- Deleting a list removes it from everyone's saved lists.
  wishlist_id uuid not null references public.wishlists (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, wishlist_id)
);

create index if not exists saved_lists_wishlist_id_idx
  on public.saved_lists (wishlist_id);

alter table public.saved_lists enable row level security;
revoke all on public.saved_lists from anon, authenticated;

create or replace function public.save_list(p_share_id text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_list_id uuid;
  v_owner_id text;
begin
  if v_user_id is null then
    raise exception 'not_signed_in';
  end if;

  select id, owner_id into v_list_id, v_owner_id
  from public.wishlists
  where share_id = p_share_id;

  if not found then
    raise exception 'list_not_found';
  end if;
  if v_owner_id = v_user_id then
    raise exception 'own_list';
  end if;

  insert into public.saved_lists (user_id, wishlist_id)
  values (v_user_id, v_list_id)
  on conflict (user_id, wishlist_id) do nothing;

  return true;
end;
$$;

create or replace function public.unsave_list(p_share_id text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
begin
  if v_user_id is null then
    raise exception 'not_signed_in';
  end if;

  delete from public.saved_lists s
  using public.wishlists w
  where s.wishlist_id = w.id
    and w.share_id = p_share_id
    and s.user_id = v_user_id;
  return found;
end;
$$;

-- Card fields only. Never joins purchases: no claim data, not even counts.
create or replace function public.get_saved_lists()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
begin
  if v_user_id is null then
    raise exception 'not_signed_in';
  end if;

  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'share_id', w.share_id,
          'title', w.title,
          'owner_name', w.owner_name,
          'occasion', w.occasion,
          'event_date', w.event_date,
          'cover', w.cover,
          'item_count', (
            select count(*) from public.wishlist_items i where i.wishlist_id = w.id
          ),
          'saved_at', s.saved_at
        )
        order by s.saved_at desc
      )
      from public.saved_lists s
      join public.wishlists w on w.id = s.wishlist_id
      where s.user_id = v_user_id
    ),
    '[]'::jsonb
  );
end;
$$;

create or replace function public.is_list_saved(p_share_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
begin
  if v_user_id is null then
    raise exception 'not_signed_in';
  end if;

  return exists (
    select 1
    from public.saved_lists s
    join public.wishlists w on w.id = s.wishlist_id
    where w.share_id = p_share_id
      and s.user_id = v_user_id
  );
end;
$$;

revoke all on function public.save_list(text) from public, anon;
revoke all on function public.unsave_list(text) from public, anon;
revoke all on function public.get_saved_lists() from public, anon;
revoke all on function public.is_list_saved(text) from public, anon;

grant execute on function public.save_list(text) to authenticated;
grant execute on function public.unsave_list(text) to authenticated;
grant execute on function public.get_saved_lists() to authenticated;
grant execute on function public.is_list_saved(text) to authenticated;
