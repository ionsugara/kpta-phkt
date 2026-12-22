alter table public.admin_users add column if not exists role text not null default 'admin';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'admin_users_role_check') then
    alter table public.admin_users
      add constraint admin_users_role_check check (role in ('super', 'admin'));
  end if;
end $$;

update public.admin_users set role = 'super' where email = 'admin@phkt.pertamina.com';

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid()) and role = 'super'
  );
$$;

revoke execute on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;

drop policy if exists "Super admin can view all admins" on public.admin_users;
create policy "Super admin can view all admins" on public.admin_users
  for select to authenticated
  using (public.is_super_admin());

-- Edge Function manage-admins memakai service_role
grant select, insert, update, delete on public.admin_users to service_role;
