import { useEffect, useRef } from 'react';
import type { PriceChangeEvent } from '../types/api';

/**
 * Subscribe to the backend SSE price stream. Invokes `onPriceChange` with each
 * `{ product_id, platform, old_price, new_price, timestamp }` payload.
 *
 * EventSource reconnects automatically on transient failures.
 */
export function usePriceStream(onPriceChange: (data: PriceChangeEvent) => void): void {
  const handlerRef = useRef(onPriceChange);
  handlerRef.current = onPriceChange;

  useEffect(() => {
    const eventSource = new EventSource('/api/stream/prices');

    const onMessage = (event: MessageEvent<string>) => {
      try {
        handlerRef.current?.(JSON.parse(event.data) as PriceChangeEvent);
      } catch {
        // Ignore malformed payloads.
      }
    };

    eventSource.addEventListener('price-change', onMessage);
    eventSource.onerror = () => {
      // EventSource auto-reconnects; just note it.
      console.warn('SSE connection lost, reconnecting...');
    };

    return () => {
      eventSource.removeEventListener('price-change', onMessage);
      eventSource.close();
    };
  }, []);
}
