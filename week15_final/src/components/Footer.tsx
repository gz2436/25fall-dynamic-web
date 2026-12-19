import React from 'react';
import { Link } from 'react-router-dom';

const Footer: React.FC = () => {
    return (
        <footer className="bg-[#080808] text-white/62 py-24 border-t border-white/10 font-sans text-xs">
            <div className="max-w-[1920px] mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-4 gap-12">

                {/* Col 1: Brand */}
                <div className="space-y-4">
                    <div className="flex items-baseline gap-3">
                        <Link
                            to="/"
                            state={{ resetScroll: true }}
                            className="text-white font-bold uppercase tracking-[0.06em] cursor-pointer hover:opacity-70 transition-opacity block text-base font-mono"
                        >
                            DAILY_FILM
                        </Link>
                        {/* Interactive Version Link - Placed after Brand */}
                        <Link to="/about#protocol" className="hover:opacity-80 transition-opacity">
                            <span className="inline-block px-1.5 py-0.5 border border-white/20 rounded text-[12px] uppercase tracking-wider text-white/62 hover:text-white hover:border-white transition-colors cursor-pointer font-mono">
                                v3.0
                            </span>
                        </Link>
                    </div>
                    <div className="leading-relaxed text-white/60 text-sm">
                        <p>Experimental cinema archive.</p>
                        <p>Est. 2025. New York, NY.</p>
                        <p className="text-white/62">© 2025 Daily_Film.</p>
                    </div>
                </div>

                {/* Col 2: Navigation */}
                <div className="space-y-4">
                    <h3 className="text-white font-bold uppercase tracking-[0.06em] font-mono">Navigation</h3>
                    <ul className="space-y-2 text-white/60">
                        <li><Link to="/about" className="block hover:text-white transition-colors">ABOUT</Link></li>
                    </ul>
                </div>


            </div>
        </footer >
    );
};

export default Footer;
