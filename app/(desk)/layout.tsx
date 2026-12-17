import type { Metadata, Viewport } from "next";
import {
  Oswald,
  Montserrat,
  Archivo_Black,
  Lilita_One,
} from "next/font/google";
import "../globals.css";
import { ThemeStyle } from "@/components/layout/ThemeStyle";
import { THEME_INIT_SCRIPT } from "@/components/layout/ThemeToggle";

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const display = Archivo_Black({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});
const bubble = Lilita_One({
  variable: "--font-bubble",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Pasto Desk",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0a0a0c" };

export default function DeskLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${oswald.variable} ${montserrat.variable} ${display.variable} ${bubble.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <ThemeStyle />
      </head>
      <body className="desk-site min-h-full bg-background text-foreground">
        <a className="skip-link" href="#desk-main">
          Skip to desk
        </a>
        <main id="desk-main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
