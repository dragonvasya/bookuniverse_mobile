create table public.book_annotations (
 book_key text primary key,
 tags jsonb not null check (jsonb_typeof(tags)='object' and tags <> '{}'::jsonb),
 axes smallint[] not null check (cardinality(axes)=5 and 5 >= all(axes) and -5 <= all(axes)),
 model text not null,
 created_at timestamptz not null default now()
);
create table public.book_annotation_jobs (
 book_key text primary key,
 token uuid unique not null default gen_random_uuid(),
 claimed boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.book_annotations enable row level security;
alter table public.book_annotation_jobs enable row level security;
revoke all on public.book_annotations, public.book_annotation_jobs from public, anon, authenticated;
grant select,insert on public.book_annotations to service_role;
grant select,insert,update,delete on public.book_annotation_jobs to service_role;

create function public.reserve_book_annotation(p_key text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare job uuid;
begin
 perform pg_advisory_xact_lock(610282);
 delete from public.book_annotation_jobs where created_at < now()-interval '1 day';
 if exists (select from public.book_annotations where book_key=p_key)
 or (select count(*) from public.book_annotation_jobs) >= 250
 or (select count(*) from public.book_annotation_jobs where created_at > now()-interval '1 minute') >= 15
 then return null; end if;
 insert into public.book_annotation_jobs(book_key) values(p_key)
 on conflict (book_key) do update set token=gen_random_uuid(), claimed=false,created_at=now()
 where book_annotation_jobs.created_at < now()-interval '5 minutes'
 returning token into job;
 return job;
end $$;
revoke all on function public.reserve_book_annotation(text) from public,anon,authenticated;
grant execute on function public.reserve_book_annotation(text) to service_role;
