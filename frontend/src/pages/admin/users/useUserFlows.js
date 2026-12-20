import { useEffect, useState } from "react";
import { getUserRecords, getUsers } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";
import { buildFlows } from "./candidateFlows";

const EMPTY = { userId: null, user: null, flows: [], error: null };

/**
 * Loads one user's account and flows for the admin pages.
 * The account comes from the list because only it has the e-mail status.
 */
export function useUserFlows(userId) {
  const [state, setState] = useState(EMPTY);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let next;
      try {
        const [usersResponse, records] = await Promise.all([getUsers(), getUserRecords(userId)]);
        next = {
          user: usersResponse.data.find((user) => user.id === userId) ?? null,
          flows: buildFlows(records),
          error: null,
        };
      } catch (err) {
        next = {
          ...EMPTY,
          error: extractErrorMessage(err) || "Não foi possível carregar os dados desta pessoa.",
        };
      }
      if (!cancelled) setState({ ...next, userId });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return { ...state, loading: state.userId !== userId };
}
