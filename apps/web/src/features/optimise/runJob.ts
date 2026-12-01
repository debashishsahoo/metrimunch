import {
  optimise,
  type MenuModel,
  type OptimiseRequest,
  type OptimiseResult,
} from '@metrimunch/core';

export interface OptimiseJob {
  id: number;
  request: OptimiseRequest;
  items: { variantId: string; model: MenuModel }[];
}

export interface OptimiseReply {
  id: number;
  results: { variantId: string; result: OptimiseResult }[];
  elapsedMs: number;
}

/** Runs the optimiser over every item. Used by the worker, and directly where workers aren't available. */
export function runJob(job: OptimiseJob): OptimiseReply {
  const started = performance.now();
  const results = job.items.map(({ variantId, model }) => ({
    variantId,
    result: optimise(model, job.request),
  }));
  return { id: job.id, results, elapsedMs: performance.now() - started };
}
