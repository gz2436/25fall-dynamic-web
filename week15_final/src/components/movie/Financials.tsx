import React from 'react';
import { DollarSign } from 'lucide-react';
import { Movie } from '../../types/tmdb';
import BudgetRevenueChart from './BudgetRevenueChart';

interface FinancialsProps {
    movie: Movie;
}

const Financials: React.FC<FinancialsProps> = ({ movie }) => {
    const budget = movie.budget || 0;
    const revenue = movie.revenue || 0;

    const formatCurrency = (value: number) => {
        if (!value) return 'N/A';
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
    };

    return (
        <div className="px-10 py-6 md:p-12 border-r border-white/10 flex flex-col h-full">
            <h3 className="text-xs uppercase tracking-[0.06em] text-white/62 mb-6 font-mono flex items-center gap-2">
                <DollarSign className="hidden md:block h-4 w-4" /> // FINANCIAL_METRICS
            </h3>

            {/* Mobile: Row Layout (Chart Left, Data Right) */}
            <div className="flex flex-row gap-4 md:gap-8 flex-1 items-center md:items-stretch">
                {/* Chart (Fixed small width on mobile) */}
                <div className="w-24 h-24 md:w-48 md:h-48 border border-white/10 bg-white/5 p-1 md:p-2 shrink-0 relative">
                    <BudgetRevenueChart budget={budget} revenue={revenue} formatValue={formatCurrency} />
                </div>

                {/* Data Points (Right) */}
                <div className="flex flex-col justify-between py-1 text-right flex-1 min-w-0">
                    {/* Top: Popularity & Vote */}
                    <div className="space-y-1 md:space-y-2 w-full mb-auto">
                        <div className="flex justify-between md:justify-end items-center md:items-baseline gap-2">
                            <span className="text-[12px] md:text-[12px] text-white/62 uppercase tracking-wider font-mono">POPULARITY</span>
                            <span className="text-[12px] md:text-xs font-sans font-bold">{movie.popularity?.toFixed(0)}</span>
                        </div>
                        <div className="flex justify-between md:justify-end items-center md:items-baseline gap-2">
                            <span className="text-[12px] md:text-[12px] text-white/62 uppercase tracking-wider font-mono">VOTE_COUNT</span>
                            <span className="text-[12px] md:text-xs font-sans font-bold">{movie.vote_count}</span>
                        </div>
                    </div>

                    {/* Bottom: Budget, Revenue, ROI */}
                    <div className="space-y-1 md:space-y-2 w-full mt-2">
                        <div className="flex justify-between md:justify-end items-center md:items-baseline gap-2 border-b border-white/10 pb-0.5">
                            <span className="text-[12px] md:text-[12px] text-white/62 uppercase tracking-wider font-mono">BUDGET</span>
                            <span className="text-[12px] md:text-xs font-sans font-bold truncate">{formatCurrency(movie.budget)}</span>
                        </div>
                        <div className="flex justify-between md:justify-end items-center md:items-baseline gap-2 border-b border-white/10 pb-0.5">
                            <span className="text-[12px] md:text-[12px] text-white/62 uppercase tracking-wider font-mono">REVENUE</span>
                            <span className="text-[12px] md:text-xs font-sans font-bold truncate">{formatCurrency(movie.revenue)}</span>
                        </div>
                        <div className="flex justify-between md:justify-end items-center md:items-baseline gap-2 border-b border-white/10 pb-0.5">
                            <span className="text-[12px] md:text-[12px] text-white/62 uppercase tracking-wider font-mono">ROI</span>
                            <span className="text-[12px] md:text-xs font-sans font-bold text-emerald-500">
                                {movie.budget > 0 && movie.revenue > 0 ? ((movie.revenue - movie.budget) / movie.budget * 100).toFixed(1) + '%' : 'N/A'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Financials;
