-- ==============================================================================
-- СХЕМА БАЗЫ ДАННЫХ ДЛЯ BOOK UNIVERSE (SUPABASE)
-- ==============================================================================
-- Выполните этот скрипт в панели управления Supabase -> раздел "SQL Editor" -> "New query" -> "Run".
-- Этот скрипт идемпотентен: его можно безопасно запускать повторно любое количество раз.

-- 1. Таблица профилей пользователей
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text,
  telegram_id bigint unique,
  telegram_username text,
  avatar text default '📚',
  bio text default 'Исследую книжные миры',
  created_at timestamp with time zone default timezone('utc'::text, now()),
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

alter table public.profiles add column if not exists my_club_id text;
alter table public.profiles add column if not exists my_club_saved_at timestamptz;
alter table public.profiles add column if not exists reading_order text[] not null default '{}'::text[];

-- Once chosen, a membership has no expiry. Only a different, non-empty
-- selection starts a new 14-day interval. The database supplies the clock.
create or replace function public.guard_profile_club()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.my_club_id is not distinct from old.my_club_id
       or nullif(btrim(new.my_club_id), '') is null
       or (old.my_club_id is not null and old.my_club_saved_at > now() - interval '336 hours') then
      new.my_club_id := old.my_club_id;
      new.my_club_saved_at := old.my_club_saved_at;
      return new;
    end if;
  end if;
  new.my_club_id := nullif(btrim(new.my_club_id), '');
  new.my_club_saved_at := case when new.my_club_id is not null then now() end;
  return new;
end;
$$;
revoke execute on function public.guard_profile_club() from public, anon, authenticated;
drop trigger if exists guard_profile_club on public.profiles;
create trigger guard_profile_club before insert or update of my_club_id, my_club_saved_at
  on public.profiles for each row execute function public.guard_profile_club();

-- 2. Таблица полок пользователей (прочитанные книги и книги в планах)
create table if not exists public.user_books (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  book_key text not null,
  status text not null check (status in ('read', 'want')),
  title text not null,
  author text not null,
  cover_url text,
  date_added timestamp with time zone default timezone('utc'::text, now()),
  unique(user_id, book_key)
);

-- Индексы для быстрого поиска
create index if not exists idx_user_books_user_id on public.user_books(user_id);
create index if not exists idx_user_books_book_key on public.user_books(book_key);
create index if not exists idx_profiles_telegram_id on public.profiles(telegram_id);

-- 3. Включение Row Level Security (RLS) для защиты данных
alter table public.profiles enable row level security;
alter table public.user_books enable row level security;

-- 4. Политики безопасности для таблицы Profiles (с предварительным удалением, если уже существуют)
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" 
  on public.profiles for select 
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" 
  on public.profiles for update 
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" 
  on public.profiles for insert 
  with check (auth.uid() = id);

-- 5. Политики безопасности для таблицы User Books
drop policy if exists "Users can view own books" on public.user_books;
create policy "Users can view own books" 
  on public.user_books for select 
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own books" on public.user_books;
create policy "Users can insert own books" 
  on public.user_books for insert 
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own books" on public.user_books;
create policy "Users can update own books" 
  on public.user_books for update 
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own books" on public.user_books;
create policy "Users can delete own books" 
  on public.user_books for delete 
  using (auth.uid() = user_id);

-- 6. Триггер для автоматического создания профиля при регистрации через Auth
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, avatar)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'Читатель'),
    coalesce(new.raw_user_meta_data->>'avatar', '📚')
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Private map reactions are independent of shelf status. Null is a removal
-- marker, so a delayed write from another device cannot recreate a removed item.
create table if not exists public.user_map_books (
  user_id uuid not null references auth.users(id) on delete cascade,
  book_key text not null check (length(book_key) between 1 and 800),
  book jsonb check (book is null or (jsonb_typeof(book) = 'object'
    and book ? 'title' and length(book->>'title') between 1 and 120
    and octet_length(book::text) <= 65536)),
  changed_at timestamptz not null default now(),
  primary key (user_id, book_key)
);
alter table public.user_map_books enable row level security;
revoke all on public.user_map_books from public, anon, authenticated;
grant select, insert, update on public.user_map_books to authenticated;
drop policy if exists "Own map books" on public.user_map_books;
create policy "Own map books" on public.user_map_books for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.keep_newer_map_book()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.changed_at <= old.changed_at then return null; end if;
  return new;
end;
$$;
revoke execute on function public.keep_newer_map_book() from public, anon, authenticated;
drop trigger if exists keep_newer_map_book on public.user_map_books;
create trigger keep_newer_map_book before update on public.user_map_books
  for each row execute function public.keep_newer_map_book();
