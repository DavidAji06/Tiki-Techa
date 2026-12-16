import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ClubProvider } from "@/context/ClubContext";
import { RevealProvider } from "@/components/fx/Reveal";
import Shell from "@/components/Shell";

export const metadata: Metadata = {
  title: "Tiki-Techa",
  description: "Build a squad of Premier League players, play other managers and climb the table.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

// runs before first paint so a saved light theme never flashes dark
const themeScript = `try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased" suppressHydrationWarning>
        <AuthProvider>
          <ClubProvider>
            <RevealProvider>
              <Shell>{children}</Shell>
            </RevealProvider>
          </ClubProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
