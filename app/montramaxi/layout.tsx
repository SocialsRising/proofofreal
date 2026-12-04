import { Anton, Inter } from "next/font/google";
import "./montramaxi.css";

const anton = Anton({ subsets: ["latin"], weight: ["400"], variable: "--mx-display" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--mx-body" });

export default function MontraMaxiLayout({ children }: { children: React.ReactNode }) {
  return <div className={`mx ${anton.variable} ${inter.variable}`}>{children}</div>;
}
