import { runJob, type OptimiseJob } from './runJob';

// Searching every menu item can take a moment, so it runs off the main thread
// and the page stays responsive while someone drags a limit.
self.onmessage = (event: MessageEvent<OptimiseJob>) => {
  self.postMessage(runJob(event.data));
};
