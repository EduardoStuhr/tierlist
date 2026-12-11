import { AVATAR_COLORS, type AvatarColorId } from '../../shared/gameTypes.ts';

interface AvatarBadgeProps {
  emoji: string;
  color: AvatarColorId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  dimmed?: boolean;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-sm rounded-lg',
  sm: 'w-9 h-9 text-base rounded-lg',
  md: 'w-11 h-11 text-xl rounded-xl',
  lg: 'w-14 h-14 text-2xl rounded-xl',
};

export function AvatarBadge({ emoji, color, size = 'md', dimmed = false }: AvatarBadgeProps) {
  const palette = AVATAR_COLORS.find((c) => c.id === color) ?? AVATAR_COLORS[0];

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center border select-none transition-opacity ${
        SIZE_CLASSES[size]
      } ${palette.bgClass} ${palette.ringClass} ${dimmed ? 'opacity-45 grayscale' : ''}`}
      aria-hidden="true"
    >
      <span className="leading-none">{emoji}</span>
    </div>
  );
}
