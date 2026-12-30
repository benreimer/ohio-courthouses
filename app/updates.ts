// Finding out whether there is a newer version of the app: when it starts, when someone comes back
// to it, and when they ask in the Menu.
// The browser compares sw.js with the one on the website. If it is different, that one fetches the
// new version and takes over, and a reload opens it.
// coming: published, but not all of it is there yet. failed: no signal, most likely
export type Found = 'latest' | 'ready' | 'coming' | 'failed';
const HOUR = 3_600_000;

export function makeUpdates(
  workers: ServiceWorkerContainer | undefined,
  clock = () => Date.now(),
  patience = 20_000,
) {
  let ready = false;
  let looked = -Infinity;
  let looking: Promise<Found> | null = null;

  // Before anything loads, because the new version can take over while the
  // visits are still on their way.
  function listen(onReady: () => void) {
    // the first time the app is opened here, the version that takes over isn't a newer one
    let first = !workers?.controller;
    workers?.addEventListener('controllerchange', () => {
      if (!first) {
        ready = true;
        onReady();
      }
      first = false;
    });
  }
  async function look(): Promise<Found> {
    if (!workers) return 'failed';
    if (ready) return 'ready';
    let next: ServiceWorker | null = null;
    const asking = (async (): Promise<Found> => {
      const here = await workers.register('sw.js');
      await here.update();
      next = here.installing ?? here.waiting; // the first time, register is what fetches it
      if (next) await over(next);
      return ready ? 'ready' : next?.state === 'redundant' ? 'coming' : 'latest';
    })().catch((): Found => 'failed');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>(ok => {
      timer = setTimeout(ok, patience, null);
    });
    const found = await Promise.race([asking, late]);
    clearTimeout(timer);
    return found ?? (next ? 'coming' : 'failed');
  }
  // asked again meanwhile: the same answer
  const check = () =>
    (looking ??= look().then(found => {
      looking = null;
      if (found !== 'failed') looked = clock();
      return found;
    }));
  // back: someone is looking at the app again
  return {
    listen,
    check,
    back() {
      if (clock() - looked >= HOUR) check();
    },
  };
}
const over = (worker: ServiceWorker) =>
  new Promise<void>(ok => {
    // it has taken over, or it has failed
    const look = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') ok();
    };
    worker.addEventListener('statechange', look);
    look();
  });
export const updates = makeUpdates(globalThis.navigator?.serviceWorker);
