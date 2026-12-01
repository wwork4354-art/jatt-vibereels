import React, { useRef } from 'react';
import { Check, Palette } from 'lucide-react';
import { isLightHexColor, WORLD_THEME_PALETTE } from '../lib/appTheme';

interface ThemeWorldColorPanelProps {
  activeTheme: string;
  customHex: string;
  onChangeCustomHex: (hex: string) => void;
  onApplyCustomHex: (hex: string) => void;
  onPickWorldSwatch: (hex: string, name: string) => void;
  swatchBorderClass: (hex: string) => string;
}

export const ThemeWorldColorPanel: React.FC<ThemeWorldColorPanelProps> = ({
  activeTheme,
  customHex,
  onChangeCustomHex,
  onApplyCustomHex,
  onPickWorldSwatch,
  swatchBorderClass,
}) => {
  const colorInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="pt-1 border-t border-neutral-800 space-y-2.5 [transform:translate3d(0,0,0)]">
      {/* Native Rainbow Full-Spectrum Color Picker */}
      <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-neutral-900 border border-neutral-800">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => colorInputRef.current?.click()}
            style={{
              background:
                'conic-gradient(#ff0000, #ffea00, #00e676, #00e5ff, #0055ff, #d500f9, #ff0000)',
            }}
            className="relative w-7 h-7 rounded-full p-0.5 shrink-0 cursor-pointer border border-white/40"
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
              onChange={(e) => onChangeCustomHex(e.target.value.toUpperCase())}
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
          onClick={() => onApplyCustomHex(customHex)}
          className="px-2.5 py-1 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-[10px] font-black shrink-0 cursor-pointer"
        >
          Apply
        </button>
      </div>

      {/* 24-Color Global Palette */}
      <div className="grid grid-cols-6 gap-1.5">
        {WORLD_THEME_PALETTE.map((swatch) => {
          const isSelected =
            activeTheme === 'custom' && customHex.toUpperCase() === swatch.hex.toUpperCase();
          const lightSwatch = isLightHexColor(swatch.hex);
          return (
            <button
              key={swatch.hex}
              type="button"
              title={`${swatch.name} (${swatch.hex})`}
              aria-label={`Apply ${swatch.name} theme`}
              onClick={() => onPickWorldSwatch(swatch.hex, swatch.name)}
              style={{
                backgroundColor: swatch.hex,
                outline: isSelected ? '2px solid #ffffff' : undefined,
                outlineOffset: isSelected ? '1px' : undefined,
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
  );
};
