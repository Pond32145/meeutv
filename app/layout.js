import './globals.css';
import PwaRegister from '../components/PwaRegister';

export const metadata = {
  title: 'meeutv — วิดีโอแชทสุ่มกับคนไทย',
  description: 'สุ่มคุยวิดีโอกับคนไทยทั่วประเทศ',
  applicationName: 'meeutv',
  appleWebApp: { capable: true, title: 'meeutv', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f6f7fc' };

export default function RootLayout({ children }) {
  return (
    <html lang="th" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var m=JSON.parse(localStorage.getItem('jp_theme')||'\"system\"'),a=JSON.parse(localStorage.getItem('jp_accent')||'\"orange\"'),d=document.documentElement;d.dataset.theme=m==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):m;d.dataset.accent=a}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
