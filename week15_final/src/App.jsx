import React, { Suspense, lazy, useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import PageLoader from './components/PageLoader.tsx';
import { AnimatePresence } from 'framer-motion';

// Eager load critical pages
import Home from './pages/Home.tsx';
import NotFound from './pages/NotFound.tsx';
import Layout from './components/Layout.tsx';

// Lazy load secondary pages
const MovieDetail = lazy(() => import('./pages/MovieDetail.tsx'));
const About = lazy(() => import('./pages/About.tsx'));

// Pages removed when Daily Film was trimmed to today's pick (2026-12-16).
// Old links and bookmarks land on the home page instead of a 404.
const REMOVED_PAGES = [
    '/popular', '/now-playing', '/upcoming', '/top-rated',
    '/person/:id', '/company/:id', '/feedback', '/presentation',
];

const Toast = () => {
    const [msg, setMsg] = useState(null);
    useEffect(() => {
        const handler = (e) => {
            setMsg(e.detail.message);
            setTimeout(() => setMsg(null), 3000);
        };
        window.addEventListener('API_ERROR', handler);
        return () => window.removeEventListener('API_ERROR', handler);
    }, []);

    if (!msg) return null;
    return (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-red-900/90 text-white px-4 py-2 text-xs font-mono uppercase tracking-[0.06em] z-[100] border border-red-500/30 backdrop-blur-md">
            {msg}
        </div>
    );
};

function AnimatedRoutes() {
    const location = useLocation();

    return (
        <AnimatePresence
            mode="wait"
        >
            <Suspense fallback={<PageLoader />}>
                <Routes location={location} key={location.pathname}>
                    <Route element={<Layout />}>
                        <Route path="/" element={<Home />} />

                        <Route path="/movie/:id" element={<MovieDetail />} />
                        {/* Manifesto was merged into About */}
                        <Route path="/manifesto" element={<Navigate to="/about#protocol" replace />} />
                        <Route path="/about" element={<About />} />
                        {REMOVED_PAGES.map(path => (
                            <Route key={path} path={path} element={<Navigate to="/" replace />} />
                        ))}
                        <Route path="*" element={<NotFound />} />
                    </Route>
                </Routes>
            </Suspense>
        </AnimatePresence>
    );
}

function App() {
    React.useEffect(() => {
        if ('scrollRestoration' in window.history) {
            const prev = window.history.scrollRestoration;
            window.history.scrollRestoration = 'manual';
            return () => {
                window.history.scrollRestoration = prev;
            };
        }
    }, []);

    return (
        <Router>
            <div className="bg-[#080808] min-h-screen text-white selection:bg-white selection:text-black">
                <AnimatedRoutes />
            </div>
            <Toast />
        </Router>
    );
}

export default App;
