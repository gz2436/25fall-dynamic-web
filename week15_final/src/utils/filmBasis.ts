import { Movie } from '../types/tmdb';
import { tmdbYear } from './date';

/**
 * One line on why this particular film, from its own TMDB data:
 * rating and vote count, director, release year. Parts with no data are left out.
 */
export function filmBasis(movie: Pick<Movie, 'vote_average' | 'vote_count' | 'release_date' | 'credits'>): string {
    const parts: string[] = [];
    if (movie.vote_count > 0 && movie.vote_average > 0) {
        parts.push(`Rated ${movie.vote_average.toFixed(1)}/10 by ${movie.vote_count.toLocaleString('en-US')} TMDB users.`);
    }
    const director = movie.credits?.crew?.find(c => c.job === 'Director')?.name;
    const year = tmdbYear(movie.release_date);
    if (director && year) parts.push(`Directed by ${director}, ${year}.`);
    else if (director) parts.push(`Directed by ${director}.`);
    else if (year) parts.push(`Released ${year}.`);
    return parts.join(' ');
}
