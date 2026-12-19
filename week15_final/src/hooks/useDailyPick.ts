import { QueryClient, useQuery } from '@tanstack/react-query';
import { recommendationEngine } from '../services/recommendationEngine';
import { getHeroBackdropUrl, getImageUrl, getMovieDetails } from '../services/tmdbClient';
import { DailyMovie, Movie } from '../types/tmdb';
import { fromDateKey } from '../utils/date';

/** What Home needs from the engine; the full film comes from useMovie. */
export interface DailyPick {
    id: number;
    source?: string;
    recommendationContext?: DailyMovie['recommendationContext'];
}

// A visitor sees the same film for a date every time they come back, even if
// TMDB's lists shift later, and revisits skip the engine's requests.
const STORAGE_KEY = 'daily_film_picks_v1';
const MAX_STORED_DAYS = 400;

function readStoredPicks(): Record<string, DailyPick> {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
        return {};
    }
}

function storePick(dateKey: string, pick: DailyPick) {
    try {
        const picks = readStoredPicks();
        picks[dateKey] = pick;
        const keys = Object.keys(picks).sort();
        for (const old of keys.slice(0, Math.max(0, keys.length - MAX_STORED_DAYS))) delete picks[old];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
    } catch {
        // storage full or unavailable: the pick still works for this visit
    }
}

/** Drop a stored pick, e.g. when its film can no longer be loaded. */
export function forgetPick(dateKey: string) {
    try {
        const picks = readStoredPicks();
        if (!(dateKey in picks)) return;
        delete picks[dateKey];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
    } catch {
        // ignore
    }
}

async function fetchDailyPick(dateKey: string): Promise<DailyPick> {
    const stored = readStoredPicks()[dateKey];
    if (stored?.id) return stored;

    const movie = await recommendationEngine.getDailyMovie(fromDateKey(dateKey));
    if (!movie?.id) throw new Error(`No film found for ${dateKey}`);

    const pick: DailyPick = { id: movie.id, source: movie.source, recommendationContext: movie.recommendationContext };
    // A fallback after a failed request is shown but not kept, so the next
    // visit computes the real pick for this date.
    if (!movie.degraded) storePick(dateKey, pick);
    return pick;
}

const dailyPickQuery = (dateKey: string) => ({
    queryKey: ['dailyPick', dateKey] as const,
    queryFn: () => fetchDailyPick(dateKey),
    staleTime: Infinity,
    retry: 1,
});

export const movieDetailQuery = (id: number) => ({
    queryKey: ['movie', id] as const,
    queryFn: async (): Promise<Movie> => {
        const movie = await getMovieDetails(id);
        if (!movie) throw new Error(`Could not load film ${id}`);
        return movie;
    },
    staleTime: 1000 * 60 * 30,
    retry: 1,
});

export const useDailyPick = (dateKey: string) => useQuery(dailyPickQuery(dateKey));

export const useMovieDetail = (id: number | undefined) =>
    useQuery({ ...movieDetailQuery(id ?? 0), enabled: !!id });

/** The hero image the home page shows for a film at this screen size. */
export function heroImageSrc(movie: Pick<Movie, 'poster_path' | 'backdrop_path'>, isMobile: boolean): string | null {
    return isMobile ? getImageUrl(movie.poster_path, 'w780') : getHeroBackdropUrl(movie.backdrop_path);
}

/**
 * Resolves once the image is downloaded and decoded (or failed), or after
 * `timeoutMs`, so a day switch can wait for its picture without hanging.
 */
export function preloadImage(src: string | null, timeoutMs = 1200): Promise<void> {
    if (!src) return Promise.resolve();
    const img = new Image();
    img.src = src;
    const ready = img.decode().catch(() => undefined);
    const timeout = new Promise<void>(resolve => setTimeout(resolve, timeoutMs));
    return Promise.race([ready, timeout]);
}

/**
 * Loads another day's film and hero image in the background, so stepping to
 * that day shows it at once instead of waiting on three requests.
 */
export async function prefetchDay(queryClient: QueryClient, dateKey: string, isMobile: boolean) {
    try {
        const pick = await queryClient.fetchQuery(dailyPickQuery(dateKey));
        const movie = await queryClient.fetchQuery(movieDetailQuery(pick.id));
        await preloadImage(heroImageSrc(movie, isMobile), 10_000);
    } catch {
        // Prefetch is best effort; the real request reports errors.
    }
}
