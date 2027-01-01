import "./globals.css";
import { Noto_Nastaliq_Urdu } from "next/font/google";
import AuthBootstrap from "@/components/AuthBootstrap";
import Navbar from "@/components/Navbar";

const notoUrdu = Noto_Nastaliq_Urdu({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-urdu",
});

export const metadata = {
  title: {
    default: "Zameen Dost | Real Estate Learning Portal",
    template: "%s | Zameen Dost",
  },
  description: "Real estate operations, training, and career applications with Zameen Dost.",
  icons: {
    icon: [{ url: "/zd-logo-header.webp", type: "image/webp" }],
  },
};

// Apply the saved/system theme before React hydrates to avoid a flash of the wrong theme.
const themeScript = `(function(){try{var t=localStorage.getItem('zd_theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}if(t==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning className={notoUrdu.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <AuthBootstrap />
        <Navbar>
        <main>{children}</main>
        <footer className="border-t border-slate-200/70 bg-white/45 px-4 py-7 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Zameen Dost · Real estate, done with care.
        </footer>
        </Navbar>
      </body>
    </html>
  );
}
