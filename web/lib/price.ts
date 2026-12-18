"use client";

import { useEffect, useState } from "react";

// Pyth SOL/USD feed, read through the public Hermes API. Display only: no on-chain logic depends on it.
const FEED = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
const URL = `https://hermes.pyth.network/v2/updates/price/latest?ids[]=${FEED}&parsed=true`;

export function useSolPrice(): number | null {
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const res = await fetch(URL);
        const json = await res.json();
        const p = json?.parsed?.[0]?.price;
        if (live && p) setPrice(Number(p.price) * 10 ** Number(p.expo));
      } catch {
        /* estimate just stays hidden */
      }
    };
    load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  return price;
}
