import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-jakarta" });

export const metadata = {
  title: "Mis sorteos | Sweepstouch",
  description: "Tus tickets y los sorteos donde participas, en todas tus tiendas.",
};

export default function MisSorteosLayout({ children }: { children: React.ReactNode }) {
  return <div className={jakarta.variable} style={{ background: "#FCF8FA", minHeight: "100dvh" }}>{children}</div>;
}
