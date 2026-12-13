import type { MetadataRoute } from 'next';

/** Web app manifest: lets people install OpenArchive on a phone or desktop (FR-31). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'OpenArchive',
    short_name: 'OpenArchive',
    description: 'Free digital library and web archive: find, cite and share open books, audio, video, images and software, and keep dated copies of web pages.',
    start_url: '/?source=app',
    scope: '/',
    display: 'standalone',
    background_color: '#faf8f4',
    theme_color: '#1d3557',
    lang: 'en-GB',
    categories: ['books', 'education', 'reference'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [
      { name: 'Search the library', url: '/search', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Archive a page', url: '/archive', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Link Doctor', url: '/link-doctor', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
