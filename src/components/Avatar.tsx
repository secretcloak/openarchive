import { avatarUrl } from '@/lib/avatar';

const HUES = ['#1d3557', '#0b6e69', '#7a4b2a', '#6b3fa0', '#b03a48', '#1f6f8b', '#2f6b3a', '#9a5b00'];

/** Initials for members without a picture: "Maya Lopez" becomes "ML", "maya_l" becomes "MA". */
export function initials(name: string) {
  const words = name.trim().split(/[\s_-]+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]].map((w) => [...w][0]) : [...(words[0] ?? '?')].slice(0, 2);
  return letters.join('').toUpperCase();
}

/**
 * A member's picture, or their initials on a colour picked from their username, so the same
 * person always looks the same. Decorative by default: the name is always written next to it.
 */
export default function Avatar({ user, size = 40, label }: {
  user: { username: string; displayName?: string | null; avatarSha256?: string | null };
  size?: number;
  label?: string;
}) {
  const src = avatarUrl({ username: user.username, avatarSha256: user.avatarSha256 ?? null });
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- small, already-sized image served by our own route
    return <img className="avatar" src={src} width={size} height={size} alt={label ?? ''} loading="lazy" decoding="async" />;
  }
  const hue = HUES[[...user.username].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
  return (
    // The letters are drawn by CSS from data-initials: they are decoration, the name is always written beside them
    <span className="avatar avatar-initials" data-initials={initials(user.displayName || user.username)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4), background: hue }} {...a11y} />
  );
}
