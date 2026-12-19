import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Day switching on the home hero, following the common "click either half"
 * gallery pattern (a prev/next arrow that follows the pointer, e.g. the
 * Squarespace / Divi cursor-arrow slideshows):
 *
 * - Precise pointers (`(hover: hover) and (pointer: fine)`): each half of the
 *   hero is a switch zone. A round arrow button follows the pointer and grows
 *   and firms up as it nears that side's edge. A click anywhere in the half
 *   switches the day. Over links and buttons the circle shrinks away and the
 *   normal cursor returns, so it never steals their clicks.
 * - Touch: a horizontal swipe on the hero switches the day.
 * - Trackpad: a two-finger horizontal swipe switches one day per gesture
 *   (the momentum tail is ignored); vertical scrolling stays native.
 *
 * Motion follows apple-design / emil-design-eng: critically damped springs
 * (no overshoot) so the circle trails the pointer softly and can be
 * redirected at any moment; a press shrinks it slightly for feedback; with
 * prefers-reduced-motion it appears at full size and tracks without springs.
 */

interface HeroDayNavProps {
    heroRef: React.RefObject<HTMLElement | null>;
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
}

const INTERACTIVE = 'a, button, input, select, textarea, [role="button"], [data-cursor-ignore], [data-overlay]';
// Critically damped, ~0.2 s response for position, ~0.3 s for size (Apple: damping 1.0)
const FOLLOW = { stiffness: 1000, damping: 63, mass: 1 };
const GROW = { stiffness: 440, damping: 42, mass: 1 };
const SWIPE_MIN_PX = 60;
const WHEEL_MIN_PX = 50;
// A trackpad gesture (with its momentum) counts as over after this long without wheel events
const WHEEL_IDLE_MS = 180;

// eslint-disable-next-line react-refresh/only-export-components
export const usePreciseHover = () => {
    const query = '(hover: hover) and (pointer: fine)';
    const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
    useEffect(() => {
        const list = window.matchMedia(query);
        const onChange = () => setMatches(list.matches);
        list.addEventListener('change', onChange);
        return () => list.removeEventListener('change', onChange);
    }, []);
    return matches;
};

const HeroDayNav: React.FC<HeroDayNavProps> = ({ heroRef, canPrev, canNext, onPrev, onNext }) => {
    const precise = usePreciseHover();
    const reduceMotion = useReducedMotion();
    const [side, setSide] = useState<'prev' | 'next'>('prev');

    // Raw targets, set from pointer events
    const x = useMotionValue(-200);
    const y = useMotionValue(-200);
    const scale = useMotionValue(0.6);
    const opacity = useMotionValue(0);
    // Smoothed values for display
    const sx = useSpring(x, FOLLOW);
    const sy = useSpring(y, FOLLOW);
    const sScale = useSpring(scale, GROW);
    const sOpacity = useSpring(opacity, GROW);

    // Latest props for the listeners below (they are attached once)
    const latest = useRef({ canPrev, canNext, onPrev, onNext });
    useEffect(() => {
        latest.current = { canPrev, canNext, onPrev, onNext };
    });

    useEffect(() => {
        const hero = heroRef.current;
        if (!hero) return;
        let pressed = false;
        let lastPointerType = 'mouse';
        // A click that closes the calendar (or any overlay) must not also switch the day
        let overlayOpenAtDown = false;
        const overlayOpen = () => !!document.querySelector('[data-overlay]');
        let swipeStart: { x: number; y: number; time: number } | null = null;

        const zoneAt = (clientX: number, target: EventTarget | null) => {
            const rect = hero.getBoundingClientRect();
            const half = rect.width / 2;
            const localX = clientX - rect.left;
            const zone: 'prev' | 'next' = localX < half ? 'prev' : 'next';
            const overControl = overlayOpen() || (target instanceof Element && !!target.closest(INTERACTIVE));
            const allowed = zone === 'prev' ? latest.current.canPrev : latest.current.canNext;
            // 0 at the centre line, 1 at the edge of that half
            const reach = Math.min(1, Math.max(0, zone === 'prev' ? 1 - localX / half : (localX - half) / half));
            return { zone, active: allowed && !overControl, reach };
        };

        const show = (clientX: number, clientY: number, target: EventTarget | null) => {
            const { zone, active, reach } = zoneAt(clientX, target);
            setSide(zone);
            x.set(clientX);
            y.set(clientY);
            const eased = 1 - Math.pow(1 - reach, 2); // grows faster near the centre, settles at the edge
            scale.set(active ? (0.55 + 0.45 * eased) * (pressed ? 0.92 : 1) : 0.6);
            opacity.set(active ? 0.35 + 0.65 * eased : 0);
            hero.style.cursor = active ? 'none' : '';
        };

        const onMove = (e: PointerEvent) => {
            lastPointerType = e.pointerType;
            if (e.pointerType !== 'mouse') return;
            if (opacity.get() === 0 && sOpacity.get() < 0.01) {
                // First appearance: start at the pointer instead of flying in
                sx.jump(e.clientX);
                sy.jump(e.clientY);
            }
            show(e.clientX, e.clientY, e.target);
        };

        const onLeave = () => {
            opacity.set(0);
            scale.set(0.6);
            hero.style.cursor = '';
        };

        const onDown = (e: PointerEvent) => {
            lastPointerType = e.pointerType;
            overlayOpenAtDown = overlayOpen();
            if (e.pointerType === 'mouse') {
                pressed = true;
                show(e.clientX, e.clientY, e.target);
            } else {
                swipeStart = { x: e.clientX, y: e.clientY, time: e.timeStamp };
            }
        };

        const onUp = (e: PointerEvent) => {
            if (e.pointerType === 'mouse') {
                pressed = false;
                show(e.clientX, e.clientY, e.target);
                return;
            }
            const start = swipeStart;
            swipeStart = null;
            if (!start || e.timeStamp - start.time > 700) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            // Finger moves right: bring in the day on the left (earlier)
            if (dx > 0 && latest.current.canPrev) latest.current.onPrev();
            if (dx < 0 && latest.current.canNext) latest.current.onNext();
        };

        const onClick = (e: MouseEvent) => {
            if (!precise || lastPointerType !== 'mouse' || overlayOpenAtDown) return;
            const { zone, active } = zoneAt(e.clientX, e.target);
            if (!active) return;
            if (zone === 'prev') latest.current.onPrev();
            else latest.current.onNext();
        };

        let wheelSum = 0;
        let wheelLocked = false;
        let wheelIdle: ReturnType<typeof setTimeout> | undefined;
        // Chrome may stop letting us cancel wheel events mid-gesture, so the
        // browser's swipe-to-go-back is switched off at the root while the
        // hero is on screen (the standard way to stop it).
        const root = document.documentElement;
        const prevOverscroll = root.style.overscrollBehaviorX;
        root.style.overscrollBehaviorX = 'none';
        const onWheel = (e: WheelEvent) => {
            if (e.deltaX === 0 && e.deltaY === 0) return;
            if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || overlayOpen()) return;
            e.preventDefault(); // keep the browser's swipe-to-go-back from firing
            clearTimeout(wheelIdle);
            wheelIdle = setTimeout(() => { wheelSum = 0; wheelLocked = false; }, WHEEL_IDLE_MS);
            if (wheelLocked) return;
            wheelSum += e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
            if (Math.abs(wheelSum) < WHEEL_MIN_PX) return;
            wheelLocked = true;
            // Fingers move left (content scrolls right): bring in the later day, as on touch
            if (wheelSum > 0 && latest.current.canNext) latest.current.onNext();
            if (wheelSum < 0 && latest.current.canPrev) latest.current.onPrev();
        };

        hero.addEventListener('wheel', onWheel, { passive: false });
        hero.addEventListener('pointermove', onMove);
        hero.addEventListener('pointerleave', onLeave);
        hero.addEventListener('pointerdown', onDown);
        hero.addEventListener('pointerup', onUp);
        const onCancel = () => { swipeStart = null; pressed = false; };
        hero.addEventListener('pointercancel', onCancel);
        hero.addEventListener('click', onClick);
        return () => {
            clearTimeout(wheelIdle);
            root.style.overscrollBehaviorX = prevOverscroll;
            hero.removeEventListener('wheel', onWheel);
            hero.removeEventListener('pointermove', onMove);
            hero.removeEventListener('pointerleave', onLeave);
            hero.removeEventListener('pointerdown', onDown);
            hero.removeEventListener('pointerup', onUp);
            hero.removeEventListener('pointercancel', onCancel);
            hero.removeEventListener('click', onClick);
            hero.style.cursor = '';
        };
    }, [heroRef, precise, x, y, scale, opacity, sx, sy, sOpacity]);

    if (!precise) return null;

    const Icon = side === 'prev' ? ChevronLeft : ChevronRight;
    return (
        <motion.div
            aria-hidden
            className="fixed left-0 top-0 -ml-8 -mt-8 z-40 w-16 h-16 rounded-full border border-white/10 bg-black/30 backdrop-blur-xl text-white shadow-lg flex items-center justify-center pointer-events-none"
            style={reduceMotion
                ? { x, y, scale: 1, opacity: opacity }
                : { x: sx, y: sy, scale: sScale, opacity: sOpacity }}
        >
            <Icon className="h-6 w-6" strokeWidth={1.5} />
        </motion.div>
    );
};

export default HeroDayNav;
