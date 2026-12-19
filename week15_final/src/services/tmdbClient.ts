import axios from 'axios';
import { MovieListResponse, Movie } from '../types/tmdb';

// PROXY ARCHITECTURE:
// We now route requests through our own /api/tmdb endpoint.
// This hides the API Key from the client-side network tab.

// Detect if we are in "Proxy Mode" (Production/Preview) or "Direct Mode" (Local without Proxy)
// ideally we use proxy for both.
const BASE_URL = '/api/tmdb';

// Create an axios instance
const tmdb = axios.create({
    baseURL: '', // We constructs full URL manually to adapt for the proxy
    timeout: 10000,
});

// Helper to standardise calls to the proxy
// Old call: tmdb.get('/movie/popular', { params: { page: 1 } })
// New call: tmdb.get('', { params: { endpoint: '/movie/popular', page: 1 } })
tmdb.interceptors.request.use(config => {
    // Prevent recursive wrapping: Don't wrap if it's already the proxy middleware URL
    if (config.url && config.url.startsWith('/') && !config.url.startsWith(BASE_URL)) {
        // Move the url path to 'endpoint' param
        config.params = { ...config.params, endpoint: config.url };
        config.url = BASE_URL;
    }
    return config;
});

// Retry Logic
tmdb.interceptors.response.use(null, async (error) => {
    const { config, response } = error;
    if (!config || !config.retry) {
        config.retry = 0;
    }

    // Retry on 429 (Rate Limit) or 5xx (Server Error)
    if (config.retry < 3 && (response?.status === 429 || response?.status >= 500 || error.code === 'ECONNABORTED')) {
        config.retry += 1;
        const delay = Math.pow(2, config.retry) * 1000; // Exponential backoff: 2s, 4s, 8s
        console.warn(`Retrying request to ${config.url} (Attempt ${config.retry}) in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return tmdb(config);
    }

    // Dispatch error event for UI
    const message = error.code === 'ECONNABORTED' ? 'Connection Timeout' : 'Network Error';
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('API_ERROR', { detail: { message } }));
    }

    return Promise.reject(error);
});




export const getMovieDetails = async (id: number | string): Promise<Movie | null> => {
    // We don't cache details globally as they might change or be too many, 
    // but sessionStorage in the component handles per-session caching.
    try {
        const response = await tmdb.get(`/movie/${id}`, {
            params: {
                append_to_response: 'credits,release_dates,similar,keywords,videos,reviews,images'
            }
        });
        return response.data;
    } catch (error) {
        console.error(`Error fetching details for movie ${id}:`, error);
        return null;
    }
};



/**
 * Discover query that throws on failure. The daily-pick engine needs to tell
 * "TMDB has no films for this" apart from "the request failed".
 */
export const discoverMoviesOrThrow = async (params: Record<string, unknown> = {}): Promise<MovieListResponse> => {
    const response = await tmdb.get('/discover/movie', {
        params: {
            include_adult: false,
            include_video: false,
            language: 'en-US',
            sort_by: 'popularity.desc',
            ...params
        }
    });
    return response.data;
};

/** Same query for UI lists: returns an empty list on failure. */
export const discoverMovies = async (params: Record<string, unknown> = {}): Promise<MovieListResponse> => {
    try {
        return await discoverMoviesOrThrow(params);
    } catch (error) {
        console.error("Error discovering movies:", error);
        return { results: [], total_pages: 0, page: 0, total_results: 0 };
    }
};

/**
 * Full-screen backdrop: the 1280px file is ~10x smaller than the original
 * (e.g. 240 KB vs 2.3 MB). Screens that need more pixels than 1280 (large
 * or retina displays) still get the original.
 */
export const BACKDROP_HERO_SIZES = '100vw';

export const getBackdropSrcSet = (path: string | null): string | undefined => {
    if (!path) return undefined;
    return `${getImageUrl(path, 'w1280')} 1280w, ${getImageUrl(path, 'original')} 3840w`;
};

/** The file the browser picks from getBackdropSrcSet at full viewport width. */
export const getHeroBackdropUrl = (path: string | null): string | null => {
    if (!path) return null;
    const neededWidth = window.innerWidth * (window.devicePixelRatio || 1);
    return getImageUrl(path, neededWidth <= 1280 ? 'w1280' : 'original');
};

export const getImageUrl = (path: string | null, size: string = 'original'): string | null => {
    if (!path) return null;
    // Supported sizes: w92, w154, w185, w342, w500, w780, original
    return `https://image.tmdb.org/t/p/${size}${path}`;
};

