"use client";

import { useCallback, useEffect, useState } from "react";
import { decodeMarket, type League } from "@/domain/market";

type State = { status: "loading" } | { status: "error" } | { status: "ready"; leagues: League[]; loadedAt: number };

/** 取引データを取得する。毎時変わるので、ブラウザのキャッシュは更新がないか確かめてから使う。 */
export function useMarket(url: string): State & { retry: () => void } {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-cache" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => setState({ status: "ready", leagues: decodeMarket(json), loadedAt: Date.now() }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [url, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
