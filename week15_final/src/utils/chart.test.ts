import { describe, it, expect } from 'vitest';
import { niceAxisMax } from './chart';

// Expected values read from recharts 3.5 renders of the same data.
describe('niceAxisMax', () => {
    it('matches the y-axis top recharts picks', () => {
        expect(niceAxisMax(100_853_753)).toBe(120_000_000); // Fight Club revenue
        expect(niceAxisMax(2_942_661_253)).toBe(3_000_000_000); // Avengers: Endgame revenue
        expect(niceAxisMax(300_000_000)).toBe(300_000_000);
        expect(niceAxisMax(0)).toBe(0);
    });
});
