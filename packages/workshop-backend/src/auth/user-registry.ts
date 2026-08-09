// Pure helpers for the deployment-wide user registry stored in AdminSettings.
// Kept separate from admin-settings.ts so unit tests don't load the Durable Object module graph.

import type { AdminUserAuthSource } from "@gadgets/workshop-shared/api";

/** One account in the deployment-wide user registry (enumerable; User DO namespace is not). */
export type UserRegistryRecord = {
  accountId: string;
  displayName: string;
  createdAt: Date;
  lastSeenAt: Date;
  authSource: AdminUserAuthSource;
  /** Mirror of the User DO's authoritative disabled flag — display only. */
  disabled: boolean;
};

/**
 * Merge a registry upsert into an existing row (or create one). Preserves original createdAt and
 * authSource when the account is already registered.
 */
export function mergeUserRegistryRecord(
  existing: UserRegistryRecord | undefined,
  incoming: UserRegistryRecord,
): UserRegistryRecord {
  if (!existing) return incoming;
  return {
    ...existing,
    displayName: incoming.displayName,
    lastSeenAt: incoming.lastSeenAt,
    disabled: incoming.disabled,
  };
}
