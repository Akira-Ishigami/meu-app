import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, Patrick_Hand } from "next/font/google";
import { Intro } from "@/components/intro";
import { ServiceWorker } from "@/components/service-worker";
import { LOOK_SCRIPT } from "@/lib/reading-look";
import "./globals.css";

const title = Bricolage_Grotesque({ variable: "--font-title", subsets: ["latin"] });
const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const hand = Patrick_Hand({ variable: "--font-hand", subsets: ["latin"], weight: "400", preload: false });

export const metadata: Metadata = {
  title: { default: "Meu Dia", template: "%s | Meu Dia" },
  description: "Horários, tarefas, lembretes e anotações.",
  robots: { index: false, follow: false },
  icons: { icon: "/icons/app-192.png", apple: "/icons/app-apple.png" },
  appleWebApp: { capable: true, title: "Meu Dia", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#121312", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // A abertura e o modo sem internet marcam o <html> antes de o React assumir.
    <html lang="pt-BR" suppressHydrationWarning className={`${title.variable} ${body.variable} ${hand.variable} antialiased`}>
      <body className="min-h-dvh font-sans">
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        <Intro />
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
