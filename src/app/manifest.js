// Web app manifest: lets phones install FlowEdu on the Home Screen. On iPhone
// and iPad browser notifications work only for a site opened that way.
export default function manifest() {
  return {
    name: 'FlowEdu',
    short_name: 'FlowEdu',
    description: 'Language learning platform for teachers and students',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#4f46e5',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
