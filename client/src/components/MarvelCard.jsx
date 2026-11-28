import React, { useState } from 'react';
import { Shield, Zap, Flame, Crown, Sparkles, Crosshair, Cpu, Trees, Eye } from 'lucide-react';

const ICON_MAP = {
  'iron-man': Cpu,
  'captain-america': Shield,
  thor: Zap,
  hulk: Flame,
  'doctor-strange': Eye,
  'spider-man': Crosshair,
  groot: Trees,
  'wanda-maximoff': Sparkles,
  ultron: Cpu,
  thanos: Crown
};

export default function MarvelCard({
  card,
  selected = false,
  disabled = false,
  isMatchingSet = false,
  onClick
}) {
  const [imgError, setImgError] = useState(false);
  const Icon = ICON_MAP[card.characterId] || Shield;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        '--c1': card.primaryColor,
        '--c2': card.secondaryColor
      }}
      className={`animate-card-deal group relative w-36 sm:w-44 h-56 sm:h-64 rounded-2xl p-1 text-left transition-all duration-200 select-none ${
        selected
          ? '-translate-y-4 ring-4 ring-marvel-gold shadow-[0_0_30px_rgba(240,185,11,0.45)]'
          : isMatchingSet
          ? 'ring-2 ring-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.35)]'
          : 'hover:-translate-y-2'
      } ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
    >
      {/* Gradient Outer Frame */}
      <div
        className="w-full h-full rounded-[14px] overflow-hidden flex flex-col justify-between p-3 relative border border-white/15"
        style={{
          background: `linear-gradient(155deg, ${card.primaryColor}35 0%, #0D111C 52%, ${card.secondaryColor}30 100%)`
        }}
      >
        {/* Top Row: Code Badge & Prominent Character Points */}
        <div className="flex items-center justify-between z-10">
          <span className="text-[10px] font-mono font-bold tracking-widest px-2 py-0.5 rounded bg-black/60 text-slate-300 border border-white/10">
            {card.badge}
          </span>
          <div className="flex flex-col items-end bg-black/75 border border-marvel-gold/50 px-2.5 py-1 rounded-lg shadow">
            <span className="text-[9px] uppercase tracking-wider text-slate-400 leading-none">
              PTS
            </span>
            <span className="font-display text-sm sm:text-base font-black text-marvel-gold leading-tight">
              {card.points}
            </span>
          </div>
        </div>

        {/* Center Character Portrait / Custom Emblem */}
        <div className="my-auto flex items-center justify-center relative">
          <div
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center border-2 border-white/20 shadow-inner overflow-hidden"
            style={{
              background: `radial-gradient(circle, ${card.primaryColor}66 0%, #090B10 85%)`
            }}
          >
            {!imgError && card.image ? (
              <img
                src={card.image}
                alt={card.name}
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Icon className="w-10 h-10 sm:w-12 sm:h-12 text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]" />
            )}
          </div>
        </div>

        {/* Bottom Character Nameplate */}
        <div className="z-10 bg-black/70 backdrop-blur-sm border border-white/10 rounded-xl px-2.5 py-2 text-center">
          <p className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white truncate">
            {card.name}
          </p>
        </div>
      </div>
    </button>
  );
}
