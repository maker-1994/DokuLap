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
      } inline-flex items-center rounded-xl border border-[#DDE4F0] dark:border-[#243554] bg-white dark:bg-[#131D35] text-[#0F172A] dark:text-[#EEF2F9] hover:bg-[#EEF3FF] dark:hover:bg-[#1A2847] hover:border-[#1E40AF]/40 dark:hover:border-[#FB923C]/50 active:scale-95 transition-all whitespace-nowrap shrink-0 group ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#FB923C] transition-transform duration-300 group-hover:rotate-45" />
      ) : (
        <Moon className="w-4 h-4 text-[#1E40AF] transition-transform duration-300 group-hover:-rotate-12" />
      )}
      {showLabel && (
        <span className="text-xs font-semibold">{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
      )}
    </button>
  );
};
