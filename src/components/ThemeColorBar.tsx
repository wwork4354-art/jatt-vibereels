import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { APP_THEME_OPTIONS, AppThemeId, useAppTheme } from '../lib/appTheme';

interface ThemeColorBarProps {
  variant?: 'mobile' | 'desktop';
  onThemeChanged?: (themeLabel: string) => void;
}

const ThemeColorBarComponent: React.FC<ThemeColorBarProps> = ({
  variant = 'mobile',
  onThemeChanged,
}) => {
  const [activeTheme, setActiveTheme] = useAppTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 48, left: 12 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const activeOption =
    APP_THEME_OPTIONS.find((opt) => opt.id === activeTheme) || APP_THEME_OPTIONS[0];

  const updatePopoverPosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = variant === 'desktop' ? 248 : 244;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 375;
    const clampedLeft = Math.max(
      8,
      Math.min(viewportW - menuWidth - 8, rect.left + rect.width / 2 - menuWidth / 2)
    );
    setMenuPos({
      top: Math.round(rect.bottom + 6),
      left: Math.round(clampedLeft),
    });
  };

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        updatePopoverPosition();
      }
      return next;
    });
  };

  const handlePick = (id: AppThemeId, label: string) => {
    setActiveTheme(id);
    setIsOpen(false);
    onThemeChanged?.(`${label} theme applied`);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleResize = () => {
      updatePopoverPosition();
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, variant]);

  const swatchBorderClass = (id: AppThemeId) =>
    id === 'black'
      ? 'border-neutral-500'
      : id === 'white'
      ? 'border-slate-400'
      : 'border-white/40';

  return (
    <div
      ref={containerRef}
      className={
        variant === 'mobile'
          ? 'w-full flex items-center justify-center py-0.5'
          : 'relative inline-flex items-center shrink-0'
      }
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`Theme: ${activeOption.label}. Open color switcher`}
        title={`Current theme: ${activeOption.label}`}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-colors cursor-pointer shrink-0 ${
          variant === 'desktop'
            ? 'px-2.5 py-1 text-[11px] font-black'
            : 'px-2.5 py-0.5 text-[10px] font-black'
        } ${
          isOpen
            ? 'bg-neutral-800 border-pink-400/70 text-white shadow-sm'
            : 'bg-neutral-900/90 hover:bg-neutral-800 border-neutral-700/80 text-neutral-200'
        }`}
      >
        <span
          style={{ backgroundColor: activeOption.swatchHex }}
          className={`w-2.5 h-2.5 rounded-full shrink-0 border ${swatchBorderClass(
            activeOption.id
          )}`}
          aria-hidden="true"
        />
        <span className="uppercase tracking-wider">Theme</span>
        <ChevronDown
          className={`w-3 h-3 text-neutral-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-white' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Select App Theme Color"
          style={{
            top: `${menuPos.top}px`,
            left: `${menuPos.left}px`,
            width: variant === 'desktop' ? '248px' : '244px',
          }}
          className="fixed z-[90] rounded-2xl bg-[#111118]/95 backdrop-blur-xl border border-neutral-700/90 shadow-2xl shadow-black/70 p-2"
        >
          <div className="grid grid-cols-4 gap-1.5">
            {APP_THEME_OPTIONS.map((opt) => {
              const selected = activeTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => handlePick(opt.id, opt.label)}
                  className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                    selected
                      ? 'bg-white/15 border-pink-400 text-white shadow-sm'
                      : 'bg-neutral-900/80 hover:bg-neutral-800 border-neutral-800 text-neutral-300 hover:text-white'
                  }`}
                >
                  <span
                    style={{
                      backgroundColor: opt.swatchHex,
                      boxShadow: selected ? `0 0 0 2px #111118, 0 0 0 3.5px ${opt.ringHex}` : undefined,
                    }}
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${swatchBorderClass(
                      opt.id
                    )}`}
                  >
                    {selected && (
                      <Check
                        className={`w-2.5 h-2.5 stroke-[3] ${
                          opt.id === 'white' || opt.id === 'yellow'
                            ? 'text-black'
                            : 'text-white'
                        }`}
                      />
                    )}
                  </span>
                  <span className="truncate max-w-full leading-none">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const ThemeColorBar = React.memo(ThemeColorBarComponent);
