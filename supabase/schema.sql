-- =====================================================================
-- Kuesioner Uji Terap Pembersihan Kutu Putih pada Buah Manggis
-- Jalankan seluruh berkas ini sekali di Supabase: SQL Editor > New query > Run
-- =====================================================================

-- 1. Tabel hasil: satu baris = satu informan -----------------------------
create table if not exists public.responses (
  id                bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  session_id        text not null unique,
  email             text not null,
  nama_rumah_kemas  text not null,
  nama_informan     text not null,
  jabatan           text,
  lokasi            text not null,
  tanggal_pengisian date not null,
  persetujuan       text not null,
  answers           jsonb not null,   -- {"Q01": "Setuju", ...}
  scores            jsonb not null,   -- {"Q01": 4, ...}
  skor_bagian1      int not null,
  skor_bagian2      int not null,
  skor_bagian3      int not null,
  total_skor        int not null
);

create index if not exists responses_created_at_idx on public.responses (created_at);

-- 2. Daftar admin ----------------------------------------------------------
create table if not exists public.admins (
  email text primary key
);

-- 3. Keamanan: aktifkan Row Level Security ---------------------------------
alter table public.responses enable row level security;
alter table public.admins    enable row level security;

revoke all on public.responses from anon, authenticated;
revoke all on public.admins    from anon, authenticated;

-- Fungsi pengecek admin (membaca tabel admins dengan hak pemilik fungsi)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Hanya admin yang sudah login boleh MEMBACA tabel hasil.
-- Tidak ada kebijakan insert/update/delete: pengunjung hanya bisa
-- menyimpan jawaban lewat fungsi submit_response di bawah.
drop policy if exists "admin membaca hasil" on public.responses;
create policy "admin membaca hasil"
  on public.responses
  for select
  to authenticated
  using (public.is_admin());

grant select on public.responses to authenticated;

-- 4. Fungsi simpan jawaban --------------------------------------------------
-- Memvalidasi isian, menghitung skor di server, lalu menyimpan satu baris.
-- Mengirim session_id yang sama dua kali tidak membuat baris ganda.
create or replace function public.submit_response(
  p_session_id        text,
  p_email             text,
  p_nama_rumah_kemas  text,
  p_nama_informan     text,
  p_jabatan           text,
  p_lokasi            text,
  p_tanggal_pengisian date,
  p_persetujuan       text,
  p_answers           jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_total constant int := 35;      -- jumlah pertanyaan
  v_key    text;
  v_text   text;
  v_score  int;
  v_scores jsonb := '{}'::jsonb;
  v_b1 int := 0;
  v_b2 int := 0;
  v_b3 int := 0;
  v_rows int;
  i int;
begin
  if p_persetujuan is distinct from 'Bersedia' then
    raise exception 'Persetujuan harus Bersedia';
  end if;

  if p_session_id is null or length(trim(p_session_id)) < 8 or length(p_session_id) > 100 then
    raise exception 'ID sesi tidak valid';
  end if;

  if p_email is null or length(p_email) > 200
     or trim(p_email) !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Format email tidak valid';
  end if;

  if coalesce(length(trim(p_nama_rumah_kemas)), 0) = 0 or length(p_nama_rumah_kemas) > 200
     or coalesce(length(trim(p_nama_informan)), 0) = 0 or length(p_nama_informan) > 200
     or coalesce(length(trim(p_lokasi)), 0) = 0 or length(p_lokasi) > 200
     or length(coalesce(p_jabatan, '')) > 200
     or p_tanggal_pengisian is null then
    raise exception 'Data informan belum lengkap';
  end if;

  if p_answers is null or jsonb_typeof(p_answers) <> 'object'
     or (select count(*) from jsonb_object_keys(p_answers)) <> c_total then
    raise exception 'Jumlah jawaban harus % pertanyaan', c_total;
  end if;

  for i in 1..c_total loop
    v_key  := 'Q' || lpad(i::text, 2, '0');
    v_text := p_answers ->> v_key;
    v_score := case v_text
      when 'Sangat Tidak Setuju' then 1
      when 'Tidak Setuju'        then 2
      when 'Netral'              then 3
      when 'Setuju'              then 4
      when 'Sangat Setuju'       then 5
      else null
    end;

    if v_score is null then
      raise exception 'Jawaban % tidak valid', v_key;
    end if;

    v_scores := v_scores || jsonb_build_object(v_key, v_score);

    if i <= 14 then
      v_b1 := v_b1 + v_score;
    elsif i <= 28 then
      v_b2 := v_b2 + v_score;
    else
      v_b3 := v_b3 + v_score;
    end if;
  end loop;

  insert into public.responses (
    session_id, email, nama_rumah_kemas, nama_informan, jabatan, lokasi,
    tanggal_pengisian, persetujuan, answers, scores,
    skor_bagian1, skor_bagian2, skor_bagian3, total_skor
  ) values (
    trim(p_session_id), trim(p_email), trim(p_nama_rumah_kemas), trim(p_nama_informan),
    nullif(trim(coalesce(p_jabatan, '')), ''), trim(p_lokasi),
    p_tanggal_pengisian, 'Bersedia', p_answers, v_scores,
    v_b1, v_b2, v_b3, v_b1 + v_b2 + v_b3
  )
  on conflict (session_id) do nothing;

  get diagnostics v_rows = row_count;

  return jsonb_build_object(
    'ok', true,
    'duplicate', v_rows = 0,
    'skor_bagian1', v_b1,
    'skor_bagian2', v_b2,
    'skor_bagian3', v_b3,
    'total_skor', v_b1 + v_b2 + v_b3
  );
end;
$$;

revoke all on function public.submit_response(text, text, text, text, text, text, date, text, jsonb) from public;
grant execute on function public.submit_response(text, text, text, text, text, text, date, text, jsonb)
  to anon, authenticated;

-- 5. Hapus data dari halaman admin ----------------------------------------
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

-- 6. Daftarkan akun admin ---------------------------------------------------
-- Buat dulu penggunanya di Authentication > Users > Add user (email + kata sandi),
-- lalu ganti email di bawah ini dan jalankan barisnya.
-- insert into public.admins (email) values ('admin@contoh.go.id');
