import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from '@studio-freight/lenis';

// Scroll to top on route change
export const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};

// Lenis smooth scroll provider - ULTRA SMOOTH settings
export const useLenis = () => {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 3.0,              // Very long duration for butter smooth
      easing: (t) => 1 - Math.pow(1 - t, 5), // Quintic easing - very smooth
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.5,       // Much slower wheel for smoothness
      touchMultiplier: 1.2,
      infinite: false,
      lerp: 0.04,                 // Ultra low lerp = maximum smoothness
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }

    requestAnimationFrame(raf);

    // Make lenis available globally
    window.lenis = lenis;

    return () => {
      lenis.destroy();
      window.lenis = null;
    };
  }, []);
};

export default ScrollToTop;
