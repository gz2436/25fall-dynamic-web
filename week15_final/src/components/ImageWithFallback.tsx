import React, { useState } from 'react';

interface ImageWithFallbackProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
    src?: string | null;
    alt: string;
    className?: string;
    fallbackText?: string;
    mobileSrc?: string | null;
    desktopSrc?: string | null;
    /** Optional srcset for wide screens (with `sizes`), e.g. '... 1280w, ... 3840w'. */
    desktopSrcSet?: string;
    fallbackSrc?: string;
}

const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
    src,
    alt,
    className,
    fallbackText: _fallbackText, // accepted for callers; the fallback always shows the site name
    loading = "lazy",
    mobileSrc,
    desktopSrc,
    desktopSrcSet,
    sizes,
    ...props
}) => {
    const [error, setError] = useState(false);

    const imgSrc = desktopSrc || src;

    if (error || !imgSrc) {
        return (
            <div className={`flex items-center justify-center bg-neutral-900 border border-white/10 ${className}`}>
                <div className="border border-white/20 px-2 py-1 bg-[#080808]/20 backdrop-blur-md">
                    <span className="text-[12px] font-mono uppercase tracking-[0.06em] text-white/62 text-center block leading-none font-bold">
                        DAILY_FILM
                    </span>
                </div>
            </div>
        );
    }

    // Sanitize for DOM (img tag doesn't like null)
    const safeMobileSrc = mobileSrc || undefined;
    const safeSrc = (desktopSrc || src) || undefined;

    if (mobileSrc) {
        return (
            <picture className={className}>
                <source media="(max-width: 767px)" srcSet={safeMobileSrc} />
                <source media="(min-width: 768px)" srcSet={desktopSrcSet || safeSrc} sizes={desktopSrcSet ? sizes : undefined} />
                <img
                    src={safeSrc}
                    alt={alt}
                    className={className}
                    onError={() => setError(true)}
                    loading={loading}
                    {...props}
                />
            </picture>
        );
    }

    return (
        <img
            src={safeSrc}
            alt={alt}
            className={className}
            onError={() => setError(true)}
            loading={loading}
            {...props}
        />
    );
};

export default ImageWithFallback;
