import { QUESTIONS, SECTIONS, countInSection } from './questions.js';

// Tiga segmen, satu per bagian, lebarnya sebanding dengan jumlah pertanyaan.
export default function ProgressBar({ answers }) {
  const answered = QUESTIONS.filter((q) => answers[q.id]).length;
  const percent = Math.round((answered / QUESTIONS.length) * 100);

  return (
    <div
      className="progress"
      role="progressbar"
      aria-label="Kemajuan pengisian"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${answered} dari ${QUESTIONS.length} pertanyaan terjawab`}
    >
      {SECTIONS.map((s) => {
        const total = countInSection(s.id);
        const done = QUESTIONS.filter((q) => q.section === s.id && answers[q.id]).length;
        return (
          <span key={s.id} className="progress-seg" style={{ flexGrow: total }} data-section={s.id}>
            <span className="progress-fill" style={{ width: `${(done / total) * 100}%` }} />
          </span>
        );
      })}
    </div>
  );
}
