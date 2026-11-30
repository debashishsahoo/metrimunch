import { useEffect, useMemo, useRef, useState } from 'react';
import type { OptimiseRequest } from '@metrimunch/core';
import { buildMenuModel } from '@/catalog/menu';
import type { OptimisableItem } from './api';
import { runJob, type OptimiseJob, type OptimiseReply } from './runJob';

type State =
  | { status: 'idle' }
  | { status: 'running'; previous: OptimiseReply | null }
  | { status: 'done'; reply: OptimiseReply };

/** Waits for typing to settle before searching again. */
const DEBOUNCE_MS = 250;

function createWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('./optimiser.worker.ts', import.meta.url), { type: 'module' });
}

/**
 * Runs a request over every item in a Web Worker and returns the latest
 * answer. Replies to superseded requests are ignored.
 */
export function useOptimisation(items: OptimisableItem[] | undefined, request: OptimiseRequest) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const worker = useRef<Worker | null>(null);
  const latest = useRef(0);

  // Each item is priced at its cheapest recorded place; without a price, price goals skip it.
  const jobItems = useMemo(
    () =>
      (items ?? []).map((item) => ({
        variantId: item.variantId,
        model: buildMenuModel(item.menu, item.menu.places[0]?.key ?? null),
      })),
    [items],
  );
  const requestKey = JSON.stringify(request);

  const pending = useRef<OptimiseJob | null>(null);

  useEffect(() => {
    const created = createWorker();
    worker.current = created;
    const receive = (event: MessageEvent<OptimiseReply>) => {
      if (event.data.id === latest.current) setState({ status: 'done', reply: event.data });
    };
    // If the worker can't start (blocked, or failed to load), search on the
    // main thread instead of leaving the page waiting forever.
    const fallBack = () => {
      created?.terminate();
      worker.current = null;
      const job = pending.current;
      if (job?.id === latest.current) setState({ status: 'done', reply: runJob(job) });
    };
    created?.addEventListener('message', receive);
    created?.addEventListener('error', fallBack);
    return () => {
      created?.removeEventListener('message', receive);
      created?.removeEventListener('error', fallBack);
      created?.terminate();
      worker.current = null;
    };
  }, []);

  useEffect(() => {
    if (!items) return;
    const job: OptimiseJob = {
      id: ++latest.current,
      request: JSON.parse(requestKey) as OptimiseRequest,
      items: jobItems,
    };
    const timer = window.setTimeout(() => {
      setState((current) => ({
        status: 'running',
        previous: current.status === 'done' ? current.reply : null,
      }));
      pending.current = job;
      if (worker.current) {
        worker.current.postMessage(job);
      } else {
        const reply = runJob(job);
        if (reply.id === latest.current) setState({ status: 'done', reply });
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [items, jobItems, requestKey]);

  return state;
}
