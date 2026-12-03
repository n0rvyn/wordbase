const READING_MS = 15_000;
const SCROLL_KEYS = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '];

export function trackArticleReading(article: Element, pageview: Promise<Response>, apiUrl: string) {
  if (!('IntersectionObserver' in window)) {
    void pageview.catch(() => {});
    return;
  }

  const listeners = new AbortController();
  const options = { signal: listeners.signal, passive: true };
  let token: string | undefined;
  let interacted = false;
  let inView = false;
  let activeSince: number | undefined;
  let elapsed = 0;
  let timer: number | undefined;

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRect.height > 0;
    update();
  });

  function stop() {
    window.clearTimeout(timer);
    observer.disconnect();
    listeners.abort();
  }

  function update() {
    window.clearTimeout(timer);
    const now = performance.now();
    if (activeSince !== undefined) elapsed += now - activeSince;
    activeSince = undefined;
    if (!token || !inView || document.visibilityState !== 'visible' || !document.hasFocus()) return;
    if (elapsed < READING_MS) {
      activeSince = now;
      timer = window.setTimeout(update, READING_MS - elapsed);
    } else if (interacted) {
      stop();
      void fetch(`${apiUrl}/api/analytics/article-engagement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readingToken: token }),
        keepalive: true,
      }).catch(() => {});
    }
  }

  function readingInput(event: Event) {
    if (!event.isTrusted || !inView || document.visibilityState !== 'visible') return;
    if (event instanceof KeyboardEvent && !SCROLL_KEYS.includes(event.key)) return;
    interacted = true;
    update();
  }

  observer.observe(article);
  document.addEventListener('visibilitychange', update, options);
  window.addEventListener('focus', update, options);
  window.addEventListener('blur', update, options);
  window.addEventListener('wheel', readingInput, options);
  window.addEventListener('touchmove', readingInput, options);
  window.addEventListener('keydown', readingInput, options);
  article.addEventListener('pointerdown', readingInput, options);
  void pageview.then(async (response) => {
    if (!response.ok) return stop();
    const result = await response.json();
    if (typeof result.readingToken !== 'string') return stop();
    token = result.readingToken;
    update();
  }).catch(stop);
}
