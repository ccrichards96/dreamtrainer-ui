import { LucideIcon, Send, XCircle } from "lucide-react";
import Modal from "../../../components/modals/Modal";
import { Applicant } from "./types";

export type ConfirmableApplicantAction = "submit_offer" | "move_to_not_selected";

export interface PendingApplicantAction {
  action: ConfirmableApplicantAction;
  applicant: Applicant;
}

interface ConfirmApplicantActionModalProps {
  pending: PendingApplicantAction | null;
  onClose: () => void;
  onConfirm: () => void;
}

interface ActionModalConfig {
  icon: LucideIcon;
  title: (firstName: string) => string;
  verbPhrase: string;
  statusLabel: string;
  confirmLabel: string;
  bannerClass: string;
  noteClass: string;
  buttonClass: string;
}

const actionConfig: Record<ConfirmableApplicantAction, ActionModalConfig> = {
  submit_offer: {
    icon: Send,
    title: (firstName) => `Confirm Offer to ${firstName}`,
    verbPhrase: "submit an offer to",
    statusLabel: "Offer Made",
    confirmLabel: "Confirm Offer",
    bannerClass: "bg-purple-50 text-purple-700",
    noteClass: "text-purple-600",
    buttonClass: "bg-purple-600 hover:bg-purple-700 focus:ring-purple-400",
  },
  move_to_not_selected: {
    icon: XCircle,
    title: (firstName) => `Confirm Decline for ${firstName}`,
    verbPhrase: "decline",
    statusLabel: "Declined",
    confirmLabel: "Confirm Decline",
    bannerClass: "bg-red-50 text-red-700",
    noteClass: "text-red-600",
    buttonClass: "bg-red-600 hover:bg-red-700 focus:ring-red-400",
  },
};

export default function ConfirmApplicantActionModal({
  pending,
  onClose,
  onConfirm,
}: ConfirmApplicantActionModalProps) {
  const config = pending ? actionConfig[pending.action] : null;
  const applicant = pending?.applicant ?? null;
  const firstName = applicant?.name.split(" ")[0] ?? "";
  const Icon = config?.icon;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm();
  };

  return (
    <Modal
      isOpen={pending !== null}
      onClose={onClose}
      title={config && applicant ? config.title(firstName) : "Confirm Action"}
      size="sm"
    >
      {config && applicant && Icon && (
        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className={`flex items-start gap-3 rounded-xl p-4 ${config.bannerClass}`}>
            <Icon className="mt-0.5 size-5 shrink-0" />
            <div className="text-sm">
              <p>
                Are you sure you want to {config.verbPhrase}{" "}
                <span className="font-semibold">{applicant.name}</span>
                {applicant.offer?.title ? (
                  <>
                    {" "}
                    for <span className="font-semibold">{applicant.offer.title}</span>
                  </>
                ) : null}
                ?
              </p>
              <p className={`mt-1.5 ${config.noteClass}`}>
                Their application status will be updated to{" "}
                <span className="font-semibold">{config.statusLabel}</span>.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold text-white shadow-sm focus:outline-none focus:ring-2 ${config.buttonClass}`}
            >
              {config.confirmLabel}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
