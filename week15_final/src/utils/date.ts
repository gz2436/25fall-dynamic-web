// Calendar dates in this app are the visitor's local calendar day.
// Never use toISOString() for them: it converts to UTC and shifts the day
// for anyone east of UTC (e.g. Asia) or late in the evening west of it.

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as 'YYYY-MM-DD'. */
export function toDateKey(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DD' to a Date at local midnight. */
export function fromDateKey(key: string): Date {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * TMDB dates ('YYYY-MM-DD') to a local Date. `new Date('2010-07-16')` parses
 * as UTC midnight, which shows as July 15 in US time zones.
 */
export function parseTmdbDate(value?: string | null): Date | null {
    if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
    return fromDateKey(value.slice(0, 10));
}

/** Year of a TMDB date, or '' when missing. */
export function tmdbYear(value?: string | null): string {
    return value && /^\d{4}/.test(value) ? value.slice(0, 4) : '';
}
