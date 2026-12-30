/* Why rank matters: better odds of a rarer card, and what rarer cards are planned to get. No numbers until they're set. */
import type { CSSProperties } from "react";
import { FINISH, cracksFor, opened } from "../_lib/cracks";
import { SUPPLY } from "../_lib/config";

const STEPS = [0, 2, 3, 4], SHOW = [8, 40, 70, 100];
export function Rarity() {
  return (
    <div className="rare">
      <div className="rare-say">
        <h3>Rank higher, get rarer</h3>
        <p>There are {SUPPLY} Crack Cards in total. The higher you finish, the better your odds of a mint spot and a rarer Crack Card.</p>
        <p><b>Rarer cards are planned to get a bigger share of launchpad fees.</b></p>
        <p className="fine">Rarities and shares get announced before the mint and can change. Fees depend on trading, so they aren&apos;t guaranteed. The art here is an example.</p>
      </div>
      <div className="rare-show" role="img" aria-label="Four example cards, from plain at the bottom of the leaderboard to gold-edged at the top. The chance of a rare card and the planned share of launchpad fees both grow with rank.">
        <div className="rare-cards">
          {STEPS.map((n, i) => { const f = FINISH[n]; return <div key={n} style={{ "--a": f.a, "--b": f.b, "--c": f.c, "--edge": f.edge, "--i": i } as CSSProperties}>
            <svg viewBox="0 0 640 404" aria-hidden>{cracksFor(`rarity ${n}`).filter((c) => opened(SHOW[i], c.at) > 0.4).map((c) => <path key={c.at} d={c.d} fill="none" stroke="#ffd98a" strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" />)}<rect x="44" y="60" width="110" height="82" rx="17" fill="#f6b026" /></svg>
          </div>; })}
        </div>
        <div className="rare-ends"><span>Lower rank</span><span>Top of the board</span></div>
        <div className="rare-grow"><span>Odds of a rare card</span><i /></div>
        <div className="rare-grow gold"><span>Share of launchpad fees</span><i /></div>
      </div>
    </div>
  );
}
