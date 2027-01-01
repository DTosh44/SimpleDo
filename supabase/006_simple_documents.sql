begin;
create table public.simple_documents (
 user_id uuid not null references auth.users(id) on delete cascade,
 app text not null check (app in ('life','notes')),
 revision bigint not null check (revision > 0),
 body jsonb not null,
 primary key(user_id, app),
 constraint valid_body check (octet_length(body::text) <= 2000000 and
 case when app='notes' then jsonb_typeof(body)='array'
 else coalesce(jsonb_typeof(body->'days')='object' and jsonb_typeof(body->'reviews')='array',false) end)
);
alter table public.simple_documents enable row level security;
revoke all on public.simple_documents from public, anon, authenticated;
grant select, insert, update (revision,body) on public.simple_documents to authenticated;
create policy "Own documents only" on public.simple_documents for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;