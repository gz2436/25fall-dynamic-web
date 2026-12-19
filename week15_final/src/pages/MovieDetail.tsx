import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigationType } from 'react-router-dom';
import { getMovieDetails } from '../services/tmdbClient';
import { motion } from 'framer-motion';
import { Movie } from '../types/tmdb';

// Sub-components
import MovieHero from '../components/movie/MovieHero.tsx';
import CastList from '../components/movie/CastList.tsx';
import Financials from '../components/movie/Financials.tsx';
import ProductionInfo from '../components/movie/ProductionInfo.tsx';
import PageLoader from '../components/PageLoader';

const MovieDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navType = useNavigationType();


    const [movie, setMovie] = useState<Movie | null>(() => {
        const cached = sessionStorage.getItem(`movie_detail_${id}`);
        return cached ? JSON.parse(cached) : null;
    });

    // Check loading. If movie is already set from cache, not loading.
    const [loading, setLoading] = useState(() => !movie);

    // Scroll Behavior
    useEffect(() => {
        if (navType !== 'POP') {
            window.scrollTo(0, 0);
        }

        const cached = sessionStorage.getItem(`movie_detail_${id}`);
        if (cached) {
            setMovie(JSON.parse(cached));
            setLoading(false);
        } else {
            setLoading(true);
            setMovie(null);
        }
    }, [id, navType]); // Added navType to dependency, though mostly stable.

    // Details: skipped when the film came from the session cache above.
    useEffect(() => {
        if (!id) return;
        if (movie && String(movie.id) === id) return;

        let cancelled = false;
        setLoading(true);
        getMovieDetails(parseInt(id, 10))
            .then(data => {
                if (cancelled || !data) return;
                setMovie(data);
                try {
                    sessionStorage.setItem(`movie_detail_${id}`, JSON.stringify(data));
                } catch {
                    // storage full: the page still works
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
        // `movie` is read only to skip a fetch for a cached film
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    // OPTIMIZED: Visual Persistence (Stale-While-Revalidate)
    const [displayedMovie, setDisplayedMovie] = useState<Movie | null>(null);

    useEffect(() => {
        if (movie && !loading) {
            setDisplayedMovie(movie);
        }
    }, [movie, loading]);

    // Use live movie or fallback to displayed one
    const activeMovie = movie || displayedMovie;

    if (loading && !activeMovie) {
        return <PageLoader />;
    }

    if (!activeMovie) {
        return (
            <div className="min-h-screen bg-[#080808] text-white font-sans flex flex-col items-center justify-center space-y-4">
                <div className="text-red-500 text-xl font-bold tracking-[0.06em]">DATA_CORRUPTED</div>
                <div className="text-white/62 text-xs">UNABLE TO RETRIEVE MOVIE ARCHIVE</div>
                <Link to="/" onClick={() => window.scrollTo(0, 0)} className="border border-white/30 px-4 py-2 hover:bg-white hover:text-black transition-colors text-xs uppercase tracking-[0.06em] font-mono">
                    RETURN_HOME
                </Link>
            </div>
        );
    }


    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="min-h-screen bg-[#080808] text-white font-sans pb-20"
        >
            {/* Hero Section */}
            <MovieHero movie={activeMovie} />

            {/* Content Grid */}
            <div className="max-w-[1920px] mx-auto border-x border-white/10">

                {/* Row 1: Storyline & Context */}
                <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-white/10">
                    {/* Left: Storyline */}
                    <div className="p-6 md:p-12 border-r border-white/10">
                        <h3 className="text-xs uppercase tracking-[0.06em] text-white/62 mb-6 font-mono">// STORYLINE_ARCHIVE</h3>
                        <p className="font-sans text-[17px] md:text-[18px] leading-[1.6] tracking-normal text-left max-w-[65ch] text-white/88">
                            {activeMovie.overview}
                        </p>
                    </div>

                    {/* Right: Crew & Tags */}
                    <div className="p-6 md:p-12 flex flex-col gap-8">
                        {/* Crew Log */}
                        <div>
                            <h3 className="text-xs uppercase tracking-[0.06em] text-white/62 mb-4 font-mono">// CREW_LOG</h3>
                            <div className="space-y-3">
                                {(activeMovie.credits?.crew || [])
                                    .filter(person => ['Director', 'Screenplay', 'Director of Photography', 'Editor', 'Original Music Composer'].includes(person.job))
                                    .slice(0, 5)
                                    .map((person, idx) => (
                                        <div key={`${person.id}-${idx}`} className="flex justify-between items-center border-b border-white/5 pb-1">
                                            <span className="text-[12px] text-white/62 uppercase tracking-wider font-mono">{person.job}</span>
                                            <span className="text-sm font-mono font-bold uppercase">{person.name}</span>
                                        </div>
                                    ))
                                }
                            </div>
                        </div>

                        {/* Keywords */}
                        <div>
                            <h3 className="text-xs uppercase tracking-[0.06em] text-white/62 mb-4 font-mono">// INDEX_TAGS</h3>
                            <div className="flex flex-wrap gap-2">
                                {activeMovie.keywords?.keywords?.map(keyword => (
                                    <span key={keyword.id} className="text-[12px] uppercase border border-white/20 px-2 py-1 text-white/60 hover:bg-white hover:text-black transition-colors cursor-default font-mono">
                                        #{keyword.name}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Row 2: Cast Manifest */}
                <CastList cast={activeMovie.credits?.cast || []} />

                {/* Row 3: Metrics & Production & Media */}
                <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-white/10">
                    <Financials movie={activeMovie} />
                    <ProductionInfo movie={activeMovie} />
                </div>
            </div>
        </motion.div>
    );
};

export default MovieDetail;
