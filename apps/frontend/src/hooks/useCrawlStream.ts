import { useEffect, useRef } from 'react';

/**
 * Subscribe to the backend crawl-events SSE stream. Invokes `onChange` whenever
 * a job is queued, promoted, or completed — letting the dashboard pull fresh
 * status on demand instead of polling on a fixed interval.
 *
 * EventSource reconnects automatically on transient failures.
 */
export function useCrawlStream(onChange: () => void): void {
  const handlerRef = useRef(onChange);
  handlerRef.current = onChange;

  useEffect(() => {
    const eventSource = new EventSource('/api/crawl/stream');

    const onMessage = () => handlerRef.current?.();

    eventSource.addEventListener('crawl-change', onMessage);
    eventSource.onerror = () => {
      console.warn('Crawl SSE connection lost, reconnecting...');
    };

    return () => {
      eventSource.removeEventListener('crawl-change', onMessage);
      eventSource.close();
    };
  }, []);
}
