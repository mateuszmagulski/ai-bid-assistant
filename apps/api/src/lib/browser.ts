import puppeteer, { Browser } from 'puppeteer';

let _browser: Browser | null = null;

/**
 * Returns a cached Puppeteer Browser instance, launching Chromium on the
 * first call. Subsequent calls return the same process so we never start a
 * new Chromium per PDF request.
 *
 * The singleton is intentionally module-level: the process that owns it is
 * always the same Node.js process, so there are no cross-request race
 * conditions to worry about.
 */
export async function getBrowser(): Promise<Browser> {
  if (_browser) {
    return _browser;
  }

  _browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    headless: true,
  });

  return _browser;
}

/**
 * Closes the cached Browser and clears the singleton reference.
 * Should be called during graceful shutdown (e.g. Fastify onClose hook)
 * to avoid leaving an orphaned Chromium process.
 */
export async function closeBrowser(): Promise<void> {
  if (_browser) {
    await _browser.close();
    _browser = null;
  }
}
