import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProductExplorer from './pages/ProductExplorer.jsx';
import ProductDetail from './pages/ProductDetail.jsx';
import CompareBoard from './pages/CompareBoard.jsx';
import CrawlMonitor from './pages/CrawlMonitor.jsx';
import CompetitiveIntel from './pages/CompetitiveIntel.jsx';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/products" replace />} />
        <Route path="/products" element={<ProductExplorer />} />
        <Route path="/products/:id" element={<ProductDetail />} />
        <Route path="/compare" element={<CompareBoard />} />
        <Route path="/intel" element={<CompetitiveIntel />} />
        <Route path="/crawl" element={<CrawlMonitor />} />
        <Route path="*" element={<Navigate to="/products" replace />} />
      </Routes>
    </Layout>
  );
}
