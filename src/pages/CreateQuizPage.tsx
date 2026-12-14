import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiKeyNotice, ErrorBox, ProgressBar } from '../components/common';
import { db } from '../db/db';
import { COGNITIVE_LEVELS, DIFFICULTY_PRESETS, focusCounts, typeCounts } from '../lib/allocation';
import { topSection } from '../lib/docText';
import { errorMessage } from '../lib/errors';
import type { CognitiveDistribution, Difficulty, QuizLanguage, QuizMode, QuizSettings } from '../schemas/domain';
import { generateQuiz } from '../services/generate';

const MODES: { value: QuizMode; label: string; hint: string }[] = [
  { value: 'tracnghiem', label: 'Trắc nghiệm', hint: 'Chỉ câu nhiều lựa chọn' },
  { value: 'tuluan', label: 'Tự luận', hint: 'Điền khuyết và trả lời ngắn' },
  { value: 'ketHop', label: 'Trắc nghiệm + Tự luận', hint: 'Kết hợp, chỉnh được tỉ lệ' },
];

const LANGUAGES: { value: QuizLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'vi', label: 'Tiếng Việt' },
];

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'de', label: 'Dễ' },
  { value: 'trungbinh', label: 'Trung bình' },
  { value: 'kho', label: 'Khó' },
  { value: 'tuychinh', label: 'Tùy chỉnh' },
];

export function CreateQuizPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const docs = useLiveQuery(() => db.documents.orderBy('createdAt').toArray(), []);
  const readyDocs = useMemo(
    () =>
      (docs?.filter((d) => d.status === 'ready') ?? []).sort(
        (a, b) => Number((b.focus ?? 'trongtam') === 'trongtam') - Number((a.focus ?? 'trongtam') === 'trongtam'),
      ),
    [docs],
  );
  const preselect = params.get('doc');
  const [docIds, setDocIds] = useState<string[] | null>(preselect ? [preselect] : null);
  const selectedDocIds = docIds ?? readyDocs.map((d) => d.id);

  const points = useLiveQuery(
    () => db.knowledgePoints.where('documentId').anyOf(selectedDocIds).filter((p) => p.selected).toArray(),
    [selectedDocIds.join(',')],
  );
  const allSections = useMemo(
    () => [...new Set((points ?? []).map((p) => topSection(p.section)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')),
    [points],
  );
  const [sections, setSections] = useState<string[]>([]);
  const activeSections = sections.filter((s) => allSections.includes(s));
  const inScope = (points ?? []).filter((p) => activeSections.length === 0 || activeSections.includes(topSection(p.section)));
  const max = inScope.length;
  const focusOfDoc = new Map(readyDocs.map((d) => [d.id, d.focus ?? 'trongtam']));
  const focusAvail = inScope.filter((p) => focusOfDoc.get(p.documentId) === 'trongtam').length;
  const otherAvail = max - focusAvail;
  const hasBothGroups = focusAvail > 0 && otherAvail > 0;
  const [focusPercent, setFocusPercent] = useState(70);

  const [language, setLanguage] = useState<QuizLanguage>('en');
  const [mode, setMode] = useState<QuizMode>('tracnghiem');
  const [count, setCount] = useState(10);
  const [mcqPercent, setMcqPercent] = useState(60);
  const [difficulty, setDifficulty] = useState<Difficulty>('trungbinh');
  const [custom, setCustom] = useState<CognitiveDistribution>({ ...DIFFICULTY_PRESETS.trungbinh });
  const [timerOn, setTimerOn] = useState(false);
  const [timer, setTimer] = useState(15);
  const [title, setTitle] = useState('');

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ msg: '', f: 0 });
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const distribution = difficulty === 'tuychinh' ? custom : DIFFICULTY_PRESETS[difficulty];
  const tc = typeCounts(mode, Math.min(count, max), mcqPercent);
  const fc = focusCounts(Math.min(count, max), focusAvail, otherAvail, focusPercent);
  const tooMany = count > max;

  const submit = async () => {
    setError(null);
    if (selectedDocIds.length === 0) return setError('Hãy chọn ít nhất một tài liệu.');
    if (tooMany) return setError(`Phạm vi đã chọn chỉ đủ tạo tối đa ${max} câu.`);
    const settings: QuizSettings = {
      mode,
      language,
      questionCount: count,
      mcqPercent,
      difficulty,
      distribution,
      documentIds: selectedDocIds,
      sections: activeSections,
      timerMinutes: timerOn ? timer : null,
      focusPercent: hasBothGroups ? focusPercent : undefined,
    };
    const name =
      title.trim() ||
      `${MODES.find((m) => m.value === mode)!.label} – ${readyDocs.filter((d) => selectedDocIds.includes(d.id)).map((d) => d.fileName).join(', ')}`;
    abortRef.current = new AbortController();
    setBusy(true);
    try {
      const { quiz } = await generateQuiz(settings, name, (msg, f) => setProgress({ msg, f }), abortRef.current.signal);
      navigate(`/de/${quiz.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (docs === undefined) return <p>Đang tải…</p>;

  return (
    <>
      <h1>Tạo đề</h1>
      <ApiKeyNotice />
      {readyDocs.length === 0 && <div className="alert info">Chưa có tài liệu nào sẵn sàng. Hãy tải lên và xử lý tài liệu trước.</div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Phạm vi nội dung</h2>
        {readyDocs.map((d) => (
          <label key={d.id} className="row">
            <input
              type="checkbox"
              checked={selectedDocIds.includes(d.id)}
              onChange={(e) =>
                setDocIds(e.target.checked ? [...selectedDocIds, d.id] : selectedDocIds.filter((x) => x !== d.id))
              }
            />
            {d.fileName}
            <span className={`badge ${(d.focus ?? 'trongtam') === 'trongtam' ? 'high' : ''}`}>
              {(d.focus ?? 'trongtam') === 'trongtam' ? 'Trọng tâm' : 'Ít tập trung'}
            </span>
          </label>
        ))}
        {allSections.length > 1 && (
          <>
            <p className="small muted">Chương / mục (bỏ trống = tất cả):</p>
            <div className="row">
              {allSections.map((s) => (
                <label key={s} className="row small">
                  <input
                    type="checkbox"
                    checked={activeSections.includes(s)}
                    onChange={(e) => setSections(e.target.checked ? [...activeSections, s] : activeSections.filter((x) => x !== s))}
                  />
                  {s}
                </label>
              ))}
            </div>
          </>
        )}
        <p className="small muted">Có {max} điểm kiến thức được chọn trong phạm vi này → tối đa {max} câu.</p>
        {hasBothGroups && (
          <>
            <label className="field">
              Tỉ lệ câu hỏi: nhóm trọng tâm {focusPercent}% · nhóm ít tập trung {100 - focusPercent}%
              <input
                type="range"
                min={50}
                max={95}
                step={5}
                value={focusPercent}
                onChange={(e) => setFocusPercent(Number(e.target.value))}
                aria-label="Tỉ lệ nhóm trọng tâm"
              />
            </label>
            <p className="small muted" data-testid="focus-breakdown" style={{ marginBottom: 0 }}>
              → {fc.focus} câu nhóm trọng tâm ({focusAvail} điểm kiến thức), {fc.other} câu nhóm ít tập trung ({otherAvail} điểm kiến thức).
              {fc.focus < Math.round((Math.min(count, max) * focusPercent) / 100) &&
                ' Nhóm trọng tâm không đủ điểm kiến thức nên phần dư chuyển sang nhóm còn lại.'}
            </p>
          </>
        )}
        {!hasBothGroups && max > 0 && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            Đổi nhóm "Trọng tâm / Ít tập trung" của từng tài liệu ở trang Tài liệu để phân bổ câu hỏi theo nhóm.
          </p>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Ngôn ngữ đề</h2>
        <div className="row">
          {LANGUAGES.map((l) => (
            <label key={l.value} className="row">
              <input type="radio" name="language" checked={language === l.value} onChange={() => setLanguage(l.value)} />
              {l.label}
            </label>
          ))}
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Câu hỏi, phương án và đáp án viết bằng ngôn ngữ đã chọn. Phần giải thích luôn có cả tiếng Anh và tiếng Việt.
        </p>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Kiểu đề</h2>
        <div className="row">
          {MODES.map((m) => (
            <label key={m.value} className="row">
              <input type="radio" name="mode" checked={mode === m.value} onChange={() => setMode(m.value)} />
              <span>
                {m.label} <span className="small muted">({m.hint})</span>
              </span>
            </label>
          ))}
        </div>
        {mode === 'ketHop' && (
          <label className="field" style={{ marginTop: '0.6rem' }}>
            Tỉ lệ trắc nghiệm: {mcqPercent}% · tự luận: {100 - mcqPercent}%
            <input type="range" min={10} max={90} step={10} value={mcqPercent} onChange={(e) => setMcqPercent(Number(e.target.value))} />
          </label>
        )}
        <div className="row" style={{ marginTop: '0.6rem' }}>
          <label className="row">
            Số câu
            <input
              type="number"
              min={1}
              max={Math.max(1, max)}
              value={count}
              onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
              style={{ width: 80 }}
              aria-label="Số câu"
            />
          </label>
          <span className="small muted">
            → {tc.mcq} trắc nghiệm, {tc.fill} điền khuyết, {tc.short} trả lời ngắn
          </span>
        </div>
        {tooMany && max > 0 && (
          <div className="alert warn">
            Tài liệu chỉ đủ tạo tối đa <strong>{max}</strong> câu (mỗi câu một điểm kiến thức, không hỏi trùng ý).{' '}
            <button onClick={() => setCount(max)}>Dùng {max} câu</button>
          </div>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Độ khó</h2>
        <div className="row">
          {DIFFICULTIES.map((d) => (
            <label key={d.value} className="row">
              <input type="radio" name="difficulty" checked={difficulty === d.value} onChange={() => setDifficulty(d.value)} />
              {d.label}
            </label>
          ))}
        </div>
        <div className="row small" style={{ marginTop: '0.5rem' }}>
          {COGNITIVE_LEVELS.map((l) => (
            <label key={l} className="row">
              {l}
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                disabled={difficulty !== 'tuychinh'}
                value={distribution[l]}
                onChange={(e) => setCustom({ ...custom, [l]: Math.max(0, Number(e.target.value) || 0) })}
                style={{ width: 70 }}
              />
              %
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="row">
          <label className="row">
            <input type="checkbox" checked={timerOn} onChange={(e) => setTimerOn(e.target.checked)} />
            Bật đồng hồ
          </label>
          {timerOn && (
            <label className="row">
              <input type="number" min={1} max={300} value={timer} onChange={(e) => setTimer(Math.max(1, Number(e.target.value) || 1))} style={{ width: 70 }} />
              phút
            </label>
          )}
        </div>
        <label className="field" style={{ marginTop: '0.6rem' }}>
          Tên đề (không bắt buộc)
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
      </div>

      <ErrorBox error={error} />
      {busy && (
        <div className="card">
          <ProgressBar value={progress.f} />
          <div className="small muted" style={{ marginTop: '0.3rem' }}>{progress.msg}</div>
        </div>
      )}
      <div className="row">
        <button className="primary" onClick={submit} disabled={busy || max === 0 || tooMany}>
          {busy ? 'Đang tạo đề…' : 'Tạo đề'}
        </button>
        {busy && <button onClick={() => abortRef.current?.abort()}>Hủy</button>}
      </div>
    </>
  );
}
