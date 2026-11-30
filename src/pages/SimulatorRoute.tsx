import { CommissionSimulator } from "./CommissionSimulator";
import { resolveSessionRole } from "../lib/session";

/** /commission/simulator entry. The role comes from the IAM handshake (mocked here). */
export default function SimulatorRoute() {
  const role = resolveSessionRole();
  return <CommissionSimulator role={role} />;
}
