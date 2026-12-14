import { HashRouter, NavLink, Route, Routes } from 'react-router-dom';
import { DocumentsPage } from './pages/DocumentsPage';
import { DocumentDetailPage } from './pages/DocumentDetailPage';
import { CreateQuizPage } from './pages/CreateQuizPage';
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
          <NavLink to="/" end>Tài liệu</NavLink>
          <NavLink to="/tao-de">Tạo đề</NavLink>
          <NavLink to="/lich-su">Lịch sử</NavLink>
          <NavLink to="/cai-dat">Cài đặt</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<DocumentsPage />} />
          <Route path="/tai-lieu/:id" element={<DocumentDetailPage />} />
          <Route path="/tao-de" element={<CreateQuizPage />} />
          <Route path="/de/:id" element={<TakeQuizPage />} />
          <Route path="/ket-qua/:id" element={<ResultPage />} />
          <Route path="/lich-su" element={<HistoryPage />} />
          <Route path="/cai-dat" element={<SettingsPage />} />
          <Route path="*" element={<p>Không tìm thấy trang.</p>} />
        </Routes>
      </main>
    </HashRouter>
  );
}
