import { Route, BrowserRouter as Router, Routes, useNavigate } from "react-router-dom";
import { Auth0Provider, AppState } from "@auth0/auth0-react";
import Login from "./pages/auth/login";
import Signup from "./pages/auth/signup";
import Dashboard from "./pages/dashboard";
import MyCourses from "./pages/dashboard/MyCourses";
import Onboarding from "./pages/onboarding";
import ExpertOnboarding from "./pages/expert-onboarding";
import CheckoutSuccess from "./pages/checkout/Success";
import ProtectedRoute from "./components/routes/ProtectedRoute";
import AccountPage from "./pages/account";
import BlogPage from "./pages/blog";
import ExploreCourses from "./pages/explore";
import ExpertDashboard from "./pages/expert-dashboard";
import CourseManage from "./pages/expert-dashboard/CourseManage";
import PartnerDashboard from "./pages/partner-dashboard";
import OfferDetail from "./pages/partner-dashboard/offers/OfferDetail";
import PartnerOnboarding from "./pages/partner-onboarding";
import StudentOffers from "./pages/offers";
import { CourseProfilePage, CourseCheckout } from "./pages/courses";
import ExpertProfilePage from "./pages/experts";
import AdminDashboard from "./pages/admin";
import TeachOnDreamTrainer from "./pages/teach";
import SubscriptionRequired from "./pages/renew";
import CMSRoute from "./components/routes/CMSRoute";
import InviteAccept from "./pages/invite/InviteAccept";
import Navigation from "./components/Navigation";
import Footer from "./components/Footer";
import ImpersonationBanner from "./components/admin/ImpersonationBanner";
import {
  AuthProvider,
  ApiProvider,
  ImpersonationProvider,
  CheckoutProvider,
  ExpertDashboardProvider,
  PartnerDashboardProvider,
  RoleProvider,
} from "./contexts";
import { AppProvider } from "./contexts/AppContext";
import NotFound from "./pages/NotFound";
import { Role } from "./types/user";
import usePageTracking from "./hooks/usePageTracking";
import Home from "./pages/home";

// Component to handle page tracking (must be inside Router)
function PageTracker() {
  usePageTracking();
  return null;
}

// Wraps Auth0Provider inside Router so useNavigate is available for onRedirectCallback
function Auth0ProviderWithNavigate({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  const onRedirectCallback = (appState?: AppState) => {
    // If there's an explicit returnTo, honor it
    if (appState?.returnTo) {
      navigate(appState.returnTo, { replace: true });
      return;
    }

    // Check for last session in localStorage
    const lastCourseSlug = localStorage.getItem("last_course_slug");
    const lastSectionId = localStorage.getItem("last_section_id");

    if (lastCourseSlug) {
      // Resume last session
      if (lastSectionId) {
        localStorage.setItem("selected_section_id", lastSectionId);
      }
      navigate(`/courses/${lastCourseSlug}/dashboard`, { replace: true });
    } else {
      // No previous session — send to course catalog
      navigate("/courses", { replace: true });
    }
  };

  return (
    <Auth0Provider
      domain={import.meta.env.VITE_AUTH0_DOMAIN}
      clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: import.meta.env.VITE_AUTH0_AUDIENCE,
      }}
      cacheLocation="localstorage"
      useRefreshTokens={true}
      onRedirectCallback={onRedirectCallback}
    >
      {children}
    </Auth0Provider>
  );
}

function App() {
  return (
    <Router>
      <Auth0ProviderWithNavigate>
        {/* ImpersonationProvider sits above AuthProvider so the auth identity
            exposed to the app can be swapped for the impersonated user. */}
        <ImpersonationProvider>
          <AuthProvider>
            <ApiProvider>
              <AppProvider>
                <RoleProvider>
                  <CheckoutProvider>
                    <PageTracker />
                    <div className="min-h-screen bg-gray-100">
                      <Navigation />
                      <ImpersonationBanner />
                      <div className="pt-16">
                        <Routes>
                          <Route path="/" element={<CMSRoute />} />
                          <Route path="/home" element={<Home />} />

                          <Route path="/blog" element={<BlogPage />} />
                          <Route path="/login" element={<Login />} />
                          <Route path="/signup" element={<Signup />} />
                          <Route path="/invite/accept" element={<InviteAccept />} />
                          <Route path="/courses" element={<ExploreCourses />} />
                          <Route path="/courses/:slug" element={<CourseProfilePage />} />
                          <Route
                            path="/courses/:slug/checkout"
                            element={
                              <ProtectedRoute requireSubscription={true}>
                                <CourseCheckout />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/courses/:slug/dashboard"
                            element={
                              <ProtectedRoute requireSubscription={true}>
                                <Dashboard />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/my-courses"
                            element={
                              <ProtectedRoute>
                                <MyCourses />
                              </ProtectedRoute>
                            }
                          />

                          <Route path="/expert">
                            <Route
                              path="/expert/dashboard/:tab?"
                              element={
                                <ProtectedRoute requireExpertProfile>
                                  <ExpertDashboardProvider>
                                    <ExpertDashboard />
                                  </ExpertDashboardProvider>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="/expert/dashboard/courses/:id/manage"
                              element={
                                <ProtectedRoute requireExpertProfile>
                                  <ExpertDashboardProvider>
                                    <CourseManage />
                                  </ExpertDashboardProvider>
                                </ProtectedRoute>
                              }
                            />
                          </Route>

                          <Route path="/partner">
                            <Route
                              path="/partner/setup"
                              element={
                                <ProtectedRoute>
                                  <PartnerOnboarding />
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="/partner/dashboard/offers/new"
                              element={
                                <ProtectedRoute>
                                  <PartnerDashboardProvider>
                                    <OfferDetail />
                                  </PartnerDashboardProvider>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="/partner/dashboard/offers/:id/edit"
                              element={
                                <ProtectedRoute>
                                  <PartnerDashboardProvider>
                                    <OfferDetail />
                                  </PartnerDashboardProvider>
                                </ProtectedRoute>
                              }
                            />
                            <Route
                              path="/partner/dashboard/:tab?"
                              element={
                                <ProtectedRoute>
                                  <PartnerDashboardProvider>
                                    <PartnerDashboard />
                                  </PartnerDashboardProvider>
                                </ProtectedRoute>
                              }
                            />
                          </Route>

                          {/* My Offers needs an account; Explore Offers is public */}
                          <Route
                            path="/offers/my-offers"
                            element={
                              <ProtectedRoute>
                                <StudentOffers />
                              </ProtectedRoute>
                            }
                          />
                          <Route path="/offers/:tab?" element={<StudentOffers />} />

                          <Route path="/experts/:slug" element={<ExpertProfilePage />} />
                          <Route
                            path="/onboarding"
                            element={
                              <ProtectedRoute>
                                <Onboarding />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/expert-onboarding"
                            element={
                              <ProtectedRoute>
                                <ExpertOnboarding />
                              </ProtectedRoute>
                            }
                          />
                          <Route path="/checkout/success" element={<CheckoutSuccess />} />
                          <Route
                            path="/renew"
                            element={
                              <ProtectedRoute>
                                <SubscriptionRequired />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/account"
                            element={
                              <ProtectedRoute>
                                <AccountPage />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/admin/*"
                            element={
                              <ProtectedRoute allowedRoles={[Role.Admin]}>
                                <AdminDashboard />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/teach"
                            element={
                              <ProtectedRoute>
                                <TeachOnDreamTrainer />
                              </ProtectedRoute>
                            }
                          />
                          {/* CMS Routes */}
                          <Route path="/site/*" element={<CMSRoute />} />
                          <Route path="/site" element={<CMSRoute />} />

                          {/* 404 Catch-all route - must be last */}
                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </div>
                      <Footer />
                    </div>
                  </CheckoutProvider>
                </RoleProvider>
              </AppProvider>
            </ApiProvider>
          </AuthProvider>
        </ImpersonationProvider>
      </Auth0ProviderWithNavigate>
    </Router>
  );
}

export default App;
