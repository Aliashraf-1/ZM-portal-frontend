import "./globals.css";
import AuthBootstrap from "@/components/AuthBootstrap";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: {
    default: "Zameen Dost | Real Estate Learning Portal",
    template: "%s | Zameen Dost",
  },
  description: "Real estate operations, training, and career applications with Zameen Dost.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <AuthBootstrap />
        <Navbar />
        <main>{children}</main>
        <footer className="border-t border-slate-200/70 bg-white/45 px-4 py-7 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Zameen Dost · Real estate, done with care.
        </footer>
      </body>
    </html>
  );
}
