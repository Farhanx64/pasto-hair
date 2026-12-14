import type { Metadata, Viewport } from "next";
import { Oswald, Montserrat } from "next/font/google";
import "../globals.css";
import { ThemeStyle } from "@/components/layout/ThemeStyle";
import { THEME_INIT_SCRIPT } from "@/components/layout/ThemeToggle";

const oswald = Oswald({ variable: "--font-oswald", subsets: ["latin"], weight: ["500", "600", "700"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Pasto Desk",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0a0a0c" };

export default function DeskLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${oswald.variable} ${montserrat.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <ThemeStyle />
      </head>
      <body className="min-h-full bg-background text-foreground">{children}</body>
    </html>
  );
}
