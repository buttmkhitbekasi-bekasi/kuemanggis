// Daftar pertanyaan, bagian, dan skala jawaban.
// Ubah teks di sini jika ada revisi. Jika jumlah pertanyaan berubah,
// sesuaikan juga fungsi submit_response di supabase/schema.sql.

export const SECTIONS = [
  { id: 1, title: 'Bagian 1', subtitle: 'Pra pembersihan buah manggis' },
  { id: 2, title: 'Bagian 2', subtitle: 'Pembersihan buah manggis' },
  { id: 3, title: 'Bagian 3', subtitle: 'Pasca pembersihan (pengemasan dan pelabelan)' },
];

// Urutan dari skor terendah ke tertinggi.
export const OPTIONS = [
  { label: 'Sangat Tidak Setuju', score: 1 },
  { label: 'Tidak Setuju', score: 2 },
  { label: 'Netral', score: 3 },
  { label: 'Setuju', score: 4 },
  { label: 'Sangat Setuju', score: 5 },
];

const BAGIAN_1 = [
  'Rumah kemas melakukan pencatatan tanggal penerimaan dan asal buah yang diterima dari collecting house',
  'Rumah kemas menerima buah manggis dari petani atau pemasok yang telah memenuhi spesifikasi yang ditetapkan',
  'Rumah kemas melakukan pemeriksaan tingkat kematangan buah manggis saat penerimaan bahan baku',
  'Rumah kemas melakukan pengelompokan buah manggis berdasarkan ukuran, kematangan dan kualitas buah',
  'Rumah kemas mengumpulkan buah yang rusak atau busuk',
  'Rumah kemas memisahkan buah hasil sortasi ke dalam keranjang bersih yang seragam.',
  'Rumah kemas melakukan pencatatan kegiatan sortir dengan mengisi kartu kendali sortir',
  'Petugas QC memastikan kualitas buah dan standar produk sesuai kebutuhan rumah kemas',
  'Rumah kemas melakukan penimbangan buah manggis sebelum dan sesudah sortir.',
  'Petugas melakukan pencatatan stok buah di rumah kemas',
  'Rumah kemas melakukan pengelompokan buah manggis sesuai kelas dan spesifikasi mutu yang ditetapkan',
  'Rumah kemas melakukan penimbangan ulang buah manggis setelah proses sortasi sesuai persyaratan kemasan',
  'Rumah kemas melakukan pemisahan buah manggis berdasarkan kelas Super 1, Super 2, dan Palkon',
  'Setiap kemasan atau keranjang buah manggis diisi sesuai standar berat yang telah ditentukan rumah kemas',
];

const BAGIAN_2 = [
  'Rumah kemas melakukan pencucian buah manggis dalam bak pencucian sebelum proses pembersihan',
  'Rumah kemas melakukan pencucian sebanyak 5 kali pada buah yang akan diproses',
  'Rumah kemas melakukan pencucian dengan air bersih, selama 2 menit tiap keranjang.',
  'Rumah kemas melakukan penirisan buah di konveyor',
  'Rumah kemas melakukan penyemprotan buah manggis menggunakan udara bertekanan untuk membersihkan kotoran dan OPT di bagian atas dan bawah kelopak buah',
  'Rumah kemas melakukan pembersihan dengan udara bertekanan selama rata-rata 15 detik pada setiap buah manggis',
  'Rumah kemas mengumpulkan kotoran atau OPT pada tempat atau baki atau ember yang berisi air',
  'Petugas quality control (QC) melakukan pengecekan terhadap seluruh buah manggis yang telah dibersihkan',
  'Rumah kemas melakukan pembersihan ulang jika petugas QC masih menemukan OPT atau kotoran pada buah manggis yang telah dibersihkan',
  'Rumah kemas memberlakukan shift atau pergantian petugas setiap 6-8 jam',
  'Rumah kemas memisahkan buah yang telah dibersihkan dengan buah yang belum dibersihkan',
  'Rumah kemas membersihkan tempat pembersihan setiap selesai digunakan',
  'Rumah kemas membersihkan peralatan setelah digunakan',
  'Rumah kemas menyimpan keranjang di tempat yang bersih dan terpisah',
];

const BAGIAN_3 = [
  'Rumah kemas melapisi keranjang/kemasan dengan bahan pelapis sebelum buah manggis dikemas',
  'Rumah kemas mengemas buah manggis yang telah disortasi dan dibersihkan ke dalam keranjang sesuai prosedur',
  'Rumah kemas memberikan label grade dan ukuran pada setiap kemasan buah manggis.',
  'Rumah kemas menyimpan produk yang telah diberi label pada lokasi yang terpisah dan aman dari risiko kontaminasi',
  'Rumah kemas menyimpan buah manggis siap kirim di ruang pendingin sebelum proses distribusi',
  'Ruang pendingin dibersihkan setiap hari untuk mencegah kontaminasi dan reinfestasi',
  'Rumah kemas menata kemasan buah manggis secara teratur di dalam kendaraan angkut untuk mengurangi risiko kerusakan selama pengiriman',
];

const toQuestions = (texts, section, offset) =>
  texts.map((text, i) => {
    const no = offset + i + 1;
    return { id: 'Q' + String(no).padStart(2, '0'), no, section, text };
  });

export const QUESTIONS = [
  ...toQuestions(BAGIAN_1, 1, 0),
  ...toQuestions(BAGIAN_2, 2, BAGIAN_1.length),
  ...toQuestions(BAGIAN_3, 3, BAGIAN_1.length + BAGIAN_2.length),
];

// Bagi pertanyaan satu bagian menjadi layar berisi 2 atau 3 pertanyaan
// (selalu 3 sebanyak mungkin, sisanya dibagi rata: 14 -> 3,3,3,3,2 dan 7 -> 3,2,2).
function chunk(list, max = 3) {
  const pages = Math.ceil(list.length / max);
  const base = Math.floor(list.length / pages);
  let extra = list.length % pages;
  const out = [];
  let i = 0;
  for (let p = 0; p < pages; p++) {
    const size = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra -= 1;
    out.push(list.slice(i, i + size));
    i += size;
  }
  return out;
}

// Urutan layar kuesioner: tiap layar memuat 2 atau 3 pertanyaan dari satu bagian.
export const STEPS = SECTIONS.flatMap((section) =>
  chunk(QUESTIONS.filter((q) => q.section === section.id)).map((questions) => ({
    type: 'page',
    section,
    questions,
  }))
);

export const countInSection = (id) => QUESTIONS.filter((q) => q.section === id).length;

export const MAX = {
  b1: countInSection(1) * 5,
  b2: countInSection(2) * 5,
  b3: countInSection(3) * 5,
  total: QUESTIONS.length * 5,
};

export const scoreOf = (label) => OPTIONS.find((o) => o.label === label)?.score ?? 0;

export function computeScores(answers) {
  const sec = { 1: 0, 2: 0, 3: 0 };
  let answered = 0;
  for (const q of QUESTIONS) {
    const s = scoreOf(answers[q.id]);
    if (s) {
      sec[q.section] += s;
      answered += 1;
    }
  }
  return { b1: sec[1], b2: sec[2], b3: sec[3], total: sec[1] + sec[2] + sec[3], answered };
}
