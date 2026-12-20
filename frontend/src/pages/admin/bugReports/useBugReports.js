import { useEffect, useState } from "react";
import { getBugReports } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";

/**
 * Loads every bug report for the admin pages. `forbidden` is true when the
 * account is staff but lacks the "view bug report" permission (403), so the
 * page can explain how to get it instead of showing a generic error.
 */
export function useBugReports() {
  const [state, setState] = useState({
    reports: [],
    loading: true,
    error: null,
    forbidden: false,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let next;
      try {
        const response = await getBugReports();
        next = { reports: response.data || [], error: null, forbidden: false };
      } catch (err) {
        next = {
          reports: [],
          error: extractErrorMessage(err) || "Não foi possível carregar os reportes.",
          forbidden: err.response?.status === 403,
        };
      }
      if (!cancelled) setState({ ...next, loading: false });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
