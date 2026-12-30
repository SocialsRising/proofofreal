"use client";
/* The long-term plan, short enough to read on a phone. Shown on the main page and on its own page for sharing. */
import { beacon } from "../_lib/client";
import { Art, Hand } from "./Art";
import { PATH, SITE, SUPPLY, X_TAG, applyClosed } from "../_lib/config";

const MAKE = ["Multiplayer onchain games", "Tokenized stock experiments", "Social and competitive trading", "Prediction markets", "AI games and apps", "The wild idea you've been sitting on"];
const HOLD = ["First access to new experiments", "Games and competitions for holders", "Quests with reward multipliers", "A share of launchpad fees and blue chip rewards, bigger for rarer cards", "Airdrops from projects we incubate"];
const FIRST = ["QUOTRON", "HOOKIT", "SENTRY", "WIRED"];
const RHYTHM = [["Every day", "Quests and leaderboards"], ["Every week", "New experiments, launches and prizes"], ["Every month", "Bigger prize pools and trading events"], ["Every quarter", "Flagship competitions, with one planned around the $INK launch"]];

export function Vision({ page, by }: { /** true on its own page */ page?: boolean; /** who shared it */ by?: string }) {
  const share = () => {
    beacon("vision_share");
    const t = `Ink is about to get a lot more fun.\n\n@${X_TAG} is building Inkubator, the home for new onchain games, trading experiments and AI apps on Ink.${applyClosed() ? "" : "\n\nApply for the free mint before Saturday 4 PM PST"}\n\n${SITE}${PATH}/vision`;
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(t)}`, "_blank", "noopener,noreferrer");
  };
  const H = page ? "h1" : "h2";
  return (
    <section id="vision" className="vision">
      <div className="v-top">
        <H>The future is written in Ink</H>
        <div className="v-say">
          <p className="lead">We think Ink is the chain to play on in 2027. The $INK token is planned for early in the year, and tokenized stocks, NFTs, games and social trading are all picking up.</p>
          <p className="lead">But people don&apos;t show up for recycled stories. They show up for things that are fun to play, trade and share. That&apos;s what Inkubator is for: one ecosystem, endless experiments.</p>
        </div>
      </div>

      <div className="v-row">
        <div><h3>New experiments every week</h3><p className="soft">We build some ourselves with Socials Engine&apos;s AI agents. Independent builders bring the rest.</p></div>
        <ul className="v-make">{MAKE.map((m) => <li key={m}>{m}</li>)}</ul>
      </div>

      <div className="v-row">
        <div><h3>When Ink grows, we grow</h3></div>
        <div className="v-grow"><p className="v-first">{FIRST.map((n) => <span key={n}>{n} </span>)}</p><p>Inkubator coins will launch through Hookit, Ink&apos;s community launchpad, so launches can also earn eligible Ink airdrop points. Part of our fees will go into the projects that got here first. The plan is to use them for community rewards, so every new experiment also backs the names Ink already loves.</p></div>
      </div>

      <div className="v-pass">
        <div>
          <h3>The Crack Card gets you in</h3>
          <p>A free mint of {SUPPLY} for our earliest supporters, in different rarities and colors. A higher leaderboard rank means better odds of a rare one.</p>
          <p><b>Planned for holders</b></p>
          <ul className="v-hold">{HOLD.map((m) => <li key={m}>{m}</li>)}</ul>
          <p className="fine">These are plans and can change. The card is free and isn&apos;t an investment.</p>
        </div>
        <Hand />
      </div>

      <div className="v-play">
        <h3>Always something to play</h3>
        <dl className="v-beat">{RHYTHM.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
      </div>

      <div className="v-end">
        <Art seed="end 3" color="violet" score={90} />
        <h3>The $INK launch is the starting line</h3>
        <p className="lead">AI now lets one person build what used to take a whole studio. We want those people building on Ink, and we&apos;ll bring the tools, the community and the crowd. Let&apos;s make Ink the most fun chain to be on.</p>
        <div className="step-row"><a className="btn main big" href={page ? `${PATH}${by ? `?ref=${by}` : ""}` : "#apply"}>Apply for the free mint</a><button type="button" className="btn line big" onClick={share}>Share the vision</button></div>
      </div>
    </section>
  );
}
