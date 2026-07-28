import { useEffect, useRef } from 'react';

interface UseCommentReadReceiptOptions {
  enabled?: boolean;
  threshold?: number;
  dwellMs?: number;
  onRead: () => void;
}

/**
 * Marks a comment as read when ≥threshold of it stays visible for dwellMs.
 */
export function useCommentReadReceipt({
  enabled = true,
  threshold = 0.5,
  dwellMs = 400,
  onRead,
}: UseCommentReadReceiptOptions) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onReadRef = useRef(onRead);
  const markedRef = useRef(false);

  useEffect(() => {
    onReadRef.current = onRead;
  }, [onRead]);

  useEffect(() => {
    markedRef.current = false;
  }, [enabled]);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || markedRef.current) return;

    let timer: ReturnType<typeof setTimeout> | null = null;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || entry.intersectionRatio < threshold) {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          return;
        }

        if (markedRef.current || timer) return;

        timer = setTimeout(() => {
          if (markedRef.current) return;
          markedRef.current = true;
          onReadRef.current();
          observer.disconnect();
        }, dwellMs);
      },
      { threshold }
    );

    observer.observe(el);

    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [enabled, threshold, dwellMs]);

  return ref;
}
