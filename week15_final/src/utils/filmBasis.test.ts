import { describe, it, expect } from 'vitest';
import { filmBasis } from './filmBasis';

const crew = [{ job: 'Director', name: 'Harold Ramis' }] as never;

describe('filmBasis', () => {
    it('gives rating, votes, director and year', () => {
        expect(filmBasis({ vote_average: 7.6, vote_count: 7213, release_date: '1993-02-11', credits: { cast: [], crew } }))
            .toBe('Rated 7.6/10 by 7,213 TMDB users. Directed by Harold Ramis, 1993.');
    });

    it('leaves out what TMDB does not have', () => {
        expect(filmBasis({ vote_average: 0, vote_count: 0, release_date: '2027-05-01', credits: { cast: [], crew: [] } }))
            .toBe('Released 2027.');
    });
});
