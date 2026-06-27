type Status = "evaluating" | "complete";
type Listener = (status: Status) => void;

let status: Status = "evaluating";
const listeners = new Set<Listener>();

export function getEvaluationStatus(): Status {
  return status;
}

export function setEvaluationComplete(): void {
  status = "complete";
  listeners.forEach((fn) => fn(status));
} //if ever flashes briefly then gets replaced, 
// this is the place to investigate

export function resetEvaluation(): void {
  status = "evaluating";
  listeners.forEach((fn) => fn(status));
}

export function subscribeToEvaluationStatus(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
