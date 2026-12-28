import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router';
import { TRPCProvider } from '@/providers/trpc';
import Layout from '@/components/Layout';
import Home from '@/pages/Home';
import TalentDirectory from '@/pages/TalentDirectory';
import TalentProfile from '@/pages/TalentProfile';
import TalentRequests from '@/pages/TalentRequests';
import CvBuilder from '@/pages/CvBuilder';
import CoverLetter from '@/pages/CoverLetter';
import EmployerCv from '@/pages/EmployerCv';
import Readiness from '@/pages/Readiness';
import Employers from '@/pages/Employers';
import Opportunities from '@/pages/Opportunities';
import JobDetail from '@/pages/JobDetail';
import About from '@/pages/About';
import HowWeUseAi from '@/pages/HowWeUseAi';
import Contact from '@/pages/Contact';
import Auth from '@/pages/Auth';
import Dashboard from '@/pages/Dashboard';
import Welcome from '@/pages/Welcome';
import ProfileCreate from '@/pages/ProfileCreate';
import JobApply from '@/pages/JobApply';
import EmployerJobs from '@/pages/EmployerJobs';
import MyJobs from '@/pages/MyJobs';
import Matches from '@/pages/Matches';
import JobAlerts from '@/pages/JobAlerts';
import JobAlertManage from '@/pages/JobAlertManage';
import Notifications from '@/pages/Notifications';
import ApplyToMatches from '@/pages/ApplyToMatches';
import Pledge from '@/pages/Pledge';
import QuickWork from '@/pages/QuickWork';
import PracticeWeek from '@/pages/PracticeWeek';
import AdminJobs from '@/pages/AdminJobs';
import PageHead from '@/components/PageHead';
import NewVersion from '@/components/NewVersion';
import NotFound from '@/pages/NotFound';
import ProtectedRoute from '@/components/ProtectedRoute';
import { RETIRED_ROUTES } from '@/lib/retiredRoutes';

// Route transitions used to be wrapped in a top-level AnimatePresence
// (mode="wait") keyed on location.pathname, unmounting/remounting this
// entire ~40-route tree (Layout, Navbar, Footer included) on every
// navigation, gated on an exit animation finishing first. Under perfectly
// normal click pacing — not just rapid-fire — that exit/enter handshake
// could desync: the URL updates but AnimatePresence never mounts the new
// page, leaving the previous page stuck on screen until a manual reload.
// Removed outright rather than retimed; a page-transition fade isn't worth
// users hitting a stuck app. See git history if a lighter, non-blocking
// per-page fade is wanted later (CSS animation on mount, no exit gating).

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <>
    <PageHead />
    <Routes location={location}>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/talent" element={<TalentDirectory />} />
            <Route path="/talent/requests" element={<TalentRequests />} />
            <Route path="/talent/:id" element={<TalentProfile />} />
            <Route path="/talent/:id/cv" element={<EmployerCv />} />
            <Route path="/cv" element={<CvBuilder />} />
            <Route path="/cv/cover-letter" element={<CoverLetter />} />
            <Route path="/wri" element={<Readiness />} />
            <Route path="/employers" element={<Employers />} />
            <Route path="/opportunities" element={<Opportunities />} />
            <Route path="/jobs/:id" element={<JobDetail />} />
            <Route path="/job-alerts" element={<JobAlerts />} />
            <Route path="/job-alerts/manage" element={<JobAlertManage />} />
            <Route path="/about" element={<About />} />
            <Route path="/how-we-use-ai" element={<HowWeUseAi />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/profile/create" element={<ProfileCreate />} />
            <Route path="/apply/:jobId" element={<JobApply />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/quickwork"
              element={
                <ProtectedRoute>
                  <QuickWork />
                </ProtectedRoute>
              }
            />
            <Route
              path="/levav28"
              element={
                <ProtectedRoute>
                  <PracticeWeek />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pledge"
              element={
                <ProtectedRoute>
                  <Pledge />
                </ProtectedRoute>
              }
            />
            <Route
              path="/matches"
              element={
                <ProtectedRoute>
                  <Matches />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <Notifications />
                </ProtectedRoute>
              }
            />
            <Route
              path="/matches/apply"
              element={
                <ProtectedRoute>
                  <ApplyToMatches />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-jobs"
              element={
                <ProtectedRoute>
                  <MyJobs />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/jobs"
              element={
                <ProtectedRoute>
                  <AdminJobs />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employer/jobs"
              element={
                <ProtectedRoute>
                  <EmployerJobs />
                </ProtectedRoute>
              }
            />
            {/* Retired prototype routes (PDR-0025). These pages ran on sample
                data; old links and bookmarks land on the nearest working page
                instead. The page files stay in the repository until each
                surface is built for real. */}
            {RETIRED_ROUTES.map(([from, to]) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}
          </Route>
      {/* Sign-in fills the screen: no menus to lead a person away from the form. */}
      <Route path="/auth" element={<Auth />} />
      {/* Catch-all 404 route */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </>
  );
}

export default function App() {
  // Preserve old bookmarked hash URLs while moving the public site to clean
  // browser paths. Vercel's SPA rewrite serves index.html for direct visits.
  if (window.location.hash.startsWith('#/')) {
    window.history.replaceState(null, '', window.location.hash.slice(1));
  }

  return (
    <TRPCProvider>
      <BrowserRouter>
        <NewVersion />
        <AnimatedRoutes />
      </BrowserRouter>
    </TRPCProvider>
  );
}
