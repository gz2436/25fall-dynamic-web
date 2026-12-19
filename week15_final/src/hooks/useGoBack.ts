import { useNavigate } from 'react-router-dom';

/**
 * Back that never leaves the site: on a shared link (first page of the
 * session) navigate(-1) does nothing or exits, so go home instead.
 * React Router stores the history position in history.state.idx.
 */
export default function useGoBack() {
    const navigate = useNavigate();
    return () => {
        const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        if (idx > 0) navigate(-1);
        else navigate('/');
    };
}
