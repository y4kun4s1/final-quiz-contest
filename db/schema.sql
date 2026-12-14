-- 작성: 2026-12-13 15:10 (KST)
-- Supabase에 마이그레이션 qz_schema_v1로 적용해 시험했다(docs/test-results/db-rules-1.md).
-- 이 파일은 DB의 supabase_migrations.schema_migrations에 저장된 그 마이그레이션 원문과, 주석과 빈 줄을 뺀 뒤
-- 줄 단위로 비교해 실행되는 SQL이 같음을 확인했다(2026-12-14, 543줄, 다른 곳은 줄 끝 설명 주석 3줄뿐).
-- 적용 뒤 SQL로 직접 바꾼 정의가 없는지는 함수 목록·권한 조회로만 확인했고, 정의 전체를 다시 비교하지는 않았다.
-- 마감 판에서는 MCP로 실제 DB에서 내보낸 정의로 교체한다(공고 2.7.2항).
--
-- 설계 요약
--  * 테이블 직접 쓰기 권한은 모두 회수. 변경은 security definer RPC로만 한다.
--  * 규칙(시간, 승인 조건, 불변)은 트리거에도 두어 RPC 우회 쓰기도 막는다.
--  * 직접 읽기는 안전한 열만 허용(대회 공개 열, 자기 프로필, 자기 응시).
--  * 제한 시간 5분, 정답 공개 = ends_at + 5분 (아래 함수들에 같은 값이 들어 있음).
--  * 오류 메시지는 'BLOCKED:사유' 형식. 화면은 이를 result 「막힘」으로 바꿔 보인다.

-- ============================================================
-- 1. 테이블
-- ============================================================

create table public.qz_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role         text not null check (role in ('setter', 'player')),
  created_at   timestamptz not null default now()
);

create table public.qz_contests (
  id          uuid primary key default gen_random_uuid(),
  setter_id   uuid not null references public.qz_profiles(user_id),
  title       text not null check (char_length(btrim(title)) between 1 and 100),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  source_text text not null default '' check (char_length(source_text) <= 20000),
  created_at  timestamptz not null default now(),
  check (ends_at - starts_at >= interval '6 minutes'
     and ends_at - starts_at <= interval '24 hours')
);
create index qz_contests_setter_idx on public.qz_contests(setter_id);

create table public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests(id) on delete cascade,
  body            text not null check (char_length(body) <= 1000),
  choices         text[] not null check (array_length(choices, 1) = 4),
  correct_choice  int  not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '' check (char_length(criterion) <= 500),
  evidence        text not null default '' check (char_length(evidence) <= 2000),
  evidence_source text not null default '' check (char_length(evidence_source) <= 500),
  created_at      timestamptz not null default now()
);
create index qz_questions_contest_idx on public.qz_questions(contest_id);

create table public.qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references public.qz_contests(id) on delete cascade,
  player_id      uuid not null references public.qz_profiles(user_id),
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  score          int check (score between 0 and 20),
  leave_count    int not null default 0 check (leave_count >= 0),
  question_order uuid[] not null,          -- 이 응시자에게 보이는 문항 순서
  choice_perms   jsonb not null default '{}'::jsonb, -- 문항 id -> 보이는 순서의 원래 선택지 번호 배열
  unique (contest_id, player_id),
  check ((submitted_at is null) = (score is null))
);
create index qz_attempts_contest_idx on public.qz_attempts(contest_id);

create table public.qz_responses (
  attempt_id  uuid not null references public.qz_attempts(id) on delete cascade,
  question_id uuid not null references public.qz_questions(id) on delete cascade,
  choice      int  not null check (choice between 1 and 4),  -- 섞기 전 번호
  primary key (attempt_id, question_id)
);

-- ============================================================
-- 2. 보조 함수
-- ============================================================

create function public.qz_norm(t text) returns text
language sql immutable set search_path = ''
as $$ select btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')) $$;

create function public.qz_choices_ok(c text[]) returns boolean
language sql immutable set search_path = ''
as $$
  select array_length(c, 1) = 4
     and not exists (select 1 from unnest(c) x where public.qz_norm(x) = '')
     and (select count(distinct public.qz_norm(x)) from unnest(c) x) = 4
$$;

create function public.qz_random_perm() returns int[]
language sql volatile set search_path = ''
as $$ select array_agg(n order by random()) from generate_series(1, 4) n $$;

create function public.qz_role() returns text
language sql stable security definer set search_path = ''
as $$ select role from public.qz_profiles where user_id = auth.uid() $$;

-- ============================================================
-- 3. 트리거(직접 쓰기까지 막는 안전망)
-- ============================================================

-- 3.1 프로필: 역할 변경 불가
create function public.qz_profiles_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.role is distinct from old.role or new.user_id is distinct from old.user_id then
      raise exception 'BLOCKED:role_immutable';
    end if;
  end if;
  return new;
end $$;
create trigger qz_profiles_guard before update on public.qz_profiles
  for each row execute function public.qz_profiles_guard();

-- 3.2 대회: 출제자만, 시작 이후 변경 불가, 길이와 시작 시각 검증
create function public.qz_contests_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select role from public.qz_profiles where user_id = new.setter_id) is distinct from 'setter' then
      raise exception 'BLOCKED:not_setter';
    end if;
  else
    if now() >= old.starts_at then raise exception 'BLOCKED:contest_started'; end if;
    if new.setter_id is distinct from old.setter_id then raise exception 'BLOCKED:immutable'; end if;
  end if;
  if new.starts_at < now() then raise exception 'BLOCKED:start_in_past'; end if;
  if new.ends_at - new.starts_at < interval '6 minutes'
     or new.ends_at - new.starts_at > interval '24 hours' then
    raise exception 'BLOCKED:bad_duration';
  end if;
  return new;
end $$;
create trigger qz_contests_guard before insert or update on public.qz_contests
  for each row execute function public.qz_contests_guard();

-- 3.3 문항: 시작 이후 추가·수정·삭제 불가, 승인 조건 검증
create function public.qz_questions_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  c public.qz_contests;
begin
  select * into c from public.qz_contests
   where id = case when tg_op = 'DELETE' then old.contest_id else new.contest_id end;
  if c.id is null then raise exception 'BLOCKED:no_contest'; end if;
  if now() >= c.starts_at then raise exception 'BLOCKED:contest_started'; end if;

  if tg_op = 'DELETE' then return old; end if;

  if tg_op = 'UPDATE' and new.contest_id is distinct from old.contest_id then
    raise exception 'BLOCKED:immutable';
  end if;

  if new.approved then
    if public.qz_norm(new.body) = '' then raise exception 'BLOCKED:body_required'; end if;
    if not public.qz_choices_ok(new.choices) then raise exception 'BLOCKED:choices_not_distinct'; end if;
    if (new.body || ' ' || array_to_string(new.choices, ' ')) ~ '(가장|최초|최고|제일|최대|최소)'
       and public.qz_norm(new.criterion) = '' then
      raise exception 'BLOCKED:criterion_required';
    end if;
    if public.qz_norm(new.evidence) = '' then raise exception 'BLOCKED:evidence_required'; end if;
    if strpos(public.qz_norm(c.source_text), public.qz_norm(new.evidence)) = 0 then
      raise exception 'BLOCKED:evidence_not_in_source';
    end if;
    if public.qz_norm(new.evidence_source) = '' then raise exception 'BLOCKED:evidence_source_required'; end if;
  end if;
  return new;
end $$;
create trigger qz_questions_guard before insert or update or delete on public.qz_questions
  for each row execute function public.qz_questions_guard();

-- 3.4 응시: 응시자만, 진행 중에만 시작, 출제자 본인 대회 불가, 제출 뒤 불변
create function public.qz_attempts_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  c public.qz_contests;
begin
  if tg_op = 'INSERT' then
    select * into c from public.qz_contests where id = new.contest_id;
    if (select role from public.qz_profiles where user_id = new.player_id) is distinct from 'player' then
      raise exception 'BLOCKED:not_player';
    end if;
    if c.setter_id = new.player_id then raise exception 'BLOCKED:own_contest'; end if;
    if now() < c.starts_at or now() > c.ends_at then raise exception 'BLOCKED:outside_window'; end if;
    new.started_at := now();
    new.submitted_at := null;
    new.score := null;
    new.leave_count := 0;
    return new;
  end if;

  if old.submitted_at is not null then raise exception 'BLOCKED:already_submitted'; end if;
  if new.id is distinct from old.id
     or new.contest_id is distinct from old.contest_id
     or new.player_id is distinct from old.player_id
     or new.started_at is distinct from old.started_at
     or new.question_order is distinct from old.question_order
     or new.choice_perms is distinct from old.choice_perms then
    raise exception 'BLOCKED:immutable';
  end if;
  if new.leave_count < old.leave_count then raise exception 'BLOCKED:immutable'; end if;
  return new;
end $$;
create trigger qz_attempts_guard before insert or update on public.qz_attempts
  for each row execute function public.qz_attempts_guard();

-- 3.5 답안: 제출 뒤 불변, 같은 대회의 문항만
create function public.qz_responses_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  a public.qz_attempts;
  v_attempt uuid := case when tg_op = 'DELETE' then old.attempt_id else new.attempt_id end;
begin
  select * into a from public.qz_attempts where id = v_attempt;
  if a.id is null then raise exception 'BLOCKED:no_attempt'; end if;
  if a.submitted_at is not null then raise exception 'BLOCKED:already_submitted'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if not (new.question_id = any (a.question_order)) then raise exception 'BLOCKED:bad_question'; end if;
  return new;
end $$;
create trigger qz_responses_guard before insert or update or delete on public.qz_responses
  for each row execute function public.qz_responses_guard();

-- ============================================================
-- 4. RPC (모두 security definer, search_path 고정)
-- ============================================================

-- 4.1 역할과 표시 이름을 처음 한 번만 정함
create function public.qz_set_role(p_role text, p_display_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rows int;
begin
  if v_uid is null then raise exception 'BLOCKED:login_required'; end if;
  if p_role not in ('setter', 'player') then raise exception 'BLOCKED:bad_role'; end if;
  insert into public.qz_profiles(user_id, display_name, role)
  values (v_uid, left(btrim(p_display_name), 40), p_role)
  on conflict (user_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'BLOCKED:role_already_set'; end if;
end $$;

create function public.qz_my_profile() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(p) - 'created_at' from public.qz_profiles p where p.user_id = auth.uid()
$$;

-- 4.2 대회
create function public.qz_create_contest(
  p_title text, p_starts timestamptz, p_ends timestamptz, p_source text default ''
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then raise exception 'BLOCKED:login_required'; end if;
  if public.qz_role() is distinct from 'setter' then raise exception 'BLOCKED:not_setter'; end if;
  insert into public.qz_contests(setter_id, title, starts_at, ends_at, source_text)
  values (v_uid, btrim(p_title), p_starts, p_ends, coalesce(p_source, ''))
  returning id into v_id;
  return v_id;
end $$;

create function public.qz_update_contest(
  p_id uuid, p_title text, p_starts timestamptz, p_ends timestamptz
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.qz_contests
     set title = btrim(p_title), starts_at = p_starts, ends_at = p_ends
   where id = p_id and setter_id = auth.uid();
  if not found then raise exception 'BLOCKED:not_owner'; end if;
end $$;

-- 자료가 바뀌면 근거 문장이 더는 자료에 없는 승인 문항은 승인을 취소함
create function public.qz_save_source(p_contest_id uuid, p_text text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.qz_contests set source_text = coalesce(p_text, '')
   where id = p_contest_id and setter_id = auth.uid();
  if not found then raise exception 'BLOCKED:not_owner'; end if;
  update public.qz_questions q set approved = false
   where q.contest_id = p_contest_id and q.approved
     and strpos(public.qz_norm(coalesce(p_text, '')), public.qz_norm(q.evidence)) = 0;
end $$;

create function public.qz_list_contests() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'title', c.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
           'setter_name', p.display_name) order by c.starts_at desc), '[]'::jsonb)
    from public.qz_contests c join public.qz_profiles p on p.user_id = c.setter_id
$$;

create function public.qz_get_contest(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c public.qz_contests;
  v_uid uuid := auth.uid();
  v_owner boolean;
  v_att public.qz_attempts;
  v_out jsonb;
begin
  select * into c from public.qz_contests where id = p_id;
  if c.id is null then return null; end if;
  v_owner := coalesce(c.setter_id = v_uid, false);
  select * into v_att from public.qz_attempts where contest_id = p_id and player_id = v_uid;
  v_out := jsonb_build_object(
    'id', c.id, 'title', c.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
    'reveal_at', c.ends_at + interval '5 minutes',
    'server_now', now(),
    'setter_name', (select display_name from public.qz_profiles where user_id = c.setter_id),
    'is_owner', v_owner,
    'my_role', public.qz_role(),
    'approved_count', (select count(*) from public.qz_questions where contest_id = c.id and approved),
    'my_attempt', case when v_att.id is null then null
                  else jsonb_build_object('id', v_att.id, 'submitted', v_att.submitted_at is not null,
                                          'leave_count', v_att.leave_count) end);
  if v_owner then v_out := v_out || jsonb_build_object('source_text', c.source_text); end if;
  return v_out;
end $$;

-- 4.3 문항 (출제자, 시작 전)
create function public.qz_save_question(
  p_contest_id uuid, p_id uuid, p_body text, p_choices text[], p_correct int,
  p_criterion text default '', p_evidence text default '', p_evidence_source text default ''
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.qz_contests where id = p_contest_id and setter_id = auth.uid()) then
    raise exception 'BLOCKED:not_owner';
  end if;
  if p_id is null then
    insert into public.qz_questions(contest_id, body, choices, correct_choice, approved,
                                    criterion, evidence, evidence_source)
    values (p_contest_id, p_body, p_choices, p_correct, false,
            coalesce(p_criterion, ''), coalesce(p_evidence, ''), coalesce(p_evidence_source, ''))
    returning id into v_id;
  else
    -- 내용을 고치면 항상 초안으로 돌아가 다시 승인해야 함
    update public.qz_questions
       set body = p_body, choices = p_choices, correct_choice = p_correct, approved = false,
           criterion = coalesce(p_criterion, ''), evidence = coalesce(p_evidence, ''),
           evidence_source = coalesce(p_evidence_source, '')
     where id = p_id and contest_id = p_contest_id
     returning id into v_id;
    if v_id is null then raise exception 'BLOCKED:not_found'; end if;
  end if;
  return v_id;
end $$;

create function public.qz_set_approval(p_question_id uuid, p_approved boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.qz_questions q set approved = p_approved
   where q.id = p_question_id
     and exists (select 1 from public.qz_contests c
                  where c.id = q.contest_id and c.setter_id = auth.uid());
  if not found then raise exception 'BLOCKED:not_owner'; end if;
end $$;

create function public.qz_delete_question(p_question_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.qz_questions q
   where q.id = p_question_id
     and exists (select 1 from public.qz_contests c
                  where c.id = q.contest_id and c.setter_id = auth.uid());
  if not found then raise exception 'BLOCKED:not_owner'; end if;
end $$;

create function public.qz_list_questions(p_contest_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.qz_contests where id = p_contest_id and setter_id = auth.uid()) then
    raise exception 'BLOCKED:not_owner';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', q.id, 'body', q.body, 'choices', to_jsonb(q.choices),
            'correct_choice', q.correct_choice, 'approved', q.approved,
            'criterion', q.criterion, 'evidence', q.evidence,
            'evidence_source', q.evidence_source) order by q.created_at), '[]'::jsonb)
            from public.qz_questions q where q.contest_id = p_contest_id);
end $$;

-- 4.4 응시 시작(멱등: 이미 있으면 같은 응시를 돌려줌)
create function public.qz_start_attempt(p_contest_id uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  c public.qz_contests;
  v_id uuid;
  v_order uuid[];
  v_perms jsonb;
  v_count int;
begin
  if v_uid is null then raise exception 'BLOCKED:login_required'; end if;
  if public.qz_role() is distinct from 'player' then raise exception 'BLOCKED:not_player'; end if;
  select * into c from public.qz_contests where id = p_contest_id;
  if c.id is null then raise exception 'BLOCKED:no_contest'; end if;
  if c.setter_id = v_uid then raise exception 'BLOCKED:own_contest'; end if;

  select id into v_id from public.qz_attempts where contest_id = p_contest_id and player_id = v_uid;
  if v_id is not null then return v_id; end if;

  if now() < c.starts_at or now() > c.ends_at then raise exception 'BLOCKED:outside_window'; end if;
  select count(*) into v_count from public.qz_questions where contest_id = p_contest_id and approved;
  if v_count < 5 or v_count > 20 then raise exception 'BLOCKED:question_count'; end if;

  select array_agg(id order by random()) into v_order
    from public.qz_questions where contest_id = p_contest_id and approved;
  select jsonb_object_agg(id::text, to_jsonb(public.qz_random_perm())) into v_perms
    from public.qz_questions where contest_id = p_contest_id and approved;

  insert into public.qz_attempts(contest_id, player_id, question_order, choice_perms)
  values (p_contest_id, v_uid, v_order, v_perms)
  on conflict (contest_id, player_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.qz_attempts where contest_id = p_contest_id and player_id = v_uid;
  end if;
  return v_id;
end $$;

-- 4.5 내 응시 상태와 (제출 전이면) 섞인 문항. 정답은 포함하지 않음.
create function public.qz_get_my_attempt(p_contest_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a public.qz_attempts;
  v_q jsonb;
begin
  select * into a from public.qz_attempts where contest_id = p_contest_id and player_id = auth.uid();
  if a.id is null then return null; end if;
  if a.submitted_at is null then
    select jsonb_agg(jsonb_build_object(
             'id', q.id, 'body', q.body,
             'choices', (select jsonb_agg(jsonb_build_object('n', t.p::int, 'text', q.choices[t.p::int])
                                          order by t.ord)
                           from jsonb_array_elements_text(a.choice_perms -> (q.id::text))
                                with ordinality as t(p, ord))
           ) order by array_position(a.question_order, q.id))
      into v_q
      from public.qz_questions q where q.id = any (a.question_order);
  end if;
  return jsonb_build_object(
    'attempt_id', a.id, 'started_at', a.started_at,
    'deadline', a.started_at + interval '5 minutes', 'server_now', now(),
    'submitted', a.submitted_at is not null, 'leave_count', a.leave_count,
    'questions', v_q);
end $$;

-- 4.6 제출: 서버가 채점, 5분 초과는 지각 0점
create function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  a public.qz_attempts;
  e jsonb;
  v_late boolean;
  v_score int;
begin
  select * into a from public.qz_attempts where id = p_attempt_id and player_id = auth.uid();
  if a.id is null then raise exception 'BLOCKED:not_found'; end if;
  if a.submitted_at is not null then raise exception 'BLOCKED:already_submitted'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'BLOCKED:bad_answers'; end if;

  for e in select * from jsonb_array_elements(p_answers) loop
    if jsonb_typeof(e) is distinct from 'object'
       or jsonb_typeof(e -> 'choice') is distinct from 'number'
       or jsonb_typeof(e -> 'question_id') is distinct from 'string'
       or (e ->> 'choice') !~ '^[1-4]$' then
      raise exception 'BLOCKED:bad_answers';
    end if;
    begin
      insert into public.qz_responses(attempt_id, question_id, choice)
      values (a.id, (e ->> 'question_id')::uuid, (e ->> 'choice')::int);
    exception when unique_violation then
      raise exception 'BLOCKED:duplicate_answer';
    end;
  end loop;

  v_late := now() > a.started_at + interval '5 minutes';
  if v_late then
    v_score := 0;
  else
    select count(*) into v_score
      from public.qz_responses r join public.qz_questions q on q.id = r.question_id
     where r.attempt_id = a.id and r.choice = q.correct_choice;
  end if;
  update public.qz_attempts set submitted_at = now(), score = v_score where id = a.id;
  return jsonb_build_object('status', case when v_late then 'late' else 'submitted' end,
                            'score', v_score);
end $$;

-- 4.7 화면 이탈 기록(진행 중인 내 응시만)
create function public.qz_record_leave(p_attempt_id uuid) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v int;
begin
  update public.qz_attempts set leave_count = leave_count + 1
   where id = p_attempt_id and player_id = auth.uid() and submitted_at is null
   returning leave_count into v;
  if v is null then raise exception 'BLOCKED:not_found'; end if;
  return v;
end $$;

-- 4.8 내 답안: 정답 공개 시각(ends_at + 5분) 전에는 정답과 맞고 틀림을 담지 않음
create function public.qz_get_my_answers(p_contest_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a public.qz_attempts;
  c public.qz_contests;
  v_rev boolean;
begin
  select * into a from public.qz_attempts where contest_id = p_contest_id and player_id = auth.uid();
  if a.id is null or a.submitted_at is null then return null; end if;
  select * into c from public.qz_contests where id = p_contest_id;
  v_rev := now() >= c.ends_at + interval '5 minutes';
  return jsonb_build_object(
    'score', a.score, 'revealed', v_rev,
    'rows', (select coalesce(jsonb_agg(
        jsonb_build_object('question_id', q.id, 'body', q.body, 'choices', to_jsonb(q.choices),
                           'my_choice', r.choice)
        || case when v_rev then jsonb_build_object('correct_choice', q.correct_choice) else '{}'::jsonb end
        order by array_position(a.question_order, q.id)), '[]'::jsonb)
       from public.qz_questions q
       left join public.qz_responses r on r.question_id = q.id and r.attempt_id = a.id
      where q.id = any (a.question_order)));
end $$;

-- 4.9 순위표(누구나): 제한 시간 안 제출만, 점수↓ 시간↑, 동점 같은 순위(1,1,3)
create function public.qz_get_leaderboard(p_contest_id uuid)
returns table(place int, name text, score int, elapsed int)
language sql stable security definer set search_path = ''
as $$
  select (rank() over (order by x.sc desc, x.el asc))::int, x.nm, x.sc, x.el
    from (select p.display_name as nm, a.score as sc,
                 floor(extract(epoch from (a.submitted_at - a.started_at)))::int as el,
                 a.started_at as st
            from public.qz_attempts a join public.qz_profiles p on p.user_id = a.player_id
           where a.contest_id = p_contest_id
             and a.submitted_at is not null
             and a.submitted_at <= a.started_at + interval '5 minutes') x
   order by 1, x.st
$$;

-- 4.10 출제자의 응시 목록(화면 이탈 횟수 포함)
create function public.qz_get_attempts(p_contest_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.qz_contests where id = p_contest_id and setter_id = auth.uid()) then
    raise exception 'BLOCKED:not_owner';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'attempt_id', a.id, 'name', p.display_name,
            'started_at', a.started_at, 'submitted_at', a.submitted_at,
            'late', a.submitted_at is not null and a.submitted_at > a.started_at + interval '5 minutes',
            'score', a.score, 'leave_count', a.leave_count) order by a.started_at), '[]'::jsonb)
            from public.qz_attempts a join public.qz_profiles p on p.user_id = a.player_id
           where a.contest_id = p_contest_id);
end $$;

-- ============================================================
-- 5. 접근 제한: RLS, 테이블 권한, 함수 실행 권한
-- ============================================================

alter table public.qz_profiles  enable row level security;
alter table public.qz_contests  enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts  enable row level security;
alter table public.qz_responses enable row level security;

-- 테이블 권한은 먼저 모두 회수하고, 필요한 열만 읽기 허용
revoke all on public.qz_profiles, public.qz_contests, public.qz_questions,
              public.qz_attempts, public.qz_responses from anon, authenticated;

-- 대회: 자료(source_text)를 뺀 공개 열만 누구나 읽음
grant select (id, setter_id, title, starts_at, ends_at, created_at) on public.qz_contests to anon, authenticated;
create policy qz_contests_read on public.qz_contests for select to anon, authenticated using (true);

-- 프로필: 내 행만 읽음
grant select (user_id, display_name, role) on public.qz_profiles to authenticated;
create policy qz_profiles_read_own on public.qz_profiles for select to authenticated
  using (user_id = auth.uid());

-- 응시: 내 행만 읽음(섞기 정보 열 제외)
grant select (id, contest_id, player_id, started_at, submitted_at, score, leave_count)
  on public.qz_attempts to authenticated;
create policy qz_attempts_read_own on public.qz_attempts for select to authenticated
  using (player_id = auth.uid());

-- qz_questions, qz_responses: 정책 없음 + 권한 없음 = 직접 접근 전부 거부(RPC로만)

-- 함수 실행 권한: 기본 PUBLIC 실행 권한을 회수한 뒤 필요한 것만 부여
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like 'qz\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- 누구나(외부인 포함)
grant execute on function public.qz_list_contests()            to anon, authenticated;
grant execute on function public.qz_get_contest(uuid)          to anon, authenticated;
grant execute on function public.qz_get_leaderboard(uuid)      to anon, authenticated;
-- 로그인한 사용자(역할 검사는 함수 안에서)
grant execute on function public.qz_set_role(text, text)       to authenticated;
grant execute on function public.qz_my_profile()               to authenticated;
grant execute on function public.qz_create_contest(text, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.qz_update_contest(uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.qz_save_source(uuid, text)    to authenticated;
grant execute on function public.qz_save_question(uuid, uuid, text, text[], int, text, text, text) to authenticated;
grant execute on function public.qz_set_approval(uuid, boolean) to authenticated;
grant execute on function public.qz_delete_question(uuid)      to authenticated;
grant execute on function public.qz_list_questions(uuid)       to authenticated;
grant execute on function public.qz_start_attempt(uuid)        to authenticated;
grant execute on function public.qz_get_my_attempt(uuid)       to authenticated;
grant execute on function public.qz_submit_attempt(uuid, jsonb) to authenticated;
grant execute on function public.qz_record_leave(uuid)         to authenticated;
grant execute on function public.qz_get_my_answers(uuid)       to authenticated;
grant execute on function public.qz_get_attempts(uuid)         to authenticated;
