import { CourseDashboard } from "../../dashboard";

/** Static platform course introducing partners to posting and managing Dream Trainer offers. */
export const PARTNER_ONBOARDING_COURSE_SLUG = "how-to-post-manage-your-dream-trainer-offers";

export default function GetStarted() {
  return <CourseDashboard slug={PARTNER_ONBOARDING_COURSE_SLUG} audience="partner" />;
}
