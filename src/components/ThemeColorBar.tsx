import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Palette, Plus } from 'lucide-react';
import {
  APP_THEME_OPTIONS,
  AppThemeId,
  isLightHexColor,
  useAppTheme,
  WORLD_THEME_PALETTE,
} from '../lib/appTheme';

interface ThemeColorBarProps {
  variant?: 'mobile' | 'desktop';
  onThemeChanged?: (themeLabel: string) => void;
}

const ThemeColorBarComponent: React.FC<ThemeColorBarProps> = ({
  variant = 'mobile',
  onThemeChanged,
}) => {
  const [activeTheme, setActiveTheme, customHex, setCustomHex] = useAppTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [showWorldColors, setShowWorldColors] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 48, left: 12 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);

  const activePreset = APP_THEME_OPTIONS.find((opt) => opt.id === activeTheme);
  const activeSwatchHex =
    activeTheme === 'custom' ? customHex : activePreset?.swatchHex || '#000000';
  const activeLabel =
    activeTheme === 'custom' ? customHex : activePreset?.label || 'Black';

  const getMenuWidth = (expandedWorld: boolean) => {
    const base = expandedWorld ? 286 : variant === 'desktop' ? 256 : 250;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 375;
    return Math.min(base, viewportW - 16);
  };

  const updatePopoverPosition = (expandedWorld = showWorldColors) => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = getMenuWidth(expandedWorld);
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
        updatePopoverPosition(showWorldColors);
      }
      return next;
    });
  };

  const handlePickPreset = (id: Exclude<AppThemeId, 'custom'>, label: string) => {
    setActiveTheme(id);
    setIsOpen(false);
    onThemeChanged?.(`${label} theme applied`);
  };

  const handlePickWorldSwatch = (hex: string, name: string) => {
    setCustomHex(hex);
    setIsOpen(false);
    onThemeChanged?.(`${name} (${hex}) theme applied`);
  };

  const handleSpectrumChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value.toUpperCase();
    setCustomHex(hex);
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
      updatePopoverPosition(showWorldColors);
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, variant, showWorldColors]);

  const swatchBorderClass = (hex: string) =>
    hex.toUpperCase() === '#000000'
      ? 'border-neutral-500'
      : isLightHexColor(hex)
      ? 'border-slate-500'
      : 'border-white/40';

  const menuWidth = getMenuWidth(showWorldColors);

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
        aria-label={`Theme: ${activeLabel}. Open color switcher`}
        title={`Current theme: ${activeLabel}`}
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
          style={{ backgroundColor: activeSwatchHex }}
          className={`w-2.5 h-2.5 rounded-full shrink-0 border ${swatchBorderClass(
            activeSwatchHex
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
            width: `${menuWidth}px`,
          }}
          className="fixed z-[90] rounded-2xl bg-[#0e0e14]/95 backdrop-blur-xl border border-neutral-700/90 shadow-2xl shadow-black/80 p-2.5 space-y-2.5 max-h-[78vh] overflow-y-auto no-scrollbar text-white"
        >
          {/* 8 Deep & Bold Presets */}
          <div className="grid grid-cols-4 gap-1.5">
            {APP_THEME_OPTIONS.map((opt) => {
              const selected = activeTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => handlePickPreset(opt.id, opt.label)}
                  className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                    selected
                      ? 'bg-white/15 border-pink-400 text-white shadow-sm'
                      : 'bg-neutral-900/90 hover:bg-neutral-800 border-neutral-800 text-neutral-300 hover:text-white'
                  }`}
                >
                  <span
                    style={{
                      backgroundColor: opt.swatchHex,
                      boxShadow: selected
                        ? `0 0 0 2px #0e0e14, 0 0 0 3.5px ${opt.ringHex}`
                        : undefined,
                    }}
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${swatchBorderClass(
                      opt.swatchHex
                    )}`}
                  >
                    {selected && (
                      <Check
                        className={`w-2.5 h-2.5 stroke-[3] ${
                          opt.isLight ? 'text-black' : 'text-white'
                        }`}
                      />
                    )}
                  </span>
                  <span className="truncate max-w-full leading-none">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Expandable Full-Spectrum World Color Picker Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !showWorldColors;
              setShowWorldColors(next);
              updatePopoverPosition(next);
            }}
            className="w-full py-1.5 px-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 text-[10px] font-black text-neutral-200 hover:text-white flex items-center justify-between gap-1.5 cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Plus className="w-3 h-3 text-pink-400 shrink-0" />
              <span className="truncate">More Colors / Custom World Color (+)</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${
                showWorldColors ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showWorldColors && (
            <div className="pt-1 border-t border-neutral-800 space-y-2.5">
              {/* Native Rainbow Full-Spectrum Color Picker */}
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-neutral-900/90 border border-neutral-800">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => colorInputRef.current?.click()}
                    style={{
                      background:
                        'conic-gradient(#ff0000, #ffea00, #00e676, #00e5ff, #0055ff, #d500f9, #ff0000)',
                    }}
                    className="relative w-7 h-7 rounded-full p-0.5 shrink-0 cursor-pointer border border-white/40 shadow-sm"
                    title="Open Full Spectrum Color Wheel"
                  >
                    <span
                      style={{ backgroundColor: customHex }}
                      className="block w-full h-full rounded-full border border-black/30"
                    />
                    <input
                      ref={colorInputRef}
                      type="color"
                      value={customHex}
                      onChange={handleSpectrumChange}
                      aria-label="Pick any custom color in the world"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </button>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-white flex items-center gap-1 truncate">
                      <Palette className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span>Any World Color</span>
                    </p>
                    <p className="text-[9px] text-neutral-400 font-mono uppercase">
                      {activeTheme === 'custom' ? customHex : 'Pick custom hex'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCustomHex(customHex);
                    setIsOpen(false);
                    onThemeChanged?.(`Custom color ${customHex} applied`);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-[10px] font-black shrink-0 cursor-pointer"
                >
                  Apply
                </button>
              </div>

              {/* 24-Color Global Palette */}
              <div className="grid grid-cols-6 gap-1.5">
                {WORLD_THEME_PALETTE.map((swatch) => {
                  const isSelected =
                    activeTheme === 'custom' &&
                    customHex.toUpperCase() === swatch.hex.toUpperCase();
                  const lightSwatch = isLightHexColor(swatch.hex);
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={`${swatch.name} (${swatch.hex})`}
                      aria-label={`Apply ${swatch.name} theme`}
                      onClick={() => handlePickWorldSwatch(swatch.hex, swatch.name)}
                      style={{
                        backgroundColor: swatch.hex,
                        boxShadow: isSelected
                          ? '0 0 0 2px #0e0e14, 0 0 0 3.5px #ffffff'
                          : undefined,
                      }}
                      className={`h-7 rounded-lg border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${swatchBorderClass(
                        swatch.hex
                      )}`}
                    >
                      {isSelected && (
                        <Check
                          className={`w-3.5 h-3.5 stroke-[3] ${
                            lightSwatch ? 'text-black' : 'text-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const ThemeColorBar = React.memo(ThemeColorBarComponent);
