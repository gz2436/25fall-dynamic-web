import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';
import GlitchLogo from '../GlitchLogo';
import CalendarDropdown from '../CalendarDropdown.tsx';
import ImageWithFallback from '../ImageWithFallback';
import SharePosterModal from '../share/SharePosterModal.tsx';
import { getImageUrl, getBackdropSrcSet, BACKDROP_HERO_SIZES } from '../../services/tmdbClient';

import { Movie } from '../../types/tmdb';
import { tmdbYear } from '../../utils/date';

interface HomeHeroProps {
    movie: Movie;
    setCurrentIndex: (index: number | ((prev: number) => number)) => void;
    dateString: string;
    availableDates: Date[];
    /** The day being browsed (date label, calendar). */
    displayDate: Date;
    /** The day of the film on screen; lags displayDate while the next film loads. */
    filmDate: Date;
    handleDateSelect: (index: number) => void;
    dir: string;
    /** -1: the new film is an earlier day and comes in from the left; 1: from the right. */
    direction: 1 | -1;
    /** Another day is chosen and still loading; the current film is dimmed meanwhile. */
    pending: boolean;
}

// Day switch: the new backdrop fades in over the old one, and the title
// slides a short way in the direction of travel. Exit is quicker than entry.
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
// If a backdrop never loads (error, very slow network), show it anyway after this
const BACKDROP_WAIT_MS = 4000;
const SLIDE_PX = 32;
const titleVariants: Variants = {
    enter: ({ direction, still }: { direction: number; still: boolean }) => ({ opacity: 0, x: still ? 0 : direction * SLIDE_PX }),
    // starts just after the old title has mostly faded, so the two barely overlap
    center: { opacity: 1, x: 0, transition: { duration: 0.35, delay: 0.05, ease: EASE_OUT } },
    exit: ({ direction, still }: { direction: number; still: boolean }) => ({
        opacity: 0,
        x: still ? 0 : -direction * SLIDE_PX,
        transition: { duration: 0.15, ease: EASE_OUT },
    }),
};

type BackdropLayer = { movie: Movie; loaded: boolean };

/**
 * Stacked backdrops. A new film's image is added on top at opacity 0 and
 * fades in once it has loaded; the layers under it are removed only after
 * it is fully opaque, so the frame never shows the black page behind.
 */
const BackdropStack: React.FC<{ movie: Movie }> = ({ movie }) => {
    const [layers, setLayers] = useState<BackdropLayer[]>([{ movie, loaded: false }]);
    if (layers[layers.length - 1].movie.id !== movie.id) {
        // at most the visible one, the one fading in, and the newest
        setLayers([...layers.slice(-2), { movie, loaded: false }]);
    }
    const markLoaded = (id: number) =>
        setLayers(ls => ls.map(l => (l.movie.id === id && !l.loaded ? { ...l, loaded: true } : l)));

    const topId = layers[layers.length - 1].movie.id;
    useEffect(() => {
        const timer = setTimeout(() => markLoaded(topId), BACKDROP_WAIT_MS);
        return () => clearTimeout(timer);
    }, [topId]);

    return (
        <>
            {layers.map((layer, i) => (
                <motion.div
                    key={layer.movie.id}
                    className="absolute inset-0 z-0"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: layer.loaded ? 1 : 0 }}
                    transition={{ duration: 0.35, ease: EASE_OUT }}
                    onAnimationComplete={() => {
                        if (i === layers.length - 1 && layer.loaded) setLayers(ls => ls.slice(-1));
                    }}
                >
                    <ImageWithFallback
                        mobileSrc={getImageUrl(layer.movie.poster_path, 'w780') || undefined}
                        desktopSrc={getImageUrl(layer.movie.backdrop_path, 'original') || undefined}
                        desktopSrcSet={getBackdropSrcSet(layer.movie.backdrop_path)}
                        sizes={BACKDROP_HERO_SIZES}
                        src={getImageUrl(layer.movie.backdrop_path, 'original') || undefined}
                        alt={layer.movie.title}
                        className="w-full h-full object-cover"
                        loading="eager"
                        onLoad={() => markLoaded(layer.movie.id)}
                    />
                    <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute inset-0 bg-black/10" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/40" />
                    </div>
                </motion.div>
            ))}
        </>
    );
};

const HomeHero: React.FC<HomeHeroProps> = ({
    movie,
    setCurrentIndex,
    dateString,
    availableDates,
    displayDate,
    filmDate,
    handleDateSelect,
    dir,
    direction,
    pending,
}) => {
    const reduceMotion = useReducedMotion();
    const isFinalChapter = filmDate.getFullYear() === 2025 && filmDate.getMonth() === 11 && filmDate.getDate() === 9;
    const slide = { direction, still: !!reduceMotion };
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    // Immersive mode removed per user request
    const [showTrailer, setShowTrailer] = useState(false);
    const [isShareOpen, setIsShareOpen] = useState(false);
    const [isIdle, setIsIdle] = useState(false);
    const idleTimerRef = useRef<NodeJS.Timeout | null>(null);

    const resetIdleTimer = () => {
        setIsIdle(false);
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        idleTimerRef.current = setTimeout(() => {
            setIsIdle(true);
        }, 3000); // Hide after 3 seconds of inactivity
    };

    const openTrailer = () => {
        setShowTrailer(true);
        resetIdleTimer();
    };

    const closeTrailer = () => {
        setShowTrailer(false);
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        setIsIdle(false);
    };

    // Clear the idle timer on unmount
    useEffect(() => () => {
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    }, []);

    // Refs
    const calendarButtonRef = useRef<HTMLDivElement>(null);
    const calendarDropdownRef = useRef<HTMLDivElement>(null);

    // Handle Click Outside & Escape
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            // Calendar Menu
            if (isCalendarOpen &&
                calendarDropdownRef.current && !calendarDropdownRef.current.contains(event.target as Node) &&
                calendarButtonRef.current && !calendarButtonRef.current.contains(event.target as Node)) {
                setIsCalendarOpen(false);
            }
        };

        const handleEsc = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsCalendarOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEsc);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEsc);
        };
    }, [isCalendarOpen]);

    // TRAILER LOGIC

    const trailer = movie?.videos?.results?.find(v => v.type === 'Trailer' && v.site === 'YouTube') || movie?.videos?.results?.find(v => v.site === 'YouTube');

    // Handle ESC key to close trailer
    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') closeTrailer();
        };
        if (showTrailer) window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [showTrailer]);

    const microTextStyle = "text-[12px] opacity-75 uppercase tracking-[0.06em] font-mono";

    return (
        <div className="relative h-[100svh] w-full overflow-hidden">
            {/* Immersive Trailer Overlay */}
            <AnimatePresence>
                {showTrailer && trailer && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.5 }}
                        data-overlay
                        className="fixed inset-0 z-[200] bg-black flex flex-col items-center justify-center p-4 md:p-12"
                        onMouseMove={() => resetIdleTimer()}
                        onTouchStart={() => resetIdleTimer()}
                        onClick={() => resetIdleTimer()}
                    >
                        {/* Iframe Container */}
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            transition={{ delay: 0.2, duration: 0.4 }}
                            className="w-full max-w-6xl aspect-video bg-black shadow-2xl relative overflow-hidden ring-1 ring-white/10 shrink-0"
                        >
                            <iframe
                                src={`https://www.youtube.com/embed/${trailer.key}?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3`}
                                title="Trailer"
                                className="w-full h-full border-none"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                            ></iframe>
                        </motion.div>

                        {/* Close Button (Below Video, Auto-Hide) */}
                        <div className={`mt-8 md:mt-10 transition-opacity duration-500 ${isIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
                            <button
                                onClick={closeTrailer}
                                className="w-10 h-10 md:w-12 md:h-12 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-white/62 hover:bg-white hover:text-black transition-all flex items-center justify-center group"
                            >
                                <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            {/* Background image: the new one fades in over the old, which stays until it is covered */}
            <BackdropStack movie={movie} />

            {/* Immersive Center Logo REMOVED */}


            {/* Content Container (Standard UI) */}
            {/* Content Container (Standard UI) */}
            <motion.div
                className="relative z-50 h-full w-full flex flex-col justify-between p-6 md:p-12 max-w-[1920px] mx-auto pointer-events-none visible"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.2 }}
            >

                {/* Industrial Grid Lines (Fade in with UI) */}
                <div className="absolute inset-0 z-10 pointer-events-none border-[20px] border-transparent md:border-white/5">
                    <div className="w-full h-full border border-white/10 relative">
                        <div className="absolute top-0 left-1/4 w-px h-full bg-white/5"></div>
                        <div className="absolute top-0 right-1/4 w-px h-full bg-white/5"></div>
                        <div className="absolute top-1/3 left-0 w-full h-px bg-white/5"></div>
                        <div className="absolute bottom-1/3 left-0 w-full h-px bg-white/5"></div>
                    </div>
                </div>
                {/* Top Bar */}
                <div className="relative w-full flex items-center justify-between z-[70] h-12 pointer-events-none">

                    {/* LEFT: empty slot keeps the logo centred */}
                    <div className="w-1/3" />

                    {/* CENTER: Title (Destination for Logo) */}
                    <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-4 -mt-2 md:-mt-4 pointer-events-auto">
                        <motion.div layoutId="hero-logo">
                            <GlitchLogo
                                onClick={() => {
                                    setCurrentIndex(0);
                                    window.scrollTo(0, 0);
                                }}
                            />
                        </motion.div>
                    </div>

                    {/* RIGHT: Date & Calendar */}
                    <div className="text-right w-1/3 flex flex-col items-end pr-2 pointer-events-auto">
                        <div className="relative flex items-center" ref={calendarButtonRef}>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsCalendarOpen(!isCalendarOpen);
                                }}
                                className="group flex items-center gap-2 text-xs tracking-[0.06em] uppercase font-mono font-bold hover:opacity-50 transition-opacity cursor-pointer whitespace-nowrap p-2"
                                title="View Archive"
                            >
                                {/* Desktop: FULL DATE (DEC 08 2024) - Underlined now */}
                                <span className="hidden md:block underline decoration-white/50 underline-offset-4">{dateString}</span>
                                {/* Mobile: SHORT DATE (DEC 08) */}
                                <span className="md:hidden underline decoration-white/50 underline-offset-4">{dateString}</span>
                            </button>
                            {/* Calendar Dropdown */}
                            <div ref={calendarDropdownRef}>
                                <CalendarDropdown
                                    isOpen={isCalendarOpen}
                                    onClose={() => setIsCalendarOpen(false)}
                                    onDateSelect={(index) => {
                                        handleDateSelect(index);
                                        setIsCalendarOpen(false);
                                    }}
                                    availableDates={availableDates}
                                    currentDate={displayDate}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mood Selector (V3.0) - More Spacing */}


                {/* Center: Title */}
                <div className="relative z-20 flex-1 flex items-end justify-between pb-4 pointer-events-auto">
                    <div className={`relative text-left max-w-[70%] md:max-w-[60%] transition-opacity duration-200 ${pending ? 'opacity-50' : 'opacity-100'}`}>
                        <AnimatePresence mode="popLayout" initial={false} custom={slide}>
                            <motion.div
                                key={movie.id}
                                custom={slide}
                                variants={titleVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                            >
                                {/* FINAL CHAPTER BADGE */}
                                {isFinalChapter && (
                                    <div className="mb-4 inline-block px-3 py-1 border border-green-500/50 bg-green-500/10 text-green-400 text-xs font-mono tracking-[0.06em] uppercase backdrop-blur-md">
                                        THE FINAL CHAPTER
                                    </div>
                                )}


                                <p className="text-white/60 text-sm md:text-base font-sans mb-2 tracking-wide max-w-2xl">
                                    {isFinalChapter
                                        ? "\"Life isn't like in the movies. You have to leave. Because leaving proves it was real.\""
                                        : movie.tagline
                                    }
                                </p>

                                <Link to={`/movie/${movie.id}`} state={{ category: 'popular', fromHome: true }} className="block group w-fit">
                                    <h1 className="font-black leading-none  uppercase opacity-100 drop-shadow-2xl  group-hover:opacity-100 transition-opacity text-white text-balance text-[clamp(3.5rem,9vw,8rem)] font-sans tracking-[-0.03em]">
                                        {movie.title}
                                        <span className="inline-block align-baseline ml-3 md:ml-4 text-[12px] md:text-xs opacity-70 font-normal text-white/60 border border-white/10 px-2 py-0.5 rounded-full tracking-[0.06em] relative -top-[2px] md:-top-[4px]">
                                            {tmdbYear(movie.release_date)}
                                        </span>
                                    </h1>
                                </Link>
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    {/* Action Group: Responsive Layout 
                       Mobile: 2 Columns (Vertical Stacks)
                       Desktop: Single Row (Horizontal) 
                    */}
                    {/* Desktop Action Group (Hidden on Mobile) */}
                    <div className="hidden md:flex flex-row items-center gap-2 ml-4 mb-1 mr-0">

                        {/* Group 2: Media */}
                        <div className="flex flex-row items-center gap-2">
                            <button
                                onClick={() => setIsShareOpen(true)}
                                className="border border-white/20 bg-black/20 backdrop-blur-sm p-2 md:p-3 md:px-5 md:py-2.5 text-[12px] font-bold tracking-[0.06em] uppercase hover:bg-white hover:text-black transition-colors flex items-center justify-center gap-2 w-auto h-auto rounded-none font-mono"
                                title="Share"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
                                <span>SHARE</span>
                            </button>

                            {trailer && (
                                <button
                                    onClick={openTrailer}
                                    className="border border-white/20 bg-black/20 backdrop-blur-sm p-2 md:p-3 md:px-5 md:py-2.5 text-[12px] font-bold tracking-[0.06em] uppercase hover:bg-white hover:text-black transition-colors flex items-center justify-center gap-2 w-auto h-auto rounded-none font-mono"
                                    title="Play Trailer"
                                >
                                    <svg className="w-4 h-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                                    <span>TRAILER</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Mobile Control Panel (Floating Glass Orbs) */}
                    <div className="md:hidden flex flex-col items-end gap-4 mb-2 ml-4 mr-3 relative z-50">

                        {/* Share */}
                        <button
                            onClick={() => setIsShareOpen(true)}
                            aria-label="Share"
                            className="w-11 h-11 flex items-center justify-center rounded-full border border-white/10 bg-black/30 backdrop-blur-xl text-white shadow-lg hover:bg-white hover:text-black transition-all active:scale-90 z-40"
                            style={{ WebkitTapHighlightColor: 'transparent' }}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
                        </button>

                        {/* Play Button (Anchor) */}
                        {trailer && (
                            <button
                                onClick={openTrailer}
                                className="w-11 h-11 flex items-center justify-center rounded-full border border-white/10 bg-black/30 backdrop-blur-xl text-white shadow-lg hover:scale-105 transition-transform z-40"
                            >
                                <svg className="w-5 h-5 fill-current mr-0.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                            </button>
                        )}
                    </div>
                </div>

                {/* Bottom: Specs */}
                <div className="relative z-20 flex justify-between items-end border-t border-white/20 pt-6 pointer-events-auto">
                    <div className="space-y-1">
                        <div className={microTextStyle}>DIR. {dir}</div>
                        <div className={microTextStyle}>DUR. {movie.runtime} MIN</div>
                    </div>

                    <div className="text-right space-y-1">
                        <div className={microTextStyle}>VOL. {movie.vote_average?.toFixed(1)}</div>
                        <div className={microTextStyle}>REF. {movie.id}</div>
                    </div>
                </div>
            </motion.div>

            {/* Share Modal */}
            {
                isShareOpen && (
                    <SharePosterModal
                        movie={movie}
                        isDaily={true} // HomeHero is theoretically the "Daily" view, but can show past dates.
                        date={filmDate}
                        onClose={() => setIsShareOpen(false)}
                    />
                )
            }
        </div >
    );
};

export default HomeHero;
