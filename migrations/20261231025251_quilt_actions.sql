-- What people can do. Each function checks who is asking before it changes
-- anything, and a wrong move is refused with a short word the app can explain.

create function private.me() returns text
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign_in_first'; end if;
  return auth.uid();
end $$;

create function private.clean(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:]]+', ' ', 'g'))
$$;

create function private.blank_art() returns jsonb
language sql immutable set search_path = '' as $$
  select '{"v":1,"cloth":{"c":7,"p":0},"marks":[]}'::jsonb
$$;

-- Start a quilt. The organizer joins it as its first member.
create function public.create_quilt(p_title text, p_recipient text, p_message text, p_cols int, p_rows int, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
  new_id uuid;
begin
  if (select count(*) from public.quilts where owner_id = me) >= 30 then raise exception 'too_many_quilts'; end if;
  insert into public.quilts (owner_id, title, recipient, message, cols, rows, invite_code)
  values (me, private.clean(p_title), private.clean(p_recipient), private.clean(p_message), p_cols, p_rows,
          left(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 24))
  returning id into new_id;
  insert into public.members (quilt_id, user_id, name) values (new_id, me, private.clean(p_name));
  insert into public.squares (quilt_id, idx) select new_id, g from generate_series(0, p_cols * p_rows - 1) g;
  return new_id;
end $$;

-- What an invited person sees before signing in: no names of makers, no art.
create function public.invite_preview(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', q.title, 'recipient', q.recipient, 'organizer', m.name,
    'cols', q.cols, 'rows', q.rows, 'status', q.status,
    'free', (select count(*) from public.squares s where s.quilt_id = q.id and s.state = 'free'))
  from public.quilts q join public.members m on m.quilt_id = q.id and m.user_id = q.owner_id
  where q.invite_code = p_code
$$;

-- A quilt has room for 40 people. At most 16 of them can hold a square, so when
-- it is full, whoever has waited longest without one makes room. They can open
-- the invitation again, and what they gave back is still counted. Somebody with a
-- square, and the organizer, are never moved.
create function public.join_quilt(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
  q public.quilts;
  waiting text;
  made_room boolean := false;
begin
  -- The lock lets one person in at a time, so the count below holds.
  select * into q from public.quilts where invite_code = p_code for update;
  if not found then raise exception 'no_such_invite'; end if;
  if exists (select 1 from public.members where quilt_id = q.id and user_id = me) then return q.id; end if;
  if q.status <> 'open' then raise exception 'already_unfolded'; end if;
  if (select count(*) from public.members where quilt_id = q.id) >= 40 then
    -- Rows somebody is taking a square with are locked, and skipped. Each of the
    -- others is looked at again once it is locked here.
    for waiting in
      select m.user_id from public.members m
      where m.quilt_id = q.id and m.user_id <> q.owner_id
        and not exists (select 1 from public.squares s where s.quilt_id = q.id and s.maker_id = m.user_id)
      order by m.joined_at limit 5 for update of m skip locked
    loop
      if not exists (select 1 from public.squares s where s.quilt_id = q.id and s.maker_id = waiting) then
        delete from public.members where quilt_id = q.id and user_id = waiting;
        made_room := true;
        exit;
      end if;
    end loop;
    if not made_room then raise exception 'quilt_full'; end if;
  end if;
  insert into public.members (quilt_id, user_id, name) values (q.id, me, private.clean(p_name))
  on conflict do nothing;
  return q.id;
end $$;

-- Take a free square. Two people pressing at once: the row lock lets one through.
create function public.claim_square(p_quilt uuid, p_idx int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
  my_name text;
begin
  select m.name into my_name from public.members m where m.quilt_id = p_quilt and m.user_id = me for update;
  if not found then raise exception 'not_a_member'; end if;
  perform 1 from public.quilts where id = p_quilt and status = 'open' for share;
  if not found then raise exception 'already_unfolded'; end if;
  if exists (select 1 from public.squares where quilt_id = p_quilt and maker_id = me and state = 'claimed') then raise exception 'finish_first'; end if;
  -- Without this, one person could take and return square after square and piece
  -- a drawing together from its edges.
  if exists (select 1 from private.returns where quilt_id = p_quilt and user_id = me and given_back >= 2) then raise exception 'gave_back_twice'; end if;
  update public.squares set state = 'claimed', maker_id = me, maker_name = my_name, claimed_at = now()
    where quilt_id = p_quilt and idx = p_idx and state = 'free';
  if not found then raise exception 'square_taken'; end if;
  insert into public.drawings (quilt_id, idx, maker_id, art) values (p_quilt, p_idx, me, private.blank_art());
end $$;

-- Finish a square: cut its seams, and hand each one to the square it touches.
create function public.finish_square(p_quilt uuid, p_idx int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
  q public.quilts;
  a jsonb;
  col int;
  rw int;
begin
  select * into q from public.quilts where id = p_quilt for share;
  if not found or q.status <> 'open' then raise exception 'already_unfolded'; end if;
  perform 1 from public.squares where quilt_id = p_quilt and idx = p_idx and maker_id = me and state = 'claimed' for update;
  if not found then raise exception 'not_your_square'; end if;
  select art into a from public.drawings where quilt_id = p_quilt and idx = p_idx for update;
  if jsonb_array_length(a -> 'marks') = 0 then raise exception 'empty_square'; end if;
  col := p_idx % q.cols;
  rw := p_idx / q.cols;
  delete from public.seams where quilt_id = p_quilt and from_idx = p_idx;
  insert into public.seams (quilt_id, for_idx, side, from_idx, cloth, marks)
  select p_quilt, v.for_idx, v.side, p_idx, a -> 'cloth', private.cut_edge(a -> 'marks', v.edge)
  from (values
    (p_idx - q.cols, 's', 'n', rw > 0),
    (p_idx + q.cols, 'n', 's', rw < q.rows - 1),
    (p_idx - 1,      'e', 'w', col > 0),
    (p_idx + 1,      'w', 'e', col < q.cols - 1)
  ) as v(for_idx, side, edge, exists_there)
  where v.exists_there;
  update public.drawings set editable = false where quilt_id = p_quilt and idx = p_idx;
  update public.squares set state = 'done' where quilt_id = p_quilt and idx = p_idx;
end $$;

-- Take your finished square back to change it. Its seams go with it.
create function public.reopen_square(p_quilt uuid, p_idx int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
begin
  perform 1 from public.members where quilt_id = p_quilt and user_id = me for update;
  perform 1 from public.quilts where id = p_quilt and status = 'open' for share;
  if not found then raise exception 'already_unfolded'; end if;
  if exists (select 1 from public.squares where quilt_id = p_quilt and maker_id = me and state = 'claimed') then raise exception 'finish_first'; end if;
  update public.squares set state = 'claimed', claimed_at = now() where quilt_id = p_quilt and idx = p_idx and maker_id = me and state = 'done';
  if not found then raise exception 'not_your_square'; end if;
  update public.drawings set editable = true where quilt_id = p_quilt and idx = p_idx;
  delete from public.seams where quilt_id = p_quilt and from_idx = p_idx;
end $$;

-- Give a square back, or, as the organizer, free one that somebody left.
-- The drawing on it is deleted, unseen. Giving back a square that showed an edge
-- is counted against its maker; being freed by the organizer is not.
create function public.release_square(p_quilt uuid, p_idx int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
  maker text;
begin
  perform 1 from public.quilts where id = p_quilt and status = 'open' for share;
  if not found then raise exception 'already_unfolded'; end if;
  select s.maker_id into maker from public.squares s where s.quilt_id = p_quilt and s.idx = p_idx for update;
  update public.squares s set state = 'free', maker_id = null, maker_name = null, claimed_at = null
    where s.quilt_id = p_quilt and s.idx = p_idx and s.state <> 'free'
      and (s.maker_id = me or exists (select 1 from public.quilts q where q.id = p_quilt and q.owner_id = me));
  if not found then raise exception 'not_your_square'; end if;
  if maker = me and exists (select 1 from public.seams where quilt_id = p_quilt and for_idx = p_idx) then
    insert into private.returns as r (quilt_id, user_id, given_back) values (p_quilt, me, 1)
    on conflict (quilt_id, user_id) do update set given_back = r.given_back + 1;
  end if;
  delete from public.drawings where quilt_id = p_quilt and idx = p_idx;
  delete from public.seams where quilt_id = p_quilt and from_idx = p_idx;
end $$;

-- Unfold. From here the pictures are readable by the members, and by whoever
-- holds the link made now for the person the quilt is for.
create function public.unfold_quilt(p_quilt uuid, p_with_gaps boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
  done int;
  total int;
begin
  perform 1 from public.quilts where id = p_quilt and owner_id = me and status = 'open' for update;
  if not found then raise exception 'not_yours_to_unfold'; end if;
  select count(*) filter (where state = 'done'), count(*) into done, total from public.squares where quilt_id = p_quilt;
  if done = 0 then raise exception 'nothing_to_unfold'; end if;
  if done < total and not coalesce(p_with_gaps, false) then raise exception 'not_finished'; end if;
  update public.quilts set status = 'unfolded', unfolded_at = now(),
    view_token = left(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 32)
    where id = p_quilt;
end $$;

-- The organizer can take a square off the finished quilt, or put it back.
create function public.hide_square(p_quilt uuid, p_idx int, p_hidden boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
begin
  update public.squares s set hidden = p_hidden
    where s.quilt_id = p_quilt and s.idx = p_idx and s.state = 'done'
      and exists (select 1 from public.quilts q where q.id = p_quilt and q.owner_id = me and q.status = 'unfolded');
  if not found then raise exception 'not_yours_to_change'; end if;
end $$;

-- The finished quilt for the person it was made for. Needs the link, no account.
create function public.view_quilt(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', q.title, 'recipient', q.recipient, 'message', q.message, 'cols', q.cols, 'rows', q.rows,
    'squares', coalesce((
      select jsonb_agg(jsonb_build_object('idx', s.idx, 'maker', s.maker_name, 'art', d.art) order by s.idx)
      from public.squares s join public.drawings d on d.quilt_id = s.quilt_id and d.idx = s.idx
      where s.quilt_id = q.id and s.state = 'done' and not s.hidden), '[]'::jsonb))
  from public.quilts q
  where q.view_token = p_token and q.status = 'unfolded'
$$;

-- Delete everything you made: your quilts, and your squares in other people's.
create function public.erase_my_work()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.me();
begin
  delete from public.quilts where owner_id = me;
  insert into private.returns as r (quilt_id, user_id, given_back)
  select s.quilt_id, me, count(*) from public.squares s
    where s.maker_id = me and exists (select 1 from public.seams x where x.quilt_id = s.quilt_id and x.for_idx = s.idx)
    group by s.quilt_id
  on conflict (quilt_id, user_id) do update set given_back = r.given_back + excluded.given_back;
  delete from public.seams x using public.squares s
    where s.quilt_id = x.quilt_id and s.idx = x.from_idx and s.maker_id = me;
  delete from public.drawings where maker_id = me;
  update public.squares set state = 'free', maker_id = null, maker_name = null, claimed_at = null, hidden = false where maker_id = me;
  delete from public.members where user_id = me;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.create_quilt(text, text, text, int, int, text), public.join_quilt(text, text),
  public.claim_square(uuid, int), public.finish_square(uuid, int), public.reopen_square(uuid, int),
  public.release_square(uuid, int), public.unfold_quilt(uuid, boolean),
  public.hide_square(uuid, int, boolean), public.erase_my_work()
  to authenticated;
grant execute on function public.invite_preview(text), public.view_quilt(text) to anon, authenticated;
