import React, { useLayoutEffect, useRef, useState } from 'react';
import { niceAxisMax } from '../../utils/chart';

/**
 * Two-bar budget / revenue chart.
 *
 * Replaces a recharts <BarChart> (about 300 KB of the detail page bundle)
 * and reproduces its output: same margins, bar widths, "nice" y-axis top,
 * hover band and default tooltip, so the page looks the same. The numbers
 * below come from recharts 3.5 defaults for a BarChart with no axes.
 */

interface BudgetRevenueChartProps {
    budget: number;
    revenue: number;
    formatValue: (value: number) => string;
}

const MARGIN = 5;                 // recharts default chart margin
const TOOLTIP_OFFSET = 10;        // recharts default tooltip offset
const BARS = [
    { key: 'budget', color: '#333333' },
    { key: 'revenue', color: '#ffffff' },
] as const;

interface Hover {
    index: number;
    y: number;
}

const BudgetRevenueChart: React.FC<BudgetRevenueChartProps> = ({ budget, revenue, formatValue }) => {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [hover, setHover] = useState<Hover | null>(null);
    const [tooltipBox, setTooltipBox] = useState({ width: 0, height: 0 });

    // Fill the parent's content box, like the old fixed-size BarChart did.
    useLayoutEffect(() => {
        const el = wrapperRef.current;
        if (!el) return;
        const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // Tooltip position depends on its own size, measured after its text renders.
    useLayoutEffect(() => {
        const el = tooltipRef.current;
        if (!el) return;
        const box = el.getBoundingClientRect(); // fractional, like recharts
        const next = { width: box.width, height: box.height };
        setTooltipBox(prev => (prev.width === next.width && prev.height === next.height ? prev : next));
    }, [hover?.index]);

    const { width, height } = size;
    const plotWidth = Math.max(width - MARGIN * 2, 0);
    const plotHeight = Math.max(height - MARGIN * 2, 0);
    const bandWidth = plotWidth / BARS.length;
    const barWidth = window.innerWidth < 768 ? 10 : 20;
    const values = [budget, revenue];
    const axisMax = niceAxisMax(Math.max(budget, revenue));

    const barPath = (index: number) => {
        const value = values[index];
        if (!(value > 0) || !axisMax) return null; // recharts draws nothing for 0
        const x = MARGIN + bandWidth * index + Math.floor((bandWidth - barWidth) / 2);
        const top = MARGIN + (1 - value / axisMax) * plotHeight;
        const bottom = MARGIN + plotHeight;
        return `M${x},${top}L ${x + barWidth},${top}L ${x + barWidth},${bottom}L ${x},${bottom}Z`;
    };

    const onPointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = Math.round(e.clientX - rect.left);
        const y = Math.round(e.clientY - rect.top);
        const inside = x >= MARGIN && x <= MARGIN + plotWidth && y >= MARGIN && y <= MARGIN + plotHeight;
        if (!inside || !bandWidth) {
            setHover(null);
            return;
        }
        const index = Math.min(BARS.length - 1, Math.floor((x - MARGIN) / bandWidth));
        setHover(prev => (prev && prev.index === index && prev.y === y ? prev : { index, y }));
    };

    // recharts getTooltipTranslateXY: right/below the point, flipped when it
    // would leave the plot area, never left of / above it.
    const place = (coordinate: number, box: number, start: number, length: number) => {
        const positive = coordinate + TOOLTIP_OFFSET;
        const negative = coordinate - box - TOOLTIP_OFFSET;
        return positive + box > start + length ? Math.max(negative, start) : Math.max(positive, start);
    };

    let tooltipStyle: React.CSSProperties = { visibility: 'hidden', pointerEvents: 'none', position: 'absolute', top: 0, left: 0 };
    if (hover && tooltipBox.width > 0) {
        const tx = place(MARGIN + bandWidth * (hover.index + 0.5), tooltipBox.width, MARGIN, plotWidth);
        const ty = place(hover.y, tooltipBox.height, MARGIN, plotHeight);
        tooltipStyle = { ...tooltipStyle, visibility: 'visible', transition: 'transform 400ms', transform: `translate(${tx}px, ${ty}px)` };
    }

    return (
        <div
            ref={wrapperRef}
            className="w-full h-full"
            style={{ position: 'relative', cursor: 'default' }}
            onMouseMove={onPointerMove}
            onMouseLeave={() => setHover(null)}
        >
            <div ref={tooltipRef} style={tooltipStyle} aria-hidden={!hover}>
                <div style={{ margin: 0, padding: 10, backgroundColor: '#000000', border: '1px solid #ffffff30', whiteSpace: 'nowrap', fontFamily: 'Inter', fontSize: '10px' }}>
                    <p style={{ margin: 0 }}>{hover ? hover.index : ''}</p>
                    {hover && (
                        <ul style={{ padding: 0, margin: 0 }}>
                            <li style={{ display: 'block', paddingTop: 4, paddingBottom: 4, color: '#fff' }}>
                                <span>value</span>
                                <span> : </span>
                                <span>{formatValue(values[hover.index])}</span>
                            </li>
                        </ul>
                    )}
                </div>
            </div>
            {width > 0 && height > 0 && (
                <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '100%', display: 'block' }} role="img" aria-label={`Budget ${formatValue(budget)}, revenue ${formatValue(revenue)}`}>
                    {hover && (
                        <path
                            fill="#ffffff10"
                            d={`M ${MARGIN + bandWidth * hover.index},${MARGIN + 0.5} h ${bandWidth} v ${plotHeight - 1} h ${-bandWidth} Z`}
                        />
                    )}
                    {BARS.map((bar, index) => {
                        const d = barPath(index);
                        return d ? <path key={bar.key} d={d} fill={bar.color} stroke="transparent" /> : null;
                    })}
                </svg>
            )}
        </div>
    );
};

export default BudgetRevenueChart;
