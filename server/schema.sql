-- Yamb Café: accounts, records, Daily Yamb high scores and visitor numbers.
-- Paste the whole file into the Supabase SQL editor and press Run. It is safe to run again whenever the file changes.
--
-- How it is locked: the four tables cannot be read or written from outside at all. The game only calls the
-- functions at the bottom, and each function works for the signed-in player alone. A Daily Yamb score is never
-- taken from the game: the player's moves are played again here, with that day's dice, and the score is counted here.

create schema if not exists yamb;

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 16),
  avatar      text check (avatar is null or avatar ~ '^[a-z0-9_-]{1,24}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- v15.13 player cards: every player has a card key, a short one-way code of the account id, shown on the high scores and to
-- friends instead of the id; who sees the stats on the card is the player's choice (stats_vis: all, friends or me)
create or replace function yamb.card_key(p uuid) returns text
language sql immutable set search_path = '' as $$ select substr(md5('yc-card:' || p::text), 1, 12) $$;
alter table public.profiles add column if not exists stats_vis text not null default 'friends';
do $$ begin
  alter table public.profiles add constraint profiles_stats_vis check (stats_vis in ('all', 'friends', 'me'));
exception when duplicate_object then null; end $$;
create index if not exists profiles_card_key on public.profiles (yamb.card_key(id));

-- what a device had in its records before its first sign-in, kept as it was
create table if not exists public.carried (
  user_id     uuid not null references auth.users (id) on delete cascade,
  device      text not null check (char_length(device) between 1 and 64),
  stats       jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, device)
);

-- one finished game, as the device reported it (personal records, not public)
create table if not exists public.results (
  user_id     uuid not null references auth.users (id) on delete cascade,
  game_id     text not null check (char_length(game_id) between 4 and 40),
  mode        text not null check (mode in ('cpu','pp','online','duel','table','daily','corr')),
  rules       text not null check (char_length(rules) <= 400),
  score       integer not null check (score between 0 and 20000),
  won         boolean not null default false,
  mine        boolean not null default true,
  players     smallint not null default 1 check (players between 1 and 6),
  name        text check (name is null or char_length(name) <= 16),
  finished_at timestamptz not null,
  day         date,
  created_at  timestamptz not null default now(),
  primary key (user_id, game_id)
);

-- Daily Yamb: one checked score a day for each player
create table if not exists public.daily_scores (
  day         date not null,
  user_id     uuid not null references auth.users (id) on delete cascade,
  score       integer not null,
  moves       jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (day, user_id)
);
create index if not exists daily_scores_board on public.daily_scores (day, score desc, created_at);
create index if not exists daily_scores_user on public.daily_scores (user_id, day);

alter table public.profiles     enable row level security;
alter table public.carried      enable row level security;
alter table public.results      enable row level security;
alter table public.daily_scores enable row level security;
revoke all on public.profiles, public.carried, public.results, public.daily_scores from anon, authenticated;

-- ---------------------------------------------------------------- the day's dice, exactly as the game makes them
-- engine.js hashStr: 32-bit FNV-1a
create or replace function yamb.fnv(s text) returns bigint
language plpgsql immutable set search_path = '' as $$
declare h bigint := 2166136261;
begin
  for i in 1 .. char_length(s) loop
    h := ((h # ascii(substr(s, i, 1))::bigint) * 16777619) & 4294967295;
  end loop;
  return h;
end $$;

-- engine.js mulberry: one step of the stream; returns the new state and a die 1..6
create or replace function yamb.next_die(inout a bigint, out die integer)
language plpgsql immutable set search_path = '' as $$
declare t bigint; x bigint; y bigint;
begin
  a := (a + 1831565813) & 4294967295;
  x := a # (a >> 15);  y := a | 1;
  t := ((x::numeric * y::numeric) % 4294967296::numeric)::bigint;
  x := t # (t >> 7);   y := t | 61;
  t := ((t + ((x::numeric * y::numeric) % 4294967296::numeric)::bigint) & 4294967295) # t;
  t := t # (t >> 14);
  die := 1 + ((t * 6) >> 32)::integer;
end $$;

-- engine.js scoreC for five dice and the Daily's rules. ri: 0..5 = ones..sixes, 6 max, 7 min, 8 straight,
-- 9 three of a kind, 10 full house, 11 four of a kind, 12 yamb
create or replace function yamb.score5(ri integer, d integer[], roll integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare c integer[] := array[0,0,0,0,0,0]; best integer := 0;
begin
  for i in 1 .. 5 loop c[d[i]] := c[d[i]] + 1; end loop;
  if ri < 6 then return c[ri + 1] * (ri + 1); end if;
  if ri = 6 or ri = 7 then return d[1] + d[2] + d[3] + d[4] + d[5]; end if;
  if ri = 8 then
    if (c[1] > 0 and c[2] > 0 and c[3] > 0 and c[4] > 0 and c[5] > 0)
       or (c[2] > 0 and c[3] > 0 and c[4] > 0 and c[5] > 0 and c[6] > 0) then
      return (array[66, 56, 46])[least(greatest(roll, 1), 3)];
    end if;
    return 0;
  end if;
  if ri = 9 then
    for f in reverse 6 .. 1 loop if c[f] >= 3 then return 3 * f + 10; end if; end loop;
    return 0;
  end if;
  if ri = 10 then
    for a in reverse 6 .. 1 loop
      if c[a] >= 5 then best := greatest(best, 5 * a + 30); end if;
      if c[a] >= 3 then
        for b in reverse 6 .. 1 loop
          if b <> a and c[b] >= 2 then best := greatest(best, 3 * a + 2 * b + 30); exit; end if;
        end loop;
      end if;
    end loop;
    return best;
  end if;
  if ri = 11 then
    for f in reverse 6 .. 1 loop if c[f] >= 4 then return 4 * f + 40; end if; end loop;
    return 0;
  end if;
  for f in reverse 6 .. 1 loop if c[f] >= 5 then return 5 * f + 50; end if; end loop;
  return 0;
end $$;

-- v12.8: the Daily's secret. From the day after this is first pasted, a day's dice come from the date and this secret,
-- so nobody can work out a day before it has begun. The secret is made here, by the database, and never leaves it;
-- the game asks for a day's seed (public.daily_seed) once that day has started somewhere in the world.
create table if not exists yamb.daily_secret (
  id     smallint primary key default 1 check (id = 1),
  secret text not null,
  since  date not null
);
alter table yamb.daily_secret enable row level security;
revoke all on yamb.daily_secret from public, anon, authenticated;
insert into yamb.daily_secret (secret, since)
  values (encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'),
          (now() at time zone 'utc')::date + 1)
  on conflict (id) do nothing;

-- a day's seed: the old one (from the date alone) for the days before the secret, the secret one from then on
create or replace function yamb.daily_seed(p_day date) returns text
language sql stable set search_path = '' as $$
  select case when x.since is null or p_day < x.since then 'daily:' || to_char(p_day, 'YYYY-MM-DD')
              else 'daily:' || to_char(p_day, 'YYYY-MM-DD') || ':' || left(encode(sha256(convert_to(x.secret || ':' || to_char(p_day, 'YYYY-MM-DD'), 'UTF8')), 'hex'), 16) end
  from (select (select d.secret from yamb.daily_secret d) as secret, (select d.since from yamb.daily_secret d) as since) x
$$;
revoke all on function yamb.daily_seed(date) from public, anon, authenticated;

-- for the game: a day's seed, once that day has begun in the first time zone (UTC+14)
create or replace function public.daily_seed(p_day date) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_day is null or p_day > (now() at time zone 'Pacific/Kiritimati')::date then raise exception 'YC_DAY'; end if;
  return yamb.daily_seed(p_day);
end $$;
revoke all on function public.daily_seed(date) from public;
grant execute on function public.daily_seed(date) to anon, authenticated;

-- Plays a Daily Yamb again from the player's moves and returns the score.
-- moves: 13 turns, each [row, kept before 2nd roll, kept before 3rd roll]; "kept" has bit i set when die i stayed.
create or replace function yamb.daily_replay(p_day date, p_moves jsonb) returns integer
language plpgsql stable set search_path = '' as $$
declare
  seed  text := yamb.daily_seed(p_day);
  sheet integer[] := array_fill(null::integer, array[13]);
  mv jsonb; n integer; ri integer; mask integer; roll integer;
  a bigint; die integer; d integer[];
  up integer := 0; low integer := 0;
begin
  if p_moves is null or jsonb_typeof(p_moves) <> 'array' or jsonb_array_length(p_moves) <> 13 then
    raise exception 'YC_MOVES';
  end if;
  for tn in 0 .. 12 loop
    mv := p_moves -> tn;
    if jsonb_typeof(mv) <> 'array' then raise exception 'YC_MOVES'; end if;
    n := jsonb_array_length(mv);
    if n < 1 or n > 3 then raise exception 'YC_MOVES'; end if;
    for k in 0 .. n - 1 loop
      if jsonb_typeof(mv -> k) <> 'number' or (mv ->> k) !~ '^[0-9]{1,2}$' then raise exception 'YC_MOVES'; end if;
    end loop;
    ri := (mv ->> 0)::integer;
    if ri > 12 or sheet[ri + 1] is not null then raise exception 'YC_MOVES'; end if;
    a := yamb.fnv(seed || ':' || tn);
    d := array[0,0,0,0,0];
    for i in 1 .. 5 loop
      select x.a, x.die into a, die from yamb.next_die(a) x;
      d[i] := die;
    end loop;
    roll := 1;
    for k in 1 .. n - 1 loop
      mask := (mv ->> k)::integer;
      if mask > 31 then raise exception 'YC_MOVES'; end if;
      for i in 1 .. 5 loop
        if (mask >> (i - 1)) & 1 = 0 then
          select x.a, x.die into a, die from yamb.next_die(a) x;
          d[i] := die;
        end if;
      end loop;
      roll := roll + 1;
    end loop;
    sheet[ri + 1] := yamb.score5(ri, d, roll);
  end loop;
  for i in 1 .. 6  loop up  := up  + sheet[i]; end loop;
  for i in 9 .. 13 loop low := low + sheet[i]; end loop;
  return up + (case when up >= 60 then 30 else 0 end) + (sheet[7] - sheet[8]) * sheet[1] + low;
end $$;

-- ---------------------------------------------------------------- what the game calls
create or replace function yamb.clean_name(p text) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'), '[\u0001-\u001F\u007F<>]', '', 'g')), 16)
$$;

-- today's table: the best 50, how many played, and the caller's own place
create or replace function public.daily_board(p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  return jsonb_build_object(
    'day', p_day,
    'count', (select count(*) from public.daily_scores s where s.day = p_day),
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rnk, 'name', r.name, 'avatar', r.avatar, 'score', r.score, 'card', yamb.card_key(r.user_id),
                                          'me', coalesce(r.user_id = me, false), 'plus', coalesce(r.show_plus, true) and yamb.has_plus(r.user_id),
                                          'pin', coalesce(r.show_plus, true) and coalesce((yamb.plus_of(r.user_id) ->> 'pin')::boolean, false),
                                          'host', exists (select 1 from yamb.badges b where b.user_id = r.user_id and b.badge = 'host'))
                       order by r.score desc, r.created_at)
      from (select s.user_id, s.score, s.created_at, coalesce(p.name, '') as name, p.avatar, p.wall, p.show_plus,
                   rank() over (order by s.score desc) as rnk
            from public.daily_scores s left join public.profiles p on p.id = s.user_id
            where s.day = p_day
            order by s.score desc, s.created_at
            limit 50) r), '[]'::jsonb),
    'me', (select jsonb_build_object('score', s.score,
                    'rank', (select count(*) + 1 from public.daily_scores o where o.day = p_day and o.score > s.score))
           from public.daily_scores s where s.day = p_day and s.user_id = me));
end $$;

-- the week's table (Monday to Sunday of the given day): each player's Daily scores added up
create or replace function public.week_board(p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); mon date := date_trunc('week', p_day::timestamp)::date;
begin
  return jsonb_build_object(
    'from', mon, 'to', mon + 6,
    'count', (select count(distinct s.user_id) from public.daily_scores s where s.day between mon and mon + 6),
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rnk, 'name', r.name, 'avatar', r.avatar, 'score', r.total, 'card', yamb.card_key(r.user_id),
                                          'days', r.days, 'me', coalesce(r.user_id = me, false), 'plus', coalesce(r.show_plus, true) and yamb.has_plus(r.user_id),
                                          'pin', coalesce(r.show_plus, true) and coalesce((yamb.plus_of(r.user_id) ->> 'pin')::boolean, false),
                                          'host', exists (select 1 from yamb.badges b where b.user_id = r.user_id and b.badge = 'host'))
                       order by r.total desc, r.last_at)
      from (select w.user_id, w.total, w.days, w.last_at, coalesce(p.name, '') as name, p.avatar, p.wall, p.show_plus,
                   rank() over (order by w.total desc) as rnk
            from (select s.user_id, sum(s.score)::integer as total, count(*)::integer as days, max(s.created_at) as last_at
                  from public.daily_scores s where s.day between mon and mon + 6 group by s.user_id) w
            left join public.profiles p on p.id = w.user_id
            order by w.total desc, w.last_at
            limit 50) r), '[]'::jsonb),
    'me', (select jsonb_build_object('score', w.total, 'days', w.days,
                    'rank', (select count(*) + 1 from (select sum(o.score) as t from public.daily_scores o
                                                       where o.day between mon and mon + 6 group by o.user_id) z
                             where z.t > w.total))
           from (select sum(s.score)::integer as total, count(*)::integer as days from public.daily_scores s
                 where s.day between mon and mon + 6 and s.user_id = me) w
           where w.days > 0));
end $$;

-- v15.11: the all-time table: each player's best single Daily (the earliest day it was reached), the best 50, how many
-- have ever played, and the caller's own best and place
create or replace function public.alltime_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  return jsonb_build_object(
    'count', (select count(distinct s.user_id) from public.daily_scores s),
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rnk, 'name', r.name, 'avatar', r.avatar, 'score', r.score, 'day', r.day, 'card', yamb.card_key(r.user_id),
                                          'me', coalesce(r.user_id = me, false), 'plus', coalesce(r.show_plus, true) and yamb.has_plus(r.user_id),
                                          'pin', coalesce(r.show_plus, true) and coalesce((yamb.plus_of(r.user_id) ->> 'pin')::boolean, false),
                                          'host', exists (select 1 from yamb.badges b where b.user_id = r.user_id and b.badge = 'host'))
                       order by r.score desc, r.day, r.created_at)
      from (select b.user_id, b.score, b.day, b.created_at, coalesce(p.name, '') as name, p.avatar, p.show_plus,
                   rank() over (order by b.score desc) as rnk
            from (select distinct on (s.user_id) s.user_id, s.score, s.day, s.created_at
                  from public.daily_scores s order by s.user_id, s.score desc, s.day, s.created_at) b
            left join public.profiles p on p.id = b.user_id
            order by b.score desc, b.day, b.created_at
            limit 50) r), '[]'::jsonb),
    'me', (select jsonb_build_object('score', m.best,
                    'rank', (select count(*) + 1 from (select max(o.score) as best from public.daily_scores o group by o.user_id) x where x.best > m.best))
           from (select max(s.score) as best from public.daily_scores s where s.user_id = me having count(*) > 0) m));
end $$;

-- everything the game needs to show the signed-in player's own records
create or replace function public.my_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  return jsonb_build_object(
    'id', me,
    'profile', (select jsonb_build_object('name', p.name, 'avatar', p.avatar, 'since', p.created_at, 'wall', p.wall, 'show_plus', p.show_plus, 'stats_vis', p.stats_vis)
                from public.profiles p where p.id = me),
    'extras', (select p.extras from public.profiles p where p.id = me),
    'carried', coalesce((select jsonb_agg(c.stats order by c.created_at) from public.carried c where c.user_id = me), '[]'::jsonb),
    'totals', (select jsonb_build_object('games', count(*),
                        'wins', count(*) filter (where r.won and r.mine and r.players > 1),
                        'best', coalesce(max(r.score) filter (where r.mine), 0))
               from public.results r where r.user_id = me),
    'records', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select r.mode, r.rules, count(*) as games, count(*) filter (where r.won) as wins, sum(r.score) as sum,
               max(r.score) as best,
               (array_agg(r.name order by r.score desc, r.finished_at))[1] as best_name,
               (array_agg(r.day  order by r.score desc, r.finished_at))[1] as best_day
        from public.results r where r.user_id = me group by r.mode, r.rules) x), '[]'::jsonb),
    'dailies', coalesce((
      select jsonb_agg(jsonb_build_object('day', s.day, 'score', s.score, 'moves', s.moves, 'seed', yamb.daily_seed(s.day)) order by s.day)
      from public.daily_scores s where s.user_id = me and s.day > (now() at time zone 'utc')::date - 70), '[]'::jsonb),
    'daily_days', (select count(*) from public.daily_scores s where s.user_id = me),
    'daily_best', (select max(s.score) from public.daily_scores s where s.user_id = me),
    'plus', yamb.plus_of(me),
    'host', exists (select 1 from yamb.badges b where b.user_id = me and b.badge = 'host'));
end $$;

-- sends up a device's old records (once) and its finished games, and returns the player's records
create or replace function public.sync_up(p_device text, p_carried jsonb, p_results jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r jsonb; have bigint;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  insert into public.profiles (id) values (me) on conflict do nothing;
  if p_device is not null and char_length(p_device) between 1 and 64
     and p_carried is not null and jsonb_typeof(p_carried) = 'object' and length(p_carried::text) < 60000 then
    insert into public.carried (user_id, device, stats) values (me, p_device, p_carried) on conflict do nothing;
  end if;
  if p_results is not null and jsonb_typeof(p_results) = 'array' then
    select count(*) into have from public.results x where x.user_id = me;
    if have < 50000 then
      for r in select e.value from jsonb_array_elements(p_results) e limit 300 loop
        begin
          insert into public.results (user_id, game_id, mode, rules, score, won, mine, players, name, finished_at, day)
          values (me, r ->> 'id', r ->> 'mode', coalesce(r ->> 'rules', ''), (r ->> 'score')::integer,
                  coalesce((r ->> 'won')::boolean, false), coalesce((r ->> 'mine')::boolean, true),
                  coalesce((r ->> 'players')::smallint, 1), nullif(yamb.clean_name(r ->> 'name'), ''),
                  to_timestamp((r ->> 'at')::double precision / 1000), (r ->> 'day')::date)
          on conflict do nothing;
        exception when others then null;   -- one bad row is left out; the rest still go in
        end;
      end loop;
    end if;
    perform yamb.check_host(i.invited_by) from yamb.invites i where i.user_id = me;
  end if;
  return public.my_state();
end $$;

-- v13: the game is free and everything in it is open to everyone: the Plus portraits and the regulars' wall too.
-- Plus is switched off until it comes back with new extras; then this returns true and the old checks apply again.
create or replace function yamb.plus_on() returns boolean
language sql immutable set search_path = '' as $$ select false $$;
revoke all on function yamb.plus_on() from public, anon, authenticated;

-- v15.11: a name belongs to one signed-in player. Two names are the same when they match ignoring capitals and spaces.
-- A name already kept stays (players who had the same name before keep it); a new one that is taken is refused with
-- a free one to suggest (YC_NAME_TAKEN:Ivan 2), and on a first sign-in the free one is taken straight away.
create or replace function yamb.name_key(p text) returns text
language sql immutable set search_path = '' as $$ select lower(regexp_replace(coalesce(p, ''), '\s+', '', 'g')) $$;
create or replace function yamb.name_taken(p_name text, p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select yamb.name_key(p_name) <> '' and exists (select 1 from public.profiles p where p.id <> p_user and yamb.name_key(p.name) = yamb.name_key(p_name))
$$;
create or replace function yamb.free_name(p_name text, p_user uuid) returns text
language plpgsql stable set search_path = '' as $$
declare n integer := 2; c text;
begin
  if not yamb.name_taken(p_name, p_user) then return p_name; end if;
  loop
    c := btrim(left(p_name, 16 - char_length(' ' || n))) || ' ' || n;
    if not yamb.name_taken(c, p_user) then return c; end if;
    n := n + 1;
    if n > 9999 then return left(p_name, 11) || ' ' || floor(random() * 9000 + 1000)::int; end if;
  end loop;
end $$;
create index if not exists profiles_name_key on public.profiles (yamb.name_key(name));
revoke all on function yamb.name_key(text), yamb.name_taken(text, uuid), yamb.free_name(text, uuid) from public, anon, authenticated;

create or replace function public.save_profile(p_name text, p_avatar text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); nm text := yamb.clean_name(p_name);
        av text := case when p_avatar ~ '^[a-z0-9_-]{1,24}$' then p_avatar else null end;
        cur text;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  select p.name into cur from public.profiles p where p.id = me;
  if yamb.name_key(nm) <> yamb.name_key(cur) and yamb.name_taken(nm, me) then
    if coalesce(cur, '') = '' then nm := yamb.free_name(nm, me);
    else raise exception 'YC_NAME_TAKEN:%', yamb.free_name(nm, me); end if;
  end if;
  if av ~ '^p[0-9]+$' and yamb.plus_on() and not yamb.has_plus(me) then av := null; end if;
  insert into public.profiles (id, name, avatar) values (me, nm, av)
  on conflict (id) do update set name = excluded.name, avatar = excluded.avatar, updated_at = now();
  return (select jsonb_build_object('name', p.name, 'avatar', p.avatar, 'since', p.created_at, 'wall', p.wall, 'show_plus', p.show_plus) from public.profiles p where p.id = me);
end $$;

-- a Daily Yamb result: checked by playing the moves again; the first result of the day stands.
-- Since v12.8 the game sends {v:2, moves}; a plain list comes from an older version that still makes the dice from the
-- date alone, so it only counts for the days before the secret (otherwise its score would be for other dice).
create or replace function public.submit_daily(p_day date, p_moves jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); today date := (now() at time zone 'utc')::date; sc integer; had boolean;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if p_day is null or p_day < today - 1 or p_day > today + 1 then raise exception 'YC_DAY'; end if;
  if jsonb_typeof(p_moves) = 'object' and p_moves ->> 'v' = '2' then p_moves := p_moves -> 'moves';
  elsif yamb.daily_seed(p_day) <> 'daily:' || to_char(p_day, 'YYYY-MM-DD') then raise exception 'YC_DAY';
  end if;
  select true into had from public.daily_scores s where s.day = p_day and s.user_id = me;
  if had is null then
    if length(p_moves::text) > 800 then raise exception 'YC_MOVES'; end if;
    sc := yamb.daily_replay(p_day, p_moves);
    insert into public.profiles (id) values (me) on conflict do nothing;
    insert into public.daily_scores (day, user_id, score, moves) values (p_day, me, sc, p_moves) on conflict do nothing;
  end if;
  return public.daily_board(p_day) || jsonb_build_object('had', coalesce(had, false));
end $$;

-- removes the player's records and, where the database allows it, the sign-in itself
create or replace function public.delete_my_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); gone boolean := true;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  delete from public.daily_scores where user_id = me;
  delete from public.results where user_id = me;
  delete from public.carried where user_id = me;
  perform public.leave_friend_table(s.table_id, current_date) from yamb.friend_seats s where s.user_id = me;
  delete from yamb.invites where user_id = me or invited_by = me;
  delete from yamb.badges where user_id = me;
  update yamb.feedback set user_id = null where user_id = me;   -- what they wrote stays, without a name
  delete from yamb.duels where owner = me;
  delete from yamb.duel_answers where user_id = me;
  perform public.corr_leave(s.game_id) from yamb.corr_seats s where s.user_id = me and s.left_at is null;
  delete from yamb.corr_seats where user_id = me;
  delete from yamb.push_subs where user_id = me;
  delete from public.profiles where id = me;
  begin
    delete from auth.users where id = me;
  exception when others then gone := false;
  end;
  return jsonb_build_object('data', true, 'login', gone);
end $$;

revoke all on function public.daily_board(date), public.week_board(date), public.alltime_board(), public.my_state(),
  public.sync_up(text, jsonb, jsonb), public.save_profile(text, text), public.submit_daily(date, jsonb),
  public.delete_my_account() from public, anon, authenticated;
grant execute on function public.daily_board(date), public.week_board(date), public.alltime_board() to anon, authenticated;
grant execute on function public.my_state(), public.sync_up(text, jsonb, jsonb), public.save_profile(text, text),
  public.submit_daily(date, jsonb), public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------- visitor numbers: no cookies, nothing kept on the device
-- Each day (UTC) has its own random key. A visitor's internet address and browser, mixed with that key, give a
-- one-way code that only tells whether this visitor was already counted today. When the next day begins, the codes
-- and the old key are deleted and only the day's totals stay. These tables live in the yamb schema, which the API
-- does not show at all; the game reaches them only through count_visit and count_event below.
create table if not exists yamb.day_key (day date primary key, k text not null);
create table if not exists yamb.seen (day date not null, what text not null, h text not null, primary key (day, what, h));
create table if not exists yamb.visits (
  day     date not null,
  page    text not null,
  src     text not null,
  lang    text not null,
  app     boolean not null,
  views   integer not null default 0,
  people  integer not null default 0,
  primary key (day, page, src, lang, app)
);
create table if not exists yamb.events (
  day     date not null,
  ev      text not null,
  mode    text not null,
  n       integer not null default 0,
  people  integer not null default 0,
  primary key (day, ev, mode)
);
-- other counts, each a plain number for the day: visitors by country, device and hour; and what is chosen in games
create table if not exists yamb.stats (
  day  date not null,
  k    text not null,
  v    text not null,
  n    integer not null default 0,
  sum  bigint not null default 0,
  primary key (day, k, v)
);
revoke all on yamb.stats from public, anon, authenticated;
create or replace function yamb.bump(p_k text, p_v text, p_sum integer) returns void
language sql security definer set search_path = '' as $$
  insert into yamb.stats as s (day, k, v, n, sum) values ((now() at time zone 'utc')::date, p_k, p_v, 1, coalesce(p_sum, 0))
    on conflict (day, k, v) do update set n = s.n + 1, sum = s.sum + excluded.sum;
$$;

-- who may open the Numbers page (yambcafe.com/numbers/). Add yourself once in the SQL editor, after signing in to the
-- game at least once, with the Google address you sign in with:
--   insert into yamb.admins (user_id) select id from auth.users where email = 'your.address@gmail.com';
create table if not exists yamb.admins (user_id uuid primary key references auth.users (id) on delete cascade);
revoke all on yamb.day_key, yamb.seen, yamb.visits, yamb.events, yamb.admins from public, anon, authenticated;

-- today's one-way code for this visitor; also clears out the days before
create or replace function yamb.visitor() returns text
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'utc')::date; k text; hd jsonb; ip text; ua text;
begin
  select x.k into k from yamb.day_key x where x.day = d;
  if k is null then
    delete from yamb.seen where day < d;
    delete from yamb.day_key where day < d;
    insert into yamb.day_key (day, k)
      values (d, encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'))
      on conflict (day) do nothing;
    select x.k into k from yamb.day_key x where x.day = d;
  end if;
  begin hd := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hd := null; end;
  hd := coalesce(hd, '{}'::jsonb);
  ip := coalesce(nullif(hd ->> 'cf-connecting-ip', ''), nullif(btrim(split_part(coalesce(hd ->> 'x-forwarded-for', ''), ',', 1)), ''),
                 nullif(hd ->> 'x-real-ip', ''), '');
  ua := left(coalesce(hd ->> 'user-agent', ''), 400);
  return encode(sha256(convert_to(k || '|' || ip || '|' || ua, 'UTF8')), 'hex');
end $$;

-- Robots are not visitors. Search engines that run the game's page (Google, Bing and others), site checkers and
-- headless browsers say so in the browser name they send; nothing they do is counted. (Link previews in WhatsApp or
-- Viber never run the page, so they never reach these functions.) Real browsers send a name; one without is let through.
create or replace function yamb.is_bot() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare hd jsonb; ua text;
begin
  begin hd := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hd := null; end;
  ua := lower(coalesce(hd ->> 'user-agent', ''));
  return ua ~ '(bot[/;)-]|robot|crawl|spider|slurp|headless|lighthouse|pagespeed|inspectiontool|preview|facebookexternalhit|embedly|python|curl/|wget|node-fetch|axios|go-http|okhttp|phantomjs|puppeteer|playwright|selenium|pingdom|uptime|semrush|ahrefs|mj12|dataforseo|petalsearch|baiduspider|bytespider|ia_archiver|archive\.org)';
end $$;

-- one page opened: which page, where the visitor came from, the game's language, and whether it runs installed
drop function if exists public.count_visit(text, text, text, boolean);
create or replace function public.count_visit(p_page text, p_src text, p_lang text, p_app boolean, p_dev text default null, p_hour integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'utc')::date; h text := yamb.visitor(); fresh integer := 0;
        pg text := lower(coalesce(p_page, '')); sr text := lower(coalesce(p_src, '')); lg text := lower(coalesce(p_lang, ''));
        hd jsonb; cc text;
begin
  if yamb.is_bot() then return; end if;
  if pg !~ '^[a-z0-9/_-]{1,40}$' then pg := 'other'; end if;
  if sr !~ '^[a-z0-9.:_-]{1,60}$' then sr := 'other'; end if;
  if lg !~ '^[a-z]{2}$' then lg := 'xx'; end if;
  -- a flood of made-up sources cannot grow the table without end
  if (select count(*) from yamb.visits v where v.day = d) > 800
     and not exists (select 1 from yamb.visits v where v.day = d and v.page = pg and v.src = sr and v.lang = lg and v.app = coalesce(p_app, false)) then
    pg := 'other'; sr := 'other';
  end if;
  insert into yamb.seen (day, what, h) values (d, 'visit', h) on conflict do nothing;
  get diagnostics fresh = row_count;
  insert into yamb.visits as v (day, page, src, lang, app, views, people) values (d, pg, sr, lg, coalesce(p_app, false), 1, fresh)
    on conflict (day, page, src, lang, app) do update set views = v.views + 1, people = v.people + excluded.people;
  -- once a day for each visitor: the country (only its two letters, as the network in front of the database names it),
  -- the kind of device and the visitor's hour of day
  if fresh = 1 then
    begin hd := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hd := null; end;
    cc := lower(coalesce(hd ->> 'cf-ipcountry', ''));
    perform yamb.bump('country', case when cc ~ '^[a-z]{2}$' then cc else 'xx' end, 0);
    perform yamb.bump('device', case when p_dev in ('phone', 'tablet', 'desktop') then p_dev else 'other' end, 0);
    if p_hour between 0 and 23 then perform yamb.bump('hour', lpad(p_hour::text, 2, '0'), 0); end if;
  end if;
end $$;

-- what was chosen or used in a game, sent as a short list of [what, which, number]:
-- opp (a computer opponent), rules (a preset or custom), players (1 to 6), len (minutes a game took, by mode),
-- hint, emo (how many in a finished game), share (what was shared);
-- since v13.1: first (a new device's first steps: visit, start, finish, again, day2, week2), quit (a game left before its
-- end: mode and how far, by quarter) and age (weeks since a device first played, sent once a week);
-- since v15.1: tap (Today's special tiles and the What's new button). corr (games by post) is counted by the server itself.
create or replace function public.count_stats(p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare it jsonb; k text; v text; x integer; i integer := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or yamb.is_bot() then return; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    i := i + 1; exit when i > 12;
    if jsonb_typeof(it) <> 'array' then continue; end if;
    k := it ->> 0; v := lower(coalesce(it ->> 1, ''));
    begin x := least(greatest(coalesce((it ->> 2)::numeric, 0), 0), 600)::integer; exception when others then x := 0; end;
    if k is null or k not in ('opp', 'rules', 'players', 'len', 'hint', 'emo', 'share', 'first', 'quit', 'age', 'feat', 'tap') or v !~ '^[a-z0-9_-]{1,16}$' then continue; end if;
    perform yamb.bump(k, v, x);
  end loop;
end $$;

-- one thing done in the game: a game started or finished (with its mode), installed, Plus looked at or bought;
-- since v13.1 also week: the first game of a week on a device, as new, back (played the week before) or gap;
-- since v15.1 story (a chapter of a story) and puzzle (start = the puzzle of the week opened, finish = answered)
create or replace function public.count_event(p_ev text, p_mode text) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'utc')::date; h text; fresh integer := 0; m text := lower(coalesce(p_mode, ''));
begin
  if p_ev is null or p_ev not in ('start', 'finish', 'install', 'signin', 'plus_view', 'plus_buy', 'tip_buy', 'week') or yamb.is_bot() then return; end if;
  if p_ev = 'week' then
    if m not in ('new', 'back', 'gap') then return; end if;
  elsif m not in ('cpu', 'pp', 'online', 'duel', 'table', 'daily', 'dailyp', 'corr', 'story', 'puzzle', '-') then m := '-'; end if;
  h := yamb.visitor();
  insert into yamb.seen (day, what, h) values (d, p_ev || ':' || m, h) on conflict do nothing;
  get diagnostics fresh = row_count;
  insert into yamb.events as e (day, ev, mode, n, people) values (d, p_ev, m, 1, fresh)
    on conflict (day, ev, mode) do update set n = e.n + 1, people = e.people + excluded.people;
  -- games also count once more under 'all', so a player who starts two kinds of game is still one player that day
  -- (the puzzle is one move, not a game, so it stays out of it)
  if p_ev in ('start', 'finish') and m <> 'puzzle' then
    insert into yamb.seen (day, what, h) values (d, p_ev || ':all', h) on conflict do nothing;
    get diagnostics fresh = row_count;
    insert into yamb.events as e (day, ev, mode, n, people) values (d, p_ev, 'all', 1, fresh)
      on conflict (day, ev, mode) do update set n = e.n + 1, people = e.people + excluded.people;
  end if;
end $$;

-- the Numbers page: totals only, never a single visitor; only for an account listed in yamb.admins
create or replace function public.numbers(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); a date := least(p_from, p_to); b date := greatest(p_from, p_to);
begin
  if me is null or not exists (select 1 from yamb.admins x where x.user_id = me) then raise exception 'YC_ADMIN'; end if;
  if b - a > 400 then a := b - 400; end if;
  return jsonb_build_object(
    'from', a, 'to', b,
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', v.day, 'views', v.views, 'people', v.people, 'app', v.app_people) order by v.day)
                      from (select day, sum(views)::int as views, sum(people)::int as people,
                                   (sum(people) filter (where app))::int as app_people
                            from yamb.visits where day between a and b group by day) v), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('src', s.src, 'people', s.people, 'views', s.views) order by s.people desc)
                         from (select src, sum(people)::int as people, sum(views)::int as views from yamb.visits
                               where day between a and b group by src order by sum(people) desc limit 30) s), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('page', s.page, 'people', s.people, 'views', s.views) order by s.people desc)
                       from (select page, sum(people)::int as people, sum(views)::int as views from yamb.visits
                             where day between a and b group by page order by sum(people) desc limit 30) s), '[]'::jsonb),
    'langs', coalesce((select jsonb_object_agg(s.lang, s.people)
                       from (select lang, sum(people)::int as people from yamb.visits where day between a and b group by lang) s), '{}'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('day', e.day, 'ev', e.ev, 'mode', e.mode, 'n', e.n, 'people', e.people) order by e.day, e.ev, e.mode)
                        from yamb.events e where e.day between a and b), '[]'::jsonb),
    'stats', coalesce((select jsonb_agg(jsonb_build_object('k', x.k, 'v', x.v, 'n', x.n, 'sum', x.sum) order by x.k, x.n desc)
                       from (select k, v, sum(n)::int as n, sum(sum)::bigint as sum from yamb.stats where day between a and b group by k, v) x), '[]'::jsonb),
    'accounts', jsonb_build_object('all', (select count(*) from public.profiles),
                                   'new', (select count(*) from public.profiles p where p.created_at::date between a and b)),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', s.day, 'players', s.n) order by s.day)
                       from (select day, count(*)::int as n from public.daily_scores where day between a and b
                               and user_id not in (select x.user_id from yamb.admins x) group by day) s), '[]'::jsonb),
    -- Plus bought for real: paid in the live shop, not refunded, and not by an admin (test purchases stay out)
    'plus', coalesce((select jsonb_agg(jsonb_build_object('day', o.day, 'n', o.n) order by o.day)
                      from (select (paid_at at time zone 'utc')::date as day, count(distinct user_id)::int as n from yamb.orders
                            where env = 'live' and status <> 'refunded' and refunded < greatest(net, 1)
                              and user_id not in (select x.user_id from yamb.admins x)
                              and (paid_at at time zone 'utc')::date between a and b group by 1) o), '[]'::jsonb),
    -- signed-in players who finished a game in a week, and how many of them finished one the week after
    'weeks', coalesce((select jsonb_agg(jsonb_build_object('week', w.wk, 'players', w.players, 'back', w.back) order by w.wk)
                       from (select x.wk, count(*)::int as players, count(y.user_id)::int as back
                             from (select distinct r.user_id, date_trunc('week', r.finished_at)::date as wk from public.results r
                                   where r.finished_at >= a - 7 and r.finished_at < b + 8
                                     and r.user_id not in (select x.user_id from yamb.admins x)) x
                             left join (select distinct r.user_id, date_trunc('week', r.finished_at)::date as wk from public.results r
                                        where r.finished_at >= a and r.finished_at < b + 15) y
                               on y.user_id = x.user_id and y.wk = x.wk + 7
                             where x.wk between date_trunc('week', a::timestamp)::date and b
                             group by x.wk) w), '[]'::jsonb));
end $$;

-- whether the signed-in player may open the Numbers page; the game then stops counting that device's own visits
create or replace function public.am_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (select 1 from yamb.admins x where x.user_id = auth.uid());
$$;
revoke all on function public.am_admin() from public, anon, authenticated;
grant execute on function public.am_admin() to authenticated;

revoke all on function yamb.visitor() from public, anon, authenticated;
revoke all on function yamb.is_bot() from public, anon, authenticated;
revoke all on function yamb.bump(text, text, integer) from public, anon, authenticated;
revoke all on function public.count_visit(text, text, text, boolean, text, integer), public.count_event(text, text), public.count_stats(jsonb),
  public.numbers(date, date) from public, anon, authenticated;
grant execute on function public.count_visit(text, text, text, boolean, text, integer), public.count_event(text, text), public.count_stats(jsonb)
  to anon, authenticated;
grant execute on function public.numbers(date, date) to authenticated;

-- ---------------------------------------------------------------- Yamb Café Plus
-- A one-time unlock, sold through Polar (the merchant of record). Polar tells the database about a payment or a refund
-- through the Edge Function polar-webhook, which alone may call yamb_order (with the project's secret key). The game
-- only ever asks whether the signed-in player has Plus. Testers are given Plus by a line in yamb.plus_gifts.
create table if not exists yamb.orders (
  id          text primary key check (char_length(id) between 4 and 80),   -- Polar's order id
  user_id     uuid not null references auth.users (id) on delete cascade,
  env         text not null check (env in ('sandbox', 'live')),
  status      text not null,
  net         integer not null default 0,      -- cents, before tax
  tax         integer not null default 0,
  total       integer not null default 0,
  refunded    integer not null default 0,      -- net cents refunded
  currency    text not null default 'eur',
  paid_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists orders_user on yamb.orders (user_id);
-- the regulars' wall and the Plus mark on the high scores: shown only when the owner switches it on
alter table public.profiles add column if not exists wall boolean not null default false;
-- whether other players see Plus and the thank-you heart on this player's portrait (part of what Plus is; can be hidden)
alter table public.profiles add column if not exists show_plus boolean not null default true;
create table if not exists yamb.plus_gifts (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  why         text not null default '',
  created_at  timestamptz not null default now()
);
-- a gift can start later: testers play the free game first and get Plus from the third week
alter table yamb.plus_gifts add column if not exists starts date;
revoke all on yamb.orders, yamb.plus_gifts from public, anon, authenticated;
-- friends' tables, invites, badges and gift links (described further down, with their functions)
create table if not exists yamb.friend_tables (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 24),
  owner       uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists yamb.friend_seats (
  table_id    uuid not null references yamb.friend_tables (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  ref         text not null unique check (ref ~ '^[A-HJ-NP-Z2-9]{6}$'),   -- this player's invite code for this table
  joined_at   timestamptz not null default now(),
  primary key (table_id, user_id)
);
create index if not exists friend_seats_user on yamb.friend_seats (user_id);
create table if not exists yamb.invites (
  user_id     uuid primary key references auth.users (id) on delete cascade,   -- the player who came
  invited_by  uuid not null references auth.users (id) on delete cascade,      -- whose code brought them
  at          timestamptz not null default now()
);
create index if not exists invites_by on yamb.invites (invited_by);
create table if not exists yamb.badges (
  user_id     uuid not null references auth.users (id) on delete cascade,
  badge       text not null check (badge in ('host')),
  at          timestamptz not null default now(),
  primary key (user_id, badge)
);
-- gift links (yambcafe.com/?dar=CODE) that put Plus on the account that opens them, e.g. for testers.
-- The codes are made in the SQL editor only and never written in this file, which is public.
create table if not exists yamb.gift_codes (
  code        text primary key check (code ~ '^[A-Z0-9-]{6,32}$'),
  why         text not null default 'tester',
  uses_left   integer not null default 30,
  until       date,
  created_at  timestamptz not null default now()
);
alter table yamb.gift_codes add column if not exists starts date;   -- Plus from this day (null: at once)
revoke all on yamb.friend_tables, yamb.friend_seats, yamb.invites, yamb.badges, yamb.gift_codes from public, anon, authenticated;

-- v12.8: only purchases in the live shop count. A purchase in Polar's test shop (?plus=test, a public test card) gives
-- Plus only to an admin, so the owner can still try the checkout before and after launch.
-- whether a player has Plus, since when, and the thank-you pin (paid more than the €4.99 minimum; a buyer in Europe
-- pays VAT inside the price, so the test is on the amount before tax: €5.20 is above any VAT share of €4.99 and below
-- any VAT share of €6.99)
create or replace function yamb.plus_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when not coalesce(ga.act, false) and o.since is null then
      jsonb_build_object('plus', false) || case when g.user_id is not null then jsonb_build_object('gift', true, 'from', g.starts) else '{}'::jsonb end
    else jsonb_build_object('plus', true, 'since', least(ga.since, o.since), 'pin', coalesce(o.pin, false), 'gift', coalesce(ga.act, false))
  end
  from (select 1) one
  left join yamb.plus_gifts g on g.user_id = p_user
  left join lateral (select g.user_id is not null and (g.starts is null or g.starts <= (now() at time zone 'utc')::date) as act,
                            case when g.user_id is not null then greatest(g.created_at, g.starts::timestamp at time zone 'utc') end as since) ga on true
  left join lateral (select min(x.paid_at) as since, bool_or(x.net - x.refunded >= 520) as pin from yamb.orders x
                     where x.user_id = p_user and x.status in ('paid', 'partially_refunded') and x.net - x.refunded > 0
                       and (x.env = 'live' or exists (select 1 from yamb.admins ad where ad.user_id = p_user))) o on true
$$;

create or replace function yamb.has_plus(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from yamb.plus_gifts g where g.user_id = p_user and (g.starts is null or g.starts <= (now() at time zone 'utc')::date))
      or exists (select 1 from yamb.orders x where x.user_id = p_user and x.status in ('paid', 'partially_refunded') and x.net - x.refunded > 0
                   and (x.env = 'live' or exists (select 1 from yamb.admins ad where ad.user_id = p_user)))
$$;

-- on or off: the player's portrait on the regulars' wall and the Plus mark beside their name on the high scores
create or replace function public.set_wall(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if coalesce(p_on, false) and yamb.plus_on() and not yamb.has_plus(me) then raise exception 'YC_PLUS'; end if;
  insert into public.profiles (id, wall) values (me, coalesce(p_on, false))
  on conflict (id) do update set wall = excluded.wall, updated_at = now();
  return jsonb_build_object('wall', coalesce(p_on, false));
end $$;

-- on or off: Plus and the thank-you heart on the player's portrait, for other players to see
create or replace function public.set_show_plus(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  insert into public.profiles (id, show_plus) values (me, coalesce(p_on, true))
  on conflict (id) do update set show_plus = excluded.show_plus, updated_at = now();
  return jsonb_build_object('show_plus', coalesce(p_on, true));
end $$;

-- the regulars' wall: players who chose to be on it (only Plus owners while Plus is on), oldest first (names and portraits only)
create or replace function public.regulars_wall() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', w.name, 'avatar', w.avatar, 'since', w.since, 'me', w.id = auth.uid(),
                                               'pin', w.pin, 'host', w.host) order by w.since), '[]'::jsonb)
  from (select p.id, coalesce(nullif(p.name, ''), '') as name, p.avatar,
               case when yamb.plus_on() then (x.p ->> 'since')::timestamptz else p.created_at end as since,
               yamb.plus_on() and coalesce((x.p ->> 'pin')::boolean, false) and coalesce(p.show_plus, true) as pin,
               exists (select 1 from yamb.badges b where b.user_id = p.id and b.badge = 'host') as host
        from public.profiles p cross join lateral (select yamb.plus_of(p.id) as p) x
        where p.wall and (not yamb.plus_on() or yamb.has_plus(p.id))
        order by 4
        limit 300) w
$$;

create or replace function public.my_plus() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'YC_SIGNIN'; end if;
  return yamb.plus_of(auth.uid());
end $$;

-- a payment or refund reported by Polar (the order as Polar sends it). Only the secret key may call this.
create or replace function public.yamb_order(p_order jsonb, p_env text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; oid text := p_order ->> 'id'; st text := coalesce(p_order ->> 'status', '');
begin
  if oid is null or char_length(oid) not between 4 and 80 then raise exception 'YC_ORDER'; end if;
  begin
    uid := coalesce(nullif(p_order -> 'customer' ->> 'external_id', ''), nullif(p_order -> 'metadata' ->> 'user_id', ''))::uuid;
  exception when others then uid := null;
  end;
  if uid is null or not exists (select 1 from auth.users u where u.id = uid) then
    return jsonb_build_object('ok', false, 'why', 'no player');
  end if;
  insert into yamb.orders as o (id, user_id, env, status, net, tax, total, refunded, currency, paid_at, updated_at)
  values (oid, uid, case when p_env = 'live' then 'live' else 'sandbox' end, st,
          coalesce((p_order ->> 'net_amount')::integer, 0), coalesce((p_order ->> 'tax_amount')::integer, 0),
          coalesce((p_order ->> 'total_amount')::integer, 0), coalesce((p_order ->> 'refunded_amount')::integer, 0),
          lower(coalesce(p_order ->> 'currency', 'eur')), coalesce((p_order ->> 'created_at')::timestamptz, now()), now())
  on conflict (id) do update set status = excluded.status, refunded = greatest(o.refunded, excluded.refunded),
    net = excluded.net, tax = excluded.tax, total = excluded.total, updated_at = now();
  return jsonb_build_object('ok', true) || yamb.plus_of(uid);
end $$;

revoke all on function yamb.plus_of(uuid) from public, anon, authenticated;
revoke all on function yamb.has_plus(uuid) from public, anon, authenticated;
revoke all on function public.my_plus(), public.yamb_order(jsonb, text), public.set_wall(boolean), public.set_show_plus(boolean), public.regulars_wall() from public, anon, authenticated;
grant execute on function public.my_plus(), public.set_wall(boolean), public.set_show_plus(boolean) to authenticated;
grant execute on function public.regulars_wall() to anon, authenticated;
grant execute on function public.yamb_order(jsonb, text) to service_role;
-- ---------------------------------------------------------------- friends' tables (Stol prijatelja) and the Šef sale badge
-- A friends' table is a small private league for the Daily Yamb: the people at it see each other's Daily scores for the
-- day and the week, and nobody else does. Every member has an invite code of their own for the table. Whoever first
-- brings a player in through their code is remembered, once; three such friends who keep playing (at least three
-- finished games a week, three weeks in a row) earn the inviter the Šef sale badge. Plus is never given for inviting.
create or replace function yamb.clean_text(p text, n integer) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'), '[\u0001-\u001F\u007F<>]', '', 'g')), n)
$$;

-- six letters and digits that can't be mixed up (no I, O, 0 or 1), not used by any other seat
create or replace function yamb.new_ref() returns text
language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text;
begin
  loop
    r := '';
    for i in 1..6 loop r := r || substr(a, 1 + floor(random() * 32)::integer, 1); end loop;
    exit when not exists (select 1 from yamb.friend_seats s where s.ref = r);
  end loop;
  return r;
end $$;

-- the longest run of weeks in a row (Monday to Sunday, UTC) with at least three finished games, from the week they came
create or replace function yamb.kept_weeks(p_user uuid, p_since timestamptz) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(max(z.n), 0)::integer from (
    select count(*) as n from (
      select w.wk - (row_number() over (order by w.wk))::integer * 7 as grp
      from (select (date_trunc('week', r.finished_at at time zone 'utc'))::date as wk
            from public.results r
            where r.user_id = p_user and r.finished_at >= (date_trunc('week', p_since at time zone 'utc') at time zone 'utc')
            group by 1 having count(*) >= 3) w) g
    group by g.grp) z
$$;

create or replace function yamb.host_progress(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'badge', exists (select 1 from yamb.badges b where b.user_id = p_user and b.badge = 'host'),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(nullif(p.name, ''), ''), 'avatar', p.avatar,
                                  'weeks', least(yamb.kept_weeks(i.user_id, i.at), 3)) order by i.at)
                         from yamb.invites i left join public.profiles p on p.id = i.user_id
                         where i.invited_by = p_user), '[]'::jsonb))
$$;

-- gives the badge once three friends have kept playing; once earned it stays
create or replace function yamb.check_host(p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_user is null then return false; end if;
  if exists (select 1 from yamb.badges b where b.user_id = p_user and b.badge = 'host') then return true; end if;
  if (select count(*) from yamb.invites i where i.invited_by = p_user and yamb.kept_weeks(i.user_id, i.at) >= 3) >= 3 then
    insert into yamb.badges (user_id, badge) values (p_user, 'host') on conflict do nothing;
    return true;
  end if;
  return false;
end $$;

-- the player's tables (with how many played that day and their own place), and their way to Šef sale
create or replace function public.my_friend_tables(p_day date) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine integer;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  perform yamb.check_host(me);
  select d.score into mine from public.daily_scores d where d.user_id = me and d.day = p_day;
  return jsonb_build_object(
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'ref', s.ref, 'owner', coalesce(t.owner = me, false),
               'seats', (select count(*) from yamb.friend_seats x where x.table_id = t.id),
               'played', (select count(*) from yamb.friend_seats x join public.daily_scores d on d.user_id = x.user_id and d.day = p_day
                          where x.table_id = t.id),
               'mine', mine,
               'place', case when mine is null then null else 1 + (select count(*) from yamb.friend_seats x
                          join public.daily_scores d on d.user_id = x.user_id and d.day = p_day
                          where x.table_id = t.id and d.score > mine) end)
             order by s.joined_at)
      from yamb.friend_seats s join yamb.friend_tables t on t.id = s.table_id where s.user_id = me), '[]'::jsonb),
    'host', yamb.host_progress(me));
end $$;

create or replace function public.make_friend_table(p_name text, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); nm text := yamb.clean_text(p_name, 24); tid uuid;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if nm = '' then raise exception 'YC_NAME'; end if;
  if (select count(*) from yamb.friend_seats s where s.user_id = me) >= 5 then raise exception 'YC_TOOMANY'; end if;
  insert into public.profiles (id) values (me) on conflict do nothing;
  insert into yamb.friend_tables (name, owner) values (nm, me) returning id into tid;
  insert into yamb.friend_seats (table_id, user_id, ref) values (tid, me, yamb.new_ref());
  return public.my_friend_tables(p_day) || jsonb_build_object('made', tid);
end $$;

-- what an invite link opens: the table's name, who invites, how many sit there (anyone may ask, with the code)
create or replace function public.peek_friend_table(p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', t.name, 'by', coalesce(nullif(p.name, ''), ''), 'avatar', p.avatar,
                            'seats', (select count(*) from yamb.friend_seats x where x.table_id = t.id))
  from yamb.friend_seats s join yamb.friend_tables t on t.id = s.table_id left join public.profiles p on p.id = s.user_id
  where s.ref = upper(btrim(coalesce(p_ref, '')))
$$;

create or replace function public.join_friend_table(p_ref text, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); tid uuid; inviter uuid;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  select x.table_id, x.user_id into tid, inviter from yamb.friend_seats x where x.ref = upper(btrim(coalesce(p_ref, '')));
  if tid is null then raise exception 'YC_NOTABLE'; end if;
  if not exists (select 1 from yamb.friend_seats x where x.table_id = tid and x.user_id = me) then
    if (select count(*) from yamb.friend_seats x where x.user_id = me) >= 5 then raise exception 'YC_TOOMANY'; end if;
    if (select count(*) from yamb.friend_seats x where x.table_id = tid) >= 30 then raise exception 'YC_FULL'; end if;
    insert into public.profiles (id) values (me) on conflict do nothing;
    insert into yamb.friend_seats (table_id, user_id, ref) values (tid, me, yamb.new_ref());
    if inviter <> me then insert into yamb.invites (user_id, invited_by) values (me, inviter) on conflict do nothing; end if;
  end if;
  return public.my_friend_tables(p_day) || jsonb_build_object('joined', tid);
end $$;

-- one table's Daily for the day and the week, for the people at it only
create or replace function public.friend_table_board(p_table uuid, p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); mon date := date_trunc('week', p_day::timestamp)::date;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if not exists (select 1 from yamb.friend_seats s where s.table_id = p_table and s.user_id = me) then raise exception 'YC_NOTABLE'; end if;
  return (select jsonb_build_object('id', t.id, 'name', t.name, 'owner', coalesce(t.owner = me, false), 'day', p_day, 'from', mon, 'to', mon + 6,
    'ref', (select s.ref from yamb.friend_seats s where s.table_id = t.id and s.user_id = me),
    'seats', coalesce((
      select jsonb_agg(jsonb_build_object('name', coalesce(nullif(p.name, ''), ''), 'avatar', p.avatar, 'me', s.user_id = me,
               'card', yamb.card_key(s.user_id), 'today', d.score, 'week', w.total, 'days', coalesce(w.days, 0),
               'host', exists (select 1 from yamb.badges b where b.user_id = s.user_id and b.badge = 'host'),
               'plus', coalesce(p.show_plus, true) and yamb.has_plus(s.user_id),
               'pin', coalesce(p.show_plus, true) and coalesce((yamb.plus_of(s.user_id) ->> 'pin')::boolean, false))
             order by d.score desc nulls last, w.total desc nulls last, s.joined_at)
      from yamb.friend_seats s
      left join public.profiles p on p.id = s.user_id
      left join public.daily_scores d on d.user_id = s.user_id and d.day = p_day
      left join lateral (select sum(x.score)::integer as total, count(*)::integer as days from public.daily_scores x
                         where x.user_id = s.user_id and x.day between mon and mon + 6) w on true
      where s.table_id = t.id), '[]'::jsonb))
    from yamb.friend_tables t where t.id = p_table);
end $$;

-- getting up from a table: the oldest player left takes it over; an empty table is cleared away
create or replace function public.leave_friend_table(p_table uuid, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  delete from yamb.friend_seats s where s.table_id = p_table and s.user_id = me;
  update yamb.friend_tables t set owner = (select s.user_id from yamb.friend_seats s where s.table_id = t.id order by s.joined_at limit 1)
  where t.id = p_table and (t.owner = me or t.owner is null);
  delete from yamb.friend_tables t where t.id = p_table and not exists (select 1 from yamb.friend_seats s where s.table_id = t.id);
  return public.my_friend_tables(p_day);
end $$;

-- a gift link: Plus for the account that opens it, while the code has uses left and has not run out
create or replace function public.redeem_gift(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text := upper(btrim(coalesce(p_code, ''))); w text; st date;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if yamb.has_plus(me) or exists (select 1 from yamb.plus_gifts g where g.user_id = me) then return yamb.plus_of(me) || jsonb_build_object('had', true); end if;
  update yamb.gift_codes g set uses_left = g.uses_left - 1
  where g.code = c and g.uses_left > 0 and (g.until is null or g.until >= (now() at time zone 'utc')::date)
  returning g.why, g.starts into w, st;
  if w is null then raise exception 'YC_GIFT'; end if;
  insert into public.profiles (id) values (me) on conflict do nothing;
  insert into yamb.plus_gifts (user_id, why, starts) values (me, left('gift ' || c || ': ' || w, 80), st) on conflict do nothing;
  return yamb.plus_of(me);
end $$;

revoke all on function yamb.clean_text(text, integer), yamb.new_ref(), yamb.kept_weeks(uuid, timestamptz), yamb.host_progress(uuid),
  yamb.check_host(uuid) from public, anon, authenticated;
revoke all on function public.my_friend_tables(date), public.make_friend_table(text, date), public.peek_friend_table(text),
  public.join_friend_table(text, date), public.friend_table_board(uuid, date), public.leave_friend_table(uuid, date),
  public.redeem_gift(text) from public, anon, authenticated;
grant execute on function public.my_friend_tables(date), public.make_friend_table(text, date), public.join_friend_table(text, date),
  public.friend_table_board(uuid, date), public.leave_friend_table(uuid, date), public.redeem_gift(text) to authenticated;
grant execute on function public.peek_friend_table(text) to anon, authenticated;
-- a gift link for testers (pick your own code; the link is then yambcafe.com/?dar=THE-CODE):
--   insert into yamb.gift_codes (code, why, uses_left, until, starts) values ('THE-CODE', 'tester', 25, '2026-12-27', '2026-12-14');
-- (starts: the day Plus switches on; leave it out for Plus at once)
-- ---------------------------------------------------------------- feedback from players ("Pošalji dojam") for the Numbers page
-- A message, its kind, optional stars, the game's version, language and device type; the account if signed in.
-- Kept for up to a year. Only admins read it (feedback_list).
create table if not exists yamb.feedback (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  user_id   uuid references auth.users (id) on delete set null,
  kind      text not null default 'other' check (kind in ('bug', 'idea', 'like', 'other')),
  stars     smallint check (stars between 1 and 5),
  body      text not null check (char_length(body) between 1 and 2000),
  version   text, lang text, device text, screen text
);
create index if not exists feedback_at on yamb.feedback (at desc);
revoke all on yamb.feedback from public, anon, authenticated;

create or replace function public.send_feedback(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); b text := btrim(coalesce(p ->> 'body', '')); k text := coalesce(p ->> 'kind', 'other'); s integer;
begin
  if b = '' then raise exception 'YC_EMPTY'; end if;
  if k not in ('bug', 'idea', 'like', 'other') then k := 'other'; end if;
  begin s := nullif(p ->> 'stars', '')::integer; exception when others then s := null; end;
  if s is not null and (s < 1 or s > 5) then s := null; end if;
  -- at most 20 a day from one account, and 300 a day from everyone signed out together
  if me is not null and (select count(*) from yamb.feedback f where f.user_id = me and f.at > now() - interval '1 day') >= 20 then raise exception 'YC_LIMIT'; end if;
  if me is null and (select count(*) from yamb.feedback f where f.user_id is null and f.at > now() - interval '1 day') >= 300 then raise exception 'YC_LIMIT'; end if;
  delete from yamb.feedback where at < now() - interval '1 year';
  insert into yamb.feedback (user_id, kind, stars, body, version, lang, device, screen)
  values (me, k, s, left(b, 2000), left(p ->> 'version', 20), left(p ->> 'lang', 8), left(p ->> 'device', 60), left(p ->> 'screen', 20));
  return jsonb_build_object('ok', true);
end $$;

-- v15.20: what the owner has dealt with on the Numbers page. A message ('f:' and its id) or an error ('e:' and a hash of its
-- text) marked done moves to the archive there; nothing is deleted. An error that comes again after that is open again.
create table if not exists yamb.numbers_done (key text primary key check (char_length(key) <= 60), at timestamptz not null default now());
revoke all on yamb.numbers_done from public, anon, authenticated;

create or replace function public.numbers_done(p_key text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from yamb.admins x where x.user_id = me) then raise exception 'YC_ADMIN'; end if;
  if p_key is null or p_key !~ '^(f:[0-9]{1,18}|e:[0-9a-f]{32})$' then raise exception 'YC_BAD'; end if;
  if p_on then insert into yamb.numbers_done (key) values (p_key) on conflict (key) do update set at = now();
  else delete from yamb.numbers_done where key = p_key; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.numbers_done(text, boolean) from public, anon, authenticated;
grant execute on function public.numbers_done(text, boolean) to authenticated;

create or replace function public.feedback_list(p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from yamb.admins x where x.user_id = me) then raise exception 'YC_ADMIN'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('key', 'f:' || f.id, 'done', exists (select 1 from yamb.numbers_done d where d.key = 'f:' || f.id), 'at', f.at, 'kind', f.kind, 'stars', f.stars, 'body', f.body, 'version', f.version,
             'lang', f.lang, 'device', f.device, 'screen', f.screen, 'signed', f.user_id is not null,
             'name', coalesce(nullif(p.name, ''), ''),
             'tester', f.user_id is not null and exists (select 1 from yamb.plus_gifts g where g.user_id = f.user_id)) order by f.at desc)
    from (select * from yamb.feedback order by at desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) f
    left join public.profiles p on p.id = f.user_id), '[]'::jsonb);
end $$;

revoke all on function public.send_feedback(jsonb), public.feedback_list(integer) from public, anon, authenticated;
grant execute on function public.send_feedback(jsonb) to anon, authenticated;
grant execute on function public.feedback_list(integer) to authenticated;

-- ---------------------------------------------------------------- duels, kept here so the challenger hears the result
-- A signed-in player's duel (the random id in its link, their score and the rules) is kept for 30 days. Whoever plays it
-- from the link, signed in or not, leaves a name and a score under it, which the challenger sees in the game (and, with
-- notifications on, as a message). Of a signed-out friend nothing else is kept: they are told apart only by the game's
-- random device code, so that playing the same duel twice counts once.
create table if not exists yamb.duels (
  id          text primary key check (id ~ '^[a-z0-9]{8,24}$'),
  owner       uuid not null references auth.users (id) on delete cascade,
  score       integer not null check (score between 0 and 20000),
  rules       text not null check (char_length(rules) <= 400),
  created_at  timestamptz not null default now()
);
create index if not exists duels_owner on yamb.duels (owner, created_at desc);
create table if not exists yamb.duel_answers (
  duel_id     text not null references yamb.duels (id) on delete cascade,
  who         text not null check (char_length(who) between 3 and 64),   -- the account, or 'd:' and the device code
  user_id     uuid references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 16),
  score       integer not null check (score between 0 and 20000),
  at          timestamptz not null default now(),
  seen        boolean not null default false,     -- the challenger has looked
  pushed      boolean not null default false,     -- handed to the notifications (or there were none to hand it to)
  primary key (duel_id, who)
);
create index if not exists duel_answers_new on yamb.duel_answers (duel_id) where not pushed;
revoke all on yamb.duels, yamb.duel_answers from public, anon, authenticated;

-- the challenger, when the duel is finished or sent: keep it (at most 50 a day)
create or replace function public.duel_post(p_id text, p_score integer, p_rules text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); o uuid;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if coalesce(p_id, '') !~ '^[a-z0-9]{8,24}$' or p_score is null or p_score < 0 or p_score > 20000 then raise exception 'YC_DUEL'; end if;
  select d.owner into o from yamb.duels d where d.id = p_id;
  if o is not null then return jsonb_build_object('kept', o = me); end if;
  if (select count(*) from yamb.duels d where d.owner = me and d.created_at > now() - interval '1 day') >= 50 then raise exception 'YC_LIMIT'; end if;
  delete from yamb.duels where created_at < now() - interval '30 days';
  insert into public.profiles (id) values (me) on conflict do nothing;
  insert into yamb.duels (id, owner, score, rules) values (p_id, me, p_score, left(coalesce(p_rules, ''), 400)) on conflict do nothing;
  return jsonb_build_object('kept', true);
end $$;

-- a friend who played it from the link (signed in or not); a duel takes up to 30 answers, one from each account or device
create or replace function public.duel_answer(p_id text, p_device text, p_name text, p_score integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); did text; o uuid; w text;
begin
  if p_score is null or p_score < 0 or p_score > 20000 then raise exception 'YC_DUEL'; end if;
  select d.id, d.owner into did, o from yamb.duels d where d.id = p_id and d.created_at > now() - interval '30 days';
  if did is null then return jsonb_build_object('kept', false); end if;
  if me is not null and me = o then return jsonb_build_object('kept', false, 'own', true); end if;
  if me is null and coalesce(p_device, '') !~ '^[a-z0-9]{8,40}$' then raise exception 'YC_DUEL'; end if;
  w := case when me is not null then me::text else 'd:' || p_device end;
  if exists (select 1 from yamb.duel_answers a where a.duel_id = did and a.who = w) then return jsonb_build_object('kept', true, 'had', true); end if;
  if (select count(*) from yamb.duel_answers a where a.duel_id = did) >= 30 then return jsonb_build_object('kept', false, 'full', true); end if;
  insert into yamb.duel_answers (duel_id, who, user_id, name, score)
  values (did, w, me, coalesce(yamb.clean_name(p_name), ''), p_score) on conflict do nothing;
  return jsonb_build_object('kept', true);
end $$;

-- the challenger's duels of the last 30 days (the newest 20), each with who played it
create or replace function public.my_duels() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'score', d.score, 'rules', d.rules, 'at', d.created_at,
             'answers', coalesce((select jsonb_agg(jsonb_build_object('name', a.name, 'score', a.score, 'at', a.at, 'seen', a.seen) order by a.at)
                                  from yamb.duel_answers a where a.duel_id = d.id), '[]'::jsonb)) order by d.created_at desc)
    from (select * from yamb.duels x where x.owner = me and x.created_at > now() - interval '30 days' order by x.created_at desc limit 20) d), '[]'::jsonb);
end $$;

-- the challenger has looked at the answers (all of them, or one duel's)
create or replace function public.duels_seen(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  update yamb.duel_answers a set seen = true from yamb.duels d
  where a.duel_id = d.id and d.owner = me and (p_id is null or d.id = p_id) and not a.seen;
  get diagnostics n = row_count;
  return jsonb_build_object('seen', n);
end $$;

revoke all on function public.duel_post(text, integer, text), public.duel_answer(text, text, text, integer), public.my_duels(),
  public.duels_seen(text) from public, anon, authenticated;
grant execute on function public.duel_post(text, integer, text), public.my_duels(), public.duels_seen(text) to authenticated;
grant execute on function public.duel_answer(text, text, text, integer) to anon, authenticated;

-- ---------------------------------------------------------------- friends: who is in the café now, and invites to a game (v12.5)
-- Each signed-in player has one friend code (yambcafe.com/?pr=CODE). Opening a friend's link and saying yes makes the two
-- friends at once: sharing the link is the asking. People who sit at the same friends' table are suggested; there a tap
-- asks, and the other says yes or no. Friends see each other's name, portrait, and whether the game is open right now
-- ("in the café"), never more. A player is shown by their code, never by their account id.
-- A host waiting for players can invite a friend to the game: the friend's open game shows it, a closed one gets a
-- notification (if switched on). The answer is one of three fixed replies; there is no free text.
create table if not exists yamb.friend_refs (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  ref         text not null unique check (ref ~ '^[A-HJ-NP-Z2-9]{6}$')
);
create table if not exists yamb.friends (
  a           uuid not null references auth.users (id) on delete cascade,
  b           uuid not null references auth.users (id) on delete cascade,
  at          timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);                                                      -- kept both ways round: (a, b) and (b, a)
create table if not exists yamb.friend_asks (
  from_id     uuid not null references auth.users (id) on delete cascade,
  to_id       uuid not null references auth.users (id) on delete cascade,
  at          timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index if not exists friend_asks_to on yamb.friend_asks (to_id);
create table if not exists yamb.here (                 -- when the player last had the game open (signed in)
  user_id     uuid primary key references auth.users (id) on delete cascade,
  at          timestamptz not null default now()
);
create table if not exists yamb.game_invites (
  id          bigserial primary key,
  from_id     uuid not null references auth.users (id) on delete cascade,
  to_id       uuid not null references auth.users (id) on delete cascade,
  code        text not null check (code ~ '^[A-Z0-9]{5}$'),
  rules       text not null default '' check (char_length(rules) <= 40),
  at          timestamptz not null default now(),
  answer      text check (answer in ('yes', 'later', 'no')),
  answered_at timestamptz,
  told        boolean not null default false,       -- the host's game has shown the answer
  pushed      boolean not null default false        -- handed to the notifications (or too old to send)
);
create index if not exists game_invites_to on yamb.game_invites (to_id, at desc);
create index if not exists game_invites_from on yamb.game_invites (from_id, at desc);
-- v12.6: an invite is to a game now (code), a duel (extra: the duel link's code), today's Daily (extra: the day) or a
-- friends' table (extra: the inviter's code for that table). rules holds what the card shows: rules, a score, a table name.
alter table yamb.game_invites add column if not exists kind text not null default 'game';
alter table yamb.game_invites add column if not exists extra text not null default '';
alter table yamb.game_invites drop constraint if exists game_invites_code_check;
alter table yamb.game_invites drop constraint if exists game_invites_kind_ok;
alter table yamb.game_invites add constraint game_invites_kind_ok check (
  (kind = 'game' and code ~ '^[A-Z0-9]{5}$' and extra = '')
  or (kind = 'duel' and code = '' and extra ~ '^[A-Za-z0-9._-]{8,160}$')
  or (kind = 'daily' and code = '' and extra ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
  or (kind = 'table' and code = '' and extra ~ '^[A-HJ-NP-Z2-9]{6}$'));
revoke all on yamb.friend_refs, yamb.friends, yamb.friend_asks, yamb.here, yamb.game_invites from public, anon, authenticated;

-- the player's friend code, made the first time it is needed
create or replace function yamb.friend_ref(p_user uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text;
begin
  select f.ref into r from yamb.friend_refs f where f.user_id = p_user;
  if r is not null then return r; end if;
  loop
    r := '';
    for i in 1..6 loop r := r || substr(a, 1 + floor(random() * 32)::integer, 1); end loop;
    exit when not exists (select 1 from yamb.friend_refs f where f.ref = r);
  end loop;
  insert into public.profiles (id) values (p_user) on conflict do nothing;
  insert into yamb.friend_refs (user_id, ref) values (p_user, r) on conflict (user_id) do nothing;
  return (select f.ref from yamb.friend_refs f where f.user_id = p_user);
end $$;

create or replace function yamb.user_of_ref(p_ref text) returns uuid
language sql stable security definer set search_path = '' as $$
  select f.user_id from yamb.friend_refs f where f.ref = upper(btrim(coalesce(p_ref, '')))
$$;

-- a player as a friend sees them: code, name, portrait, the Plus marks they show, and the café
create or replace function yamb.friend_card(p_user uuid) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object('ref', yamb.friend_ref(p_user), 'card', yamb.card_key(p_user), 'name', coalesce(nullif(p.name, ''), ''), 'avatar', p.avatar,
           'plus', coalesce(p.show_plus, true) and yamb.has_plus(p_user),
           'pin', coalesce(p.show_plus, true) and coalesce((yamb.plus_of(p_user) ->> 'pin')::boolean, false),
           'host', exists (select 1 from yamb.badges b where b.user_id = p_user and b.badge = 'host'))
  from (select 1) one left join public.profiles p on p.id = p_user
$$;

create or replace function yamb.make_friends(p_a uuid, p_b uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_a is null or p_b is null or p_a = p_b then return; end if;
  insert into yamb.friends (a, b) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
  delete from yamb.friend_asks x where (x.from_id = p_a and x.to_id = p_b) or (x.from_id = p_b and x.to_id = p_a);
end $$;

-- everything the friends' page and an open game need, in one call (asked about once a minute while the game is open,
-- every 10 seconds while a host waits for answers). p_here: the game is open on screen right now.
create or replace function public.friends_state(p_here boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); out_ans jsonb;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if coalesce(p_here, false) then
    insert into yamb.here as h (user_id, at) values (me, now()) on conflict (user_id) do update set at = now();
  end if;
  delete from yamb.game_invites g where g.at < now() - interval '2 days';
  -- answers to my invites, each shown once
  with got as (update yamb.game_invites g set told = true
               where g.from_id = me and g.kind = 'game' and g.answer is not null and not g.told and g.answered_at > now() - interval '1 hour'
               returning g.id, g.to_id, g.code, g.answer)
  select coalesce(jsonb_agg(jsonb_build_object('id', got.id, 'code', got.code, 'answer', got.answer) || yamb.friend_card(got.to_id)), '[]'::jsonb)
  into out_ans from got;
  return jsonb_build_object(
    'ref', yamb.friend_ref(me),
    'friends', coalesce((
      select jsonb_agg(yamb.friend_card(f.b) || jsonb_build_object('here', coalesce(h.at > now() - interval '2 minutes', false), 'seen', h.at)
                       order by (h.at > now() - interval '2 minutes') desc nulls last, lower(coalesce(p.name, '')), f.at)
      from yamb.friends f left join yamb.here h on h.user_id = f.b left join public.profiles p on p.id = f.b
      where f.a = me), '[]'::jsonb),
    'asks', coalesce((select jsonb_agg(yamb.friend_card(x.from_id) order by x.at desc) from yamb.friend_asks x where x.to_id = me), '[]'::jsonb),
    'asked', coalesce((select jsonb_agg(yamb.friend_ref(x.to_id)) from yamb.friend_asks x where x.from_id = me), '[]'::jsonb),
    -- people at my friends' tables who are not my friends yet and have no question open either way
    'suggest', coalesce((
      select jsonb_agg(yamb.friend_card(s.uid))
      from (select distinct o.user_id as uid from yamb.friend_seats m join yamb.friend_seats o on o.table_id = m.table_id
            where m.user_id = me and o.user_id <> me
              and not exists (select 1 from yamb.friends f where f.a = me and f.b = o.user_id)
              and not exists (select 1 from yamb.friend_asks x where (x.from_id = me and x.to_id = o.user_id) or (x.from_id = o.user_id and x.to_id = me))
            limit 12) s), '[]'::jsonb),
    -- invites for me, still waiting for an answer (a game: 15 minutes; a duel, the Daily, a table: 20 hours)
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'kind', g.kind, 'code', g.code, 'extra', g.extra, 'rules', g.rules, 'at', g.at) || yamb.friend_card(g.from_id) order by g.at desc)
      from yamb.game_invites g
      where g.to_id = me and g.answer is null
        and g.at > now() - case when g.kind = 'game' then interval '15 minutes' else interval '20 hours' end
        and exists (select 1 from yamb.friends f where f.a = me and f.b = g.from_id)), '[]'::jsonb),
    'answers', out_ans,
    'corr', yamb.corr_brief(me));
end $$;

-- a friend's link opened: whose it is (signed out too, so the page can say who calls)
create or replace function public.friend_peek(p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := yamb.user_of_ref(p_ref);
begin
  if u is null then return null; end if;
  return (select jsonb_build_object('name', coalesce(nullif(p.name, ''), ''), 'avatar', p.avatar,
                                    'friends', auth.uid() is not null and exists (select 1 from yamb.friends f where f.a = auth.uid() and f.b = u),
                                    'me', u = auth.uid())
          from (select 1) one left join public.profiles p on p.id = u);
end $$;

-- yes to a friend's link: friends at once
create or replace function public.friend_add(p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid := yamb.user_of_ref(p_ref);
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if u is null then raise exception 'YC_NOFRIEND'; end if;
  if u = me then raise exception 'YC_SELF'; end if;
  if not exists (select 1 from yamb.friends f where f.a = me and f.b = u) then
    if (select count(*) from yamb.friends f where f.a = me) >= 200 or (select count(*) from yamb.friends f where f.a = u) >= 200 then raise exception 'YC_TOOMANY'; end if;
    perform yamb.make_friends(me, u);
  end if;
  return public.friends_state(true) || jsonb_build_object('added', yamb.friend_ref(u));
end $$;

-- asking someone from a friends' table (only people who share a table with me; at most 20 open questions)
create or replace function public.friend_ask(p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid := yamb.user_of_ref(p_ref);
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if u is null or u = me then raise exception 'YC_NOFRIEND'; end if;
  if exists (select 1 from yamb.friends f where f.a = me and f.b = u) then return public.friends_state(true); end if;
  if exists (select 1 from yamb.friend_asks x where x.from_id = u and x.to_id = me) then   -- they asked me already: that's a yes both ways
    perform yamb.make_friends(me, u);
    return public.friends_state(true);
  end if;
  if not exists (select 1 from yamb.friend_seats m join yamb.friend_seats o on o.table_id = m.table_id where m.user_id = me and o.user_id = u) then
    raise exception 'YC_NOFRIEND';
  end if;
  if (select count(*) from yamb.friend_asks x where x.from_id = me) >= 20 then raise exception 'YC_TOOMANY'; end if;
  insert into yamb.friend_asks (from_id, to_id) values (me, u) on conflict do nothing;
  return public.friends_state(true);
end $$;

-- yes or no to someone who asked
create or replace function public.friend_answer(p_ref text, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid := yamb.user_of_ref(p_ref);
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if u is not null and exists (select 1 from yamb.friend_asks x where x.from_id = u and x.to_id = me) then
    if coalesce(p_yes, false) then perform yamb.make_friends(me, u);
    else delete from yamb.friend_asks x where x.from_id = u and x.to_id = me; end if;
  end if;
  return public.friends_state(true);
end $$;

-- no longer friends (both ways; open invites between the two go too)
create or replace function public.friend_remove(p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid := yamb.user_of_ref(p_ref);
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if u is not null then
    delete from yamb.friends f where (f.a = me and f.b = u) or (f.a = u and f.b = me);
    delete from yamb.friend_asks x where (x.from_id = me and x.to_id = u) or (x.from_id = u and x.to_id = me);
    delete from yamb.game_invites g where (g.from_id = me and g.to_id = u) or (g.from_id = u and g.to_id = me);
  end if;
  return public.friends_state(true);
end $$;

-- an invite to a friend: to the game waiting with this code, to a duel I played (its link), to today's Daily I played
-- (my score), or to one of my friends' tables. Once per thing per friend; at most 40 invites a day.
create or replace function public.friend_invite(p_ref text, p_kind text, p_code text, p_extra text, p_label text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid := yamb.user_of_ref(p_ref); k text := coalesce(p_kind, 'game');
        c text := ''; x text := ''; lb text := yamb.clean_text(p_label, 40); sc integer; tb record;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if u is null or not exists (select 1 from yamb.friends f where f.a = me and f.b = u) then raise exception 'YC_NOFRIEND'; end if;
  if k = 'game' then
    c := upper(left(coalesce(p_code, ''), 5));
    if c !~ '^[A-Z0-9]{5}$' then raise exception 'YC_CODE'; end if;
  elsif k = 'duel' then
    x := left(coalesce(p_extra, ''), 160);
    if x !~ '^[A-Za-z0-9._-]{8,160}$' then raise exception 'YC_CODE'; end if;
  elsif k = 'daily' then
    -- my real score for that day, from the checked Daily scores (never what the phone says)
    begin x := (p_extra::date)::text; exception when others then raise exception 'YC_CODE'; end;
    select d.score into sc from public.daily_scores d where d.user_id = me and d.day = p_extra::date;
    if sc is null then raise exception 'YC_NODAILY'; end if;
    lb := sc::text;
  elsif k = 'table' then
    select s.ref, t.name into tb from yamb.friend_seats s join yamb.friend_tables t on t.id = s.table_id
      where s.user_id = me and s.table_id::text = coalesce(p_extra, '');
    if tb.ref is null then raise exception 'YC_NOTABLE'; end if;
    if exists (select 1 from yamb.friend_seats o where o.user_id = u and o.table_id::text = p_extra) then raise exception 'YC_SEATED'; end if;
    x := tb.ref; lb := tb.name;
  else raise exception 'YC_CODE';
  end if;
  if exists (select 1 from yamb.game_invites g where g.from_id = me and g.to_id = u and g.kind = k and g.code = c and g.extra = x
             and g.at > now() - interval '1 day') then
    return jsonb_build_object('ok', true, 'again', true);
  end if;
  if (select count(*) from yamb.game_invites g where g.from_id = me and g.at > now() - interval '1 day') >= 40 then raise exception 'YC_TOOMANY'; end if;
  insert into yamb.game_invites (from_id, to_id, kind, code, extra, rules) values (me, u, k, c, x, lb);
  return jsonb_build_object('ok', true);
end $$;

-- v12.5 phones call this one for a game
create or replace function public.game_invite(p_ref text, p_code text, p_rules text) returns jsonb
language sql security definer set search_path = '' as $$
  select public.friend_invite(p_ref, 'game', p_code, '', p_rules)
$$;

-- the friend's answer: yes (sits down), later (in about ten minutes), no (not now)
create or replace function public.invite_answer(p_id bigint, p_answer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if p_answer is null or p_answer not in ('yes', 'later', 'no') then raise exception 'YC_ANSWER'; end if;
  update yamb.game_invites g set answer = p_answer, answered_at = now(), pushed = true
  where g.id = p_id and g.to_id = me and g.answer is null;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function yamb.friend_ref(uuid), yamb.user_of_ref(text), yamb.friend_card(uuid), yamb.make_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.friends_state(boolean), public.friend_peek(text), public.friend_add(text), public.friend_ask(text),
  public.friend_answer(text, boolean), public.friend_remove(text), public.game_invite(text, text, text), public.invite_answer(bigint, text),
  public.friend_invite(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.friends_state(boolean), public.friend_add(text), public.friend_ask(text), public.friend_answer(text, boolean),
  public.friend_remove(text), public.game_invite(text, text, text), public.invite_answer(bigint, text),
  public.friend_invite(text, text, text, text, text) to authenticated;
grant execute on function public.friend_peek(text) to anon, authenticated;

-- ---------------------------------------------------------------- v15: correspondence Jamb (dopisni jamb)
-- A game with 2 to 4 friends where each plays their turn whenever they have time, over hours or days. The phone rolls
-- the dice (as in a duel) and sends only what was written: the box and its score. The database keeps the moves, checks
-- that it is that player's turn and that the box is still empty, and passes the turn on. Whoever's turn it is gets a
-- notification (if switched on), and a reminder after a day. A game with no move for 7 days is closed; a game whose
-- players have left until only one is at the table ends there. Finished games stay in the list for 7 days, and every
-- game is gone 60 days after its last move. At most 10 open games for each player.
create table if not exists yamb.corr_games (
  id          text primary key check (id ~ '^[a-z0-9]{10}$'),
  rules       jsonb not null check (jsonb_typeof(rules) = 'object' and length(rules::text) <= 600),
  boxes       smallint not null,
  moves       jsonb not null default '[]'::jsonb,   -- [{s: seat, c: column, r: row, v: score, t: unix seconds}]
  turn        smallint not null default 0,
  status      text not null default 'play' check (status in ('play', 'done', 'stale', 'left')),
  created_at  timestamptz not null default now(),
  moved_at    timestamptz not null default now(),
  note        text check (note in ('turn', 'done')),   -- a notification for the next push run
  told        boolean not null default false,        -- those invited have been told about the new game
  reminded    boolean not null default false
);
-- one column without four of its lower rows is 9 boxes, all seven columns are 91 (v15.22)
alter table yamb.corr_games drop constraint if exists corr_games_boxes_check;
alter table yamb.corr_games add constraint corr_games_boxes_check check (boxes between 9 and 91);
create index if not exists corr_games_open on yamb.corr_games (moved_at) where status = 'play';
create table if not exists yamb.corr_seats (
  game_id     text not null references yamb.corr_games (id) on delete cascade,
  seat        smallint not null check (seat between 0 and 3),
  user_id     uuid not null references auth.users (id) on delete cascade,
  left_at     timestamptz,
  seen        integer not null default 0,              -- how many moves there were when this player last looked
  primary key (game_id, seat),
  unique (game_id, user_id)
);
create index if not exists corr_seats_user on yamb.corr_seats (user_id);
revoke all on yamb.corr_games, yamb.corr_seats from public, anon, authenticated;

-- games with no move for 7 days are closed; 60 days after the last move a game is gone
create or replace function yamb.corr_tidy() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update yamb.corr_games g set status = 'stale', note = 'done' where g.status = 'play' and g.moved_at < now() - interval '7 days';
  delete from yamb.corr_games g where g.moved_at < now() - interval '60 days';
end $$;

-- how many boxes a seat has written
create or replace function yamb.corr_done_by(p_moves jsonb, p_seat integer) returns integer
language sql immutable set search_path = '' as $$
  select count(*)::integer from jsonb_array_elements(p_moves) m where (m ->> 's')::integer = p_seat
$$;

-- after a move or someone leaving: the next player still at the table with boxes left, or the end of the game
create or replace function yamb.corr_advance(p_id text, p_from integer) returns void
language plpgsql security definer set search_path = '' as $$
declare g yamb.corr_games; nxt smallint; act integer;
begin
  select * into g from yamb.corr_games x where x.id = p_id;
  if g.id is null or g.status <> 'play' then return; end if;
  select count(*) into act from yamb.corr_seats s where s.game_id = p_id and s.left_at is null;
  select s.seat into nxt from yamb.corr_seats s
  where s.game_id = p_id and s.left_at is null and yamb.corr_done_by(g.moves, s.seat) < g.boxes
  order by (s.seat - p_from + 3) % 4 limit 1;
  if nxt is null then update yamb.corr_games x set status = 'done', note = 'done' where x.id = p_id;
  elsif act < 2 then update yamb.corr_games x set status = 'left', note = 'done' where x.id = p_id;
  else update yamb.corr_games x set turn = nxt, note = 'turn', reminded = false, moved_at = now() where x.id = p_id;
  end if;
end $$;

-- one game as a player at it sees it: the rules, the moves, whose turn, and the people at the table
create or replace function yamb.corr_view(p_id text, p_me uuid, p_moves boolean) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'rules', g.rules, 'status', g.status, 'turn', g.turn, 'n', jsonb_array_length(g.moves),
           'boxes', g.boxes, 'created', g.created_at, 'moved', g.moved_at, 'me', m.seat, 'seen', m.seen, 'last', g.moves -> -1,
           'moves', case when p_moves then g.moves end,
           'players', (select jsonb_agg(yamb.friend_card(s.user_id) || jsonb_build_object('seat', s.seat, 'left', s.left_at is not null) order by s.seat)
                       from yamb.corr_seats s where s.game_id = g.id))
  from yamb.corr_games g join yamb.corr_seats m on m.game_id = g.id and m.user_id = p_me
  where g.id = p_id
$$;

-- a new game with friends (1 to 3 of them, by their codes); the one who starts it plays first
create or replace function public.corr_new(p_refs text[], p_rules jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); ids uuid[] := '{}'; u uuid; r text; ncol integer; nd integer; noff integer := 0; gid text; a text := 'abcdefghijkmnpqrstuvwxyz23456789';
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if p_refs is null or cardinality(p_refs) < 1 or cardinality(p_refs) > 3 then raise exception 'YC_CORR'; end if;
  foreach r in array p_refs loop
    u := yamb.user_of_ref(r);
    if u is null or u = me or u = any(ids) or not exists (select 1 from yamb.friends f where f.a = me and f.b = u) then raise exception 'YC_NOFRIEND'; end if;
    ids := ids || u;
  end loop;
  if p_rules is null or jsonb_typeof(p_rules) <> 'object' or length(p_rules::text) > 600 or jsonb_typeof(p_rules -> 'cols') <> 'array' then raise exception 'YC_CORR'; end if;
  select count(*), count(distinct c) filter (where c in ('down', 'up', 'free', 'mid', 'tomid', 'ann', 'hand')) into ncol, nd
  from jsonb_array_elements_text(p_rules -> 'cols') c;
  if ncol < 1 or ncol > 7 or nd <> ncol then raise exception 'YC_CORR'; end if;
  -- lower rows the house plays without (v15.22): at most four of the five, each named once
  if p_rules ? 'off' then
    if jsonb_typeof(p_rules -> 'off') <> 'array' then raise exception 'YC_CORR'; end if;
    select count(*), count(distinct x) filter (where x in ('kenta', 'triling', 'ful', 'poker', 'jamb')) into noff, nd
    from jsonb_array_elements_text(p_rules -> 'off') x;
    if noff > 4 or nd <> noff then raise exception 'YC_CORR'; end if;
  end if;
  perform yamb.corr_tidy();
  if (select count(*) from yamb.corr_seats s join yamb.corr_games g on g.id = s.game_id where s.user_id = me and s.left_at is null and g.status = 'play') >= 10
    then raise exception 'YC_CORRMAX'; end if;
  if exists (select 1 from unnest(ids) x(uid) where (select count(*) from yamb.corr_seats s join yamb.corr_games g on g.id = s.game_id
             where s.user_id = x.uid and s.left_at is null and g.status = 'play') >= 10) then raise exception 'YC_CORRFULL'; end if;
  if (select count(*) from yamb.corr_seats s join yamb.corr_games g on g.id = s.game_id where s.user_id = me and s.seat = 0 and g.created_at > now() - interval '1 day') >= 20
    then raise exception 'YC_LIMIT'; end if;
  loop
    gid := '';
    for i in 1..10 loop gid := gid || substr(a, 1 + floor(random() * 32)::integer, 1); end loop;
    exit when not exists (select 1 from yamb.corr_games g where g.id = gid);
  end loop;
  insert into yamb.corr_games (id, rules, boxes) values (gid, p_rules, ncol * (13 - noff));
  insert into yamb.corr_seats (game_id, seat, user_id, seen) values (gid, 0, me, 0);
  insert into yamb.corr_seats (game_id, seat, user_id) select gid, x.n::smallint, x.uid from unnest(ids) with ordinality x(uid, n);
  perform yamb.bump('corr', 'new', cardinality(ids) + 1);
  return yamb.corr_view(gid, me, true);
end $$;

-- one of my games, with its moves; looking at it marks the moves as seen
create or replace function public.corr_get(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  perform yamb.corr_tidy();
  update yamb.corr_seats s set seen = (select jsonb_array_length(g.moves) from yamb.corr_games g where g.id = s.game_id)
  where s.game_id = p_id and s.user_id = me;
  if not found then raise exception 'YC_NOGAME'; end if;
  return yamb.corr_view(p_id, me, true);
end $$;

-- my move: the box and its score. p_n is how many moves the phone knew of, so a phone that missed something is refused.
create or replace function public.corr_move(p_id text, p_n integer, p_c text, p_r text, p_v integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g yamb.corr_games; s smallint;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  select * into g from yamb.corr_games x where x.id = p_id for update;
  select m.seat into s from yamb.corr_seats m where m.game_id = p_id and m.user_id = me and m.left_at is null;
  if g.id is null or s is null then raise exception 'YC_NOGAME'; end if;
  if g.status <> 'play' or g.turn <> s or jsonb_array_length(g.moves) <> coalesce(p_n, -1) then raise exception 'YC_CORRTURN'; end if;
  if not (g.rules -> 'cols') ? coalesce(p_c, '')
     or coalesce(p_r, '') not in ('1', '2', '3', '4', '5', '6', 'max', 'min', 'kenta', 'triling', 'ful', 'poker', 'jamb')
     or coalesce(g.rules -> 'off', '[]'::jsonb) ? p_r
     or p_v is null or p_v < 0 or p_v > 400
     or exists (select 1 from jsonb_array_elements(g.moves) m where (m ->> 's')::integer = s and m ->> 'c' = p_c and m ->> 'r' = p_r)
    then raise exception 'YC_MOVES'; end if;
  update yamb.corr_games x set moves = x.moves || jsonb_build_array(jsonb_build_object('s', s, 'c', p_c, 'r', p_r, 'v', p_v, 't', floor(extract(epoch from now()))::bigint)),
    moved_at = now() where x.id = p_id;
  update yamb.corr_seats m set seen = jsonb_array_length(g.moves) + 1 where m.game_id = p_id and m.user_id = me;
  perform yamb.corr_advance(p_id, s);
  return yamb.corr_view(p_id, me, true);
end $$;

-- I get up from the table. If it was my turn, the next one plays; with only one player left, the game ends.
create or replace function public.corr_leave(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g yamb.corr_games; s smallint;
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  select * into g from yamb.corr_games x where x.id = p_id for update;
  update yamb.corr_seats m set left_at = now() where m.game_id = p_id and m.user_id = me and m.left_at is null returning m.seat into s;
  if g.id is null or s is null then return jsonb_build_object('ok', true); end if;
  if g.status <> 'play' then return jsonb_build_object('ok', true); end if;
  if g.turn = s then perform yamb.corr_advance(p_id, s);
  elsif (select count(*) from yamb.corr_seats m where m.game_id = p_id and m.left_at is null) < 2 then
    update yamb.corr_games x set status = 'left', note = 'done' where x.id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- my games: the open ones (my turn first) and those that ended in the last 7 days, with their moves
create or replace function public.corr_list() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  perform yamb.corr_tidy();
  return coalesce((
    select jsonb_agg(yamb.corr_view(x.id, me, true) order by x.mine desc, x.open desc, x.moved_at desc)
    from (select g.id, g.moved_at, g.status = 'play' as open, g.status = 'play' and g.turn = s.seat as mine
          from yamb.corr_seats s join yamb.corr_games g on g.id = s.game_id
          where s.user_id = me and s.left_at is null and (g.status = 'play' or g.moved_at > now() - interval '7 days')
          order by (g.status = 'play' and g.turn = s.seat) desc, g.status = 'play' desc, g.moved_at desc limit 20) x), '[]'::jsonb);
end $$;

-- for the friends' state the game asks for every minute: how many games wait for my move, and which
create or replace function yamb.corr_brief(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', 1, 'open', count(*), 'mine', coalesce(jsonb_agg(g.id) filter (where g.turn = s.seat), '[]'::jsonb),
           'news', count(*) filter (where s.seen < jsonb_array_length(g.moves)))
  from yamb.corr_seats s join yamb.corr_games g on g.id = s.game_id
  where s.user_id = p_me and s.left_at is null and g.status = 'play'
$$;

-- the Numbers page: games by post counted as they start and end (k 'corr'): new (sum = players at the table),
-- and done, stale (7 days without a move) or left (fewer than two players), each with sum = days the game ran
create or replace function yamb.corr_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'play' and old.status = 'play' then
    perform yamb.bump('corr', new.status, greatest(0, ceil(extract(epoch from now() - new.created_at) / 86400))::integer);
  end if;
  return new;
end $$;
revoke all on function yamb.corr_count() from public, anon, authenticated;
drop trigger if exists corr_count on yamb.corr_games;
create trigger corr_count after update of status on yamb.corr_games for each row execute function yamb.corr_count();

-- finished games in correspondence Jamb count in the player's records too
alter table public.results drop constraint if exists results_mode_check;
alter table public.results add constraint results_mode_check check (mode in ('cpu','pp','online','duel','table','daily','corr'));

revoke all on function yamb.corr_tidy(), yamb.corr_done_by(jsonb, integer), yamb.corr_advance(text, integer), yamb.corr_view(text, uuid, boolean),
  yamb.corr_brief(uuid) from public, anon, authenticated;
revoke all on function public.corr_new(text[], jsonb), public.corr_get(text), public.corr_move(text, integer, text, text, integer),
  public.corr_leave(text), public.corr_list() from public, anon, authenticated;
grant execute on function public.corr_new(text[], jsonb), public.corr_get(text), public.corr_move(text, integer, text, text, integer),
  public.corr_leave(text), public.corr_list() to authenticated;

-- ---------------------------------------------------------------- notifications (web push), for those who switch them on
-- One line for each device a signed-in player switched notifications on: the address their browser gave for messages
-- and its two keys, the language, the time zone, the hour of the Daily Yamb reminder (none: no reminder) and whether to
-- tell them when a friend has played their duel. At most 5 devices an account. A device whose address stops working
-- (the player switched notifications off in the phone's settings) is dropped. The Edge Function push sends the messages:
-- every minute the database checks whether anything is due (yamb.push_kick, run by pg_cron) and only then calls it.
create table if not exists yamb.push_subs (
  endpoint    text primary key check (char_length(endpoint) between 20 and 1000 and endpoint ~ '^https://[!-~]+$'),
  user_id     uuid not null references auth.users (id) on delete cascade,
  p256dh      text not null check (p256dh ~ '^[A-Za-z0-9_=-]{80,100}$'),
  auth        text not null check (auth ~ '^[A-Za-z0-9_=-]{16,32}$'),
  lang        text not null default 'hr' check (lang ~ '^[a-z]{2}$'),
  tz          text not null default 'UTC' check (char_length(tz) between 1 and 64),
  daily_at    smallint check (daily_at between 0 and 23),
  duels       boolean not null default true,
  last_daily  date,                                -- the player's own day the last reminder was for
  test        boolean not null default false,      -- a test message asked for
  fails       smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists push_subs_user on yamb.push_subs (user_id);
revoke all on yamb.push_subs from public, anon, authenticated;

-- this device: switch on or change (the browser's subscription as JSON, plus lang, tz, daily_at, duels, test)
create or replace function public.push_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); z text := left(coalesce(nullif(p ->> 'tz', ''), 'UTC'), 64); h smallint; lt timestamp; l text := lower(left(coalesce(p ->> 'lang', ''), 2));
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  begin lt := now() at time zone z; exception when others then z := 'UTC'; lt := now() at time zone 'UTC'; end;
  begin h := nullif(p ->> 'daily_at', '')::smallint; exception when others then h := null; end;
  if h is not null and (h < 0 or h > 23) then h := null; end if;
  if l !~ '^[a-z]{2}$' then l := 'hr'; end if;
  insert into yamb.push_subs as s (endpoint, user_id, p256dh, auth, lang, tz, daily_at, duels, last_daily, test)
  values (p ->> 'endpoint', me, p ->> 'p256dh', p ->> 'auth', l, z, h, coalesce(p ->> 'duels', 'true') <> 'false',
          -- a reminder hour that has already passed today starts tomorrow
          case when h is not null and extract(hour from lt) >= h then lt::date end, coalesce(p ->> 'test', '') = 'true')
  on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, tz = excluded.tz,
    daily_at = excluded.daily_at, duels = excluded.duels, last_daily = greatest(s.last_daily, excluded.last_daily),
    test = excluded.test or (s.test and s.user_id = me), fails = 0, updated_at = now();
  delete from yamb.push_subs s where s.user_id = me and s.endpoint not in
    (select x.endpoint from yamb.push_subs x where x.user_id = me order by x.updated_at desc limit 5);
  return jsonb_build_object('ok', true, 'daily_at', h, 'duels', coalesce(p ->> 'duels', 'true') <> 'false');
end $$;

-- this device: switch off
create or replace function public.push_drop(p_endpoint text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  delete from yamb.push_subs s where s.endpoint = p_endpoint and s.user_id = me;
  return jsonb_build_object('ok', true);
end $$;

-- this device: what is switched on (null when nothing, e.g. after the phone's settings blocked the game)
create or replace function public.push_mine(p_endpoint text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('daily_at', s.daily_at, 'duels', s.duels) from yamb.push_subs s where s.endpoint = p_endpoint and s.user_id = auth.uid()
$$;

-- games on several phones: "a player is at the table" for a host who has gone to another app (v12.3). The host's phone,
-- signed in, notes the code of the game it is waiting in. The first phone to join while the host's phone is away marks
-- it, and the next push run tells the host's devices: one message a game, only within 3 hours of it being noted.
create table if not exists yamb.waiting_games (
  code        text primary key check (code ~ '^[A-Z0-9]{5}$'),
  owner       uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  joined_name text check (char_length(joined_name) <= 16),
  joined_at   timestamptz,
  pushed      boolean not null default false
);
revoke all on yamb.waiting_games from public, anon, authenticated;

create or replace function public.online_wait(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text := upper(left(coalesce(p_code, ''), 5));
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if c !~ '^[A-Z0-9]{5}$' then raise exception 'YC_CODE'; end if;
  delete from yamb.waiting_games w where w.created_at < now() - interval '1 day';
  insert into yamb.waiting_games as w (code, owner) values (c, me)
  on conflict (code) do update set owner = me, created_at = now(), joined_name = null, joined_at = null, pushed = false
    where w.owner = me or w.created_at < now() - interval '3 hours';
  return jsonb_build_object('ok', true);
end $$;

-- a phone joined while the host's phone was away; kick: whether there is now something to send
create or replace function public.online_joined(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c text := upper(left(coalesce(p_code, ''), 5)); n integer;
begin
  update yamb.waiting_games w set joined_at = now(), joined_name = nullif(left(btrim(coalesce(p_name, '')), 16), '')
  where w.code = c and w.joined_at is null and w.created_at > now() - interval '3 hours';
  get diagnostics n = row_count;
  return jsonb_build_object('kick', n > 0 and exists (select 1 from yamb.waiting_games w join yamb.push_subs s on s.user_id = w.owner and s.fails < 5 where w.code = c));
end $$;

-- days in a row with a Daily Yamb before this day
create or replace function yamb.streak_before(p_user uuid, p_day date) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare n integer := 0;
begin
  while n < 400 and exists (select 1 from public.daily_scores s where s.user_id = p_user and s.day = p_day - n - 1) loop n := n + 1; end loop;
  return n;
end $$;

-- is anything to send? (asked every minute, so the Edge Function is called only when there is)
create or replace function yamb.push_has_work() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from yamb.push_subs s where s.test)
      or exists (select 1 from yamb.push_subs s where s.daily_at is not null and s.fails < 5
                   and extract(hour from now() at time zone s.tz) = s.daily_at
                   and (s.last_daily is null or s.last_daily < (now() at time zone s.tz)::date))
      or exists (select 1 from yamb.duel_answers a join yamb.duels d on d.id = a.duel_id
                   join yamb.push_subs s on s.user_id = d.owner and s.duels and s.fails < 5 where not a.pushed)
      or exists (select 1 from yamb.waiting_games w join yamb.push_subs s on s.user_id = w.owner and s.fails < 5
                   where w.joined_at is not null and not w.pushed)
      or exists (select 1 from yamb.game_invites g join yamb.push_subs s on s.user_id = g.to_id and s.fails < 5
                   where not g.pushed and g.answer is null)
      or exists (select 1 from yamb.corr_games g where g.note is not null or not g.told)
      or exists (select 1 from yamb.corr_games g where g.status = 'play' and not g.reminded and g.moved_at < now() - interval '1 day')
      or exists (select 1 from yamb.corr_games g where g.status = 'play' and g.moved_at < now() - interval '7 days')
$$;

-- what is due now, each marked as handed over so it goes only once: test messages; the Daily reminders whose hour it is
-- where the player lives (one a day, and only while today's Daily is not played); duels played since the last time
-- (only those of the last day: older ones are just marked). For the Edge Function push alone.
create or replace function public.push_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a jsonb; b jsonb; c jsonb; j jsonb; v jsonb; k jsonb;
begin
  with t as (update yamb.push_subs s set test = false where s.test returning s.endpoint, s.p256dh, s.auth, s.lang)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', t.endpoint, 'p256dh', t.p256dh, 'auth', t.auth, 'lang', t.lang, 'kind', 'test')), '[]'::jsonb)
  into a from t;
  with due as (
    update yamb.push_subs s set last_daily = (now() at time zone s.tz)::date
    where s.daily_at is not null and s.fails < 5
      and extract(hour from now() at time zone s.tz) = s.daily_at
      and (s.last_daily is null or s.last_daily < (now() at time zone s.tz)::date)
    returning s.endpoint, s.user_id, s.p256dh, s.auth, s.lang, (now() at time zone s.tz)::date as day)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'lang', d.lang, 'kind', 'daily',
           'day', d.day, 'streak', yamb.streak_before(d.user_id, d.day))), '[]'::jsonb)
  into b from due d
  where not exists (select 1 from public.daily_scores x where x.user_id = d.user_id and x.day = d.day);
  -- one message for each device of the challenger: the newest answer, and how many came since the last time
  with got as (update yamb.duel_answers x set pushed = true where not x.pushed returning x.duel_id, x.name, x.score, x.at),
  per as (select d.owner, count(*) as n,
                 (array_agg(jsonb_build_object('id', d.id, 'name', g.name, 'score', g.score, 'mine', d.score) order by g.at desc))[1] as last
          from got g join yamb.duels d on d.id = g.duel_id where g.at > now() - interval '1 day' group by d.owner)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'lang', s.lang, 'kind', 'duel', 'n', p.n) || p.last), '[]'::jsonb)
  into c from per p join yamb.push_subs s on s.user_id = p.owner and s.duels and s.fails < 5;
  -- a player at the table of a game the host left waiting (only joins of the last 10 minutes: older ones are just marked)
  with got as (update yamb.waiting_games w set pushed = true where w.joined_at is not null and not w.pushed
               returning w.code, w.owner, w.joined_name, w.joined_at)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'lang', s.lang, 'kind', 'join',
           'code', g.code, 'name', g.joined_name)), '[]'::jsonb)
  into j from got g join yamb.push_subs s on s.user_id = g.owner and s.fails < 5 where g.joined_at > now() - interval '10 minutes';
  -- a friend's invite to a game (v12.5; only invites of the last 10 minutes: older ones are just marked)
  with got as (update yamb.game_invites g set pushed = true where not g.pushed returning g.id, g.from_id, g.to_id, g.kind, g.code, g.extra, g.rules, g.at, g.answer)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'lang', s.lang, 'kind', 'invite',
           'ikind', g.kind, 'code', g.code, 'extra', g.extra, 'rules', g.rules, 'name', coalesce(nullif(p.name, ''), ''))), '[]'::jsonb)
  into v from got g join yamb.push_subs s on s.user_id = g.to_id and s.fails < 5 left join public.profiles p on p.id = g.from_id
  where g.answer is null and g.at > now() - case when g.kind = 'game' then interval '10 minutes' else interval '2 hours' end;
  -- correspondence Jamb (v15): a new game for those invited, your turn (with the move before it), a reminder after a day
  -- without a move, and the end of a game for everyone else at the table. Under the same switch as the duels.
  perform yamb.corr_tidy();
  with old as (select x.id, x.note, x.told from yamb.corr_games x where x.note is not null or not x.told for update),
  got as (update yamb.corr_games g set note = null, told = true from old where g.id = old.id
          returning g.id, old.note, old.told, g.turn, g.status, g.moves -> -1 as last, g.moved_at),
  rem as (update yamb.corr_games g set reminded = true where g.status = 'play' and g.note is null and g.told and g.id not in (select old.id from old)
          and not g.reminded and g.moved_at < now() - interval '1 day'
          returning g.id, 'remind'::text as note, g.turn, g.status, g.moves -> -1 as last, g.moved_at),
  due as (select got.id, 'new'::text as note, got.turn, got.status, got.last, got.moved_at from got where not got.told and got.status = 'play'
          union all select got.id, got.note, got.turn, got.status, got.last, got.moved_at from got where got.note is not null and got.moved_at > now() - interval '2 days'
          union all select * from rem)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'lang', p.lang, 'kind', 'corr',
           'ck', d.note, 'id', d.id, 'status', d.status, 'r', d.last ->> 'r', 'c', d.last ->> 'c', 'v', (d.last ->> 'v')::integer,
           'name', coalesce(nullif(pr.name, ''), ''))), '[]'::jsonb)
  into k
  from due d
  join yamb.corr_seats s on s.game_id = d.id and s.left_at is null
   and case d.note when 'new' then s.seat <> 0 and s.seat <> d.turn when 'done' then s.seat <> coalesce((d.last ->> 's')::integer, -1) else s.seat = d.turn end
  join yamb.push_subs p on p.user_id = s.user_id and p.duels and p.fails < 5
  -- who the message is about: the one who started it (new), the one who just played (turn, done)
  left join yamb.corr_seats w on w.game_id = d.id and w.seat = case when d.note = 'new' then 0 else coalesce((d.last ->> 's')::integer, -1) end
  left join public.profiles pr on pr.id = w.user_id;
  return a || b || c || j || v || k;
end $$;

-- how the sending went: addresses that are gone (the browser no longer takes messages) are dropped, failures counted
create or replace function public.push_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from yamb.push_subs s where s.endpoint in (select jsonb_array_elements_text(coalesce(p -> 'gone', '[]'::jsonb)));
  get diagnostics n = row_count;
  update yamb.push_subs s set fails = least(s.fails + 1, 100) where s.endpoint in (select jsonb_array_elements_text(coalesce(p -> 'failed', '[]'::jsonb)));
  update yamb.push_subs s set fails = 0 where s.fails > 0 and s.endpoint in (select jsonb_array_elements_text(coalesce(p -> 'ok', '[]'::jsonb)));
  return jsonb_build_object('dropped', n);
end $$;

-- run every minute by pg_cron: when something is due, ask the Edge Function push to send it (through pg_net)
create or replace function yamb.push_kick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if yamb.push_has_work() then
    perform net.http_post(url := 'https://ovyoybgtoaahkrcylrkw.supabase.co/functions/v1/push', body := '{}'::jsonb,
                          headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 25000);
  end if;
end $$;

revoke all on function yamb.streak_before(uuid, date), yamb.push_has_work(), yamb.push_kick() from public, anon, authenticated;
revoke all on function public.push_save(jsonb), public.push_drop(text), public.push_mine(text), public.push_due(), public.push_result(jsonb)
  from public, anon, authenticated;
grant execute on function public.push_save(jsonb), public.push_drop(text), public.push_mine(text) to authenticated;
revoke all on function public.online_wait(text), public.online_joined(text, text) from public, anon, authenticated;
grant execute on function public.online_wait(text) to authenticated;
grant execute on function public.online_joined(text, text) to anon, authenticated;
grant execute on function public.push_due(), public.push_result(jsonb) to service_role;

-- the minute timer (Supabase has pg_cron and pg_net; a database without them, like the tests', skips this part)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('yamb-push', '* * * * *', 'select yamb.push_kick()');
    -- the timer's own log keeps a line for every run: three days are plenty
    perform cron.schedule('yamb-cron-tidy', '17 3 * * *', $q$delete from cron.job_run_details where end_time < now() - interval '3 days'$q$);
  end if;
exception when others then
  raise warning 'minute timer not set: %', sqlerrm;   -- everything else still goes in; the last line below says so
end $$;

-- ---------------------------------------------------------------- errors the game ran into on players' phones
-- When something in the game breaks, or two phones cannot reach each other, the phone sends what failed and where
-- (trimmed), the game's version, the phone type and its random device code (only to cap how many one phone sends).
-- No name, no account. Kept 60 days; at most 50 a day from one device and 2000 a day in all. Shown on the Numbers page.
create table if not exists yamb.errors (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  kind        text not null default 'error' check (kind in ('error', 'net')),
  msg         text not null check (char_length(msg) <= 300),
  src         text not null default '' check (char_length(src) <= 300),
  ver         text not null default '' check (char_length(ver) <= 20),
  dev         text not null default '' check (char_length(dev) <= 80),
  device      text not null default '' check (char_length(device) <= 40)
);
create index if not exists errors_at on yamb.errors (at desc);
revoke all on yamb.errors from public, anon, authenticated;

create or replace function public.log_error(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare d text := left(coalesce(p ->> 'device', ''), 40);
begin
  if (select count(*) from yamb.errors e where e.at > now() - interval '1 day') >= 2000 then return; end if;
  if (select count(*) from yamb.errors e where e.device = d and e.at > now() - interval '1 day') >= 50 then return; end if;
  delete from yamb.errors where at < now() - interval '60 days';
  insert into yamb.errors (kind, msg, src, ver, dev, device)
  values (case when p ->> 'kind' = 'net' then 'net' else 'error' end, left(coalesce(nullif(p ->> 'msg', ''), '?'), 300),
          left(coalesce(p ->> 'src', ''), 300), left(coalesce(p ->> 'ver', ''), 20), left(coalesce(p ->> 'dev', ''), 80), d);
end $$;

-- the Numbers page: the newest errors, with how often the same one came (owner only). A line lost while the game was in
-- the background (the game writes "bg" at the end of src) is its own entry with bg = true, so it never hides the same
-- loss on a phone that was on screen; "relay still down" always counts as on screen.
create or replace function public.errors_list(p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from yamb.admins x where x.user_id = me) then raise exception 'YC_ADMIN'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('key', g.key, 'bg', g.bg, 'done', exists (select 1 from yamb.numbers_done d where d.key = g.key and d.at >= g.last), 'last', g.last, 'first', g.first, 'n', g.n, 'phones', g.phones, 'kind', g.kind, 'msg', g.msg, 'src', g.src, 'ver', g.ver, 'dev', g.dev) order by g.last desc)
    from (select max(e.at) as last, min(e.at) as first, count(*) as n, count(distinct e.device) as phones, e.kind, e.msg, e.bg,
                 'e:' || md5(e.kind || ' ' || e.msg || case when e.bg then ' bg' else '' end) as key,
                 (array_agg(e.src order by e.at desc))[1] as src, (array_agg(e.ver order by e.at desc))[1] as ver, (array_agg(e.dev order by e.at desc))[1] as dev
          from (select x.*, x.kind = 'net' and x.src ~ '(^| )bg$' and x.msg !~ '^relay still down' as bg
                from yamb.errors x where x.at > now() - interval '60 days') e group by e.kind, e.msg, e.bg
          order by max(e.at) desc limit least(greatest(coalesce(p_limit, 100), 1), 300)) g), '[]'::jsonb);
end $$;

revoke all on function public.log_error(jsonb), public.errors_list(integer) from public, anon, authenticated;
grant execute on function public.log_error(jsonb) to anon, authenticated;
grant execute on function public.errors_list(integer) to authenticated;

-- v15.20, once (only while nothing is marked yet): the messages and errors from before 7 Dec 2026 were dealt with in the test phase
do $$
begin
  if not exists (select 1 from yamb.numbers_done) then
    insert into yamb.numbers_done (key) select 'f:' || f.id from yamb.feedback f where f.at < '2026-12-07';
    insert into yamb.numbers_done (key) select 'e:' || md5(e.kind || ' ' || e.msg) from yamb.errors e group by e.kind, e.msg having max(e.at) < '2026-12-07';
  end if;
end $$;

-- to give a tester Plus (their account id is on the Numbers page or in Authentication → Users):
--   insert into yamb.plus_gifts (user_id, why) values ('<account id>', 'tester') on conflict do nothing;

notify pgrst, 'reload schema';
select 'Yamb Café database is ready' || case when to_regclass('cron.job') is null
  then ' (but without the minute timer for notifications: Database → Extensions, switch on pg_cron and pg_net, then run this again)' else '' end as result;

-- ---------------------------------------------------------------- v14.1: stamps and stories follow the account
-- The game merges what the phone has with what the account has (stamps and first wins: the earliest day; a story: the
-- furthest chapter) and sends the result back. Only the player's own row; size-capped; nothing else in it is read.
alter table public.profiles add column if not exists extras jsonb;
create or replace function public.save_extras(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 8000 then return; end if;
  insert into public.profiles (id, extras) values (me, p)
  on conflict (id) do update set extras = excluded.extras, updated_at = now();
end $$;
revoke all on function public.save_extras(jsonb) from public, anon;
grant execute on function public.save_extras(jsonb) to authenticated;

-- ---------------------------------------------------------------- v15.13: player cards
-- Tapping a name opens the player's card. Anyone sees the portrait, name, since when, the stamps and the Daily (best,
-- days, streak). The games (played, won, rules, recent Daily scores) show as the player chose: to everyone, to friends
-- (the default) or to nobody. Friends also see the games they played together and who won them.
create or replace function public.player_card(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid; pr record; fr boolean; open boolean; streak integer := 0; d date; prev date; out jsonb;
begin
  select p.* into pr from public.profiles p where yamb.card_key(p.id) = btrim(coalesce(p_key, '')) limit 1;
  if pr.id is null then raise exception 'YC_NOCARD'; end if;
  u := pr.id;
  fr := me is not null and me <> u and exists (select 1 from yamb.friends f where f.a = me and f.b = u);
  open := (me = u) or pr.stats_vis = 'all' or (pr.stats_vis = 'friends' and fr);
  for d in select s.day from public.daily_scores s where s.user_id = u order by s.day desc loop
    if prev is null then
      if d < (now() at time zone 'utc')::date - 1 then exit; end if;
    elsif d <> prev - 1 then exit; end if;
    streak := streak + 1; prev := d;
  end loop;
  out := jsonb_build_object(
    'name', coalesce(nullif(pr.name, ''), ''), 'avatar', pr.avatar, 'since', pr.created_at,
    'rel', case when me = u then 'me' when fr then 'friend' else 'other' end, 'vis', pr.stats_vis, 'open', open,
    'stamps', coalesce((select count(*) from jsonb_object_keys(case when jsonb_typeof(pr.extras -> 'st') = 'object' then pr.extras -> 'st' else '{}'::jsonb end)), 0),
    'newest', coalesce((select jsonb_agg(k order by v desc, k) from (select e.key as k, e.value #>> '{}' as v
                          from jsonb_each(case when jsonb_typeof(pr.extras -> 'st') = 'object' then pr.extras -> 'st' else '{}'::jsonb end) e
                          order by 2 desc, 1 limit 3) x), '[]'::jsonb),
    'daily', jsonb_build_object('best', (select max(s.score) from public.daily_scores s where s.user_id = u),
                                'days', (select count(*) from public.daily_scores s where s.user_id = u), 'streak', streak));
  if open then
    out := out || jsonb_build_object(
      'games', (select count(*) from public.results r where r.user_id = u and r.mine),
      'wins', (select count(*) from public.results r where r.user_id = u and r.mine and r.won and r.players > 1),
      'rules', coalesce((select jsonb_agg(jsonb_build_object('rules', x.rules, 'games', x.n, 'best', x.best) order by x.n desc)
                         from (select r.rules, count(*) as n, max(r.score) as best from public.results r
                               where r.user_id = u and r.mine and r.mode <> 'daily' group by r.rules order by count(*) desc limit 3) x), '[]'::jsonb),
      'recent', coalesce((select jsonb_agg(jsonb_build_object('day', s.day, 'score', s.score) order by s.day desc)
                          from (select * from public.daily_scores s where s.user_id = u order by s.day desc limit 7) s), '[]'::jsonb));
  end if;
  if fr then
    out := out || jsonb_build_object('together', (
      select jsonb_build_object('games', count(*), 'mine', count(*) filter (where a.won), 'theirs', count(*) filter (where b.won))
      from public.results a join public.results b on b.game_id = a.game_id and b.user_id = u and b.mine
      where a.user_id = me and a.mine and a.players > 1 and a.mode in ('online', 'corr', 'duel')));
  end if;
  return out;
end $$;

create or replace function public.set_stats_vis(p text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'YC_SIGNIN'; end if;
  if p not in ('all', 'friends', 'me') then raise exception 'YC_BAD'; end if;
  insert into public.profiles (id, stats_vis) values (me, p) on conflict (id) do update set stats_vis = excluded.stats_vis, updated_at = now();
  return jsonb_build_object('stats_vis', p);
end $$;
revoke all on function public.player_card(text), public.set_stats_vis(text), yamb.card_key(uuid) from public, anon, authenticated;
grant execute on function public.player_card(text) to anon, authenticated;
grant execute on function public.set_stats_vis(text) to authenticated;
notify pgrst, 'reload schema';
