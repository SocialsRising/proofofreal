/* Gold cracks spreading out from behind the card, fading into the page. Decoration only. */
import { fissure } from "../_lib/cracks";

const LINES = fissure("inkubator hero", 880, 420, 11, 190, 900);
export function Fissure() {
  return (
    <svg className="fissure" viewBox="0 0 1160 900" preserveAspectRatio="xMidYMin slice" aria-hidden>
      <defs><radialGradient id="fis" gradientUnits="userSpaceOnUse" cx="880" cy="420" r="760"><stop offset=".2" stopColor="#ffd98a" stopOpacity=".85" /><stop offset=".45" stopColor="#8a55ff" stopOpacity=".5" /><stop offset="1" stopColor="#7132f5" stopOpacity="0" /></radialGradient></defs>
      {LINES.map((d, i) => <path key={d} d={d} pathLength={1} style={{ animationDelay: `${0.25 + i * 0.05}s` }} fill="none" stroke="url(#fis)" strokeWidth={i % 3 ? 2 : 3.5} strokeLinejoin="round" strokeLinecap="round" />)}
    </svg>
  );
}
