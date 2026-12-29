import type { MetadataRoute } from 'next'

/** Lets people install the calculator to a phone or tablet home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EigenPlot graphing calculator',
    short_name: 'EigenPlot',
    description: 'Graph equations by typing them or describing them in plain words.',
    start_url: '/calculator',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
