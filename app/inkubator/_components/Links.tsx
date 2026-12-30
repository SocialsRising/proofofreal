"use client";
/* Where to go next. Anything that isn't out yet says so and has no link. */
import { beacon } from "../_lib/client";
import { LINKS, MINT_TEXT } from "../_lib/config";

const LIST: { name: string; text: string; soon: string; url: string; step?: "discord_click" | "mint_click" }[] = [
  { name: "Discord", text: "Mint news, games and help", soon: "", url: LINKS.discord, step: "discord_click" },
  { name: "Free mint on OpenSea", text: "Mint your Inkubator Card", soon: `Opens ${MINT_TEXT}`, url: LINKS.opensea, step: "mint_click" },
  { name: "X", text: "@socialsrising", soon: "", url: LINKS.x },
  { name: "Telegram", text: "Chat with the team", soon: "", url: LINKS.telegram },
];
export function Links() {
  return (
    <section id="links">
      <div className="sec-head"><h2>Follow along</h2></div>
      <ul className="links">
        {LIST.map((l) => <li key={l.name}>{l.url
          ? <a href={l.url} target="_blank" rel="noopener noreferrer" onClick={() => l.step && beacon(l.step)}><b>{l.name}</b><span>{l.text}</span></a>
          : <div><b>{l.name}</b><span>{l.soon}</span></div>}</li>)}
      </ul>
    </section>
  );
}
