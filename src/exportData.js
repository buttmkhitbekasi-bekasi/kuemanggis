import { QUESTIONS, SECTIONS, OPTIONS, MAX } from './questions.js';

/* ---------- format tanggal ---------- */

export function fmtTimestamp(iso) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(new Date(iso))
    .reduce((acc, p) => ((acc[p.type] = p.value), acc), {});
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function fmtDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = String(ymd).split('-');
  return `${d}/${m}/${y}`;
}

/* ---------- susunan kolom ----------
   Identitas -> (Bagian 1: Q01 Jawaban | Q01 Skor | Q02 Jawaban | Q02 Skor ... | Skor Bagian 1)
             -> Bagian 2 -> Bagian 3 -> ID Sesi
   Jawaban dan skor satu pertanyaan selalu bersebelahan. */

const IDENTITY = [
  { label: 'No', width: 6, kind: 'no' },
  { label: 'Nama Informan/Petugas', width: 26, kind: 'text', get: (r) => r.nama_informan },
  { label: 'Nama Rumah Kemas', width: 28, kind: 'text', get: (r) => r.nama_rumah_kemas },
  { label: 'Total Skor', width: 12, kind: 'total', get: (r) => r.total_skor },
  { label: 'Jabatan', width: 20, kind: 'text', get: (r) => r.jabatan ?? '' },
  { label: 'Lokasi', width: 20, kind: 'text', get: (r) => r.lokasi },
  { label: 'Email', width: 30, kind: 'text', get: (r) => r.email },
  { label: 'Tanggal Pengisian', width: 17, kind: 'center', get: (r) => fmtDate(r.tanggal_pengisian) },
  { label: 'Waktu Kirim (WIB)', width: 20, kind: 'center', get: (r) => fmtTimestamp(r.created_at) },
  { label: 'Persetujuan', width: 13, kind: 'center', get: (r) => r.persetujuan },
];

const SUBTOTAL_FIELD = { 1: 'skor_bagian1', 2: 'skor_bagian2', 3: 'skor_bagian3' };

function buildColumns() {
  const cols = [...IDENTITY.map((c) => ({ ...c, group: 'identity' }))];
  for (const s of SECTIONS) {
    for (const q of QUESTIONS.filter((x) => x.section === s.id)) {
      cols.push({
        group: s.id, kind: 'answer', q, label: 'Jawaban', csvLabel: `${q.id} Jawaban`, width: 20,
        get: (r) => r.answers?.[q.id] ?? '',
      });
      cols.push({
        group: s.id, kind: 'score', q, label: 'Skor', csvLabel: `${q.id} Skor`, width: 7,
        get: (r) => r.scores?.[q.id] ?? '',
      });
    }
    cols.push({
      group: s.id, kind: 'subtotal', label: `Skor Bagian ${s.id}`, csvLabel: `Skor Bagian ${s.id}`, width: 11,
      get: (r) => r[SUBTOTAL_FIELD[s.id]],
    });
  }
  cols.push({ group: 'meta', kind: 'meta', label: 'ID Sesi', width: 38, get: (r) => r.session_id });
  return cols;
}

export const COLUMNS = buildColumns();
export const HEADERS = COLUMNS.map((c) => c.csvLabel ?? c.label);

function sortAscending(rows) {
  return [...rows].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id - b.id));
}

export function toRow(r, index = 0) {
  return COLUMNS.map((c) => (c.kind === 'no' ? index + 1 : c.get(r)));
}

const stamp = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- CSV (pemisah titik koma, cocok untuk Excel berbahasa Indonesia) ---------- */

export function downloadCsv(rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [HEADERS, ...sortAscending(rows).map((r, i) => toRow(r, i))].map((line) => line.map(esc).join(';'));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  saveBlob(blob, `hasil-uji-terap-manggis-${stamp()}.csv`);
}

/* ---------- XLSX ---------- */

// Warna per skor: merah muda (1) sampai hijau (5), sama untuk jawaban dan skor.
const SCORE_FILL = { 1: 'F6CFCB', 2: 'FBE0C4', 3: 'FFF3C4', 4: 'D9EED6', 5: 'B7E1B3' };
const BAND = {
  identity: { dark: '3B4440', light: 'E3E8E5', text: 'FFFFFF' },
  1: { dark: '5A2E29', light: 'EBDAD7', text: 'FFFFFF' },
  2: { dark: '0F3B36', light: 'D4E5E1', text: 'FFFFFF' },
  3: { dark: '8A5D10', light: 'F6E6BE', text: 'FFFFFF' },
  meta: { dark: '3B4440', light: 'E3E8E5', text: 'FFFFFF' },
};
const LINE = { style: 'thin', color: { argb: 'FFD3D9D6' } };
const BORDER = { top: LINE, left: LINE, bottom: LINE, right: LINE };
const fill = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex } });

export async function downloadXlsx(rows) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const sorted = sortAscending(rows);
  const N = COLUMNS.length;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Kuesioner Uji Terap Manggis';
  wb.created = new Date();

  /* ===== Sheet 1: Hasil ===== */
  const ws = wb.addWorksheet('Hasil', {
    views: [{ state: 'frozen', xSplit: 4, ySplit: 3, topLeftCell: 'E4', showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 8, // A3
      fitToPage: true,
      fitToWidth: 4,
      fitToHeight: 0,
      printTitlesRow: '1:3',
      printTitlesColumn: 'A:D',
    },
  });

  COLUMNS.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
  });

  // Baris 1: pita nama kelompok. Baris 2: kode pertanyaan. Baris 3: label kolom.
  const groups = [];
  COLUMNS.forEach((c, i) => {
    const last = groups[groups.length - 1];
    if (last && last.group === c.group) last.end = i + 1;
    else groups.push({ group: c.group, start: i + 1, end: i + 1 });
  });
  const bandTitle = (g) =>
    g === 'identity'
      ? 'Data informan'
      : g === 'meta'
        ? 'Teknis'
        : `${SECTIONS[g - 1].title}: ${SECTIONS[g - 1].subtitle}`;

  for (const g of groups) {
    const b = BAND[g.group];
    if (g.end > g.start) ws.mergeCells(1, g.start, 1, g.end);
    const cell = ws.getCell(1, g.start);
    cell.value = bandTitle(g.group);
    cell.font = { bold: true, size: 12, color: { argb: 'FF' + b.text } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = g.start; c <= g.end; c++) {
      ws.getCell(1, c).fill = fill(b.dark);
      ws.getCell(2, c).fill = fill(b.light);
    }
  }

  // Kode pertanyaan menyatukan dua kolom (jawaban + skor).
  for (let i = 0; i < N; i++) {
    const c = COLUMNS[i];
    if (c.kind === 'answer') {
      ws.mergeCells(2, i + 1, 2, i + 2);
      const cell = ws.getCell(2, i + 1);
      cell.value = c.q.id;
      cell.font = { bold: true, size: 12, color: { argb: 'FF' + BAND[c.group].dark } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.note = `${c.q.id}: ${c.q.text}`; // arahkan kursor untuk membaca pertanyaan
    }
  }

  COLUMNS.forEach((c, i) => {
    const cell = ws.getCell(3, i + 1);
    const b = BAND[c.group];
    cell.value = c.label;
    cell.font = { bold: true, color: { argb: 'FF' + (c.group === 'identity' || c.group === 'meta' ? '1F2623' : BAND[c.group].dark) } };
    cell.fill = fill(b.light);
    cell.border = { ...BORDER, bottom: { style: 'medium', color: { argb: 'FF' + b.dark } } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: ['text', 'meta'].includes(c.kind) ? 'left' : 'center',
      wrapText: true,
    };
  });
  ws.getRow(1).height = 28;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 34;

  // Isi: satu informan per baris.
  sorted.forEach((r, idx) => {
    const row = ws.getRow(4 + idx);
    row.height = 21;
    const zebra = idx % 2 === 1;
    COLUMNS.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      const value = c.kind === 'no' ? idx + 1 : c.get(r);
      cell.value = value === '' ? null : value;
      cell.border = BORDER;
      cell.alignment = { vertical: 'middle', horizontal: ['text', 'meta'].includes(c.kind) ? 'left' : 'center' };

      if (c.kind === 'answer' || c.kind === 'score') {
        const score = r.scores?.[c.q.id];
        if (score) cell.fill = fill(SCORE_FILL[score]);
        if (c.kind === 'score') cell.font = { bold: true };
      } else if (c.kind === 'subtotal') {
        cell.font = { bold: true };
        cell.fill = fill(BAND[c.group].light);
      } else if (c.kind === 'total') {
        cell.font = { bold: true, size: 13, color: { argb: 'FF0F3B36' } };
        cell.fill = fill('FBF1D6');
      } else if (zebra) {
        cell.fill = fill('F5F7F6');
      }
    });
  });

  // Garis pemisah tebal di awal tiap bagian agar batas antar bagian jelas.
  const lastRow = 3 + sorted.length;
  for (const g of groups.slice(1)) {
    for (let r = 1; r <= lastRow; r++) {
      const cell = ws.getCell(r, g.start);
      cell.border = { ...(cell.border || {}), left: { style: 'medium', color: { argb: 'FF' + BAND[g.group].dark } } };
    }
  }

  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: N } };

  /* ===== Sheet 2: Kamus Pertanyaan + skala skor ===== */
  const dict = wb.addWorksheet('Kamus Pertanyaan', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: false }],
  });
  dict.getColumn(1).width = 8;
  dict.getColumn(2).width = 44;
  dict.getColumn(3).width = 110;
  dict.getColumn(4).width = 4;
  dict.getColumn(5).width = 24;
  dict.getColumn(6).width = 10;

  const head = (cell, hex) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fill(hex);
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cell.border = BORDER;
    return cell;
  };
  ['Kode', 'Bagian', 'Pertanyaan'].forEach((t, i) => {
    head(dict.getCell(1, i + 1), '3B4440').value = t;
  });
  dict.getRow(1).height = 24;
  QUESTIONS.forEach((q, i) => {
    const s = SECTIONS.find((x) => x.id === q.section);
    const row = dict.getRow(2 + i);
    row.getCell(1).value = q.id;
    row.getCell(2).value = `${s.title}: ${s.subtitle}`;
    row.getCell(3).value = q.text;
    row.getCell(3).alignment = { wrapText: true, vertical: 'middle' };
    row.getCell(1).font = { bold: true };
    row.getCell(2).fill = fill(BAND[q.section].light);
    [1, 2, 3].forEach((c) => (row.getCell(c).border = BORDER));
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(2).alignment = { vertical: 'middle' };
    row.height = q.text.length > 105 ? 34 : 21;
  });

  head(dict.getCell(1, 5), '3B4440').value = 'Pilihan jawaban';
  head(dict.getCell(1, 6), '3B4440').value = 'Skor';
  OPTIONS.forEach((o, i) => {
    const a = dict.getCell(2 + i, 5);
    const b = dict.getCell(2 + i, 6);
    a.value = o.label;
    b.value = o.score;
    [a, b].forEach((cell) => {
      cell.fill = fill(SCORE_FILL[o.score]);
      cell.border = BORDER;
    });
    a.alignment = { vertical: 'middle', indent: 1 };
    b.alignment = { vertical: 'middle', horizontal: 'center' };
    b.font = { bold: true };
  });
  dict.getCell(8, 5).value = `Skor tertinggi: ${MAX.total} (${QUESTIONS.length} pertanyaan x 5)`;
  dict.getCell(8, 5).font = { italic: true, color: { argb: 'FF56645F' } };

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveBlob(blob, `hasil-uji-terap-manggis-${stamp()}.xlsx`);
}
