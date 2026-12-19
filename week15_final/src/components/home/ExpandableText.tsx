import React, { useState, useEffect } from 'react';

const TypewriterText = ({ text }: { text: string }) => {
    const [displayedText, setDisplayedText] = useState('');
    const [isComplete, setIsComplete] = useState(false);

    useEffect(() => {
        setDisplayedText('');
        setIsComplete(false);
        let i = 0;
        const speed = 15; // ms per char

        const timer = setInterval(() => {
            if (i < text.length) {
                // Slice instead of appending: the updater used to run after
                // i++ and read the next index, dropping the 2nd character.
                i++;
                setDisplayedText(text.slice(0, i));
            } else {
                clearInterval(timer);
                setIsComplete(true);
            }
        }, speed);

        return () => clearInterval(timer);
    }, [text]);

    return (
        <span className="relative inline-block w-full">
            {/* Invisible Phantom Text to hold layout height */}
            <span className="opacity-0 select-none pointer-events-none">{text}</span>

            {/* Visible Typewriter Text overlay */}
            <span className="absolute top-0 left-0 w-full h-full">
                {displayedText}
                {!isComplete && <span className="animate-pulse inline-block w-2 h-4 bg-[#00ff41] ml-1 align-middle" />}
            </span>
        </span>
    );
};

interface ExpandableSectionProps {
    text: string;
}

const ExpandableSection: React.FC<ExpandableSectionProps> = ({ text }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    // Threshold for "Too Long" - e.g., 300 chars
    const isLong = text.length > 300;

    return (
        <div>
            <div
                className={`relative transition-all duration-500 ease-in-out overflow-hidden ${isExpanded ? 'max-h-[1000px]' : 'max-h-[160px]'}`}
                style={{
                    maskImage: !isExpanded && isLong ? 'linear-gradient(to bottom, black 50%, transparent 100%)' : 'none',
                    WebkitMaskImage: !isExpanded && isLong ? 'linear-gradient(to bottom, black 50%, transparent 100%)' : 'none'
                }}
            >
                <p className="font-sans text-[17px] md:text-[18px] leading-[1.6] tracking-normal text-left max-w-[65ch] text-white/88 mb-4">
                    <TypewriterText text={text} />
                </p>
            </div>
            {isLong && (
                <button
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="text-[12px] uppercase font-bold tracking-[0.06em] text-[#00ff41] hover:text-white flex items-center gap-2 mt-2 select-none ml-auto font-mono"
                >
                    {isExpanded ? 'COLLAPSE [-]' : 'READ_FULL_DOSSIER [+]'}
                </button>
            )}
        </div>
    );
};

export default ExpandableSection;
