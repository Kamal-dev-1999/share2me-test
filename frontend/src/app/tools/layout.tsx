import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "File, PDF & Studio Tools — 130+ Free Browser Tools | Share2Me",
  description:
    "Free browser-native PDF tools, image optimizer, ZIP archives, AES-256 encryption, QR codes, screen/audio capture, invoices, CSV/JSON & dev tools — connected to P2P & Print Shop.",
  alternates: {
    canonical: "/tools",
  },
  openGraph: {
    title: "File, PDF & Studio Tools | Share2Me",
    description:
      "130+ free browser-based PDF, image, archive, encryption, media, and developer utilities without uploading private files.",
    url: "https://share2me.in/tools",
    type: "website",
  },
};

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
