import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono, Archivo_Black } from "next/font/google";
import "./globals.css";
import { InkChartCanvas } from "@/components/InkChartCanvas";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const archivoBlack = Archivo_Black({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-archivo-black",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://shipment-ai.glassbox-lab-ai.workers.dev"),
  title: "Shipment AI — Glass Box Language Model & Research Assistant",
  description:
    "Inspect token probabilities and reply branching on a from-scratch karpathy/nanochat model, or search dated news, verified math, chemistry, and documents. Not a logistics product.",
  openGraph: {
    title: "Shipment AI",
    description:
      "Glass-box small language model trained from scratch on karpathy/nanochat (MIT), paired with an Assistant for dated news, verified math, chemistry, and citations.",
    images: ["/assets/shipment-ai-banner.svg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} ${archivoBlack.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        {/* Respect saved theme before paint without external scripts */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('shipment-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
        <InkChartCanvas />
        {children}
      </body>
    </html>
  );
}
