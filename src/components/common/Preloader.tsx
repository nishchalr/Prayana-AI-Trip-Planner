import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { CompassLoader } from './CompassLoader';
import { usePrayana } from '../../context/PrayanaContext';

interface PreloaderProps {
  onStartExit: () => void;
  onComplete?: () => void;
}

export const Preloader: React.FC<PreloaderProps> = ({ onStartExit }) => {
  const { theme } = usePrayana();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onStartExit();
    }, 1350);
    return () => window.clearTimeout(timer);
  }, [onStartExit]);

  return (
    <motion.div
      initial={{ y: '0%' }}
      exit={{ y: '-100%', transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } }}
      style={{ willChange: 'transform' }}
      onClick={onStartExit}
      className="fixed inset-0 z-[100] w-screen h-screen cursor-pointer overflow-hidden"
    >
      <CompassLoader
        theme={theme}
        variant="fullscreen"
        statusText="Loading your trips & maps..."
      />
    </motion.div>
  );
};
