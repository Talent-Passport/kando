import { useEffect, useState } from "react";
import { getUser } from "../services/api";

// One request per session: the Header renders on every page, so the user
// fetched for a given token is cached at module level. A new login stores a
// new token, which triggers a fresh fetch.
let cachedToken = null;
let cachedRequest = null;

function fetchCurrentUser(token, userId) {
  if (token !== cachedToken || !cachedRequest) {
    cachedToken = token;
    cachedRequest = getUser(userId).then((response) => response.data);
    // A failed request is not cached, so the next mount can retry.
    cachedRequest.catch(() => {
      if (cachedToken === token) cachedRequest = null;
    });
  }
  return cachedRequest;
}

/**
 * The logged-in user, read from GET /users/<user_id>/.
 * @returns {{ user: object|null, isStaff: boolean, loading: boolean, error: Error|null }}
 */
export default function useCurrentUser() {
  const token = localStorage.getItem("token");
  const userId = localStorage.getItem("user_id");
  const hasSession = Boolean(token && userId);
  const [state, setState] = useState({
    user: null,
    loading: hasSession,
    error: null,
  });

  useEffect(() => {
    if (!hasSession) {
      setState({ user: null, loading: false, error: null });
      return undefined;
    }
    let cancelled = false;
    fetchCurrentUser(token, userId)
      .then((user) => {
        if (!cancelled) setState({ user, loading: false, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState({ user: null, loading: false, error });
      });
    return () => {
      cancelled = true;
    };
  }, [hasSession, token, userId]);

  return { ...state, isStaff: Boolean(state.user?.is_staff) };
}
