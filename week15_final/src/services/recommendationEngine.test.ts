import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getPermutationIndex, getStep, ownerTheme, recommendationEngine, clearPageCache } from './recommendationEngine';
import { discoverMoviesOrThrow } from './tmdbClient';
import { WEEKLY_THEMES } from '../config/curation';
import { toDateKey, parseTmdbDate, tmdbYear } from '../utils/date';

vi.mock('./tmdbClient', () => ({ discoverMoviesOrThrow: vi.fn() }));
const mockDiscover = vi.mocked(discoverMoviesOrThrow);

/** Fake TMDB pool of `size` films with ids 1..size; no premieres. */
function fakePool(size: number) {
    mockDiscover.mockImplementation(async (params: Record<string, unknown> = {}) => {
        if ('primary_release_date.gte' in params && 'primary_release_date.lte' in params) {
            return { results: [], page: 1, total_pages: 0, total_results: 0 };
        }
        const page = Number(params.page) || 1;
        const start = (page - 1) * 20;
        const results = Array.from({ length: Math.max(0, Math.min(20, size - start)) }, (_, i) => ({ id: start + i + 1, title: `Film ${start + i + 1}` }));
        return { results, page, total_pages: Math.ceil(size / 20), total_results: size } as never;
    });
}

describe('date helpers', () => {
    it('toDateKey uses the local calendar day, not UTC', () => {
        expect(toDateKey(new Date(2026, 11, 16))).toBe('2026-12-16');
        expect(toDateKey(new Date(2026, 11, 16, 23, 59))).toBe('2026-12-16');
    });

    it('parses TMDB dates as local days', () => {
        const d = parseTmdbDate('2010-07-16')!;
        expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2010, 6, 16]);
        expect(parseTmdbDate('')).toBeNull();
        expect(tmdbYear('2027-01-01')).toBe('2027');
    });
});

describe('getPermutationIndex', () => {
    it('stays inside the pool', () => {
        for (const pool of [1, 20, 228, 997, 1000]) {
            for (let day = 1; day <= 366; day++) {
                const i = getPermutationIndex(day, pool);
                expect(i).toBeGreaterThanOrEqual(0);
                expect(i).toBeLessThan(pool);
            }
        }
    });

    it('a weekday theme shows its whole pool before repeating, across New Year', () => {
        // includes multiples of 7, which repeated when the step was the day of year
        for (const pool of [53, 210, 228, 231, 972, 1000]) {
            const weeks = Math.min(pool, 300);
            for (let first = 0; first < 7; first++) {
                const seen = new Set<number>();
                const d = new Date(2026, 8, 1 + first); // runs through Jan 1
                for (let w = 0; w < weeks; w++, d.setDate(d.getDate() + 7)) {
                    seen.add(getPermutationIndex(getStep(d, 'weekly'), pool));
                }
                expect(seen.size).toBe(weeks);
            }
        }
    });

    it('puts neighbouring weeks far apart in the ranking', () => {
        // Popularity-sorted pools shift a few places a week; adjacent steps
        // must not sit a few ranks apart (the old stride 997 gave 3).
        for (const pool of [200, 228, 972, 1000]) {
            for (let d = 1; d <= 5; d++) {
                const a = getPermutationIndex(100, pool);
                const b = getPermutationIndex(100 + d, pool);
                const gap = Math.min(Math.abs(a - b), pool - Math.abs(a - b));
                expect(gap).toBeGreaterThan(pool * 0.05);
            }
        }
    });

    it('gives consecutive holidays with the same pool different films', () => {
        const eve = getPermutationIndex(getStep(new Date(2026, 11, 24), 'daily'), 200);
        const day = getPermutationIndex(getStep(new Date(2026, 11, 25), 'daily'), 200);
        expect(eve).not.toBe(day);
    });
});

describe('recommendationEngine.getDailyMovie', () => {
    // Block body on purpose: a function returned from beforeEach runs as teardown.
    beforeEach(() => { clearPageCache(); });


    it('uses the local weekday for the theme', async () => {
        fakePool(1000);
        const wednesday = new Date(2026, 11, 16);
        const movie = await recommendationEngine.getDailyMovie(wednesday);
        expect(movie?.recommendationContext?.name).toBe(WEEKLY_THEMES[3].name);
    });

    it('does not fall back to the same film when the pool is smaller than the cap', async () => {
        fakePool(228); // like Critics' Choice Monday
        const ids = new Set<number>();
        const mondays = 17;
        for (let week = 0; week < mondays; week++) {
            const monday = new Date(2026, 7, 24 + week * 7);
            const movie = await recommendationEngine.getDailyMovie(monday);
            expect(movie).not.toBeNull();
            ids.add(movie!.id);
        }
        expect(ids.size).toBe(mondays);
    });

    it('falls back to the weekday theme when a holiday rule finds nothing', async () => {
        mockDiscover.mockImplementation(async (params: Record<string, unknown> = {}) => {
            if ('with_keywords' in params || 'primary_release_date.lte' in params) {
                return { results: [], page: 1, total_pages: 0, total_results: 0 };
            }
            return { results: [{ id: 7, title: 'Film 7' }], page: 1, total_pages: 1, total_results: 1 } as never;
        });
        const newYear = new Date(2027, 0, 1);
        const movie = await recommendationEngine.getDailyMovie(newYear);
        expect(movie?.id).toBe(7);
        expect(movie?.recommendationContext?.name).toBe(WEEKLY_THEMES[newYear.getDay()].name);
    });

    it('still shows a film when the holiday query fails, but marks it as a fallback', async () => {
        mockDiscover.mockImplementation(async (params: Record<string, unknown> = {}) => {
            if ('with_keywords' in params) throw new Error('Network Error');
            return { results: [{ id: 1, title: 'Film 1' }], page: 1, total_pages: 1, total_results: 1 } as never;
        });
        const movie = await recommendationEngine.getDailyMovie(new Date(2026, 11, 25));
        expect(movie?.id).toBe(1);
        expect(movie?.degraded).toBe(true);
    });

    it('picks from the day\'s theme even when a big film opens that day', async () => {
        mockDiscover.mockClear();
        fakePool(1000);
        const movie = await recommendationEngine.getDailyMovie(new Date(2026, 11, 16));
        expect(movie?.source).toBe(WEEKLY_THEMES[3].id);
        expect(mockDiscover.mock.calls.every(([params]) => !('primary_release_date.lte' in (params ?? {})))).toBe(true);
    });

    it('fails instead of guessing when the theme query fails', async () => {
        // Every TMDB call fails: no theme pool to pick from.
        mockDiscover.mockImplementation(() => { throw new Error('Network Error'); });
        await expect(recommendationEngine.getDailyMovie(new Date(2026, 11, 16))).rejects.toThrow('Network Error');
    });

    it('gives each film to one weekday theme', () => {
        const classicSciFi = { id: 1, vote_average: 8.4, vote_count: 30000, release_date: '1982-06-25', genre_ids: [878, 18] } as never;
        const newSciFi = { id: 2, vote_average: 6.9, vote_count: 2000, release_date: '2024-03-01', genre_ids: [878] } as never;
        const comedy = { id: 3, vote_average: 6.2, vote_count: 900, release_date: '2023-01-01', genre_ids: [35] } as never;
        expect(ownerTheme(classicSciFi)).toBe('CRITICS_CHOICE');
        expect(ownerTheme(newSciFi)).toBe('SCIFI_TUESDAY');
        expect(ownerTheme(comedy)).toBe('POP_CULTURE_FRIDAY');
    });

    it('skips a film another theme owns', async () => {
        // Every Wednesday (action) candidate is a Critics' Choice film except id 5
        mockDiscover.mockImplementation(async (params: Record<string, unknown> = {}) => {
            const page = Number(params.page) || 1;
            const results = Array.from({ length: 20 }, (_, i) => {
                const id = (page - 1) * 20 + i + 1;
                return id === 5 || page > 1
                    ? { id, vote_average: 6.5, vote_count: 3000, release_date: '2020-01-01', genre_ids: [28] }
                    : { id, vote_average: 8.5, vote_count: 5000, release_date: '2020-01-01', genre_ids: [28] };
            });
            return { results, page, total_pages: 50, total_results: 1000 } as never;
        });
        const movie = await recommendationEngine.getDailyMovie(new Date(2026, 11, 16));
        expect(ownerTheme(movie as never)).toBe('ACTION_WEDNESDAY');
    });

    it('applies one-off dates only in their year', async () => {
        fakePool(1000);
        const premiere2025 = await recommendationEngine.getDailyMovie(new Date(2025, 10, 26));
        expect(premiere2025?.id).toBe(1084242);
        const sameDay2026 = await recommendationEngine.getDailyMovie(new Date(2026, 10, 26));
        expect(sameDay2026?.id).not.toBe(1084242);
    });
});
