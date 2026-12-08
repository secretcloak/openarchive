/** The About, Help, Contact and policy pages (FR-29), in footer and side-menu order. */
export const INFO_PAGES = [
  { href: '/about', label: 'About OpenArchive' },
  { href: '/help', label: 'Help & FAQ' },
  { href: '/contact', label: 'Contact us' },
  { href: '/terms', label: 'Terms of use' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/copyright', label: 'Copyright & takedowns' },
] as const;

/** When the policies last changed. Update this whenever Terms, Privacy or Copyright change. */
export const POLICIES_UPDATED = '2026-12-08';
