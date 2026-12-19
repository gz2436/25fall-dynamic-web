import React from 'react';
import { Aperture, Calendar, Infinity as InfinityIcon } from 'lucide-react';
import { motion } from 'framer-motion';

const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } }
} as const;

const barVariants = {
    hidden: { width: 0 },
    show: { width: "100%", transition: { duration: 1, ease: "circOut", delay: 0.5 } }
} as const;

// Glitch/Flicker for icons
const iconVariants = {
    hidden: { opacity: 0, scale: 0.8 },
    show: {
        opacity: 1,
        scale: 1,
        transition: { type: "spring" as const, stiffness: 200 }
    },
    hover: {
        opacity: [1, 0.5, 1, 0.8, 0.2, 1],
        x: [0, -2, 2, -1, 0],
        transition: { duration: 0.5 }
    }
};

/** How the daily film is picked (formerly the /manifesto page). */
const Protocol: React.FC = () => (
    <>
        {/* Title Section */}
        <motion.section variants={itemVariants} className="space-y-6 md:space-y-8 border-b border-white/20 pb-8 md:pb-12 text-left">
            <h2 className="text-[clamp(2.5rem,7vw,6rem)] font-black uppercase  leading-none font-sans tracking-[-0.03em]">
                Protocol<br />V3.0
            </h2>
            <div className="flex flex-col md:flex-row gap-8 md:items-end justify-between">
                <p className="text-lg md:text-xl text-white/60 max-w-2xl leading-relaxed">
                    One film a day, picked by the day's theme and a fixed rotation, so the same film does not come back within a month.
                </p>
                <div className="text-xs font-mono text-white/62 uppercase tracking-[0.06em]">
                    UPDATED // 2026.12
                </div>
            </div>
        </motion.section>

        {/* Dimensions Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-16">

            {/* Dimension 2: Thematic Schedule */}
            <motion.div variants={itemVariants} className="space-y-4 group">
                <div className="text-[12px] uppercase tracking-[0.06em] text-white/62 mb-2 group-hover:text-white transition-colors font-mono">Tier_01_Context</div>
                <h2 className="text-xl font-bold uppercase flex items-center gap-2 mb-2 font-sans tracking-[-0.03em]">
                    <motion.div variants={iconVariants} whileHover="hover">
                        <Calendar className="h-5 w-5" />
                    </motion.div>
                    Thematic Resonance
                </h2>
                <p className="text-white/60 text-sm leading-relaxed mb-4">
                    Every day serves a specific curatorial purpose. From "Critics' Choice Mondays" to "Pop Culture Fridays", the vibe shifts to match the human weekly cycle.
                </p>
                <div className="bg-white/5 p-4 border border-white/10 font-sans text-xs space-y-2 group-hover:bg-white/10 transition-colors">
                    <div className="flex justify-between">
                        <span className="text-white/62">VIBE_SHIFT</span>
                        <span>DAILY</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-white/62">VARIANCE</span>
                        <span className="text-blue-400">HIGH</span>
                    </div>
                    <div className="w-full h-1 bg-white/10 mt-2 flex overflow-hidden">
                        <motion.div initial={{ width: 0 }} animate={{ width: "14.28%" }} transition={{ duration: 0.5, delay: 0.6 }} className="h-full bg-white/20"></motion.div>
                        <motion.div initial={{ width: 0 }} animate={{ width: "14.28%" }} transition={{ duration: 0.5, delay: 0.7 }} className="h-full bg-white/40"></motion.div>
                        <motion.div initial={{ width: 0 }} animate={{ width: "14.28%" }} transition={{ duration: 0.5, delay: 0.8 }} className="h-full bg-white/60"></motion.div>
                        <motion.div initial={{ width: 0 }} animate={{ width: "14.28%" }} transition={{ duration: 0.5, delay: 0.9 }} className="h-full bg-white/80"></motion.div>
                        <motion.div initial={{ width: 0 }} animate={{ width: "42.8%" }} transition={{ duration: 0.5, delay: 1.0 }} className="h-full bg-white"></motion.div>
                    </div>
                </div>
            </motion.div>

            {/* Dimension 3: Infinite Permutation */}
            <motion.div variants={itemVariants} className="space-y-4 group">
                <div className="text-[12px] uppercase tracking-[0.06em] text-white/62 mb-2 group-hover:text-white transition-colors font-mono">Tier_02_Math</div>
                <h2 className="text-xl font-bold uppercase flex items-center gap-2 mb-2 font-sans tracking-[-0.03em]">
                    <motion.div variants={iconVariants} whileHover="hover">
                        <InfinityIcon className="h-5 w-5" />
                    </motion.div>
                    The Infinite Loop
                </h2>
                <p className="text-white/60 text-sm leading-relaxed mb-4">
                    Each weekday theme draws from up to 1,000 films and steps through them in a fixed order. Every film belongs to one theme, so no film shows twice within 30 days. No randomness.
                </p>
                <div className="bg-white/5 p-4 border border-white/10 font-sans text-xs space-y-2 group-hover:bg-white/10 transition-colors">
                    <div className="flex justify-between">
                        <span className="text-white/62">REPEAT_WINDOW</span>
                        <span>&gt; 30 DAYS</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-white/62">CYCLE_LENGTH</span>
                        <span className="text-white">&gt; 4 YEARS</span>
                    </div>
                    <div className="w-full h-1 bg-white/10 mt-2 overflow-hidden">
                        <motion.div variants={barVariants} className="h-full w-full bg-gradient-to-r from-white/20 to-white" />
                    </div>
                </div>
            </motion.div>

            {/* Dimension 4: Quality Control */}
            <motion.div variants={itemVariants} className="space-y-4 group">
                <div className="text-[12px] uppercase tracking-[0.06em] text-white/62 mb-2 group-hover:text-white transition-colors font-mono">Tier_03_Filter</div>
                <h2 className="text-xl font-bold uppercase flex items-center gap-2 mb-2 font-sans tracking-[-0.03em]">
                    <motion.div variants={iconVariants} whileHover="hover">
                        <Aperture className="h-5 w-5" />
                    </motion.div>
                    Signal-to-Noise
                </h2>
                <p className="text-white/60 text-sm leading-relaxed mb-4">
                    The database is vast, but our filter is strict. We mandate minimum vote counts and popularity thresholds to ensure only culturally significant works enter the archive.
                </p>
                <div className="bg-white/5 p-4 border border-white/10 font-sans text-xs space-y-2 group-hover:bg-white/10 transition-colors">
                    <div className="flex justify-between">
                        <span className="text-white/62">JUNK_FILTER</span>
                        <span>ACTIVE</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-white/62">MIN_VOTES</span>
                        <span className="text-yellow-400">100-3000</span>
                    </div>
                    <div className="w-full h-1 bg-white/10 mt-2 overflow-hidden">
                        <motion.div variants={barVariants} className="h-full bg-white" />
                    </div>
                </div>
            </motion.div>

        </div>

    </>
);

export default Protocol;
