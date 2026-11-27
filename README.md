# Kuesioner Uji Terap Pembersihan Kutu Putih pada Buah Manggis

Aplikasi web kuesioner dengan 2 sampai 3 pertanyaan per layar (35 pertanyaan, 3 bagian, 13 layar). Informan tidak melihat
nilai apa pun: setelah layar terakhir mereka menekan **Kirim jawaban**. Jawaban diberi skor 1 sampai 5 di database dan
disimpan di **Supabase**. Admin mengunduh hasil sebagai **Excel (.xlsx)**, satu informan satu baris. Frontend dideploy di **Vercel**.

Nilai hanya muncul di halaman admin dan di Excel. Skor: Sangat Tidak Setuju = 1, Tidak Setuju = 2, Netral = 3, Setuju = 4, Sangat Setuju = 5. Skor tertinggi 175.

## 1. Siapkan Supabase (sekali saja)

1. Buat proyek baru di <https://supabase.com> (Dashboard > New project). Simpan kata sandi database-nya.
2. Buka **SQL Editor > New query**, tempel seluruh isi `supabase/schema.sql`, lalu klik **Run**.
   Ini membuat tabel hasil, aturan keamanan, dan fungsi penyimpan jawaban.
3. Buat akun admin: **Authentication > Users > Add user > Create new user**. Isi email dan kata sandi, centang
   **Auto Confirm User**.
4. Matikan pendaftaran umum agar orang lain tidak bisa membuat akun: **Authentication > Sign In / Providers >
   (bagian pengaturan umum atau Email)**, matikan **Allow new users to sign up**. Letak menu bisa berbeda antar versi
   dashboard.
5. Daftarkan email admin tadi. Di SQL Editor jalankan (ganti emailnya):

   ```sql
   insert into public.admins (email) values ('admin@contoh.go.id');
   ```

   Email harus sama dengan email akun yang dibuat di langkah 3 (huruf besar atau kecil tidak masalah). Untuk menambah admin
   lain, ulangi langkah 3 dan 5. Untuk mencabut akses admin: `delete from public.admins where email = 'admin@contoh.go.id';`.
   Jika kamu sudah login di `/admin` tetapi muncul tulisan "belum terdaftar sebagai admin", halaman itu menampilkan
   perintah SQL yang tinggal disalin ke SQL Editor.

   **Sudah pernah menjalankan `schema.sql` versi lama?** Jalankan satu berkas tambahan `supabase/update-hapus-data.sql`
   (SQL Editor > Run) agar tombol hapus data di halaman admin berfungsi.

6. Catat dua nilai dari **Project Settings > API** (atau **API Keys**):
   - **Project URL**
   - **Publishable key** (`sb_publishable_...`) atau **anon key** lama. Jangan pakai `service_role` atau secret key.

## 2. Coba di komputer sendiri (opsional)

```bash
cp .env.example .env      # lalu isi dua nilai dari langkah 1.6
npm install
npm run dev               # buka alamat yang tampil, halaman admin ada di /admin
```

## 3. Deploy ke Vercel

1. Unggah folder proyek ini ke repositori GitHub (berkas `.env` tidak ikut, sudah ada di `.gitignore`).
2. Di Vercel: **Add New > Project**, pilih repositori itu. Framework otomatis terdeteksi sebagai **Vite**.
3. Buka **Environment Variables**, tambahkan:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = Publishable key (atau anon key)
4. Klik **Deploy**. Bagikan alamat utama ke informan. Halaman admin ada di `alamat-kamu.vercel.app/admin`.

Setelah mengubah variabel lingkungan, lakukan **Redeploy** agar nilai barunya terpakai.

## 4. Mengunduh dan menghapus hasil (admin)

Halaman admin ada di `/admin`. Dari halaman utama kuesioner ada link kecil **Masuk sebagai admin** di bagian bawah.

**Unduh:**
1. Masuk dengan akun admin, lalu tekan **Unduh Excel (.xlsx)** (atau **Unduh CSV**).
2. Sheet **Hasil**: satu informan satu baris, diurutkan dari pengisian paling awal. Kolom paling kiri (No, nama informan,
   rumah kemas, Total Skor) tetap terlihat saat menggulir ke kanan. Setiap pertanyaan punya dua kolom bersebelahan,
   misalnya `Q01 Jawaban` lalu `Q01 Skor`, diwarnai merah muda (skor 1) sampai hijau (skor 5). Skor tiap bagian ada di akhir
   bagian itu. Arahkan kursor ke kode pertanyaan (Q01, Q02, dan seterusnya) untuk membaca teks pertanyaannya.
3. Sheet **Kamus Pertanyaan**: daftar 35 pertanyaan dan skala skor. Total ada 84 kolom di sheet Hasil.

**Hapus:**
- Centang baris yang ingin dihapus, lalu tekan **Hapus terpilih**.
- **Hapus semua data** ada di bagian bawah halaman dan meminta kamu mengetik `HAPUS`.
- Kedua pilihan memakai dialog konfirmasi dengan tautan **Unduh Excel dulu**. Data yang dihapus tidak bisa dikembalikan.

Cadangan: di dashboard Supabase, **Table Editor > responses** punya tombol ekspor CSV.

## Catatan penting

- **Hapus data percobaan sebelum peluncuran** lewat tombol **Hapus semua data** di halaman admin.
- **Proyek Supabase gratis bisa dijeda** bila lama tidak ada aktivitas. Buka dashboard dan aktifkan lagi (Restore)
  sebelum jadwal pengisian.
- **Keamanan:** pengunjung hanya bisa mengirim jawaban lewat fungsi `submit_response`, tidak bisa membaca tabel.
  Skor dihitung ulang di database, bukan dipercaya dari browser. Yang bisa membaca data hanya akun yang terdaftar di tabel
  `admins`. Siapa pun yang tahu alamat aplikasi bisa mengirim jawaban, jadi bagikan alamatnya hanya ke peserta.
- **Satu rumah kemas boleh mengisi berkali-kali.** Tidak ada pembatasan berdasarkan nama rumah kemas atau email. Mengirim
  ulang pengisian yang sama (misalnya karena sinyal putus) tidak membuat baris ganda.
- **Mengubah pertanyaan:** edit `src/questions.js`. Jika jumlah pertanyaan atau pembagian bagian berubah, sesuaikan juga
  angka `35`, `14`, dan `28` di fungsi `submit_response` pada `supabase/schema.sql` (jalankan ulang bagian fungsinya).
- **Mengganti logo:** timpa `public/logo.png`. Teks di sebelah logo ada di `src/Header.jsx`.
