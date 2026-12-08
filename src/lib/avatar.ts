/** Address of a member's picture; the hash in it changes with the picture, so browsers can cache it for long. */
export const avatarUrl = (u: { username: string; avatarSha256: string | null }) =>
  u.avatarSha256 ? `/u/${encodeURIComponent(u.username)}/avatar?v=${u.avatarSha256.slice(0, 12)}` : null;
