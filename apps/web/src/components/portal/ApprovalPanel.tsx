import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderOpen, ShieldAlert, XCircle } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import type { ApprovalRequest } from '@/types/approval';
import { formatRelativeTime } from '@/utils/formatters';

interface ApprovalPanelProps {
  approval: ApprovalRequest;
  onApprove: (note: string, destructiveConfirmed: boolean) => Promise<void>;
  onReject: (note: string) => Promise<void>;
  isSubmitting?: boolean;
}

export function ApprovalPanel({
  approval,
  onApprove,
  onReject,
  isSubmitting = false,
}: ApprovalPanelProps) {
  const [note, setNote] = useState('');
  const [destructiveConfirmed, setDestructiveConfirmed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleApproveClick = async () => {
    setLocalError(null);
    if (approval.isDestructive && !destructiveConfirmed) {
      setLocalError(
        'Please confirm that you understand this destructive action before approving.'
      );
      return;
    }
    await onApprove(note, destructiveConfirmed);
  };

  const handleRejectClick = async () => {
    setLocalError(null);
    await onReject(note);
  };

  if (approval.status !== 'pending') {
    return (
      <div
        className={`rounded-2xl border p-4 text-sm ${
          approval.status === 'approved'
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
            : 'border-rose-200 bg-rose-50/70 text-rose-900'
        }`}
      >
        <div className="flex items-center gap-2 font-semibold">
          {approval.status === 'approved' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <XCircle className="h-4 w-4 text-rose-600" />
          )}
          <span>
            Approval {approval.status === 'approved' ? 'Granted' : 'Rejected'} —{' '}
            {approval.stepTitle}
          </span>
        </div>
        {approval.decisionNote && (
          <p className="mt-1 text-xs opacity-85">Note: {approval.decisionNote}</p>
        )}
      </div>
    );
  }

  return (
    <section
      aria-label="Pending approval required"
      className={`rounded-2xl border-2 p-5 shadow-card sm:p-6 ${
        approval.isDestructive
          ? 'border-rose-300 bg-rose-50/50'
          : 'border-amber-300 bg-amber-50/50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              approval.isDestructive
                ? 'bg-rose-100 text-rose-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            {approval.isDestructive ? (
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                  approval.isDestructive
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {approval.isDestructive
                  ? 'Destructive Action Safeguard'
                  : 'Approval Required'}
              </span>
              <span className="text-xs text-slate-500">
                Requested {formatRelativeTime(approval.requestedAt)}
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-slate-900">
              {approval.actionSummary}
            </h3>
            <p className="mt-1 text-sm text-slate-700">{approval.reason}</p>
          </div>
        </div>

        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-700">
          {approval.permissionRequired}
        </span>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Files & Folders Affected
          </p>
          <ul className="mt-2 space-y-1.5">
            {approval.affectedPaths.map((path) => (
              <li
                key={path}
                className="break-all rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700"
              >
                {path}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Potential Consequences
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
            {approval.consequences.map((c) => (
              <li key={c} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-4 space-y-3 rounded-xl border border-slate-200/80 bg-white p-4">
        <div>
          <label
            htmlFor={`approval-note-${approval.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Decision note for audit log (optional)
          </label>
          <input
            id={`approval-note-${approval.id}`}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Verified target folder paths before approving"
            className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />
        </div>

        {approval.isDestructive && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
            <input
              type="checkbox"
              checked={destructiveConfirmed}
              onChange={(e) => {
                setDestructiveConfirmed(e.target.checked);
                if (localError) setLocalError(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
            />
            <span>
              <strong>Explicit safeguard:</strong> I have inspected the affected paths above
              and confirm that deleting/overwriting these files is intentional.
            </span>
          </label>
        )}

        {localError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {localError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <SecondaryButton
            size="sm"
            onClick={handleRejectClick}
            disabled={isSubmitting}
            leftIcon={<XCircle className="h-4 w-4 text-rose-600" />}
            className="border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
          >
            Reject & Block Action
          </SecondaryButton>
          <PrimaryButton
            size="sm"
            onClick={handleApproveClick}
            isLoading={isSubmitting}
            loadingText="Recording decision..."
            leftIcon={<CheckCircle2 className="h-4 w-4" />}
          >
            Approve & Continue
          </PrimaryButton>
        </div>
      </div>
    </section>
  );
}
