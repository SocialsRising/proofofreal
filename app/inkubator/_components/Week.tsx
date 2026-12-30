"use client";
/* What's coming, with the current step picked out. Dates live in config.ts. */
import { useEffect, useState } from "react";
import { WEEK } from "../_lib/config";

export function Week() {
  const [now, setNow] = useState(0); // set in the browser, so the saved page never shows a stale day
  useEffect(() => setNow(Date.now()), []);
  return (
    <section id="week">
      <div className="sec-head"><h2>What happens next</h2></div>
      <ol className="week">
        {WEEK.map((d) => {
          const on = now >= d.from && now < d.to, past = now >= d.to;
          return <li key={d.key} className={on ? "on" : past ? "past" : ""} aria-current={on ? "date" : undefined}>
            <b className="week-day" aria-hidden>{d.day}</b><span className="week-when">{d.when}</span><h3>{d.title}</h3><p className="soft">{d.text}</p>
          </li>;
        })}
      </ol>
    </section>
  );
}
