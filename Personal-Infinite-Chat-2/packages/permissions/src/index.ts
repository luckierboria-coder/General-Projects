import type { McpToolDescriptor } from "@pic2/core";

export type PermissionDecision = "allow" | "deny" | "confirm";

export interface PermissionContext {
  conversationId: string;
  tool: McpToolDescriptor;
  arguments: Record<string, unknown>;
}

export interface PermissionPolicy {
  authorize(context: PermissionContext): Promise<PermissionDecision>;
}

export type ApprovalHandler = (context: PermissionContext) => Promise<boolean>;

export class DefaultPermissionPolicy implements PermissionPolicy {
  async authorize(context: PermissionContext): Promise<PermissionDecision> {
    if (
      context.tool.serverTrust === "trusted" &&
      context.tool.annotations?.readOnlyHint === true &&
      context.tool.annotations.destructiveHint !== true
    ) {
      return "allow";
    }
    return "confirm";
  }
}
