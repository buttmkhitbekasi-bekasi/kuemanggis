import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { downloadCsv, downloadXlsx, fmtDate, fmtTimestamp } from './exportData.js';
import { MAX } from './questions.js';

async function fetchAllRows() {
  const pageSize = 1000;
  const all = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('responses')
      .select('*')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}

export default function Admin() {
  const [session, setSession] = useState(undefined); // undefined = sedang memeriksa

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <main className="page wide">
        <p className="muted">Memeriksa sesi login…</p>
      </main>
    );
  }
  return session ? <Dashboard email={session.user.email} /> : <Login />;
}

/* ---------- login ---------- */

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError('Email atau kata sandi salah. Periksa lagi lalu coba masuk kembali.');
    setBusy(false);
  }

  return (
    <main className="page">
      <section className="panel">
        <h1 className="title">Masuk sebagai admin</h1>
        <p className="lead">Halaman ini hanya untuk tim uji terap.</p>
        <form onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-password">Kata sandi</label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && (
            <p className="notice notice-error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? 'Memeriksa…' : 'Masuk'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

/* ---------- dialog konfirmasi ---------- */

function ConfirmDialog({ title, children, confirmLabel, confirmDisabled, busy, error, onConfirm, onCancel, extraAction }) {
  const cancelRef = useRef(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && !busy && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <h2 className="title" id="dialog-title">
          {title}
        </h2>
        {children}
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="btn btn-danger" onClick={onConfirm} disabled={confirmDisabled || busy}>
            {busy ? 'Menghapus…' : confirmLabel}
          </button>
          <button className="btn btn-quiet" onClick={onCancel} disabled={busy} ref={cancelRef}>
            Batal
          </button>
        </div>
        {extraAction}
      </div>
    </div>
  );
}

/* ---------- dasbor ---------- */

function Dashboard({ email }) {
  const [status, setStatus] = useState('loading'); // loading | ready | forbidden | error
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [okMessage, setOkMessage] = useState('');
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [dialog, setDialog] = useState(null); // null | 'selected' | 'all'
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [dialogError, setDialogError] = useState('');

  const load = useCallback(async () => {
    setStatus('loading');
    setMessage('');
    try {
      const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin');
      if (adminError) throw adminError;
      if (!isAdmin) {
        setStatus('forbidden');
        return;
      }
      setRows(await fetchAllRows());
      setSelected(new Set());
      setStatus('ready');
    } catch (err) {
      setMessage(String(err?.message || err));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...rows].reverse(); // terbaru di atas
    if (!q) return list;
    return list.filter((r) =>
      [r.nama_rumah_kemas, r.nama_informan, r.lokasi, r.email].some((v) => (v || '').toLowerCase().includes(q))
    );
  }, [rows, query]);

  const allShownSelected = shown.length > 0 && shown.every((r) => selected.has(r.id));
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allShownSelected) shown.forEach((r) => next.delete(r.id));
      else shown.forEach((r) => next.add(r.id));
      return next;
    });
  const toggleOne = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  async function exportXlsx() {
    setExporting(true);
    setMessage('');
    try {
      await downloadXlsx(rows);
    } catch (err) {
      setMessage('Berkas Excel gagal dibuat: ' + String(err?.message || err));
    } finally {
      setExporting(false);
    }
  }

  function openDialog(kind) {
    setTyped('');
    setDialogError('');
    setDialog(kind);
  }
  const closeDialog = useCallback(() => setDialog(null), []);

  async function confirmDelete() {
    setDeleting(true);
    setDialogError('');
    try {
      const { data, error } =
        dialog === 'all'
          ? await supabase.rpc('admin_delete_all_responses')
          : await supabase.rpc('admin_delete_responses', { p_ids: [...selected] });
      if (error) throw error;
      setRows(await fetchAllRows());
      setSelected(new Set());
      setDialog(null);
      setOkMessage(`${data ?? 0} pengisian dihapus permanen.`);
    } catch (err) {
      setDialogError(
        /admin_delete/.test(String(err?.message))
          ? 'Fungsi hapus belum ada di database. Jalankan berkas update-hapus-data.sql di Supabase SQL Editor, lalu coba lagi.'
          : 'Gagal menghapus: ' + String(err?.message || err)
      );
    } finally {
      setDeleting(false);
    }
  }

  const signOut = () => supabase.auth.signOut();
  const sqlHint = `insert into public.admins (email) values ('${email.replace(/'/g, "''")}');`;

  return (
    <main className="page wide">
      <div className="admin-bar">
        <div>
          <h1 className="title">Hasil kuesioner</h1>
          <p className="muted">Masuk sebagai {email}</p>
        </div>
        <button className="btn btn-quiet" onClick={signOut}>
          Keluar
        </button>
      </div>

      {status === 'loading' && <p className="muted">Memuat data…</p>}

      {status === 'forbidden' && (
        <div className="panel">
          <h2 className="title">Akun ini belum terdaftar sebagai admin</h2>
          <p>
            Login berhasil, tetapi <strong>{email}</strong> belum ada di tabel <code>admins</code>. Buka Supabase, pilih{' '}
            <strong>SQL Editor</strong>, tempel perintah berikut, lalu klik <strong>Run</strong>:
          </p>
          <pre className="code">{sqlHint}</pre>
          <div className="actions">
            <button
              className="btn btn-quiet"
              onClick={() => navigator.clipboard?.writeText(sqlHint).then(() => setOkMessage('Perintah SQL disalin.'))}
            >
              Salin perintah
            </button>
            <button className="btn btn-primary" onClick={load}>
              Periksa lagi
            </button>
          </div>
          {okMessage && <p className="notice notice-ok">{okMessage}</p>}
        </div>
      )}

      {status === 'error' && (
        <div className="panel">
          <p className="notice notice-error" role="alert">
            Data gagal dimuat: {message}
          </p>
          <div className="actions">
            <button className="btn btn-primary" onClick={load}>
              Coba lagi
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && (
        <>
          <div className="toolbar">
            <input
              type="search"
              className="search"
              placeholder="Cari rumah kemas, nama, lokasi, atau email"
              aria-label="Cari hasil"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="toolbar-actions">
              <button className="btn btn-primary" onClick={exportXlsx} disabled={exporting || rows.length === 0}>
                {exporting ? 'Membuat berkas…' : 'Unduh Excel (.xlsx)'}
              </button>
              <button className="btn btn-quiet" onClick={() => downloadCsv(rows)} disabled={rows.length === 0}>
                Unduh CSV
              </button>
              <button
                className="btn btn-danger-quiet"
                onClick={() => openDialog('selected')}
                disabled={selected.size === 0}
              >
                Hapus terpilih ({selected.size})
              </button>
              <button className="btn btn-quiet" onClick={load}>
                Muat ulang
              </button>
            </div>
          </div>

          {message && (
            <p className="notice notice-error" role="alert">
              {message}
            </p>
          )}
          {okMessage && (
            <p className="notice notice-ok" role="status">
              {okMessage}
            </p>
          )}
          <p className="muted count">
            {query ? `${shown.length} dari ${rows.length} pengisian` : `${rows.length} pengisian`}
            {selected.size > 0 && `, ${selected.size} dipilih`}
          </p>

          {rows.length === 0 ? (
            <div className="panel">
              <p>Belum ada jawaban masuk. Bagikan alamat aplikasi ini ke rumah kemas peserta uji terap.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th className="check">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua baris yang tampil"
                        checked={allShownSelected}
                        onChange={toggleAll}
                      />
                    </th>
                    <th>Waktu</th>
                    <th>Rumah kemas</th>
                    <th>Informan</th>
                    <th>Jabatan</th>
                    <th>Lokasi</th>
                    <th>Tanggal isi</th>
                    <th className="num">Bagian 1</th>
                    <th className="num">Bagian 2</th>
                    <th className="num">Bagian 3</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id} className={selected.has(r.id) ? 'is-selected' : undefined}>
                      <td className="check">
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${r.nama_informan}`}
                          checked={selected.has(r.id)}
                          onChange={() => toggleOne(r.id)}
                        />
                      </td>
                      <td>{fmtTimestamp(r.created_at)}</td>
                      <td>{r.nama_rumah_kemas}</td>
                      <td>{r.nama_informan}</td>
                      <td>{r.jabatan}</td>
                      <td>{r.lokasi}</td>
                      <td>{fmtDate(r.tanggal_pengisian)}</td>
                      <td className="num">{r.skor_bagian1}</td>
                      <td className="num">{r.skor_bagian2}</td>
                      <td className="num">{r.skor_bagian3}</td>
                      <td className="num total">
                        {r.total_skor}
                        <span className="of"> / {MAX.total}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {rows.length > 0 && (
            <section className="panel danger-zone">
              <h2 className="title">Hapus semua data</h2>
              <p>
                Menghapus seluruh {rows.length} pengisian dari database. Gunakan setelah uji coba selesai atau setelah data
                sudah diunduh. Data yang dihapus tidak bisa dikembalikan.
              </p>
              <div className="actions">
                <button className="btn btn-danger-quiet" onClick={() => openDialog('all')}>
                  Hapus semua data
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {dialog && (
        <ConfirmDialog
          title={dialog === 'all' ? 'Hapus semua data?' : `Hapus ${selected.size} pengisian?`}
          confirmLabel={dialog === 'all' ? 'Hapus semua permanen' : 'Hapus permanen'}
          confirmDisabled={dialog === 'all' && typed.trim() !== 'HAPUS'}
          busy={deleting}
          error={dialogError}
          onConfirm={confirmDelete}
          onCancel={closeDialog}
          extraAction={
            <p className="hint">
              Belum punya salinan?{' '}
              <button className="link" type="button" onClick={exportXlsx} disabled={exporting}>
                {exporting ? 'Membuat berkas…' : 'Unduh Excel dulu'}
              </button>
            </p>
          }
        >
          {dialog === 'all' ? (
            <>
              <p>
                Seluruh <strong>{rows.length} pengisian</strong> akan dihapus permanen dan tidak bisa dikembalikan.
              </p>
              <label htmlFor="typed-confirm">
                Ketik <strong>HAPUS</strong> untuk melanjutkan:
              </label>
              <input
                id="typed-confirm"
                type="text"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </>
          ) : (
            <>
              <p>Pengisian berikut akan dihapus permanen dan tidak bisa dikembalikan:</p>
              <ul>
                {rows
                  .filter((r) => selected.has(r.id))
                  .slice(0, 5)
                  .map((r) => (
                    <li key={r.id}>
                      {r.nama_informan}, {r.nama_rumah_kemas}
                    </li>
                  ))}
                {selected.size > 5 && <li>dan {selected.size - 5} pengisian lainnya</li>}
              </ul>
            </>
          )}
        </ConfirmDialog>
      )}
    </main>
  );
}
