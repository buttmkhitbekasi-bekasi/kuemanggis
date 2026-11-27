-- =====================================================================
-- Tambahan fitur HAPUS DATA di halaman admin.
-- Jalankan sekali di Supabase: SQL Editor > New query > tempel > Run.
-- (Aman dijalankan ulang. Tidak mengubah data yang sudah ada.)
-- =====================================================================

-- Hapus beberapa pengisian terpilih. Hanya admin yang boleh memanggil.
create or replace function public.admin_delete_responses(p_ids bigint[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh menghapus data';
  end if;
  delete from public.responses where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Hapus semua pengisian. Hanya admin yang boleh memanggil.
create or replace function public.admin_delete_all_responses()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh menghapus data';
  end if;
  delete from public.responses where true;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.admin_delete_responses(bigint[]) from public;
revoke all on function public.admin_delete_all_responses()     from public;
grant execute on function public.admin_delete_responses(bigint[]) to authenticated;
grant execute on function public.admin_delete_all_responses()     to authenticated;
