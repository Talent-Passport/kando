import { listMatches } from "../services/api";
import { listAssessments } from "../services/simulationService";
import { isMatchInFlight } from "./uploadTracker";

/**
 * Whether the simulation of one specific comparison was already graded.
 * The "kando_simulation_completed" browser flag can't answer this: it says
 * nothing about which job it was for, is lost on logout, and is set even
 * when the grading failed.
 * @param {object[]} assessments - as returned by listAssessments
 * @param {{resume: string, job_posting: string}} match
 */
export function hasGradedSimulation(assessments, match) {
  return assessments.some(
    (assessment) =>
      assessment.resume === match.resume &&
      assessment.job_posting === match.job_posting &&
      Boolean(assessment.result?.success),
  );
}

/** Asks the API whether the latest comparison's simulation was already graded. */
export async function isLatestSimulationDone() {
  // A comparison still being computed isn't on record yet, so the API would
  // answer about the previous one. It can't have a graded simulation.
  if (isMatchInFlight()) return false;

  const [matches, assessments] = await Promise.all([
    listMatches(),
    listAssessments(),
  ]);
  const latest = (matches.data || [])[0];
  return Boolean(latest) && hasGradedSimulation(assessments.data || [], latest);
}
