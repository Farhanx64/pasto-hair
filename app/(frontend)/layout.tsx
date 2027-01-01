import type { Metadata } from "next";
import {
  Oswald,
  Montserrat,
  Archivo_Black,
  Lilita_One,
} from "next/font/google";
import "../globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { ThemeStyle } from "@/components/layout/ThemeStyle";
import { THEME_INIT_SCRIPT } from "@/components/layout/ThemeToggle";

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
  title: "Pasto Hair — Premium Barbershop",
  description: "Built for sharp cuts and sharper presence.",
};

export default function FrontendLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
      <body className="public-site min-h-full flex flex-col bg-background text-foreground">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Navbar />
        <main id="main-content" tabIndex={-1} className="flex flex-col flex-1">
          {children}
        </main>
      </body>
    </html>
  );
}
