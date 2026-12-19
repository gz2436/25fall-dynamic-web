import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const ScrollToTop: React.FC = () => {
    const { pathname, hash } = useLocation();
    const navType = useNavigationType();

    useEffect(() => {
        // New navigation (PUSH/REPLACE) starts at the top. Back/forward (POP)
        // keeps the browser's position; a #hash link scrolls to its target.
        if (navType !== 'POP' && !hash) {
            window.scrollTo(0, 0);
        }
    }, [pathname, hash, navType]);

    return null;
};

export default ScrollToTop;
