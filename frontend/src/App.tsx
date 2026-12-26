import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { getRoleHomePath } from './utils/format';

import { Login } from './pages/auth/Login';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { NotificationsCenter } from './pages/common/Notifications';
import { DietPlansPage } from './pages/common/DietPlans';

import { OwnerDashboard } from './pages/owner/Dashboard';
import { OwnerMembers } from './pages/owner/Members';
import { OwnerMemberDetails } from './pages/owner/MemberDetails';
import { OwnerTrainers } from './pages/owner/Trainers';
import { OwnerTrainerDetails } from './pages/owner/TrainerDetails';
import { OwnerMembershipPlans } from './pages/owner/MembershipPlans';
import { OwnerWorkouts } from './pages/owner/Workouts';
import { OwnerPayments } from './pages/owner/Payments';
import { OwnerSubscriptions } from './pages/owner/Subscriptions';
import { OwnerAttendance } from './pages/owner/Attendance';
import { OwnerReports } from './pages/owner/Reports';
import { OwnerSchedule } from './pages/owner/Schedule';
import { OwnerSettings } from './pages/owner/Settings';

import { TrainerDashboard } from './pages/trainer/Dashboard';
import { TrainerMyClients } from './pages/trainer/MyClients';
import { TrainerClientRequests } from './pages/trainer/ClientRequests';
import { TrainerClientDetails } from './pages/trainer/ClientDetails';
import { TrainerExerciseLibrary } from './pages/trainer/ExerciseLibrary';
import { TrainerExerciseBuilder } from './pages/trainer/ExerciseBuilder';
import { TrainerWorkoutBuilder } from './pages/trainer/WorkoutBuilder';
import { TrainerAssignedWorkouts } from './pages/trainer/AssignedWorkouts';
import { TrainerClientProgress } from './pages/trainer/ClientProgress';
import { TrainerVerifications } from './pages/trainer/Verifications';
import { TrainerFitmindReview } from './pages/trainer/FitmindReview';
import { TrainerSchedule } from './pages/trainer/Schedule';

import { MemberDashboard } from './pages/member/Dashboard';
import { MemberProfilePage } from './pages/member/Profile';
import { MemberMembership } from './pages/member/Membership';
import { MemberPayments } from './pages/member/Payments';
import { MemberFindTrainer } from './pages/member/FindTrainer';
import { MemberMyTrainer } from './pages/member/MyTrainer';
import { MemberTodayWorkout } from './pages/member/TodayWorkout';
import { MemberWorkoutHistory } from './pages/member/WorkoutHistory';
import { MemberAttendance } from './pages/member/Attendance';
import { MemberRewards } from './pages/member/Rewards';
import { MemberOnboarding } from './pages/member/Onboarding';
import { MemberFitmindPlan } from './pages/member/FitmindPlan';
import { MemberSchedule } from './pages/member/Schedule';
import { MemberMeasurements } from './pages/member/Measurements';

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHomePath(user.role)} replace />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />

            {/* Shared Notifications Center */}
            <Route
              path="/notifications"
              element={
                <ProtectedRoute allowedRoles={['owner', 'trainer', 'member']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<NotificationsCenter />} />
            </Route>

            {/* Owner Workspace */}
            <Route
              path="/owner"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/owner/dashboard" replace />} />
              <Route path="dashboard" element={<OwnerDashboard />} />
              <Route path="members" element={<OwnerMembers />} />
              <Route path="members/:id" element={<OwnerMemberDetails />} />
              <Route path="trainers" element={<OwnerTrainers />} />
              <Route path="trainers/:id" element={<OwnerTrainerDetails />} />
              <Route path="plans" element={<OwnerMembershipPlans />} />
              <Route path="workouts" element={<OwnerWorkouts />} />
              <Route path="diet-plans" element={<DietPlansPage />} />
              <Route path="payments" element={<OwnerPayments />} />
              <Route path="subscriptions" element={<OwnerSubscriptions />} />
              <Route path="attendance" element={<OwnerAttendance />} />
              <Route path="schedule" element={<OwnerSchedule />} />
              <Route path="reports" element={<OwnerReports />} />
              <Route path="settings" element={<OwnerSettings />} />
            </Route>

            {/* Trainer Workspace */}
            <Route
              path="/trainer"
              element={
                <ProtectedRoute allowedRoles={['trainer']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/trainer/dashboard" replace />} />
              <Route path="dashboard" element={<TrainerDashboard />} />
              <Route path="verifications" element={<TrainerVerifications />} />
              <Route path="fitmind" element={<TrainerFitmindReview />} />
              <Route path="diet-plans" element={<DietPlansPage />} />
              <Route path="clients" element={<TrainerMyClients />} />
              <Route path="clients/:id" element={<TrainerClientDetails />} />
              <Route path="requests" element={<TrainerClientRequests />} />
              <Route path="exercises" element={<TrainerExerciseLibrary />} />
              <Route path="exercises/new" element={<TrainerExerciseBuilder />} />
              <Route path="exercises/:id/edit" element={<TrainerExerciseBuilder />} />
              <Route path="workout-builder" element={<TrainerWorkoutBuilder />} />
              <Route path="assigned-workouts" element={<TrainerAssignedWorkouts />} />
              <Route path="schedule" element={<TrainerSchedule />} />
              <Route path="progress" element={<TrainerClientProgress />} />
            </Route>

            {/* Member Workspace */}
            <Route
              path="/member"
              element={
                <ProtectedRoute allowedRoles={['member']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/member/dashboard" replace />} />
              <Route path="dashboard" element={<MemberDashboard />} />
              <Route path="onboarding" element={<MemberOnboarding />} />
              <Route path="fitmind" element={<MemberFitmindPlan />} />
              <Route path="schedule" element={<MemberSchedule />} />
              <Route path="measurements" element={<MemberMeasurements />} />
              <Route path="profile" element={<MemberProfilePage />} />
              <Route path="membership" element={<MemberMembership />} />
              <Route path="payments" element={<MemberPayments />} />
              <Route path="find-trainer" element={<MemberFindTrainer />} />
              <Route path="my-trainer" element={<MemberMyTrainer />} />
              <Route path="today-workout" element={<MemberTodayWorkout />} />
              <Route path="workout-history" element={<MemberWorkoutHistory />} />
              <Route path="attendance" element={<MemberAttendance />} />
              <Route path="rewards" element={<MemberRewards />} />
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
};

export default App;
