import Header from './Header.jsx';
import Survey from './Survey.jsx';
import Admin from './Admin.jsx';
import { isConfigured } from './supabaseClient.js';

export default function App() {
  const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin';

  return (
    <>
      <Header />
      {!isConfigured ? <ConfigMissing /> : isAdmin ? <Admin /> : <Survey />}
      <footer className="site-footer">
        {isAdmin ? <a href="/">Kembali ke kuesioner</a> : <a href="/admin">Masuk sebagai admin</a>}
      </footer>
    </>
  );
}

function ConfigMissing() {
  return (
    <main className="page">
      <div className="panel">
        <h1 className="title">Aplikasi belum terhubung ke database</h1>
        <p>
          Variabel <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> belum diisi. Isi keduanya di
          berkas <code>.env</code> (lokal) atau di Environment Variables Vercel, lalu jalankan ulang atau deploy ulang
          aplikasi.
        </p>
      </div>
    </main>
  );
}
