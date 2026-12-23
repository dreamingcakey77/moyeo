-- =====================================================================
-- 모여 데이터베이스 설정
-- Supabase 대시보드 > SQL Editor > New query 에 이 파일 내용을 통째로 붙여넣고 Run.
-- 여러 번 실행해도 안전하게 만들어 두었어요.
-- =====================================================================

-- 1) 테이블 ------------------------------------------------------------

-- 회원 프로필 (이름)
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  created_at timestamptz not null default now()
);

-- 프로젝트 (팀플방)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team text not null default '',
  course text not null default '',
  size int not null default 4,
  color text not null default '#E0D9FF',
  deadline date,
  owner_id uuid not null references auth.users on delete cascade,
  code text not null unique default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)),
  tasks jsonb not null default '[]',
  roles jsonb not null default '[]',
  assign jsonb not null default '{}',
  next jsonb not null default '{}',
  guests jsonb not null default '[]',      -- 가입 안 한 팀원 (이름만)
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 프로젝트 팀원 (가입한 사람)
create table if not exists public.project_members (
  project_id uuid not null references public.projects on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

-- 회의록
create table if not exists public.meetings (
  id text primary key,
  project_id uuid not null references public.projects on delete cascade,
  date date not null,
  title text not null default '',
  att jsonb not null default '[]',
  dur int not null default 0,
  blocks jsonb not null default '[]',
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create index if not exists meetings_project_idx on public.meetings (project_id);
create index if not exists members_user_idx on public.project_members (user_id);

-- 2) 가입하면 프로필 자동 생성 ----------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 사이트(로그인한 사람)가 테이블에 접근할 수 있게 허용. 실제로 무엇을 볼 수 있는지는 아래 3)의 규칙이 정한다.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.projects, public.project_members, public.meetings to authenticated;
grant select, update on public.profiles to authenticated;
revoke all on public.profiles, public.projects, public.project_members, public.meetings from anon;

-- 3) 권한: 팀원만 자기 프로젝트를 보고 고칠 수 있게 ----------------------
create or replace function public.is_member(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.project_members where project_id = pid and user_id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.meetings enable row level security;

drop policy if exists "내 프로필 보기" on public.profiles;
create policy "내 프로필 보기" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "내 프로필 고치기" on public.profiles;
create policy "내 프로필 고치기" on public.profiles for update to authenticated using (id = auth.uid());

drop policy if exists "팀원은 프로젝트 보기" on public.projects;
create policy "팀원은 프로젝트 보기" on public.projects for select to authenticated using (public.is_member(id));
drop policy if exists "팀원은 프로젝트 고치기" on public.projects;
create policy "팀원은 프로젝트 고치기" on public.projects for update to authenticated using (public.is_member(id)) with check (public.is_member(id));
drop policy if exists "만든 사람만 프로젝트 삭제" on public.projects;
create policy "만든 사람만 프로젝트 삭제" on public.projects for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "팀원 목록 보기" on public.project_members;
create policy "팀원 목록 보기" on public.project_members for select to authenticated using (public.is_member(project_id));
drop policy if exists "내 이름 고치기" on public.project_members;
create policy "내 이름 고치기" on public.project_members for update to authenticated using (user_id = auth.uid());
drop policy if exists "나가기 또는 내보내기" on public.project_members;
create policy "나가기 또는 내보내기" on public.project_members for delete to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
);

drop policy if exists "팀원은 회의록 보기·쓰기" on public.meetings;
create policy "팀원은 회의록 보기·쓰기" on public.meetings for all to authenticated
  using (public.is_member(project_id)) with check (public.is_member(project_id));

-- 4) 프로젝트 만들기 / 초대 코드로 참여하기 -----------------------------
create or replace function public.create_project(p jsonb, my_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  insert into public.projects (name, team, course, size, color, deadline, owner_id, roles, updated_by)
  values (
    p ->> 'name', coalesce(p ->> 'team', ''), coalesce(p ->> 'course', ''),
    greatest(2, coalesce((p ->> 'size')::int, 4)), coalesce(p ->> 'color', '#E0D9FF'),
    nullif(p ->> 'deadline', '')::date, auth.uid(),
    coalesce(p -> 'roles', '[]'::jsonb), auth.uid()
  ) returning id into new_id;
  insert into public.project_members (project_id, user_id, name) values (new_id, auth.uid(), my_name);
  return new_id;
end $$;

create or replace function public.join_project(p_code text, my_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; lim int; cnt int;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  select id, size into pid, lim from public.projects where code = upper(trim(p_code));
  if pid is null then raise exception 'invalid_code'; end if;
  if exists (select 1 from public.project_members where project_id = pid and user_id = auth.uid()) then return pid; end if;
  select count(*) into cnt from public.project_members where project_id = pid;
  if cnt >= lim then raise exception 'project_full'; end if;
  insert into public.project_members (project_id, user_id, name) values (pid, auth.uid(), my_name);
  return pid;
end $$;

revoke all on function public.create_project(jsonb, text) from public, anon;
revoke all on function public.join_project(text, text) from public, anon;
grant execute on function public.create_project(jsonb, text) to authenticated;
grant execute on function public.join_project(text, text) to authenticated;

-- 5) 실시간 공유 켜기 ---------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['projects', 'meetings', 'project_members'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- 끝! "Success. No rows returned" 가 나오면 성공이에요.
