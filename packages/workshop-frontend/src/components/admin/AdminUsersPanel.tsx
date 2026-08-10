// Admin Users panel: enumerable account directory maintained in AdminSettings.
// Accounts appear on create and are backfilled the next time an existing user signs in.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, DropdownMenu, Input, useKumoToastManager } from '@cloudflare/kumo'
import { DotsThree, Prohibit, CheckCircle, SignOut } from '@phosphor-icons/react'
import type { AdminApi, AdminUser, AdminUserAuthSource } from '@gadgets/workshop-shared/api'
import type { RpcStub } from 'capnweb'
import DeleteConfirmationDialog from '../DeleteConfirmationDialog'
import { MENU_CONTENT, MENU_ITEM, MENU_ITEM_DANGER, MENU_POSITIONER_STYLE } from '../menuStyles'

const PAGE_SIZE = 50

const AUTH_SOURCE_LABEL: Record<AdminUserAuthSource, string> = {
  password: 'Password',
  email: 'Email',
  gatekeeper: 'OAuth',
  cf_access: 'CF Access',
}

function formatWhen(d: Date): string {
  try {
    return new Date(d).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

export default function AdminUsersPanel({ admin }: { admin: RpcStub<AdminApi> }) {
  const toasts = useKumoToastManager()
  // useKumoToastManager() returns a new object every render; putting it in a load-effect
  // dependency would refetch forever. Keep the latest manager in a ref instead.
  const toastsRef = useRef(toasts)
  toastsRef.current = toasts
  const loadedOnce = useRef(false)

  const [users, setUsers] = useState<AdminUser[]>([])
  const [nextCursor, setNextCursor] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [confirmDisable, setConfirmDisable] = useState<AdminUser | null>(null)

  const loadFirst = useCallback(async (isCancelled?: () => boolean) => {
    // Keep the current table visible during refresh; only the first visit shows Loading.
    if (!loadedOnce.current) setLoading(true)
    try {
      const page = await admin.listUsers({ limit: PAGE_SIZE })
      if (isCancelled?.()) return
      setUsers(page.users)
      setNextCursor(page.nextCursor)
      loadedOnce.current = true
    } catch (err) {
      if (isCancelled?.()) return
      console.error('Failed to list users:', err)
      toastsRef.current.add({ title: "Couldn't load users", variant: 'error' })
    } finally {
      if (!isCancelled?.()) setLoading(false)
    }
  }, [admin])

  useEffect(() => {
    let cancelled = false
    void loadFirst(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadFirst])

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await admin.listUsers({ startAfter: nextCursor, limit: PAGE_SIZE })
      setUsers((prev) => [...prev, ...page.users])
      setNextCursor(page.nextCursor)
    } catch (err) {
      console.error('Failed to load more users:', err)
      toastsRef.current.add({ title: "Couldn't load more users", variant: 'error' })
    } finally {
      setLoadingMore(false)
    }
  }

  const mutate = async (op: () => Promise<void>, okTitle: string) => {
    if (busy) return
    setBusy(true)
    try {
      await op()
      await loadFirst()
      toastsRef.current.add({ title: okTitle, variant: 'success' })
    } catch (err) {
      console.error('User admin action failed:', err)
      toastsRef.current.add({
        title: err instanceof Error ? err.message : "Couldn't update user",
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.accountId.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q),
    )
  }, [users, query])

  return (
    <div className="rounded-xl border border-kumo-line bg-kumo-elevated p-6">
      <h2 className="mb-1 text-lg font-semibold text-kumo-strong">Users</h2>
      <p className="mb-5 text-sm text-kumo-subtle">
        All registered accounts on this deployment. Accounts that existed before this directory
        was added appear the next time they sign in. Disabling blocks new logins and revokes
        stored sessions; an already-open connection may keep working until it reconnects.
      </p>

      <Input
        label="Search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter by email or name"
        className="mb-4 max-w-sm"
      />

      {loading ? (
        <p className="text-sm text-kumo-subtle">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-kumo-line bg-kumo-base px-4 py-8 text-center">
          <p className="text-sm text-kumo-subtle">
            {users.length === 0
              ? 'No accounts in the registry yet. New sign-ups appear immediately; existing users appear after their next login.'
              : 'No accounts match this search.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-kumo-line">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-kumo-line bg-kumo-tint/40 text-[11px] font-medium uppercase tracking-[0.06em] text-kumo-inactive">
              <tr>
                <th className="px-3 py-2.5 font-medium">Account</th>
                <th className="px-3 py-2.5 font-medium">Created</th>
                <th className="px-3 py-2.5 font-medium">Last seen</th>
                <th className="px-3 py-2.5 font-medium">Sign-in</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium w-12" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => (
                <tr
                  key={user.accountId}
                  className="border-b border-kumo-line last:border-0"
                >
                  <td className="px-3 py-2.5 align-top">
                    <div className="font-medium text-kumo-default truncate max-w-[240px]">
                      {user.accountId}
                    </div>
                    <div className="text-[12px] text-kumo-subtle truncate max-w-[240px]">
                      {user.displayName}
                      {user.isAdmin && (
                        <span className="ml-1.5 inline-flex items-center rounded bg-kumo-tint px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-kumo-brand">
                          Admin
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-kumo-subtle whitespace-nowrap">
                    {formatWhen(user.createdAt)}
                  </td>
                  <td className="px-3 py-2.5 text-kumo-subtle whitespace-nowrap">
                    {formatWhen(user.lastSeenAt)}
                  </td>
                  <td className="px-3 py-2.5 text-kumo-subtle whitespace-nowrap">
                    {AUTH_SOURCE_LABEL[user.authSource] ?? user.authSource}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {user.disabled ? (
                      <span className="text-kumo-danger">Disabled</span>
                    ) : (
                      <span className="text-kumo-subtle">Active</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <DropdownMenu>
                      <DropdownMenu.Trigger
                        render={
                          <Button
                            variant="ghost"
                            disabled={busy}
                            aria-label={`Actions for ${user.accountId}`}
                            className="!h-8 !w-8 !p-0"
                          >
                            <DotsThree size={18} weight="bold" />
                          </Button>
                        }
                      />
                      <DropdownMenu.Content
                        className={MENU_CONTENT}
                        style={MENU_POSITIONER_STYLE}
                      >
                        {user.disabled ? (
                          <DropdownMenu.Item
                            className={MENU_ITEM}
                            onClick={() =>
                              void mutate(
                                () => admin.setUserDisabled(user.accountId, false),
                                'Account re-enabled',
                              )
                            }
                          >
                            <CheckCircle size={14} className="mr-1.5" />
                            Enable account
                          </DropdownMenu.Item>
                        ) : (
                          <DropdownMenu.Item
                            className={MENU_ITEM_DANGER}
                            variant="danger"
                            disabled={user.isAdmin}
                            onClick={() => {
                              if (user.isAdmin) return
                              setConfirmDisable(user)
                            }}
                          >
                            <Prohibit size={14} className="mr-1.5" />
                            Disable account
                          </DropdownMenu.Item>
                        )}
                        <DropdownMenu.Item
                          className={MENU_ITEM}
                          onClick={() =>
                            void mutate(
                              () => admin.revokeUserSessions(user.accountId),
                              'Sessions revoked',
                            )
                          }
                        >
                          <SignOut size={14} className="mr-1.5" />
                          Force sign-out
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {nextCursor && !query.trim() && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="secondary"
            loading={loadingMore}
            disabled={busy || loadingMore}
            onClick={() => void loadMore()}
          >
            Load more
          </Button>
        </div>
      )}

      <DeleteConfirmationDialog
        open={confirmDisable !== null}
        title="Disable account?"
        description={
          confirmDisable ? (
            <>
              <span className="font-medium text-kumo-default">{confirmDisable.accountId}</span>
              {' '}will not be able to sign in. Stored sessions are revoked immediately; an open
              connection may last until reconnect.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Disable"
        confirmingLabel="Disabling…"
        isDeleting={busy}
        onOpenChange={(open) => {
          if (!open) setConfirmDisable(null)
        }}
        onConfirm={() => {
          if (!confirmDisable) return
          const accountId = confirmDisable.accountId
          setConfirmDisable(null)
          void mutate(
            () => admin.setUserDisabled(accountId, true),
            'Account disabled',
          )
        }}
      />
    </div>
  )
}
