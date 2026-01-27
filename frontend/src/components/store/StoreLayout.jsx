import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import StoreNavbar from './StoreNavbar';
import StoreFooter from './StoreFooter';
import { useTheme } from '../../context/ThemeContext';

const pageVariants = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -20 }
};

const pageTransition = {
  type: "tween",
  ease: "easeInOut",
  duration: 0.3
};

const StoreLayout = ({ children }) => {
  const location = useLocation();
  const { theme } = useTheme();

  return (
    <div className={`min-h-screen flex flex-col ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      <StoreNavbar />
      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          initial="initial"
          animate="animate"
          exit="exit"
          variants={pageVariants}
          transition={pageTransition}
          className="flex-1"
        >
          {children}
        </motion.main>
      </AnimatePresence>
      <StoreFooter />
    </div>
  );
};

export default StoreLayout;
