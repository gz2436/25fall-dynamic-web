const TICK_COUNT = 5; // recharts' implicit y axis

// Floating-point cleanup for values like 0.30000000000000004 * 1e8
const clean = (n: number) => Number(n.toPrecision(12));

/** Top of the y axis: recharts' getNiceTickValues([0, max], 5) upper tick. */
export function niceAxisMax(max: number, tickCount = TICK_COUNT): number {
    if (!(max > 0)) return 0;
    const roughStep = max / (tickCount - 1);
    for (let correction = 0; correction < 50; correction++) {
        const digitCount = Math.floor(Math.log10(roughStep)) + 1;
        const digitValue = Math.pow(10, digitCount);
        const scale = digitCount !== 1 ? 0.05 : 0.1;
        const step = clean((Math.ceil(clean(roughStep / digitValue / scale)) + correction) * scale * digitValue);
        const upCount = Math.ceil(clean(max / step));
        if (upCount + 1 <= tickCount) {
            return clean(step * (tickCount - 1)); // extra ticks are added above
        }
    }
    return max;
}
