import '@fortawesome/fontawesome-free/css/all.min.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import './globals.css';
import './responsive.css';
import I18nProvider from '@/components/I18nProvider';
import { getLocale } from '@/lib/i18n/server';

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata = {
  title: 'FlowEdu',
  description: 'Language learning platform for teachers and students',
};

export default async function RootLayout({ children }) {
  const locale = await getLocale();
  return (
    <html lang={locale} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('flowedu_theme')||'light';document.documentElement.dataset.theme=t}catch(e){}",
          }}
        />
      </head>
      <body>
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
