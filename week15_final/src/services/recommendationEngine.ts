import { discoverMoviesOrThrow as discoverMovies } from './tmdbClient';
import { WEEKLY_THEMES, MANUAL_OVERRIDES, CALENDAR_RULES } from '../config/curation';
import { DailyMovie, Movie, MovieListResponse } from '../types/tmdb';
import { toDateKey } from '../utils/date';

type RecommendationContext = NonNullable<DailyMovie['recommendationContext']>;
type DiscoverParams = Record<string, string | number | boolean | undefined>;

interface CalendarRule {
    name: string;
    description: string;
    params: DiscoverParams;
}

// --- CORE UTILS ---

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * Step size for a pool: near 0.618 x size (the golden ratio) and coprime
 * with it. Coprime means any `size` consecutive steps hit different slots;
 * golden means neighbouring steps land far apart in the ranking. (The old
 * fixed stride 997 put week s+1 only 3 ranks above week s, so a film moving
 * up 3 places in a popularity-sorted list came back a week later.)
 */
export function getStride(size: number): number {
    if (size <= 2) return 1;
    let stride = Math.round(size * 0.6180339887);
    while (gcd(stride, size) !== 1) stride++;
    return stride;
}

/** Slot of step `stepIndex` in a pool of `poolSize` films. */
export function getPermutationIndex(stepIndex: number, poolSize: number): number {
    if (poolSize <= 0) return 0;
    const index = (stepIndex * getStride(poolSize)) % poolSize;
    return index < 0 ? index + poolSize : index;
}

// Steps count from a fixed day and never restart, so there is no reshuffle
// at New Year that could bring back a film from a few weeks earlier.
const EPOCH_UTC = Date.UTC(2025, 0, 5); // a Sunday
const DAY_MS = 24 * 60 * 60 * 1000;

/** Local calendar days since EPOCH (DST-safe: counts Y/M/D, not hours). */
export function getDayNumber(date: Date): number {
    return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH_UTC) / DAY_MS);
}

/**
 * Step for a pool. A weekday theme is used once a week, so it steps by week:
 * it cannot repeat a film until it has shown its whole pool (228 weeks for
 * the smallest theme today). Holiday pools step by day, so Christmas Eve and
 * Christmas, which share a pool, get different films.
 */
export function getStep(date: Date, cadence: 'weekly' | 'daily'): number {
    const day = getDayNumber(date);
    return cadence === 'weekly' ? Math.floor(day / 7) : day;
}

const RESULTS_PER_PAGE = 20;
const WEEKLY_POOL_CAP = 1000;  // top 50 pages of each weekday theme
const HOLIDAY_POOL_CAP = 200;  // top 10 pages for one-day events
const TMDB_MAX_RESULTS = 500 * RESULTS_PER_PAGE; // TMDB serves at most 500 pages
const ALT_CANDIDATES = 24;     // slots tried when a film is turned down
const CANDIDATE_BATCH = 4;     // candidates loaded in parallel after a rejection
const REPEAT_WINDOW_DAYS = 30; // no film twice within this many days

// --- NO REPEATS ACROSS THEMES ---
// Weekday pools overlap (a sci-fi classic can be in Critics' Choice, Sci-Fi
// Tuesday and Throwback Thursday). Each film therefore belongs to one theme:
// the first in this list whose filters it meets. Smaller pools come first so
// they keep their films. A theme only shows films it owns, so two themes can
// never show the same film, however close their days are.
const OWNERSHIP_ORDER = [
    'CRITICS_CHOICE', 'HIDDEN_GEM', 'SPECTACLE_SATURDAY', 'SCIFI_TUESDAY',
    'ACTION_WEDNESDAY', 'THROWBACK_THURSDAY', 'POP_CULTURE_FRIDAY',
];

/** Whether a film meets a discover query's filters (sorting is ignored). */
export function meetsFilters(film: Movie, params: DiscoverParams): boolean {
    for (const [key, raw] of Object.entries(params)) {
        if (raw === undefined) continue;
        const value = String(raw);
        switch (key) {
            case 'vote_average.gte': if (!(film.vote_average >= Number(value))) return false; break;
            case 'vote_average.lte': if (!(film.vote_average <= Number(value))) return false; break;
            case 'vote_count.gte': if (!(film.vote_count >= Number(value))) return false; break;
            case 'vote_count.lte': if (!(film.vote_count <= Number(value))) return false; break;
            case 'primary_release_date.gte': if (!film.release_date || film.release_date < value) return false; break;
            case 'primary_release_date.lte': if (!film.release_date || film.release_date > value) return false; break;
            case 'with_genres': {
                const genres = film.genre_ids ?? film.genres?.map(g => g.id) ?? [];
                const wanted = value.split(/[,|]/).map(Number);
                const ok = value.includes('|') ? wanted.some(g => genres.includes(g)) : wanted.every(g => genres.includes(g));
                if (!ok) return false;
                break;
            }
            default: break; // sort_by and similar do not filter
        }
    }
    return true;
}

/** The weekday theme a film belongs to, or null if it meets none. */
export function ownerTheme(film: Movie): string | null {
    for (const id of OWNERSHIP_ORDER) {
        const theme = WEEKLY_THEMES.find(t => t.id === id);
        if (theme && meetsFilters(film, theme.params as DiscoverParams)) return id;
    }
    return null;
}

/**
 * Picks one film from a discover query, deterministically for the date.
 *
 * The pool is the smaller of `cap` and what TMDB actually has. Before this,
 * the pool was always assumed to be full: a 228-film theme with a pool of
 * 1000 fell off the end on most days and always returned film #1.
 *
 * `accept` lets the caller turn a film down (it belongs to another theme, or
 * shows elsewhere within the repeat window). The next candidates are the
 * slots of steps s + q, s + 2q, ... (see below), far from nearby weeks.
 */
async function pickFromPool(
    params: DiscoverParams,
    cap: number,
    date: Date,
    cadence: 'weekly' | 'daily',
    accept: (film: Movie) => boolean | Promise<boolean> = () => true,
): Promise<Movie | null> {
    const step = getStep(date, cadence);
    const cacheKey = JSON.stringify(params);
    const fetchPage = (page: number) => cachedDiscover(params, page);
    const slotAt = async (stepIndex: number, poolSize: number) => {
        const index = getPermutationIndex(stepIndex, poolSize);
        const response = await fetchPage(Math.floor(index / RESULTS_PER_PAGE) + 1);
        return { response, movie: response.results?.[index % RESULTS_PER_PAGE] ?? null };
    };

    // Guess the pool size from the last visit so most days need one request.
    const assumedSize = poolSizes.get(cacheKey) ?? cap;
    const first = await slotAt(step, assumedSize);
    const size = Math.min(first.response.total_results || 0, TMDB_MAX_RESULTS, cap);
    if (size === 0) return null;
    poolSizes.set(cacheKey, size);
    // Slots must always come from the real size, or two days could map to the
    // same film through different pool sizes.

    // Usual case: the day's own slot, already loaded.
    const own = size === assumedSize ? first.movie : (await slotAt(step, size)).movie;
    if (own && await accept(own)) return own;

    // Alternates are steps s + q, s + 2q, ... with q = size / 25: slots this
    // pool reaches many weeks away, and with 24 of them they never wrap back
    // to within a few weeks of s (that would repeat a nearby week's film).
    const spacing = Math.max(1, Math.floor(size / (ALT_CANDIDATES + 1)));
    // Try the alternates farthest away first (about half the pool away): a
    // skipped-to slot is another week's own slot, so the farther the better.
    const middle = ALT_CANDIDATES / 2;
    const alternates = Array.from({ length: ALT_CANDIDATES }, (_, k) => k + 1)
        .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))
        .map(k => step + k * spacing);
    for (let i = 0; i < alternates.length; i += CANDIDATE_BATCH) {
        // Load a few alternates at once so a rejection rarely costs more than one round trip.
        const batch = await Promise.all(alternates.slice(i, i + CANDIDATE_BATCH).map(c => slotAt(c, size)));
        for (const { movie } of batch) {
            if (movie && await accept(movie)) return movie;
        }
    }
    return own; // all 24 turned down: practically never; keep the day's own slot
}

/**
 * Discover pages already requested in this visit (5 minutes). A holiday
 * checks the weekday picks around it, which ask for many of the same pages.
 */
const pageCache = new Map<string, { at: number; page: Promise<MovieListResponse> }>();
const PAGE_CACHE_MS = 5 * 60 * 1000;

/** For tests: forget cached pages. */
export function clearPageCache() {
    pageCache.clear();
}
function cachedDiscover(params: DiscoverParams, page: number): Promise<MovieListResponse> {
    const key = JSON.stringify(params) + '#' + page;
    const hit = pageCache.get(key);
    if (hit && Date.now() - hit.at < PAGE_CACHE_MS) return hit.page;
    const request = discoverMovies({ ...params, page });
    pageCache.set(key, { at: Date.now(), page: request });
    request.catch(() => pageCache.delete(key)); // don't keep failures
    return request;
}

/** Last known size of each discover pool, kept in localStorage when available. */
const poolSizes = (() => {
    const STORAGE_KEY = 'daily_film_pool_sizes';
    let sizes: Record<string, number> = {};
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        if (stored && typeof stored === 'object' && !Array.isArray(stored)) sizes = stored;
    } catch {
        // No storage (tests, private mode): keep sizes in memory only.
    }
    return {
        get: (key: string): number | undefined => sizes[key],
        set: (key: string, size: number) => {
            if (sizes[key] === size) return;
            sizes[key] = size;
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(sizes));
            } catch {
                // ignore quota / unavailable storage
            }
        },
    };
})();

/** Films fixed to a date (course finale, one-off events), by 'YYYY-MM-DD'. */
const FIXED_PICKS: Record<string, number> = { '2025-12-09': 11216, ...(MANUAL_OVERRIDES as Record<string, number>) };

function datesAround(date: Date, days: number): Date[] {
    const out: Date[] = [];
    for (let d = -days; d <= days; d++) {
        if (d !== 0) out.push(new Date(date.getFullYear(), date.getMonth(), date.getDate() + d));
    }
    return out;
}

/** Film ids fixed to other dates within the repeat window. */
function fixedIdsNear(date: Date): Set<number> {
    return new Set(datesAround(date, REPEAT_WINDOW_DAYS).map(d => FIXED_PICKS[toDateKey(d)]).filter(Boolean));
}

const holidayRuleFor = (date: Date) => (CALENDAR_RULES as Record<string, CalendarRule>)[toDateKey(date).substring(5)];

/**
 * The holiday film for a date, or null on days without a holiday rule (or
 * when the rule finds nothing). A holiday only avoids fixed dates; weekdays
 * near it avoid the holiday's film instead (below), so a holiday page loads
 * with one or two requests instead of first computing the weeks around it.
 */
function holidayPick(date: Date): Promise<Movie | null> {
    const rule = holidayRuleFor(date);
    if (!rule) return Promise.resolve(null);
    const fixed = fixedIdsNear(date);
    return pickFromPool(rule.params, HOLIDAY_POOL_CAP, date, 'daily', film => !fixed.has(film.id));
}

/**
 * Films of the holidays within the repeat window (at most a few dates).
 * `failed` when one could not be loaded, so the result is not stored.
 */
async function holidayIdsNear(date: Date): Promise<{ ids: Set<number>; failed: boolean }> {
    const days = datesAround(date, REPEAT_WINDOW_DAYS).filter(d => holidayRuleFor(d));
    const results = await Promise.allSettled(days.map(holidayPick));
    const ids = new Set<number>();
    let failed = false;
    for (const r of results) {
        if (r.status === 'fulfilled') { if (r.value) ids.add(r.value.id); } else failed = true;
    }
    return { ids, failed };
}

/**
 * The weekday-theme film for a date. Skips films another theme owns, fixed
 * dates' films and holiday films within the repeat window. The holiday
 * lookup starts at once and runs alongside the pool request, so it adds
 * requests but little waiting.
 */
async function weeklyPick(date: Date): Promise<{ movie: Movie | null; failed: boolean }> {
    const theme = WEEKLY_THEMES[date.getDay()];
    const blocked = fixedIdsNear(date);
    const holidays = holidayIdsNear(date);
    const movie = await pickFromPool(theme.params, WEEKLY_POOL_CAP, date, 'weekly', async film => {
        const owner = ownerTheme(film);
        if (owner !== null && owner !== theme.id) return false;
        if (blocked.has(film.id)) return false;
        return !(await holidays).ids.has(film.id);
    });
    return { movie, failed: (await holidays).failed };
}

// --- ENGINE ---

export const recommendationEngine = {

    /** Film of the day for the visitor's local calendar date. */
    getDailyMovie: async (dateObj: Date): Promise<DailyMovie | null> => {
        const dateKey = toDateKey(dateObj);     // "YYYY-MM-DD", local
        const monthDay = dateKey.substring(5);  // "MM-DD"

        // 1. Fixed dates
        // Finals day of the course: Cinema Paradiso
        if (dateKey === '2025-12-09') {
            return {
                id: 11216,
                title: 'Cinema Paradiso',
                source: 'THE_FINAL_CHAPTER',
                recommendationContext: {
                    label: 'THE_FINAL_CHAPTER',
                    name: 'The Final Chapter',
                    description: 'Life isn\'t like in the movies.'
                }
            } as DailyMovie;
        }

        const manualId = FIXED_PICKS[dateKey];
        if (manualId) {
            // Only the id is known here; Home fetches the full details by id.
            return {
                id: manualId,
                source: 'MANUAL_EVENT',
                recommendationContext: { label: 'MANUAL_EVENT', name: 'Special Event', description: 'Curated selection for this date.' }
            } as DailyMovie;
        }

        // 2. Holiday rule if there is one for this date, else the weekday theme.
        const rule = holidayRuleFor(dateObj);
        const theme = WEEKLY_THEMES[dateObj.getDay()];
        const themeContext: RecommendationContext = { label: theme.id, name: theme.name, description: theme.description };

        let degraded = false;
        const themePick = async () => {
            if (rule) {
                try {
                    const holidayMovie = await holidayPick(dateObj);
                    if (holidayMovie) {
                        return { movie: holidayMovie, context: { label: 'HOLIDAY_EVENT', name: rule.name, description: rule.description } };
                    }
                    console.warn(`[RecEngine] Holiday rule ${monthDay} returned no films, using weekday theme`);
                } catch (e) {
                    console.warn('[RecEngine] Holiday query failed, using weekday theme', e);
                    degraded = true;
                }
            }
            // Network errors here propagate: there is nothing left to fall back to.
            const { movie, failed } = await weeklyPick(dateObj);
            if (failed) degraded = true; // could not check nearby holidays
            return movie ? { movie, context: themeContext } : null;
        };

        const picked = await themePick();
        if (!picked) {
            console.warn(`[RecEngine] No film found for ${dateKey}`);
            return null;
        }

        // `degraded`: a holiday query failed (today's, or a nearby one we had
        // to avoid). Show the film, but the caller should not store it.
        return { ...picked.movie, source: picked.context.label, recommendationContext: picked.context, degraded };
    }
};
