import React, { useEffect, useState, useLayoutEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Layers, Aperture, Film, Mic2 } from 'lucide-react';
import { motion } from 'framer-motion';

import { getImageUrl } from '../services/tmdbClient';
import { useDailyPick, useMovieDetail, prefetchDay, forgetPick, heroImageSrc, preloadImage } from '../hooks/useDailyPick';
import { toDateKey, fromDateKey, parseTmdbDate } from '../utils/date';
import { cleanReviewText } from '../utils/reviewText';

import AnalysisGrid from '../components/home/AnalysisGrid.tsx';
import HomeHero from '../components/home/HomeHero.tsx';
import DailyContextSidebar from '../components/home/DailyContextSidebar.tsx';
import ImageWithFallback from '../components/ImageWithFallback.tsx';
import ExpandableSection from '../components/home/ExpandableText.tsx';
import PageLoader from '../components/PageLoader.tsx';
import HeroDayNav, { usePreciseHover } from '../components/home/HeroDayNav.tsx';

// First day of the archive the calendar and the back arrow can reach.
const ARCHIVE_START = new Date(2025, 0, 1);
const DAY_MS = 1000 * 60 * 60 * 24;

const Home: React.FC = () => {
    const location = useLocation();

    // Handle explicit scroll reset (e.g. clicking DAILY_FILM logo)
    useLayoutEffect(() => {
        if (location.state?.resetScroll) {
            window.scrollTo(0, 0);
            sessionStorage.removeItem('home_scroll_pos');
            window.history.replaceState({}, document.title);
        }
    }, [location.state]);

    const queryClient = useQueryClient();
    const [currentIndex, setCurrentIndex] = useState(0);

    // Responsive Date Formatting
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Dates are the visitor's local calendar days (see utils/date.ts).
    const todayKey = toDateKey(new Date());
    const latestDate = useMemo(() => fromDateKey(todayKey), [todayKey]);
    const maxIndex = useMemo(
        () => Math.max(0, Math.round((latestDate.getTime() - ARCHIVE_START.getTime()) / DAY_MS)),
        [latestDate]
    );

    // Archive: every day from today back to ARCHIVE_START, newest first.
    const availableDates = useMemo(() => {
        const dates: Date[] = [];
        for (let i = 0; i <= maxIndex; i++) {
            dates.push(new Date(latestDate.getFullYear(), latestDate.getMonth(), latestDate.getDate() - i));
        }
        return dates;
    }, [latestDate, maxIndex]);

    const displayDate = availableDates[currentIndex] ?? latestDate;
    const dateKey = toDateKey(displayDate);

    const dateString = isMobile
        ? displayDate.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' })
        : displayDate.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }).toUpperCase();

    // 1. Which film for this date (engine, cached per date)
    // 2. Its full details
    // React Query keys both by date / id, so a slow answer for a day the
    // visitor already left can no longer replace the current day's film.
    const pickQuery = useDailyPick(dateKey);
    const detailQuery = useMovieDetail(pickQuery.data?.id);

    const finalMovie = useMemo(() => {
        if (!detailQuery.data || !pickQuery.data) return null;
        return {
            ...detailQuery.data,
            source: pickQuery.data.source,
            recommendationContext: pickQuery.data.recommendationContext
        };
    }, [detailQuery.data, pickQuery.data]);

    const error = pickQuery.isError ? 'NO_MOVIE_SELECTED' : detailQuery.isError ? 'DETAILS_FETCH_FAILED' : null;

    // If the stored film for this day cannot be loaded, pick again on reload.
    useEffect(() => {
        if (detailQuery.isError) forgetPick(dateKey);
    }, [detailQuery.isError, dateKey]);

    // The film on screen. A new day's film replaces it only once its hero
    // image is decoded, so the switch never fades into an empty frame; until
    // then the previous film stays (dimmed, see `pending`).
    // `direction` is -1 for an earlier day (enters from the left), 1 for a later one.
    const [shown, setShown] = useState<{ movie: typeof finalMovie; index: number; direction: 1 | -1 }>(
        { movie: null, index: 0, direction: 1 }
    );
    // First film of the visit (or back from a film page with data cached):
    // show it in this render, so the loader never flashes for a frame.
    if (!shown.movie && finalMovie) setShown({ movie: finalMovie, index: currentIndex, direction: 1 });
    useEffect(() => {
        if (!shown.movie || !finalMovie || finalMovie === shown.movie) return;
        let cancelled = false;
        const index = currentIndex;
        const reveal = () => {
            if (cancelled) return;
            setShown(prev => ({ movie: finalMovie, index, direction: index > prev.index ? -1 : 1 }));
        };
        preloadImage(heroImageSrc(finalMovie, isMobile)).then(reveal);
        return () => { cancelled = true; };
    }, [finalMovie, shown.movie, currentIndex, isMobile]);

    const activeMovie = shown.movie;
    const pending = !!activeMovie && shown.index !== currentIndex;

    // Warm up both neighbouring days once the current one is on screen.
    useEffect(() => {
        if (!activeMovie || pending) return;
        for (const i of [currentIndex + 1, currentIndex - 1]) {
            const date = availableDates[i];
            if (date) prefetchDay(queryClient, toDateKey(date), isMobile);
        }
    }, [activeMovie, pending, currentIndex, availableDates, queryClient, isMobile]);

    const handlePrev = () => {
        if (currentIndex < maxIndex) {
            setCurrentIndex(prev => prev + 1);
        }
    };

    const handleNext = () => {
        if (currentIndex > 0) {
            setCurrentIndex(prev => prev - 1);
        }
    };

    // Day switching: cursor-following button, swipe, trackpad and arrow keys.
    // With a mouse, the hero halves take over; the edge strips stay for keyboard and screen readers.
    const preciseHover = usePreciseHover();
    const heroRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const el = document.activeElement;
            if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
            if (document.querySelector('[data-overlay]')) return; // calendar, trailer or share open
            e.preventDefault();
            setCurrentIndex(prev => (e.key === 'ArrowLeft' ? Math.min(prev + 1, maxIndex) : Math.max(prev - 1, 0)));
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [maxIndex]);

    const handleDateSelect = (index: number) => {
        setCurrentIndex(index);
    };



    if (error) {
        return (
            <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white font-sans space-y-4">
                <div className="text-red-500 text-xl font-bold">SYSTEM_ERROR: {error}</div>
                <button
                    onClick={() => window.location.reload()}
                    className="border border-white/20 px-4 py-2 hover:bg-white hover:text-black transition-colors text-xs"
                >
                    REBOOT_SYSTEM
                </button>
            </div>
        );
    }

    // Only show full loading screen if we have NO movie to show at all (Initial Load)
    // First visit: nothing to keep on screen yet.
    if (!activeMovie) {
        return <PageLoader />;
    }

    const movie = activeMovie;
    const isToday = currentIndex === 0;

    // Dynamic Coordinates
    // const lat = movie ? (movie.id % 90).toFixed(4) : '00.0000';
    // const lon = movie ? (movie.id % 180).toFixed(4) : '00.0000';
    const dir = movie?.credits?.crew?.find((c) => c.job === 'Director')?.name || 'UNKNOWN';

    // Smart Review Selection Logic
    const selectedReview = (() => {
        if (!movie.reviews?.results?.length) return null;

        const clean = cleanReviewText;

        const candidates = movie.reviews.results.map((r) => ({ ...r, cleanContent: clean(r.content) }));

        let best = candidates.find((r) => r.cleanContent.length >= 150 && r.cleanContent.length <= 800);
        if (!best) {
            best = candidates.find((r) => r.cleanContent.length >= 150);
        }
        return best || null;
    })();

    return (
        <motion.div
            key={location.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeInOut" }}
            className="min-h-screen bg-[#080808] text-white font-sans selection:bg-white selection:text-black leading-relaxed"
        >

            {/* Navigation - Left (Prev) */}
            <div
                role="button"
                tabIndex={0}
                onClick={handlePrev}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handlePrev(); }}
                aria-label="Previous Day"
                className={`fixed inset-y-0 left-0 w-16 min-[2050px]:w-[calc(50vw-960px)] z-30 flex items-center justify-center group cursor-pointer md:hover:bg-white/5 transition-colors outline-none focus-visible:bg-white/10 pointer-events-none ${preciseHover ? '' : 'md:pointer-events-auto'} ${currentIndex >= maxIndex ? 'hidden' : ''}`}
            >
                <ChevronLeft className="hidden md:block text-white opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8" />
            </div>

            {/* Navigation - Right (Next) */}
            {!isToday && (
                <div
                    role="button"
                    tabIndex={0}
                    onClick={handleNext}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleNext(); }}
                    aria-label="Next Day"
                    className={`fixed inset-y-0 right-0 w-16 min-[2050px]:w-[calc(50vw-960px)] z-30 flex items-center justify-center group cursor-pointer md:hover:bg-white/5 transition-colors outline-none focus-visible:bg-white/10 pointer-events-none ${preciseHover ? '' : 'md:pointer-events-auto'}`}
                >
                    <ChevronRight className="hidden md:block text-white opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8" />
                </div>
            )}

            {/* SECTION 1: THE COVER (100vh) */}
            <HeroDayNav heroRef={heroRef} canPrev={currentIndex < maxIndex} canNext={!isToday} onPrev={handlePrev} onNext={handleNext} />
            {/* pan-y: vertical scrolling stays native, horizontal swipes reach HeroDayNav */}
            <div ref={heroRef} className="touch-pan-y">
            <HomeHero
                movie={movie}
                setCurrentIndex={setCurrentIndex}
                dateString={dateString}
                availableDates={availableDates}
                displayDate={displayDate}
                handleDateSelect={handleDateSelect}
                dir={dir}
                filmDate={availableDates[shown.index] ?? displayDate}
                direction={shown.direction}
                pending={pending}
            />
            </div>


            {/* SECTION 2: BEHIND THE STORY */}
            <div className="relative z-20 bg-black border-t border-white/10">
                <div className="max-w-5xl mx-auto px-6 py-8 md:py-32 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12">

                    {/* Left: Label (Daily Context Sidebar) */}
                    <DailyContextSidebar movie={movie} />

                    {/* Right: Content */}
                    <div className="md:col-span-9 space-y-12 md:space-y-24 relative z-10">


                        {/* The Hook (Kinetic Typography) */}
                        {/* The Hook (Kinetic Typography) */}
                        <div className="space-y-6 relative border-l-2 border-white/10 pl-8 md:pl-12 py-4">
                            <div className="text-6xl text-white/10 font-black leading-none absolute -top-2 -left-3 md:-left-4 select-none bg-[#080808] pb-2">“</div>
                            <div className="">
                                {/* Fixed height container to prevent layout jump */}
                                <div className="min-h-[120px] md:min-h-[80px]">
                                    <ExpandableSection key={movie.id} text={selectedReview ? selectedReview.cleanContent : (movie.tagline || movie.overview)} />
                                </div>
                                {selectedReview && (
                                    <div className="text-right mt-4">
                                        <span className="text-[12px] uppercase tracking-[0.06em] text-[#00ff41] font-mono border-b border-[#00ff41]/30 pb-1">
                                            // INTELLIGENCE_SOURCE: {selectedReview.author}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Analysis Grid 1: Thematic & Market */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                            <AnalysisGrid title="THEMATIC_INDEX" icon={Layers} className="h-full">
                                <div className="space-y-4">
                                    <div>
                                        <div className="text-[12px] text-white/62 mb-1">PRIMARY_GENRES</div>
                                        <div className="text-white font-bold">{movie.genres?.map((g) => g.name).join(' / ') || 'N/A'}</div>
                                    </div>
                                    <div>
                                        <div className="text-[12px] text-white/62 mb-1">KEY_KEYWORDS</div>
                                        <div className="flex flex-wrap gap-2">
                                            {movie.keywords?.keywords?.slice(0, 5).map((k) => (
                                                <span key={k.id} className="bg-white/10 px-2 py-0.5 text-[12px] uppercase rounded-sm border border-white/5 font-mono">{k.name}</span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </AnalysisGrid>

                            <AnalysisGrid title="MARKET_METRICS" icon={Aperture} className="h-full">
                                <div className="flex flex-col h-full justify-between gap-4">
                                    {/* Top: Score & Verification */}
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex flex-col justify-center">
                                            <div className="text-[12px] text-[#00ff41] font-bold tracking-wider mb-0.5">GLOBAL_RESONANCE</div>
                                            <div className="text-[12px] text-white/62 font-sans">
                                                Based on <span className="text-white">{movie.vote_count}</span> Verified Logged Votes
                                            </div>
                                        </div>
                                        <div className="relative flex-shrink-0 flex items-center justify-end">
                                            <div className="text-4xl font-black text-white flex items-start gap-1 z-10 relative">
                                                {movie.vote_average?.toFixed(1)}
                                                <span className="text-[12px] text-white/62 font-normal mt-1">/10</span>
                                            </div>
                                            <div className="absolute right-0 bottom-0 top-0 w-full flex items-end justify-between gap-1 opacity-30 pointer-events-none mix-blend-screen">
                                                <div className="w-1 h-[30%] bg-[#00ff41]/20"></div>
                                                <div className="w-1 h-[50%] bg-[#00ff41]/40"></div>
                                                <div className="w-1 h-[80%] bg-[#00ff41]/80"></div>
                                                <div className="w-1 h-[40%] bg-[#00ff41]/30"></div>
                                            </div>
                                        </div>
                                    </div>



                                    {/* Bottom: Trend Index (Pushed Down) */}
                                    <div>
                                        <div className="text-[12px] text-white/62 mb-2 flex justify-between">
                                            <span>TREND_INDEX</span>
                                            <span className="text-white">{movie.popularity?.toFixed(0)} PTS</span>
                                        </div>
                                        <div className="h-1 w-full bg-white/10 overflow-hidden relative">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                whileInView={{ width: `${Math.min(movie.popularity, 100)}%` }}
                                                transition={{ duration: 1.5, ease: "easeOut" }}
                                                className="h-full bg-[#ff3300]"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </AnalysisGrid>
                        </div>

                        {/* Analysis Grid 2: Swapped Positions (Linguistic Left, Production Right) */}
                        <div className="grid grid-cols-2 md:grid-cols-2 gap-4 md:gap-6 items-stretch">
                            {/* Replaced Linguistic Data with Financial Intelligence */}
                            <div className="h-full bg-[#050505] border border-white/10 relative overflow-hidden group hover:border-white/20 transition-colors">
                                <AnalysisGrid title={isMobile ? "FINANCIAL_DATA" : "FINANCIAL_INTELLIGENCE"} icon={Mic2} className="h-full">
                                    <div className="space-y-4 h-full flex flex-col justify-center">
                                        <div className="flex justify-between border-b border-white/5 pb-2 border-dashed">
                                            <span className="text-white/62 text-[12px]">BUDGET</span>
                                            <span className="text-right font-bold text-xs">{movie.budget > 0 ? `$${(movie.budget / 1000000).toFixed(1)}M` : 'CLASSIFIED'}</span>
                                        </div>
                                        <div className="flex justify-between border-b border-white/5 pb-2 border-dashed">
                                            <span className="text-white/62 text-[12px]">REVENUE</span>
                                            <span className="text-right font-bold text-xs">{movie.revenue > 0 ? `$${(movie.revenue / 1000000).toFixed(1)}M` : 'N/A'}</span>
                                        </div>
                                        <div className="flex justify-between border-b-0 pb-0">
                                            <span className="text-white/62 text-[12px]">ROI_INDEX</span>
                                            <span className={`text-right font-bold text-xs ${movie.revenue > movie.budget ? 'text-[#00ff41]' : 'text-red-500'}`}>
                                                {movie.budget > 0 && movie.revenue > 0
                                                    ? `${((movie.revenue - movie.budget) / movie.budget * 100).toFixed(0)}%`
                                                    : 'UNK'}
                                            </span>
                                        </div>
                                    </div>
                                </AnalysisGrid>
                            </div>

                            <AnalysisGrid title="PRODUCTION_DATA" icon={Film} className="h-full">
                                <div className="space-y-4 h-full flex flex-col justify-center">
                                    <div className="flex justify-between border-b border-white/5 pb-2 border-dashed">
                                        <span className="text-white/62 text-[12px]">STUDIO</span>
                                        <span className="text-right font-bold text-xs max-w-[60%] truncate">{movie.production_companies?.[0]?.name || 'INDEPENDENT'}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-white/5 pb-2 border-dashed">
                                        <span className="text-white/62 text-[12px]">RELEASE_DATE</span>
                                        <span className="text-right font-bold text-xs">{parseTmdbDate(movie.release_date)?.toLocaleDateString('en-US', { dateStyle: 'medium' }).toUpperCase() || 'TBA'}</span>
                                    </div>
                                    <div className="flex justify-between border-b-0 pb-0">
                                        <span className="text-white/62 text-[12px]">STATUS</span>
                                        <span className="text-right font-bold text-xs text-[#00ff41] uppercase font-mono">{movie.status}</span>
                                    </div>
                                </div>
                            </AnalysisGrid>
                        </div>

                        {/* Section 3: Cross Reference (Film Strip) */}
                        <div className="border-t border-white/10 pt-12">
                            <div className="flex items-center gap-2 text-white/62 uppercase tracking-wider text-[12px] font-bold font-mono mb-8">
                                <div className="h-4 w-4 border border-white/50 flex items-center justify-center text-[12px]">X</div>
                                CROSS_REFERENCE_DATABASE
                            </div>

                            {/* Film Strip Container */}
                            <div className="flex overflow-x-auto gap-4 pb-8 scrollbar-hide snap-x">
                                {movie.similar?.results?.slice(0, 6).map((sim) => (
                                    <Link
                                        key={sim.id}
                                        to={`/movie/${sim.id}`}
                                        state={{ category: 'popular', fromHome: true }}
                                        className="snap-center shrink-0 w-[40vw] md:w-[14vw] max-w-[200px] group relative aspect-[2/3] bg-white/5 border border-white/10 overflow-hidden hover:border-white/40 transition-colors"
                                    >
                                        <ImageWithFallback
                                            src={getImageUrl(sim.poster_path, 'w342')}
                                            alt={sim.title}
                                            className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity md:grayscale group-hover:grayscale-0 duration-500"
                                            loading="lazy"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-80" />
                                        <div className="absolute bottom-0 left-0 w-full p-3 transform translate-y-2 group-hover:translate-y-0 transition-transform">
                                            <div className="text-[12px] font-bold text-white leading-tight uppercase line-clamp-2 font-mono">{sim.title}</div>
                                            <div className="text-[12px] text-[#00ff41] mt-1 opacity-0 group-hover:opacity-100 transition-opacity">ACCESS_FILE {`->`}</div>
                                        </div>
                                    </Link>
                                ))}
                                {(!movie.similar?.results || movie.similar.results.length === 0) && (
                                    <div className="w-full text-center py-12 text-white/62 text-xs font-mono uppercase border border-dashed border-white/10">NO_DATA_AVAILABLE</div>
                                )}
                            </div>
                        </div>

                        {/* Call to Action */}
                        <div className="pt-12 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-12">
                            <div className="hidden md:block"></div>
                            <div className="flex justify-center md:justify-end">
                                <Link to={`/movie/${movie.id}`} state={{ category: 'popular', fromHome: true }} className="group inline-flex items-center gap-4 bg-white text-black px-6 py-3 hover:bg-neutral-200 transition-colors duration-300 w-auto justify-center uppercase tracking-wider text-xs font-mono font-bold">
                                    <span>Access_Full_Dossier</span>
                                    <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                                </Link>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </motion.div>
    );
};


export default Home;
