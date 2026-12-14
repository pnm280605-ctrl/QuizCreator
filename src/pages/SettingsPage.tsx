import { useState } from 'react';
import { CONFIG } from '../config';
import { clearApiKey, getApiKey, maskKey, setApiKey } from '../lib/apiKey';

export function SettingsPage() {
  const [saved, setSaved] = useState<string | null>(getApiKey());
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const save = () => {
    const k = input.trim();
    if (!k) return;
    setApiKey(k);
    setSaved(k);
    setInput('');
    setMsg('Đã lưu API key.');
  };
  const remove = () => {
    clearApiKey();
    setSaved(null);
    setMsg('Đã xóa API key khỏi trình duyệt.');
  };

  return (
    <>
      <h1>Cài đặt</h1>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Gemini API key</h2>
        <div className="alert warn">
          ⚠️ Key được lưu trên trình duyệt này (localStorage). Không dùng trên máy công cộng; dùng xong hãy bấm "Xóa key".
        </div>
        <p className="small">
          Key chỉ dùng để Gemini chấm câu trả lời ngắn. Không có key vẫn làm bài bình thường và tự chấm câu trả lời ngắn theo ý chính.
        </p>
        <p className="small muted">
          Lấy key miễn phí tại <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>.
          Key chỉ được gửi thẳng từ trình duyệt tới máy chủ Gemini của Google, không đi qua máy chủ nào khác.
        </p>
        <p>
          Trạng thái: {saved ? <strong>đã lưu ({maskKey(saved)})</strong> : <strong>chưa có key</strong>}
        </p>
        <div className="row">
          <input
            type="password"
            placeholder="Dán API key vào đây"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            style={{ flex: 1, minWidth: 240 }}
            autoComplete="off"
            aria-label="Gemini API key"
          />
          <button className="primary" onClick={save} disabled={!input.trim()}>Lưu key</button>
          <button className="danger" onClick={remove} disabled={!saved}>Xóa key</button>
        </div>
        {msg && <div className="alert ok">{msg}</div>}
      </div>
      <div className="card small muted">
        Model đang dùng: <code>{CONFIG.model}</code> (đổi trong <code>src/config.ts</code>). Mọi đề thi và
        bài làm được lưu cục bộ trong IndexedDB của trình duyệt này.
      </div>
    </>
  );
}
