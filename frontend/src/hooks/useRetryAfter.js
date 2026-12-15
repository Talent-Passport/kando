import { useCallback, useEffect, useState } from "react";

const DEFAULT_RETRY_SECONDS = 60;

function retryAfterSeconds(error) {
  const value = error.response?.headers?.["retry-after"];
  if (!value) return DEFAULT_RETRY_SECONDS;

  const numericValue = Number(value);
  if (Number.isFinite(numericValue)) return Math.max(1, Math.ceil(numericValue));

  const retryDate = Date.parse(value);
  if (Number.isNaN(retryDate)) return DEFAULT_RETRY_SECONDS;
  return Math.max(1, Math.ceil((retryDate - Date.now()) / 1000));
}

export default function useRetryAfter() {
  const [retryUntil, setRetryUntil] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    if (!retryUntil) {
      setSecondsRemaining(0);
      return undefined;
    }

    const update = () => {
      const remaining = Math.max(0, Math.ceil((retryUntil - Date.now()) / 1000));
      setSecondsRemaining(remaining);
      if (remaining === 0) setRetryUntil(0);
    };

    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [retryUntil]);

  const startRetryAfter = useCallback((error) => {
    const seconds = retryAfterSeconds(error);
    setRetryUntil(Date.now() + seconds * 1000);
    return seconds;
  }, []);

  return { secondsRemaining, startRetryAfter };
}
