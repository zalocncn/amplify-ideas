-- Tables, access rules and the function that cuts seams.
--
-- The rule of the game is the access rule: until a quilt is unfolded, a drawing
-- is readable by the person who made it and by nobody else, the organizer
-- included. Neighbours get a seam: a narrow strip cut from the finished square.

create schema private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Drawing checks
-- ---------------------------------------------------------------------------

-- True when every element of a JSON array is a whole number from 0 to 1000.
create function private.points_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(p) is distinct from 'array' then false
    when jsonb_array_length(p) < 4 or jsonb_array_length(p) > 400 or jsonb_array_length(p) % 2 <> 0 then false
    else not exists (
      select 1 from jsonb_array_elements(p) e
      where case when jsonb_typeof(e) = 'number' and e #>> '{}' ~ '^[0-9]{1,4}$'
                 then (e #>> '{}')::int > 1000 else true end)
  end
$$;

create function private.small_int(v jsonb, lo int, hi int) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' and v #>> '{}' ~ '^[0-9]{1,3}$'
              then (v #>> '{}')::int between lo and hi else false end
$$;

-- The shape of a drawing: {"v":1,"cloth":{"c":0-11,"p":0-5},"marks":[{"c","w","f","p"}]}
-- Nothing else may ride along: an unknown key anywhere refuses the whole drawing.
-- A line holds at most 200 points, which keeps cutting its seams quick.
create function private.art_ok(a jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  m jsonb;
  total int := 0;
begin
  if jsonb_typeof(a) is distinct from 'object' or octet_length(a::text) > 200000 then return false; end if;
  if (a - '{v,cloth,marks}'::text[]) <> '{}'::jsonb then return false; end if;
  if a -> 'v' is distinct from '1'::jsonb then return false; end if;
  if jsonb_typeof(a -> 'cloth') is distinct from 'object' then return false; end if;
  if ((a -> 'cloth') - '{c,p}'::text[]) <> '{}'::jsonb then return false; end if;
  if not private.small_int(a -> 'cloth' -> 'c', 0, 11) or not private.small_int(a -> 'cloth' -> 'p', 0, 5) then return false; end if;
  if jsonb_typeof(a -> 'marks') is distinct from 'array' or jsonb_array_length(a -> 'marks') > 400 then return false; end if;
  for m in select value from jsonb_array_elements(a -> 'marks') loop
    if jsonb_typeof(m) is distinct from 'object' then return false; end if;
    if (m - '{c,w,f,p}'::text[]) <> '{}'::jsonb then return false; end if;
    if not private.small_int(m -> 'c', 0, 11) or not private.small_int(m -> 'w', 1, 90) or not private.small_int(m -> 'f', 0, 1) then return false; end if;
    if not private.points_ok(m -> 'p') then return false; end if;
    total := total + jsonb_array_length(m -> 'p');
  end loop;
  return total <= 24000;
end $$;

grant execute on function private.points_ok(jsonb), private.small_int(jsonb, int, int), private.art_ok(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.quilts (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  recipient   text not null check (char_length(recipient) between 1 and 40),
  message     text not null default '' check (char_length(message) <= 280),
  cols        smallint not null check (cols between 2 and 4),
  rows        smallint not null check (rows between 2 and 4),
  invite_code text not null unique,
  view_token  text unique,
  status      text not null default 'open' check (status in ('open', 'unfolded')),
  created_at  timestamptz not null default now(),
  unfolded_at timestamptz
);
create index quilts_owner_idx on public.quilts (owner_id);

create table public.members (
  quilt_id  uuid not null references public.quilts(id) on delete cascade,
  user_id   text not null references auth."user"(id) on delete cascade,
  name      text not null check (char_length(name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (quilt_id, user_id)
);
create index members_user_idx on public.members (user_id);

create table public.squares (
  quilt_id   uuid not null references public.quilts(id) on delete cascade,
  idx        smallint not null check (idx between 0 and 15),
  state      text not null default 'free' check (state in ('free', 'claimed', 'done')),
  maker_id   text references auth."user"(id) on delete set null,
  maker_name text,
  claimed_at timestamptz,
  hidden     boolean not null default false,
  primary key (quilt_id, idx)
);
create index squares_maker_idx on public.squares (maker_id);

create table public.drawings (
  quilt_id uuid not null,
  idx      smallint not null,
  maker_id text not null references auth."user"(id) on delete cascade,
  art      jsonb not null check (private.art_ok(art)),
  -- False once the square is finished. It sits on the same row as the drawing so
  -- that a save still under way when the square is finished is checked against it
  -- and refused, not slipped in behind the seams that were just cut.
  editable boolean not null default true,
  primary key (quilt_id, idx),
  foreign key (quilt_id, idx) references public.squares(quilt_id, idx) on delete cascade
);
create index drawings_maker_idx on public.drawings (maker_id);

-- One strip per shared edge: cut from from_idx, readable by the maker of for_idx.
-- side is the side of for_idx where the strip lies.
create table public.seams (
  quilt_id uuid not null,
  for_idx  smallint not null,
  side     text not null check (side in ('n', 'e', 's', 'w')),
  from_idx smallint not null,
  cloth    jsonb not null,
  marks    jsonb not null,
  primary key (quilt_id, for_idx, side),
  foreign key (quilt_id, for_idx) references public.squares(quilt_id, idx) on delete cascade
);

-- How many squares a person took, saw an edge on, and gave back. Not served to
-- anybody. It outlives erase_my_work, or erasing would start the count again.
create table private.returns (
  quilt_id uuid not null references public.quilts(id) on delete cascade,
  user_id  text not null references auth."user"(id) on delete cascade,
  given_back smallint not null,
  primary key (quilt_id, user_id)
);
create index returns_user_idx on private.returns (user_id);
alter table private.returns enable row level security;

-- ---------------------------------------------------------------------------
-- Who may read what
-- ---------------------------------------------------------------------------

create function private.my_quilts() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select quilt_id from public.members where user_id = (select auth.uid())
$$;

create function private.my_unfolded_quilts() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.quilts q join public.members m on m.quilt_id = q.id
  where m.user_id = (select auth.uid()) and q.status = 'unfolded'
$$;

grant execute on function private.my_quilts(), private.my_unfolded_quilts() to authenticated;

alter table public.quilts   enable row level security;
alter table public.members  enable row level security;
alter table public.squares  enable row level security;
alter table public.drawings enable row level security;
alter table public.seams    enable row level security;

create policy "members read their quilts" on public.quilts for select to authenticated
  using (id in (select private.my_quilts()));
create policy "organizer deletes a quilt" on public.quilts for delete to authenticated
  using (owner_id = (select auth.uid()));

-- You see yourself, the organizer, and whoever has a square. Somebody who only
-- opened the invitation is listed to nobody.
create policy "members see who is drawing" on public.members for select to authenticated
  using (
    quilt_id in (select private.my_quilts())
    and (
      user_id = (select auth.uid())
      or exists (select 1 from public.squares s where s.quilt_id = members.quilt_id and s.maker_id = members.user_id)
      or exists (select 1 from public.quilts q where q.id = members.quilt_id and q.owner_id = members.user_id))
  );

create policy "members see who has which square" on public.squares for select to authenticated
  using (quilt_id in (select private.my_quilts()));

-- The heart of it. Your own square always; the others only once the quilt is
-- unfolded, and only the squares that were finished and not taken off.
create policy "read own drawing" on public.drawings for select to authenticated
  using (maker_id = (select auth.uid()));
create policy "read all drawings after the unfolding" on public.drawings for select to authenticated
  using (
    quilt_id in (select private.my_unfolded_quilts())
    and exists (
      select 1 from public.squares s
      where s.quilt_id = drawings.quilt_id and s.idx = drawings.idx and s.state = 'done' and not s.hidden)
  );
create policy "draw on a square you hold" on public.drawings for update to authenticated
  using (
    maker_id = (select auth.uid())
    and editable
    and exists (
      select 1 from public.squares s join public.quilts q on q.id = s.quilt_id
      where s.quilt_id = drawings.quilt_id and s.idx = drawings.idx
        and s.maker_id = (select auth.uid()) and s.state = 'claimed' and q.status = 'open')
  )
  with check (maker_id = (select auth.uid()));

create policy "read the seams around a square you hold" on public.seams for select to authenticated
  using (exists (
    select 1 from public.squares s
    where s.quilt_id = seams.quilt_id and s.idx = seams.for_idx and s.maker_id = (select auth.uid())));

-- Everything else goes through the functions in the next migration.
grant select, delete on public.quilts to authenticated;
grant select on public.members, public.squares, public.drawings, public.seams to authenticated;
grant update (art) on public.drawings to authenticated;

-- ---------------------------------------------------------------------------
-- Cutting a seam
-- ---------------------------------------------------------------------------

-- Keeps the part of each mark that lies within 120 units of one edge of the
-- 1000 x 1000 square. src/lib/seams.ts does the same for one-device quilts, and
-- tests/backend/amplify.test.ts holds the two to the same answers.
create function private.cut_edge(marks jsonb, edge text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  -- How far inside the strip a point lies is kx * x + ky * y + k; below zero is outside.
  kx constant int := case edge when 'w' then -1 when 'e' then 1 else 0 end;
  ky constant int := case edge when 'n' then -1 when 's' then 1 else 0 end;
  k constant int := case when edge in ('n', 'w') then 120 else 120 - 1000 end;
  cut jsonb[] := '{}';
  m jsonb;
  pts int[];
  run int[];
  r int;
  n int;
  closed boolean;
  a_x int; a_y int; b_x int; b_y int;
  da int; db int;
  t double precision;
begin
  for m in select value from jsonb_array_elements(marks) loop
    select array_agg(e::int order by o) into pts
      from jsonb_array_elements_text(m -> 'p') with ordinality as x(e, o);
    n := array_length(pts, 1) / 2;
    closed := (m ->> 'f') = '1';
    if closed then pts := pts || pts[1:2]; n := n + 1; end if;
    run := '{}';
    r := 0;
    b_x := pts[1]; b_y := pts[2];
    db := kx * b_x + ky * b_y + k;
    for i in 2 .. n loop
      a_x := b_x; a_y := b_y; da := db;
      b_x := pts[i * 2 - 1]; b_y := pts[i * 2];
      db := kx * b_x + ky * b_y + k;
      continue when da < 0 and db < 0;
      if da >= 0 and (closed or r = 0) then run[r + 1] := a_x; run[r + 2] := a_y; r := r + 2; end if;
      if (da >= 0) <> (db >= 0) then
        t := da::double precision / (da - db)::double precision;
        run[r + 1] := floor(a_x + (b_x - a_x) * t + 0.5)::int;
        run[r + 2] := floor(a_y + (b_y - a_y) * t + 0.5)::int;
        r := r + 2;
      end if;
      if not closed then
        if db >= 0 then
          run[r + 1] := b_x; run[r + 2] := b_y; r := r + 2;
        else
          if r >= 4 then cut := cut || jsonb_build_object('c', m -> 'c', 'w', m -> 'w', 'f', 0, 'p', to_jsonb(run)); end if;
          run := '{}';
          r := 0;
        end if;
      end if;
    end loop;
    if r >= (case when closed then 6 else 4 end) then
      cut := cut || jsonb_build_object('c', m -> 'c', 'w', m -> 'w', 'f', case when closed then 1 else 0 end, 'p', to_jsonb(run));
    end if;
  end loop;
  return to_jsonb(cut);
end $$;
