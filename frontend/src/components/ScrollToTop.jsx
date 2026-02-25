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

// Lenis smooth scroll provider - Responsive and fast settings
export const useLenis = () => {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.0,              // Quick and responsive
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // Expo easing - fast start
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 1.2,       // Faster wheel scrolling
      touchMultiplier: 1.5,
      infinite: false,
      lerp: 0.1,                  // Responsive lerp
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
