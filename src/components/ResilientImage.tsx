import React, { useEffect, useState } from 'react';
import { Gift, Camera, Heart, Sparkles, User } from 'lucide-react';

type FallbackKind = 'gift' | 'dream' | 'memory' | 'letter' | 'avatar';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackKind?: FallbackKind;
}

const FALLBACK_ICON_MAP: Record<FallbackKind, React.ComponentType<{ className?: string }>> = {
  gift: Gift,
  dream: Sparkles,
  memory: Camera,
  letter: Heart,
  avatar: User,
};

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
  fallbackKind = 'gift',
}) => {
  const [failed, setFailed] = useState(false);
  const trimmed = src?.trim() ?? '';

  useEffect(() => {
    setFailed(false);
  }, [trimmed]);

  const Icon = FALLBACK_ICON_MAP[fallbackKind];

  if (!trimmed || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#173D32] via-[#1E4B3E] to-[#132E26] text-[#F8F0DF] ${className}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, #D5B56E 0%, transparent 45%), radial-gradient(circle at 80% 80%, #8B2838 0%, transparent 50%)',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D5B56E]/40 bg-[#F8F0DF]/10 text-[#D5B56E]">
            <Icon className="h-5 w-5" />
          </div>
          {fallbackTitle ? (
            <span className="font-serif-editorial line-clamp-2 max-w-[14rem] text-base font-medium tracking-wide text-[#F8F0DF]/90">
              {fallbackTitle}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <img
      src={trimmed}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

interface PartnerAvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export const PartnerAvatar: React.FC<PartnerAvatarProps> = ({
  src,
  name,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const trimmed = src?.trim() ?? '';

  useEffect(() => {
    setFailed(false);
  }, [trimmed]);

  const sizeClasses =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-16 w-16 text-xl'
        : 'h-12 w-12 text-base';

  const initial = (name.trim()[0] || '?').toUpperCase();

  if (!trimmed || failed) {
    return (
      <div
        aria-label={name}
        className={`${sizeClasses} font-serif-editorial flex shrink-0 items-center justify-center rounded-full border border-[#D5B56E]/60 bg-[#173D32] font-semibold text-[#F8F0DF]`}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={trimmed}
      alt={name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClasses} shrink-0 rounded-full border border-[#D5B56E]/60 object-cover`}
    />
  );
};
