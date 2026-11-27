import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { OPTIONS, QUESTIONS, STEPS } from './questions.js';
import ProgressBar from './ProgressBar.jsx';

const STORAGE_KEY = 'uji-terap-manggis:v2';

/* ---------- penyimpanan progres di perangkat ---------- */

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.sessionId && s.answers && s.identity ? s : null;
  } catch {
    return null;
  }
}
function saveProgress(s) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* penyimpanan penuh atau diblokir: abaikan */
  }
}
function clearSaved() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* abaikan */
  }
}

/* ---------- bantu ---------- */

function newSessionId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function newState(prefill = {}) {
  return {
    sessionId: newSessionId(),
    stage: 'identity', // identity | consent | quiz | declined | success
    pos: 0,
    answers: {},
    identity: {
      email: '',
      namaRumahKemas: '',
      namaInforman: '',
      jabatan: '',
      lokasi: '',
      tanggalPengisian: today(),
      ...prefill,
    },
  };
}

function validateIdentity(v) {
  const e = {};
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) e.email = 'Tulis alamat email yang valid, misalnya nama@contoh.id.';
  if (!v.namaRumahKemas.trim()) e.namaRumahKemas = 'Isi nama rumah kemas.';
  if (!v.namaInforman.trim()) e.namaInforman = 'Isi nama informan atau petugas.';
  if (!v.lokasi.trim()) e.lokasi = 'Isi lokasi rumah kemas.';
  if (!v.tanggalPengisian) e.tanggalPengisian = 'Pilih tanggal pengisian.';
  return e;
}

/* ---------- komponen utama ---------- */

export default function Survey() {
  const [saved] = useState(loadSaved);
  const [resumePrompt, setResumePrompt] = useState(() => !!saved && ['consent', 'quiz'].includes(saved.stage));
  const [st, setSt] = useState(() => newState());
  const [tried, setTried] = useState(false);
  const [missing, setMissing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const mainRef = useRef(null);

  // Simpan progres selama pengisian berlangsung.
  useEffect(() => {
    if (resumePrompt) return;
    if (['consent', 'quiz'].includes(st.stage)) saveProgress(st);
    else if (st.stage !== 'identity') clearSaved();
  }, [st, resumePrompt]);

  // Pindah layar: gulir ke atas dan pindahkan fokus ke area konten.
  useEffect(() => {
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
    setMissing(false);
  }, [st.stage, st.pos, resumePrompt]);

  const patch = (p) => setSt((s) => ({ ...s, ...p }));
  const setIdentity = (key, value) => setSt((s) => ({ ...s, identity: { ...s.identity, [key]: value } }));

  /* ---- navigasi ---- */

  const lastPos = STEPS.length - 1;
  const goBack = () =>
    setSt((s) => (s.pos > 0 ? { ...s, pos: s.pos - 1 } : { ...s, stage: 'consent' }));

  const smooth = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

  function choose(page, qid, label) {
    const hadAnswer = !!st.answers[qid];
    setSt((s) => ({ ...s, answers: { ...s.answers, [qid]: label } }));
    if (hadAnswer) return; // sedang mengubah jawaban: jangan menggulir
    // Gulir ke pertanyaan berikutnya yang belum dijawab di layar ini, atau ke tombol Lanjut.
    const nextQ = page.questions.find((q) => q.id !== qid && !st.answers[q.id]);
    setTimeout(() => {
      const el = nextQ ? document.getElementById('q-' + nextQ.id) : document.getElementById('page-actions');
      el?.scrollIntoView({ behavior: smooth(), block: nextQ ? 'start' : 'center' });
    }, 180);
  }

  function next(page) {
    const firstMissing = page.questions.find((q) => !st.answers[q.id]);
    if (firstMissing) {
      setMissing(true);
      document.getElementById('q-' + firstMissing.id)?.scrollIntoView({ behavior: smooth(), block: 'start' });
      return;
    }
    if (st.pos >= lastPos) send();
    else patch({ pos: st.pos + 1 });
  }

  function submitIdentity(e) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(validateIdentity(st.identity)).length === 0) patch({ stage: 'consent' });
  }

  function decline() {
    clearSaved();
    patch({ stage: 'declined' });
  }

  async function send() {
    if (sending) return;
    // Pengaman: jika ada pertanyaan terlewat (misalnya data tersimpan rusak), buka layar itu.
    const gapPos = STEPS.findIndex((p) => p.questions.some((q) => !st.answers[q.id]));
    if (gapPos >= 0) {
      patch({ pos: gapPos });
      setTimeout(() => setMissing(true), 0);
      return;
    }
    setSending(true);
    setError('');
    const id = st.identity;
    try {
      const { error: rpcError } = await supabase.rpc('submit_response', {
        p_session_id: st.sessionId,
        p_email: id.email.trim(),
        p_nama_rumah_kemas: id.namaRumahKemas.trim(),
        p_nama_informan: id.namaInforman.trim(),
        p_jabatan: id.jabatan.trim() || null,
        p_lokasi: id.lokasi.trim(),
        p_tanggal_pengisian: id.tanggalPengisian,
        p_persetujuan: 'Bersedia',
        p_answers: st.answers,
      });
      if (rpcError) throw rpcError;
      clearSaved();
      patch({ stage: 'success' });
    } catch (err) {
      const msg = String(err?.message || err);
      setError(
        /fetch|network|failed|timeout|load/i.test(msg)
          ? 'Jawaban belum terkirim karena koneksi bermasalah. Jawabanmu masih tersimpan di perangkat ini. Periksa sinyal, lalu tekan Kirim jawaban lagi.'
          : `Jawaban belum terkirim: ${msg}`
      );
    } finally {
      setSending(false);
    }
  }

  /* ---- layar ---- */

  let screen;
  if (resumePrompt) {
    screen = (
      <Panel title="Ada pengisian yang belum selesai">
        <p>
          Perangkat ini masih menyimpan pengisian atas nama <strong>{saved.identity.namaInforman || 'informan'}</strong>.
          Lanjutkan dari tempat terakhir, atau mulai dari awal.
        </p>
        <div className="actions">
          <button
            className="btn btn-primary"
            onClick={() => {
              setSt(saved);
              setResumePrompt(false);
            }}
          >
            Lanjutkan pengisian
          </button>
          <button
            className="btn btn-quiet"
            onClick={() => {
              clearSaved();
              setResumePrompt(false);
            }}
          >
            Mulai dari awal
          </button>
        </div>
      </Panel>
    );
  } else if (st.stage === 'identity') {
    screen = (
      <IdentityScreen identity={st.identity} setIdentity={setIdentity} tried={tried} onSubmit={submitIdentity} />
    );
  } else if (st.stage === 'consent') {
    screen = (
      <ConsentScreen
        onAgree={() => patch({ stage: 'quiz', pos: 0 })}
        onDecline={decline}
        onBack={() => patch({ stage: 'identity' })}
      />
    );
  } else if (st.stage === 'declined') {
    screen = (
      <Panel title="Terima kasih">
        <p>Pilihan Anda sudah dicatat. Tidak ada jawaban yang disimpan dari pengisian ini.</p>
        <div className="actions">
          <button className="btn btn-quiet" onClick={() => setSt(newState())}>
            Kembali ke awal
          </button>
        </div>
      </Panel>
    );
  } else if (st.stage === 'quiz') {
    screen = (
      <PageScreen
        page={STEPS[st.pos]}
        isLast={st.pos === lastPos}
        answers={st.answers}
        missing={missing}
        sending={sending}
        error={error}
        onChoose={choose}
        onNext={next}
        onBack={goBack}
      />
    );
  } else if (st.stage === 'success') {
    const id = st.identity;
    screen = (
      <Panel title="Jawaban terkirim">
        <p>
          Terima kasih, <strong>{id.namaInforman}</strong>. Jawaban dari <strong>{id.namaRumahKemas}</strong> sudah
          tersimpan.
        </p>
        <p className="muted">Petugas lain dari rumah kemas yang sama juga boleh mengisi kuesioner ini.</p>
        <div className="actions">
          <button
            className="btn btn-primary"
            onClick={() => {
              setTried(false);
              setSt(newState({ namaRumahKemas: id.namaRumahKemas, lokasi: id.lokasi }));
            }}
          >
            Isi untuk petugas lain
          </button>
        </div>
      </Panel>
    );
  }

  return (
    <main className="page" ref={mainRef} tabIndex={-1}>
      {screen}
    </main>
  );
}

/* ---------- layar-layar ---------- */

function Panel({ title, children }) {
  return (
    <section className="panel">
      <h1 className="title">{title}</h1>
      {children}
    </section>
  );
}

function Field({ label, optional, error, htmlFor, children }) {
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={htmlFor}>
        {label}
        {optional && <span className="optional"> (boleh dikosongkan)</span>}
      </label>
      {children}
      {error && (
        <p className="field-error" id={`${htmlFor}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

function IdentityScreen({ identity, setIdentity, tried, onSubmit }) {
  const errors = tried ? validateIdentity(identity) : {};
  const input = (key, props = {}) => ({
    id: key,
    value: identity[key],
    onChange: (e) => setIdentity(key, e.target.value),
    'aria-invalid': errors[key] ? 'true' : undefined,
    'aria-describedby': errors[key] ? `${key}-error` : undefined,
    ...props,
  });

  return (
    <section className="panel">
      <h1 className="title">Kuesioner uji terap pembersihan kutu putih pada buah manggis di rumah kemas</h1>
      <p className="lead">Isi data informan terlebih dahulu, lalu lanjut ke surat pernyataan.</p>
      <form onSubmit={onSubmit} noValidate>
        <Field label="Email" error={errors.email} htmlFor="email">
          <input {...input('email', { type: 'email', inputMode: 'email', autoComplete: 'email' })} />
        </Field>
        <Field label="Nama rumah kemas" error={errors.namaRumahKemas} htmlFor="namaRumahKemas">
          <input {...input('namaRumahKemas', { type: 'text', autoComplete: 'organization' })} />
        </Field>
        <Field label="Nama informan/petugas" error={errors.namaInforman} htmlFor="namaInforman">
          <input {...input('namaInforman', { type: 'text', autoComplete: 'name' })} />
        </Field>
        <Field label="Jabatan petugas" optional htmlFor="jabatan">
          <input {...input('jabatan', { type: 'text', autoComplete: 'organization-title' })} />
        </Field>
        <Field label="Lokasi" error={errors.lokasi} htmlFor="lokasi">
          <input {...input('lokasi', { type: 'text', autoComplete: 'off' })} />
        </Field>
        <Field label="Tanggal pengisian" error={errors.tanggalPengisian} htmlFor="tanggalPengisian">
          <input {...input('tanggalPengisian', { type: 'date' })} />
        </Field>
        <div className="actions">
          <button className="btn btn-primary" type="submit">
            Lanjut
          </button>
        </div>
      </form>
    </section>
  );
}

function ConsentScreen({ onAgree, onDecline, onBack }) {
  return (
    <section className="panel">
      <h1 className="title">Surat pernyataan</h1>
      <div className="prose">
        <p>
          Yth. Bapak/Ibu. Kami meminta kesediaan Bapak/Ibu berpartisipasi dalam uji terap Pengembangan Teknik
          Pembersihan Kutu Putih di Rumah Kemas. Uji terap ini bertujuan untuk:
        </p>
        <ol type="a">
          <li>mendapatkan teknik pembersihan buah manggis yang efektif di rumah kemas;</li>
          <li>menyusun draf prosedur operasional standar pembersihan kutu putih pada buah manggis di rumah kemas.</li>
        </ol>
        <ul>
          <li>
            Tidak ada risiko dari partisipasi Bapak/Ibu dan tidak ada manfaat langsung selain pengalaman berpartisipasi
            dalam penelitian.
          </li>
          <li>
            Informasi individual dijaga kerahasiaannya. Data diolah sebagai data kelompok, dibatasi hanya dengan tim uji
            terap.
          </li>
          <li>
            Partisipasi bersifat sukarela. Bapak/Ibu boleh menolak, berhenti kapan saja tanpa konsekuensi, atau tidak
            menjawab pertanyaan yang tidak nyaman. Jawaban dari lembaga hanya mewakili pandangan pribadi/jabatan
            Bapak/Ibu.
          </li>
        </ul>
      </div>
      <h2 className="ask">Apakah Saudara/Saudari bersedia?</h2>
      <div className="options" role="group" aria-label="Persetujuan">
        <button type="button" className="option" onClick={onAgree}>
          <span className="mark" aria-hidden="true" />
          <span>Bersedia</span>
        </button>
        <button type="button" className="option" onClick={onDecline}>
          <span className="mark" aria-hidden="true" />
          <span>Tidak bersedia</span>
        </button>
      </div>
      <div className="actions">
        <button className="btn btn-quiet" type="button" onClick={onBack}>
          Kembali
        </button>
      </div>
    </section>
  );
}

function PageScreen({ page, isLast, answers, missing, sending, error, onChoose, onNext, onBack }) {
  const { section, questions } = page;
  const first = questions[0].no;
  const last = questions[questions.length - 1].no;

  return (
    <>
      <ProgressBar answers={answers} />
      <section className="panel question-card" data-section={section.id}>
        <p className="crumb">
          {section.title}: {section.subtitle}
        </p>
        <p className="counter">
          Pertanyaan {first}
          {last > first ? ` sampai ${last}` : ''} dari {QUESTIONS.length}
        </p>

        {questions.map((q) => {
          const selected = answers[q.id];
          const showMissing = missing && !selected;
          return (
            <div className={`q-block${showMissing ? ' has-error' : ''}`} id={`q-${q.id}`} key={q.id}>
              <h2 className="question" id={`qt-${q.id}`}>
                <span className="qno">{q.no}</span>
                <span>{q.text}</span>
              </h2>
              <div className="options scale" role="radiogroup" aria-labelledby={`qt-${q.id}`}>
                {OPTIONS.map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    role="radio"
                    aria-checked={selected === o.label}
                    className="option"
                    onClick={() => onChoose(page, q.id, o.label)}
                  >
                    <span className="mark" aria-hidden="true" />
                    <span>{o.label}</span>
                  </button>
                ))}
              </div>
              {showMissing && (
                <p className="field-error" role="alert">
                  Pilih salah satu jawaban untuk pertanyaan {q.no}.
                </p>
              )}
            </div>
          );
        })}

        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}

        <div className="actions" id="page-actions">
          <button className="btn btn-primary" type="button" onClick={() => onNext(page)} disabled={sending}>
            {isLast ? (sending ? 'Mengirim…' : error ? 'Kirim jawaban lagi' : 'Kirim jawaban') : 'Lanjut'}
          </button>
          <button className="btn btn-quiet" type="button" onClick={onBack} disabled={sending}>
            Kembali
          </button>
        </div>
      </section>
    </>
  );
}
