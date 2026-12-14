import { HashRouter, NavLink, Route, Routes } from 'react-router-dom';
import { TakeQuizPage } from './pages/TakeQuizPage';
import { ResultPage } from './pages/ResultPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';

/** Dùng HashRouter để tải lại trang không bị lỗi 404 trên GitHub Pages. */
export function App() {
  return (
    <HashRouter>
      <header className="top">
        <span className="brand">📝 QuizCreator</span>
        <nav>
          <NavLink to="/" end>Đề thi</NavLink>
          <NavLink to="/cai-dat">Cài đặt</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HistoryPage />} />
          <Route path="/lich-su" element={<HistoryPage />} />
          <Route path="/de/:id" element={<TakeQuizPage />} />
          <Route path="/ket-qua/:id" element={<ResultPage />} />
          <Route path="/cai-dat" element={<SettingsPage />} />
          <Route path="*" element={<p>Không tìm thấy trang.</p>} />
        </Routes>
      </main>
    </HashRouter>
  );
}
