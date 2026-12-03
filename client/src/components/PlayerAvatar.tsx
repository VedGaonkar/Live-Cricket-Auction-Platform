import { User } from 'lucide-react';

interface Props {
  photoUrl?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'broadcast';
  className?: string;
}

export function PlayerAvatar({ photoUrl, name, size = 'md', className = '' }: Props) {
  const sizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-10 w-10',
    md: 'h-14 w-14',
    lg: 'h-24 w-24',
    xl: 'h-36 w-36',
    broadcast: 'h-full w-full min-h-[340px]',
  };

  if (photoUrl) {
    return (
      <div
        className={`relative overflow-hidden bg-[#101622] border border-[#D4AF37]/25 ${sizeClasses[size]} ${className}`}
      >
        <img
          src={photoUrl}
          alt={name}
          className="h-full w-full object-cover object-top"
        />
      </div>
    );
  }

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#172030] to-[#0B1018] border border-[#D4AF37]/25 text-[#D4AF37] ${sizeClasses[size]} ${className}`}
    >
      <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_#D4AF37_1px,_transparent_1px)] [background-size:16px_16px]" />
      {size === 'broadcast' ? (
        <div className="relative flex flex-col items-center gap-3 text-center px-4">
          <div className="flex h-28 w-28 items-center justify-center border-2 border-[#D4AF37]/40 bg-[#0D131D] text-4xl font-broadcast font-bold text-[#F3D578]">
            {initials || <User className="h-12 w-12" />}
          </div>
          <span className="text-xs uppercase tracking-[0.25em] text-slate-400">
            Player Photograph Unavailable
          </span>
        </div>
      ) : (
        <span className="relative font-broadcast font-bold tracking-wider">
          {initials || <User className="h-5 w-5" />}
        </span>
      )}
    </div>
  );
}
