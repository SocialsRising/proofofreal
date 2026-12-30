"use client";
import { useEffect } from "react";
import { beacon } from "../_lib/client";
/** Counts a page view for the daily report. */
export function Seen({ step }: { step: "card_view" }) { useEffect(() => beacon(step), [step]); return null; }
