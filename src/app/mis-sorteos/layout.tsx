import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-jakarta" });

export const metadata = {
  title: "Mis sorteos | Sweepstouch",
  description: "Tus tickets y los sorteos donde participas, en todas tus tiendas.",
  openGraph: {
    title: "Mis sorteos | Sweepstouch",
    description: "Tus tickets y los sorteos donde participas, en todas tus tiendas.",
    images: [{ url: "/mis-sorteos/cover.webp", width: 1280, height: 1280 }],
  },
};

export default function MisSorteosLayout({ children }: { children: React.ReactNode }) {
  return <div className={jakarta.variable}>{children}</div>;
}
