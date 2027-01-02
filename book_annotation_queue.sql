alter table public.book_annotation_jobs
 add column title text, add column author text,
 add column status text not null default 'queued',
 add column attempts int not null default 0,
 add column available_at timestamptz not null default now();
grant update on public.book_annotations to service_role;
create function public.enqueue_book_annotation(p_key text,p_title text,p_author text) returns text
language plpgsql security invoker set search_path='' as $$
declare state text;
begin
 perform pg_advisory_xact_lock(610282);
 delete from public.book_annotation_jobs where created_at<now()-interval '1 day' and (title is null or status in ('missing','done','failed'));
 select status into state from public.book_annotation_jobs where book_key=p_key and title is not null;
 if found then return state; end if;
 if (select count(*) from public.book_annotation_jobs) >= 250 or
 (select count(*) from public.book_annotation_jobs where created_at>now()-interval '1 minute')>=15 then return 'limited'; end if;
 insert into public.book_annotation_jobs(book_key,title,author) values(p_key,p_title,p_author)
 on conflict(book_key) do update set title=p_title,author=p_author,created_at=now(),token=gen_random_uuid(),claimed=false;
 return 'queued';
end $$;
revoke all on function public.enqueue_book_annotation(text,text,text) from public,anon,authenticated;
grant execute on function public.enqueue_book_annotation(text,text,text) to service_role;
select public.enqueue_book_annotation('["дракула","брэм стокер"]','Дракула','Брэм Стокер');
select public.enqueue_book_annotation('["машина времени","герберт уэллс"]','Машина времени','Герберт Уэллс');
