import { describe, it, expect } from 'vitest';
import { cleanReviewText } from './reviewText';

describe('cleanReviewText', () => {
    it('drops Markdown emphasis', () => {
        expect(cleanReviewText('_*Competent action flick with Arnie is moronic and forgettable**_ A US marshal'))
            .toBe('Competent action flick with Arnie is moronic and forgettable A US marshal');
    });

    it('keeps link labels and underscores inside words', () => {
        expect(cleanReviewText('See [my blog](https://x.y) on DAILY_FILM.')).toBe('See my blog on DAILY_FILM.');
    });
});
