import { useEffect, useState } from "react";
import { Plus, UserRound, UserRoundMinus } from "lucide-react";

import { Link } from "react-router-dom";
import { useAuth } from "../app/AuthContext";
import { AppCard } from "../components/AppCard";
import { AppDialog } from "../components/AppDialog";
import { PageContainer } from "../components/PageContainer";
import { PageHeader } from "../components/PageHeader";
import {
  addCashbookMember,
  listCashbookMemberCandidates,
  listCashbookMembers,
  removeCashbookMember,
} from "../services/cashbooksApi";
import type { CashbookMemberCandidate, CashbookMembership } from "../types/cashbook";

export function CashbookMembersPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState<CashbookMembership[]>([]);
  const [candidates, setCandidates] = useState<CashbookMemberCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [removeTarget, setRemoveTarget] = useState<CashbookMembership | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    setIsLoading(true);
    try {
      const [nextMembers, nextCandidates] = await Promise.all([
        listCashbookMembers(),
        listCashbookMemberCandidates(),
      ]);
      setMembers(nextMembers);
      setCandidates(nextCandidates);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Freigaben konnten nicht geladen werden.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleAdd() {
    if (!selectedCandidateId) return;
    setIsSaving(true);
    setError(null);
    try {
      await addCashbookMember(Number(selectedCandidateId));
      setMessage("Kasse geteilt. Auf dem anderen Handy die App neu laden und dieselbe Kasse auswählen.");
      setSelectedCandidateId("");
      setIsAddOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Freigabe fehlgeschlagen.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    setIsSaving(true);
    setError(null);
    try {
      await removeCashbookMember(removeTarget.user.id);
      setMessage("Freigabe beendet. Konto und Buchungen bleiben erhalten.");
      setRemoveTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Freigabe konnte nicht beendet werden.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        backLabel="Einstellungen"
        backTo="/settings"
        eyebrow={user?.cashbook_name ?? "Kasse"}
        title="Kasse teilen"
        action={(
          <button className="page-action" onClick={() => setIsAddOpen(true)} type="button">
            <Plus aria-hidden="true" /><span>Hinzufügen</span>
          </button>
        )}
      />
      <p className="section-intro">Jede Person meldet sich mit ihrem eigenen Konto an. Hier siehst du, wer „{user?.cashbook_name}“ nutzen kann.</p>
      {user?.role === "admin" ? <Link className="primary-link" to="/settings/users">Konto anlegen oder Passwort ändern</Link> : null}
      {message ? <p className="form-success" role="status">{message}</p> : null}
      {error && !isAddOpen && !removeTarget ? <p className="form-error" role="alert">{error}</p> : null}

      <AppCard className="admin-list" aria-live="polite">
        {isLoading ? <div className="list-skeleton" aria-label="Mitglieder werden geladen" /> : null}
        {members.map((membership) => (
          <div className="admin-list__row" key={membership.id}>
            <span className="admin-list__icon"><UserRound aria-hidden="true" /></span>
            <span className="admin-list__content">
              <strong>{membership.user.display_name}</strong>
              <small>Anmeldename: {membership.user.username} · {!membership.user.is_active ? "Konto deaktiviert" : membership.role === "admin" ? "Verwaltet die Kasse" : "Kann freigegebene Zeiträume nutzen"}</small>
            </span>
            {membership.role === "member" ? (
              <button
                aria-label={`${membership.user.display_name} entfernen`}
                className="category-action-button category-action-button--danger"
                onClick={() => setRemoveTarget(membership)}
                type="button"
              >
                <UserRoundMinus aria-hidden="true" />
              </button>
            ) : <span className="status-pill status-pill--active">Verwaltung</span>}
          </div>
        ))}
      </AppCard>

      <AppDialog
        description={`Du gibst „${user?.cashbook_name}“ zum Buchen frei. Das Konto sieht alle bisherigen und künftigen Zeiträume. Für eingeschränkten Zugriff nutze die Kontoverwaltung.`}
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        preventClose={isSaving}
        title="Kasse freigeben"
      >
        <div className="stack-form">
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <label className="form-field">
            <span>Vorhandenes Konto</span>
            <select value={selectedCandidateId} onChange={(event) => setSelectedCandidateId(event.target.value)}>
              <option value="">Bitte auswählen</option>
              {candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>{candidate.display_name} ({candidate.username})</option>
              ))}
            </select>
          </label>
          {candidates.length === 0 ? <p className="help-copy">Kein weiteres aktives Konto verfügbar. Prüfe in der Kontoverwaltung, ob das Konto angelegt und aktiv ist.</p> : null}
          <button className="primary-action" disabled={isSaving || !selectedCandidateId} onClick={() => void handleAdd()} type="button">Kasse freigeben</button>
          <button className="secondary-action" disabled={isSaving} onClick={() => setIsAddOpen(false)} type="button">Abbrechen</button>
        </div>
      </AppDialog>

      <AppDialog
        description="Das Konto und bisherige Buchungen bleiben vollständig erhalten."
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        preventClose={isSaving}
        title="Freigabe beenden?"
      >
        <div className="stack-form">
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <p>{removeTarget?.user.display_name} verliert den Zugriff auf diese Kasse.</p>
          <button className="primary-action category-danger-action" disabled={isSaving} onClick={() => void handleRemove()} type="button">Freigabe beenden</button>
          <button className="secondary-action" disabled={isSaving} onClick={() => setRemoveTarget(null)} type="button">Abbrechen</button>
        </div>
      </AppDialog>
    </PageContainer>
  );
}
