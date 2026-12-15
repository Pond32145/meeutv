export default function manifest() {
  return {
    name: 'meeutv — วิดีโอแชทสุ่มกับคนไทย',
    short_name: 'meeutv',
    description: 'สุ่มคุยวิดีโอกับคนไทยทั่วประเทศ',
    lang: 'th',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f6f7fc',
    theme_color: '#f6f7fc',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
