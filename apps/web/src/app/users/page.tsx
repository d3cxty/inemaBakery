"use client";

import { phoneSchema, pinSchema } from "@inema/domain";
import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { BottomSheet, EmptyState, ErrorState, InputRow, Skeleton, StatusBadge, Toast, useDisclosure } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";

type Role = "admin" | "worker" | "alimentation";
type UserRow = { id: number; phone: string; role: Role; active: boolean; createdAt: string };
type AuditRow = {
  id: number;
  actorUserId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  details: unknown;
  createdAt: string;
};

function roleLabel(role: Role): string {
  switch (role) {
    case "admin": return copy.users.roles.admin;
    case "worker": return copy.users.roles.worker;
    case "alimentation": return copy.users.roles.alimentation;
  }
}

function auditActionLabel(action: string): string {
  switch (action) {
    case "user.created": return copy.users.auditActions.created;
    case "user.updated": return copy.users.auditActions.updated;
    case "user.pin_reset": return copy.users.auditActions.pinReset;
    case "user.deleted": return copy.users.auditActions.deleted;
    default: return copy.users.auditUnknown;
  }
}

function formatWhen(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function RoleSelect({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  return (
    <select
      className="min-h-12 rounded-xl border border-mist bg-surface px-3"
      aria-label={copy.users.role}
      value={value}
      onChange={(event) => onChange(event.target.value as Role)}
    >
      <option value="admin">{copy.users.roles.admin}</option>
      <option value="worker">{copy.users.roles.worker}</option>
      <option value="alimentation">{copy.users.roles.alimentation}</option>
    </select>
  );
}

function describeError(reason: unknown): string {
  return reason instanceof Error ? reason.message : copy.screens.retryLoad;
}

export default function UsersPage() {
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newRole, setNewRole] = useState<Role>("worker");
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [nextRole, setNextRole] = useState<Role>("worker");
  const [pinUser, setPinUser] = useState<UserRow | null>(null);
  const [resetPin, setResetPin] = useState("");
  const [deletingUser, setDeletingUser] = useState<UserRow | null>(null);
  const createSheet = useDisclosure();
  const roleSheet = useDisclosure();
  const pinSheet = useDisclosure();
  const deleteSheet = useDisclosure();

  const load = async () => {
    const [userRows, auditRows] = await Promise.all([
      apiFetch<UserRow[]>("/users"),
      apiFetch<AuditRow[]>("/audit")
    ]);
    setRows(userRows);
    setAudit(auditRows);
  };

  useEffect(() => { void load().catch((reason: unknown) => setError(describeError(reason))); }, []);

  const resetForms = () => {
    createSheet.onClose();
    roleSheet.onClose();
    pinSheet.onClose();
    deleteSheet.onClose();
    setNewPhone("");
    setNewPin("");
    setNewRole("worker");
    setEditingUser(null);
    setPinUser(null);
    setResetPin("");
    setDeletingUser(null);
  };

  const mutate = async (operation: () => Promise<unknown>, success: string) => {
    setError("");
    setNotice("");
    try {
      await operation();
      resetForms();
      setRows(null);
      setAudit(null);
      await load();
      setNotice(success);
    } catch (reason) {
      setError(describeError(reason));
    }
  };

  const createUser = async () => {
    if (!phoneSchema.safeParse(newPhone).success || !pinSchema.safeParse(newPin).success) {
      setError(copy.users.invalidUser);
      return;
    }
    await mutate(() => apiFetch("/users", {
      method: "POST",
      body: JSON.stringify({ phone: newPhone, pin: newPin, role: newRole })
    }), copy.users.saved);
  };

  const changeRole = async () => {
    if (!editingUser) return;
    await mutate(() => apiFetch(`/users/${editingUser.id}`, {
      method: "PATCH",
      body: JSON.stringify({ role: nextRole })
    }), copy.users.roleSaved);
  };

  const toggleActivation = (row: UserRow) => mutate(() => apiFetch(`/users/${row.id}`, {
    method: "PATCH",
    body: JSON.stringify({ active: !row.active })
  }), copy.users.activationSaved);

  const savePin = async (id: number) => {
    if (!pinSchema.safeParse(resetPin).success) {
      setError(copy.login.invalidPin);
      return;
    }
    await mutate(() => apiFetch(`/users/${id}/pin`, {
      method: "POST",
      body: JSON.stringify({ pin: resetPin })
    }), copy.users.pinReset);
  };

  const deleteUser = async (id: number) => mutate(() => apiFetch(`/users/${id}`, {
    method: "DELETE"
  }), copy.users.deleted);

  return (
    <section>
      <PageHeader title={copy.screens.users} />
      <div className="grid gap-3 p-4 md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load().catch((reason: unknown) => setError(describeError(reason))); }} /> : null}
        {notice ? <Toast message={notice} onDismiss={() => setNotice("")} /> : null}
        {rows === null ? <Skeleton className="h-24" /> :
          rows.length === 0 ? <EmptyState icon="settings" message={copy.screens.noUsers} /> :
            rows.map((row) => (
              <article key={row.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{row.phone}</span>
                  <StatusBadge status={row.active ? "ok" : "low"} label={row.active ? copy.screens.active : copy.screens.inactive} />
                </div>
                <p className="text-sm text-ink-muted">{roleLabel(row.role)}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="min-h-12 rounded-xl border border-mist px-4" onClick={() => { setEditingUser(row); setNextRole(row.role); roleSheet.onOpen(); }}>{copy.users.editRole}</button>
                  <button type="button" className="min-h-12 rounded-xl border border-mist px-4" onClick={() => void toggleActivation(row)}>{row.active ? copy.users.deactivate : copy.users.activate}</button>
                  <button type="button" className="min-h-12 rounded-xl border border-mist px-4" onClick={() => { setPinUser(row); setResetPin(""); pinSheet.onOpen(); }}>{copy.users.resetPin}</button>
                  <button type="button" className="min-h-12 rounded-xl border border-berry px-4 text-berry" onClick={() => { setDeletingUser(row); deleteSheet.onOpen(); }}>{copy.users.deleteUser}</button>
                </div>
              </article>
            ))}
        <section className="grid gap-2 rounded-xl border border-mist bg-surface p-4">
          <h2 className="font-heading text-lg">{copy.users.recentActivity}</h2>
          {audit === null ? <Skeleton className="h-16" /> :
            audit.length === 0 ? <p className="text-sm text-ink-muted">{copy.screens.noAudit}</p> :
              audit.slice(0, 8).map((entry) => (
                <div key={entry.id} className="flex flex-wrap justify-between gap-2 border-b border-mist pb-2 text-sm last:border-b-0 last:pb-0">
                  <span>{auditActionLabel(entry.action)}</span>
                  <span className="text-ink-muted">{formatWhen(entry.createdAt)}</span>
                </div>
              ))}
        </section>
      </div>
      <StickyActionBar>
        <button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={createSheet.onOpen}>{copy.users.add}</button>
      </StickyActionBar>
      <BottomSheet open={createSheet.open} title={copy.users.create} onClose={createSheet.onClose}>
        <div className="grid gap-4">
          <InputRow label={copy.users.phone}>
            <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="tel" autoComplete="tel" placeholder={copy.login.phonePlaceholder} value={newPhone} onChange={(event) => setNewPhone(event.target.value)} />
          </InputRow>
          <InputRow label={copy.users.pin} helper={copy.users.pinHint}>
            <input className="min-h-12 rounded-xl border border-mist px-3" type="password" inputMode="numeric" maxLength={6} autoComplete="new-password" value={newPin} onChange={(event) => setNewPin(event.target.value)} />
          </InputRow>
          <InputRow label={copy.users.role}>
            <RoleSelect value={newRole} onChange={setNewRole} />
          </InputRow>
          <StickyActionBar variant="sheet">
            <button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-50" disabled={!phoneSchema.safeParse(newPhone).success || !pinSchema.safeParse(newPin).success} onClick={() => void createUser()}>{copy.users.create}</button>
          </StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={roleSheet.open} title={copy.users.editRole} onClose={roleSheet.onClose}>
        <div className="grid gap-4">
          <p className="text-sm text-ink-muted">{editingUser?.phone}</p>
          <InputRow label={copy.users.role}>
            <RoleSelect value={nextRole} onChange={setNextRole} />
          </InputRow>
          <StickyActionBar variant="sheet">
            <button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void changeRole()}>{copy.users.saveRole}</button>
          </StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={pinSheet.open} title={copy.users.resetPin} onClose={pinSheet.onClose}>
        <div className="grid gap-4">
          <p className="text-sm text-ink-muted">{pinUser?.phone}</p>
          <InputRow label={copy.users.pin} helper={copy.users.pinHint}>
            <input className="min-h-12 rounded-xl border border-mist px-3" type="password" inputMode="numeric" maxLength={6} autoComplete="new-password" value={resetPin} onChange={(event) => setResetPin(event.target.value)} />
          </InputRow>
          <StickyActionBar variant="sheet">
            <button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-50" disabled={!pinSchema.safeParse(resetPin).success} onClick={() => pinUser && void savePin(pinUser.id)}>{copy.users.savePin}</button>
          </StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={deleteSheet.open} title={copy.users.deleteUser} onClose={deleteSheet.onClose}>
        <div className="grid gap-4">
          <p className="text-sm">{copy.users.deleteConfirm}</p>
          <p className="text-sm text-ink-muted">{deletingUser?.phone}</p>
          <StickyActionBar variant="sheet">
            <div className="grid gap-2">
              <button type="button" className="min-h-12 w-full rounded-xl border border-mist" onClick={deleteSheet.onClose}>{copy.users.keepUser}</button>
              <button type="button" className="min-h-12 w-full rounded-xl bg-berry text-surface" onClick={() => deletingUser && void deleteUser(deletingUser.id)}>{copy.users.deleteUser}</button>
            </div>
          </StickyActionBar>
        </div>
      </BottomSheet>
    </section>
  );
}
