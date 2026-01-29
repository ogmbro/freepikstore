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

// Lenis smooth scroll provider - Ultra smooth settings
export const useLenis = () => {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 2.0,              // Longer duration = smoother feel
      easing: (t) => 1 - Math.pow(1 - t, 4), // Smoother easing curve
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.8,       // Slower wheel = smoother
      touchMultiplier: 1.5,
      infinite: false,
      lerp: 0.08,                 // Lower lerp = ultra smooth (0.1 default, 0.05-0.1 for smooth)
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }

    requestAnimationFrame(raf);

    // Make lenis available globally for programmatic scrolling
    window.lenis = lenis;

    return () => {
      lenis.destroy();
      window.lenis = null;
    };
  }, []);
};

export default ScrollToTop;
