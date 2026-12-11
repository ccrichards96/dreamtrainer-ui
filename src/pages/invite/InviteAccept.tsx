import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";
import { useAuthContext } from "../../contexts";

import { useApp } from "../../contexts/useAppContext";
import { RefreshCw, AlertCircle, CheckCircle } from "lucide-react";
import {
  acceptSupportExpertInvite,
  acceptStakeholderInvite,
  acceptPartnerInvite,
  getInviteAccountStatus,
} from "../../services/api/course-invites";
import { getMyPartnerProfile } from "../../services/api/partners";

type InviteStatus = "loading" | "success" | "error";

export default function InviteAccept() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthContext();
  const { appInitialized } = useApp();

  const { isLoading, loginWithRedirect } = useAuth0();
  const [status, setStatus] = useState<InviteStatus>("loading");
  const [errorMessage, setErrorMessage] = useState("");

  const token = searchParams.get("token");
  const course = searchParams.get("course");
  const role = searchParams.get("role");

  useEffect(() => {
    if (!appInitialized) {
      return;
    }
    if (!token || !course || !role) {
      setStatus("error");
      setErrorMessage("Invalid invite link. Missing required parameters.");
      return;
    }

    // Store invite details for post-auth pickup
    sessionStorage.setItem("pendingInvite", JSON.stringify({ token, course, role }));

    if (isLoading) return;

    if (!isAuthenticated) {
      redirectToAuth(token, role);
      return;
    }

    acceptInvite(token, role);
  }, [isAuthenticated, isLoading, token, course, role, appInitialized]);

  // Existing users go to Auth0's log-in screen, new users to sign-up. Partners
  // come back to this page after auth so it can decide between accepting the
  // invite (existing partner profile) and partner onboarding (no profile).
  const redirectToAuth = async (inviteToken: string, inviteRole: string) => {
    const accountStatus = await getInviteAccountStatus(inviteToken);
    const hasAccount = accountStatus?.hasAccount ?? false;

    loginWithRedirect({
      appState: {
        returnTo:
          inviteRole === "partner"
            ? `/invite/accept?${searchParams.toString()}`
            : "/expert-onboarding",
      },
      authorizationParams: hasAccount ? {} : { screen_hint: "signup" },
    });
  };

  const acceptInvite = async (inviteToken: string, inviteRole: string | null) => {
    setStatus("loading");
    try {
      if (inviteRole === "support-expert") {
        await acceptSupportExpertInvite(inviteToken);
      } else if (inviteRole === "stakeholder") {
        await acceptStakeholderInvite(inviteToken);
      } else if (inviteRole === "partner") {
        // No partner profile yet → onboarding. The wizard accepts the invite
        // (still in sessionStorage) once the profile is saved.
        const hasPartnerProfile = await getMyPartnerProfile()
          .then(() => true)
          .catch((err) => {
            if (err?.status === 404) return false;
            throw new Error(err?.message || "Failed to load partner profile");
          });
        if (!hasPartnerProfile) {
          navigate("/partner/setup", { replace: true });
          return;
        }

        await acceptPartnerInvite(inviteToken);
        sessionStorage.removeItem("pendingInvite");
        setStatus("success");
        setTimeout(() => navigate("/partner/dashboard", { replace: true }), 2000);
        return;
      } else {
        setStatus("error");
        setErrorMessage("Invalid invite role.");
        return;
      }

      sessionStorage.removeItem("pendingInvite");
      setStatus("success");

      setTimeout(() => {
        navigate("/expert-onboarding", { replace: true });
      }, 2000);
    } catch (err) {
      setStatus("error");
      console.error("Error accepting invite:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "This invitation has expired or was already used."
      );
    }
  };

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#c5a8de] via-[#e6d8f5] to-white flex items-center justify-center">
        <div className="flex items-center gap-3">
          <RefreshCw className="w-6 h-6 animate-spin text-[#c5a8de]" />
          <span className="text-lg text-gray-600">Accepting invitation...</span>
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#c5a8de] via-[#e6d8f5] to-white flex items-center justify-center">
        <div className="text-center">
          <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Invitation Accepted</h2>
          <p className="text-gray-600">
            {role === "partner"
              ? "Redirecting you to your partner dashboard..."
              : "Redirecting you to the course..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#c5a8de] via-[#e6d8f5] to-white flex items-center justify-center">
      <div className="text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Unable to Accept Invitation</h2>
        <p className="text-gray-600 mb-4">{errorMessage}</p>
        <button
          onClick={() => navigate("/", { replace: true })}
          className="bg-[#c5a8de] text-white px-6 py-2 rounded-lg hover:bg-[#b399d6] transition-colors"
        >
          Go Home
        </button>
      </div>
    </div>
  );
}
