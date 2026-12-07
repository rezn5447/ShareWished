-- Activity feed (beta): signed-in users see who just joined Gimme and lists
-- people chose to show there, and can open those lists.
--
-- Why opt-in per list: until now the privacy page promised lists "aren't
-- listed or searchable anywhere". Existing lists keep that promise
-- (show_in_feed defaults to false); the create form turns it on for new
-- lists, in plain view, and owners can switch it either way.
--
-- Same pattern as purchases and saved_lists: profiles has RLS on, no policies,
-- no grants. Everything goes through the security definer functions below,
-- granted to authenticated only. None of them read purchases: no claim data,
-- not even counts. Assembled on read, so a list that is deleted or taken out
-- of the feed disappears from it at once.
-- Re-runnable.

alter table public.wishlists
  add column if not exists show_in_feed boolean not null default false;

create index if not exists wishlists_feed_idx
  on public.wishlists (created_at desc)
  where show_in_feed;

create table if not exists public.profiles (
  user_id text primary key default (auth.jwt() ->> 'sub'),
  -- Null for email sign-ups that have no name in Clerk.
  display_name text,
  -- Only Clerk-hosted photos (img.clerk.com), checked in touch_profile.
  image_url text,
  -- When the Clerk account was created.
  joined_at timestamptz not null,
  -- Only accounts that are new when their profile is first written get a
  -- "joined" entry; people who signed up before the feed existed don't.
  announce_join boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists profiles_join_feed_idx
  on public.profiles (joined_at desc)
  where announce_join;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;

-- Called by the app on each signed-in page load. Name, photo and join date
-- come from the caller's own Clerk user; they can only ever describe the
-- caller (the same trust as wishlists.owner_name, which the owner types).
create or replace function public.touch_profile(
  p_display_name text,
  p_image_url text,
  p_joined_at timestamptz
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_name text := nullif(btrim(left(coalesce(p_display_name, ''), 80)), '');
  v_image text := case
    when p_image_url like 'https://img.clerk.com/%' and length(p_image_url) <= 2048 then p_image_url
  end;
  v_joined timestamptz := least(coalesce(p_joined_at, now()), now());
begin
  if v_user_id is null then
    raise exception 'not_signed_in';
  end if;

  insert into public.profiles (user_id, display_name, image_url, joined_at, announce_join)
  values (v_user_id, v_name, v_image, v_joined, v_joined > now() - interval '1 day')
  on conflict (user_id) do update
    set display_name = coalesce(excluded.display_name, public.profiles.display_name),
        image_url = excluded.image_url
    -- Skip the write when nothing changed, which is almost every call.
    where (public.profiles.display_name, public.profiles.image_url)
      is distinct from (coalesce(excluded.display_name, public.profiles.display_name), excluded.image_url);
end;
$$;

-- Removes the caller from the feed's "joined" entries. Used by e2e tests to
-- clean up throwaway accounts; a future "delete my account" flow can use it too.
create or replace function public.delete_my_profile()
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
  delete from public.profiles where user_id = v_user_id;
  return found;
end;
$$;

-- The last 30 days, newest first, 30 entries a page. Pass the oldest `at`
-- you have as p_before to get the next page.
create or replace function public.get_feed(p_before timestamptz default null)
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
      select jsonb_agg(to_jsonb(e) order by e.at desc)
      from (
        select *
        from (
          select
            'joined' as kind,
            p.joined_at as at,
            p.user_id = v_user_id as is_me,
            coalesce(
              p.display_name,
              (
                select w.owner_name
                from public.wishlists w
                where w.owner_id = p.user_id
                order by w.created_at desc
                limit 1
              )
            ) as actor_name,
            p.image_url as actor_image,
            null::text as share_id,
            null::text as title,
            null::text as cover,
            null::text as occasion,
            null::bigint as item_count
          from public.profiles p
          where p.announce_join
            and p.joined_at > now() - interval '30 days'

          union all

          select
            'list_created',
            w.created_at,
            w.owner_id = v_user_id,
            -- The name the list itself shows on its share page.
            w.owner_name,
            p.image_url,
            w.share_id,
            w.title,
            w.cover,
            w.occasion,
            (select count(*) from public.wishlist_items i where i.wishlist_id = w.id)
          from public.wishlists w
          left join public.profiles p on p.user_id = w.owner_id
          where w.show_in_feed
            and w.created_at > now() - interval '30 days'
        ) entries
        where entries.at < coalesce(p_before, 'infinity'::timestamptz)
        order by entries.at desc
        limit 30
      ) e
    ),
    '[]'::jsonb
  );
end;
$$;

revoke all on function public.touch_profile(text, text, timestamptz) from public, anon;
revoke all on function public.delete_my_profile() from public, anon;
revoke all on function public.get_feed(timestamptz) from public, anon;

grant execute on function public.touch_profile(text, text, timestamptz) to authenticated;
grant execute on function public.delete_my_profile() to authenticated;
grant execute on function public.get_feed(timestamptz) to authenticated;

notify pgrst, 'reload schema';
