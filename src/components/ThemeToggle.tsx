import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  theme: 'light' | 'dark';
  onToggle: () => void;
  showLabel?: boolean;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  onToggle,
  showLabel = false,
  className = '',
}) => {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Beralih ke tema terang' : 'Beralih ke tema gelap'}
      title={isDark ? 'Mode Terang' : 'Mode Gelap'}
      className={`min-h-[40px] ${
        showLabel ? 'px-3.5 gap-2' : 'min-w-[40px] justify-center'
      } inline-flex items-center rounded-xl border border-[#DFE6E2] dark:border-[#24342E] bg-white dark:bg-[#141F1B] text-[#12201A] dark:text-[#DCE8E2] hover:bg-[#F5F7F6] dark:hover:bg-[#1B2A24] transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#FBBF24]" />
      ) : (
        <Moon className="w-4 h-4 text-[#0F5C4D]" />
      )}
      {showLabel && (
        <span className="text-xs font-semibold">{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
      )}
    </button>
  );
};
