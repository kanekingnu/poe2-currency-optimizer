import type { Edge, League } from "./market.ts";
import { HUBS } from "./routes.ts";

export const DIVINE = "Divine Orb";

export function idOf(league: League, name: string): number {
  return league.currencies.findIndex((c) => c.name === name);
}

/** 1 個が Divine Orb 何個分か。主要な通貨のうち、最も取引額の多い相手とのレートを使う。 */
export function priceInDivine(league: League, id: number): number | null {
  const divine = idOf(league, DIVINE);
  if (id === divine) return 1;
  const toDivine = (from: number) => (from === divine ? 1 : league.edges[from]?.find((e) => e.to === divine)?.rate);
  if (HUBS.includes(league.currencies[id]?.name ?? "")) return toDivine(id) ?? null;

  let best: Edge | null = null;
  for (const edge of league.edges[id] ?? []) {
    if (HUBS.includes(league.currencies[edge.to]!.name) && toDivine(edge.to) && (!best || edge.volume > best.volume)) best = edge;
  }
  return best && best.rate * toDivine(best.to)!;
}
