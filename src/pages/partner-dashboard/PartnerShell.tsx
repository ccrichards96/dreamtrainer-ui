import { Wand2, LayoutDashboard, Tag, Users, GraduationCap, HelpCircle } from "lucide-react";
import DashboardSidebarLayout, {
  type DashboardNavItem,
} from "../../components/dashboard/DashboardSidebarLayout";

export type PartnerTab =
  | "get-started"
  | "dashboard"
  | "offers"
  | "applicants"
  | "cohorts"
  | "support";

export const partnerNavItems: DashboardNavItem[] = [
  {
    id: "get-started",
    label: "Get Started",
    icon: Wand2,
    to: "/partner/dashboard/get-started",
    match: ["/partner/dashboard/get-started"],
  },
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    to: "/partner/dashboard",
    match: ["/partner/dashboard", "/partner/dashboard/dashboard"],
  },
  {
    id: "offers",
    label: "Offers",
    icon: Tag,
    to: "/partner/dashboard/offers",
    match: [
      "/partner/dashboard/offers",
      "/partner/dashboard/offers/new",
      "/partner/dashboard/offers/:id/edit",
    ],
  },
  {
    id: "applicants",
    label: "Applicants",
    icon: Users,
    to: "/partner/dashboard/applicants",
    match: ["/partner/dashboard/applicants"],
  },
  {
    id: "cohorts",
    label: "Cohorts",
    icon: GraduationCap,
    to: "/partner/dashboard/cohorts",
    match: ["/partner/dashboard/cohorts"],
  },
  {
    id: "support",
    label: "Support",
    icon: HelpCircle,
    to: "/partner/dashboard/support",
    match: ["/partner/dashboard/support"],
  },
];

interface PartnerShellProps {
  activeTab?: PartnerTab;
  /** Skip the outer padded wrapper so full-bleed views (e.g. CourseDashboard) manage their own layout. */
  fullBleed?: boolean;
  children: React.ReactNode;
}

/**
 * Shared layout for all partner dashboard screens — renders the collapsible
 * role sidebar. Detail pages (e.g. offer editor) reuse this so the sidebar
 * stays consistent.
 */
export default function PartnerShell({ fullBleed = false, children }: PartnerShellProps) {
  return (
    <DashboardSidebarLayout title="Partner Dashboard" items={partnerNavItems}>
      {fullBleed ? (
        children
      ) : (
        <div className="w-full px-4 sm:px-6 md:px-10 py-6">{children}</div>
      )}
    </DashboardSidebarLayout>
  );
}
