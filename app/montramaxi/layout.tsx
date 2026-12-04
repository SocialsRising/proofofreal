import { Archivo } from "next/font/google";
import "./montramaxi.css";

// One family, used at three widths: expanded for headlines, condensed for the meter's numbers, normal for text.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--mx-font", display: "swap" });

export default function MontraMaxiLayout({ children }: { children: React.ReactNode }) {
  return <div className={`mx ${archivo.variable}`}>{children}</div>;
}
