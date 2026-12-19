import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SemesterProvider } from './contexts/SemesterContext';
import { AppShell } from './components/AppShell';
import { GlobalQueryStatusPopup } from './components/GlobalQueryStatusPopup';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { FacultyAssignmentsPage, FacultyAttendancePage, FacultyClassesPage, FacultyDashboard } from './pages/faculty/FacultyDashboard';
import { EvaluationWorkspace } from './pages/faculty/EvaluationWorkspace';
import { StudentAssignmentsPage, StudentAttendancePage, StudentDashboard, StudentMarksPage } from './pages/student/StudentPortal';
import { StudentDetailPage } from './pages/student/StudentDetailPage';
import { StudentSubjectsPage } from './pages/student/StudentSubjectsPage';
import { AdminAcademicSetupPage, AdminDashboard, AdminOversightBackupPage, AdminUsersPage } from './pages/admin/AdminPortal';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminAssignmentAnalyticsPage } from './pages/admin/AdminAssignmentAnalyticsPage';
import { AdminFeesPage } from './pages/admin/AdminFeesPage';
import { AdminCollegeBrandingPage } from './pages/admin/AdminCollegeBrandingPage';
import { ExamControllerPortal } from './pages/exam/ExamControllerPortal';
import { StudentExamPage } from './pages/student/StudentExamPage';
import { HodDashboard, HodOversightPage } from './pages/hod/HodPortal';
import { CalendarPage, NotificationsPage, SettingsPage } from './pages/shared/CalendarAndSettings';
import { AnnouncementsPage, LearningResourcesPage } from './pages/shared/ResourcesAndAnnouncements';
import { SyllabusPage } from './pages/shared/SyllabusPage';
import { CollegeMailPage } from './pages/shared/CollegeMailPage';
import { StudentRequestsPage } from './pages/shared/StudentAndAdminRequestsPage';
import { ProxySubstitutionPage } from './pages/shared/ProxySubstitutionPage';
import { AttendanceReportsPage } from './pages/shared/AttendanceReportsPage';
import { ActivityHistoryPage } from './pages/shared/ActivityHistoryPage';
import { OnboardingStaffPortal } from './pages/onboarding/OnboardingStaffPortal';
import { UserRole } from './types/erp';
import { reportTechnicalError } from './lib/errorReporting';

const RequireRole: React.FC<{ allowed: UserRole[]; children: React.ReactNode }> = ({ allowed, children }) => {
  const { profile } = useAuth();
  if (!profile || profile.status !== 'approved') return <Navigate to="/" replace />;
  if (!allowed.includes(profile.role)) return <Navigate to={`/${profile.role}`} replace />;
  return <>{children}</>;
};

const GENERAL_ERP_ROLES: UserRole[] = ['admin', 'hod', 'faculty', 'student', 'exam_controller', 'onboarding_staff'];

const AppRoutes: React.FC = () => {
  const { profile, loading, recovering } = useAuth();
  if (loading) return <div style={{ padding: 40 }}>Loading College ERP...</div>;
  if (recovering) return <ResetPasswordPage />;
  if (!profile || profile.status !== 'approved') return <LoginPage />;

  const homePath = `/${profile.role}`;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/admin" element={<RequireRole allowed={['admin']}><AdminDashboard /></RequireRole>} />
        <Route path="/admin/users" element={<RequireRole allowed={['admin']}><AdminUsersPage /></RequireRole>} />
        <Route path="/admin/assignments" element={<RequireRole allowed={['admin']}><AdminAssignmentAnalyticsPage /></RequireRole>} />
        <Route path="/admin/academic" element={<RequireRole allowed={['admin']}><AdminAcademicSetupPage /></RequireRole>} />
        <Route path="/admin/oversight" element={<RequireRole allowed={['admin']}><AdminOversightBackupPage /></RequireRole>} />
        <Route path="/activity-history" element={<RequireRole allowed={['admin', 'hod']}><ActivityHistoryPage /></RequireRole>} />
        <Route path="/admin/reports" element={<RequireRole allowed={['admin']}><AdminReportsPage /></RequireRole>} />
        <Route path="/technical_support" element={<RequireRole allowed={['technical_support']}><AdminReportsPage /></RequireRole>} />
        <Route path="/admin/fees" element={<RequireRole allowed={['admin']}><AdminFeesPage /></RequireRole>} />
        <Route path="/admin/branding" element={<RequireRole allowed={['admin']}><AdminCollegeBrandingPage /></RequireRole>} />
        <Route path="/admin/exams" element={<RequireRole allowed={['admin']}><ExamControllerPortal /></RequireRole>} />
        <Route path="/exam_controller" element={<RequireRole allowed={['exam_controller', 'admin']}><ExamControllerPortal /></RequireRole>} />
        <Route path="/exam-controller" element={<RequireRole allowed={['exam_controller', 'admin']}><ExamControllerPortal /></RequireRole>} />
        <Route path="/onboarding_staff" element={<RequireRole allowed={['onboarding_staff', 'admin']}><OnboardingStaffPortal /></RequireRole>} />
        <Route path="/onboarding" element={<RequireRole allowed={['onboarding_staff', 'admin']}><OnboardingStaffPortal /></RequireRole>} />

        <Route path="/faculty" element={<RequireRole allowed={['faculty']}><FacultyDashboard /></RequireRole>} />
        <Route path="/faculty/classes" element={<RequireRole allowed={['faculty']}><FacultyClassesPage /></RequireRole>} />
        <Route path="/faculty/attendance" element={<RequireRole allowed={['faculty']}><FacultyAttendancePage /></RequireRole>} />
        <Route path="/faculty/assignments" element={<RequireRole allowed={['faculty']}><FacultyAssignmentsPage /></RequireRole>} />
        <Route path="/faculty/evaluate" element={<RequireRole allowed={['faculty']}><EvaluationWorkspace /></RequireRole>} />

        <Route path="/student" element={<RequireRole allowed={['student']}><StudentDashboard /></RequireRole>} />
        <Route path="/student/subjects" element={<RequireRole allowed={['student']}><StudentSubjectsPage /></RequireRole>} />
        <Route path="/student/attendance" element={<RequireRole allowed={['student']}><StudentAttendancePage /></RequireRole>} />
        <Route path="/student/assignments" element={<RequireRole allowed={['student']}><StudentAssignmentsPage /></RequireRole>} />
        <Route path="/student/marks" element={<RequireRole allowed={['student']}><StudentMarksPage /></RequireRole>} />
        <Route path="/student/exams" element={<RequireRole allowed={['student']}><StudentExamPage /></RequireRole>} />

        <Route path="/students/:studentId" element={<RequireRole allowed={['admin', 'hod', 'faculty', 'student', 'exam_controller']}><StudentDetailPage /></RequireRole>} />

        <Route path="/hod" element={<RequireRole allowed={['hod']}><HodDashboard /></RequireRole>} />
        <Route path="/hod/oversight" element={<RequireRole allowed={['hod']}><HodOversightPage /></RequireRole>} />

        <Route path="/resources" element={<RequireRole allowed={GENERAL_ERP_ROLES}><LearningResourcesPage /></RequireRole>} />
        <Route path="/syllabus" element={<RequireRole allowed={GENERAL_ERP_ROLES}><SyllabusPage /></RequireRole>} />
        <Route path="/mail" element={<RequireRole allowed={GENERAL_ERP_ROLES}><CollegeMailPage /></RequireRole>} />
        <Route path="/requests" element={<RequireRole allowed={['student', 'hod', 'admin']}><StudentRequestsPage /></RequireRole>} />
        <Route path="/substitutions" element={<RequireRole allowed={['faculty', 'hod', 'admin']}><ProxySubstitutionPage /></RequireRole>} />
        <Route path="/attendance-reports" element={<RequireRole allowed={['admin', 'hod', 'faculty']}><AttendanceReportsPage /></RequireRole>} />
        <Route path="/announcements" element={<RequireRole allowed={GENERAL_ERP_ROLES}><AnnouncementsPage /></RequireRole>} />
        <Route path="/calendar" element={<RequireRole allowed={GENERAL_ERP_ROLES}><CalendarPage /></RequireRole>} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to={homePath} replace />} />
      </Route>
    </Routes>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportTechnicalError('react_render_error', error, { componentStack: info.componentStack });
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div className="card" style={{ maxWidth: 460, width: '100%' }}>
            <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>{this.state.message}</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload Portal</button>
              <button className="btn" onClick={() => { localStorage.removeItem('college-erp-auth-v3'); window.location.href = '/'; }}>Reset Session</button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => (
  <AppErrorBoundary>
    <AuthProvider>
      <SemesterProvider>
        <BrowserRouter>
          <AppRoutes />
          <GlobalQueryStatusPopup />
        </BrowserRouter>
      </SemesterProvider>
    </AuthProvider>
  </AppErrorBoundary>
);
export default App;
