"use client";
/* Where to go next. Anything that isn't out yet says so and has no link. */
import { beacon } from "../_lib/client";
import { CRACK_TOKEN, LINKS } from "../_lib/config";

export const crackLink = CRACK_TOKEN ? `${LINKS.hookit}/token/${CRACK_TOKEN}` : "";
const LIST: { name: string; text: string; soon: string; url: string; step?: "crack_click" | "discord_click" | "mint_click" | "article_click" }[] = [
  { name: "$CRACK on Hookit", text: "Trade it on Ink", soon: "Coming soon", url: crackLink, step: "crack_click" },
  { name: "Discord", text: "Mint news, games and help", soon: "", url: LINKS.discord, step: "discord_click" },
  { name: "Crack Card on OpenSea", text: "The free mint", soon: "Opens Saturday after 4 PM PST", url: LINKS.opensea, step: "mint_click" },
  { name: "The long-term vision", text: "Read the article", soon: "Coming soon", url: LINKS.article, step: "article_click" },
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
