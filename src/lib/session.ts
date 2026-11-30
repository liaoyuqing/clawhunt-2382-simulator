import type { SessionRole } from "./types";

/**
 * IAM integration point (boundary S2-IAM). In production this is filled in from the bootstrap
 * payload the workbench shell injects after authentication; the mock keeps both roles switchable
 * through the URL so the salesperson view and the editor view can be reviewed side by side.
 */
export function resolveSessionRole(search?: string): SessionRole {
  const query = search ?? (typeof window === "undefined" ? "" : window.location.search);
  const isAdmin = /(?:^|[?&])role=rule-editor(?:&|$)/.test(query);
  if (isAdmin) {
    return { canPreviewDraft: true, roleLabel: "规则编辑者", accountLabel: "mock-editor" };
  }
  return { canPreviewDraft: false, roleLabel: "业务员", accountLabel: "mock-sales" };
}
