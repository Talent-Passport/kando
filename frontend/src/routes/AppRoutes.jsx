import { Routes, Route } from "react-router-dom";
import ProtectedRoute from "../components/layout/ProtectedRoute";
import AdminRoute from "../components/layout/AdminRoute";

import HomePage from "../pages/HomePage";
import Login from "../pages/Login";
import Signup from "../pages/Signup";
import ForgotPassword from "../pages/ForgotPassword";
import VerifyEmail from "../pages/VerifyEmail";
import ResetPassword from "../pages/ResetPassword";
import Dashboard from "../pages/Dashboard";
import UploadProfile from "../pages/UploadProfile";
import Score from "../pages/Score";
import SimulationInstructions from "../pages/SimulationInstructions";
import SimulationQuestions from "../pages/SimulationQuestions";
import TalentPassport from "../pages/TalentPassport";
import StudyPath from "../pages/StudyPath";
import Reliability from "../pages/Reliability";
import AdminLayout from "../pages/admin/AdminLayout";
import AdminHome from "../pages/admin/AdminHome";
import { adminSections } from "../pages/admin/adminSections";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/verify-email/:uid/:token" element={<VerifyEmail />} />
      <Route path="/reset-password/:uid/:token" element={<ResetPassword />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/upload"
        element={
          <ProtectedRoute>
            <UploadProfile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/upload/reliability"
        element={
          <ProtectedRoute>
            <Reliability />
          </ProtectedRoute>
        }
      />
      <Route
        path="/score"
        element={
          <ProtectedRoute>
            <Score />
          </ProtectedRoute>
        }
      />
      <Route
        path="/simulation/instructions"
        element={
          <ProtectedRoute>
            <SimulationInstructions />
          </ProtectedRoute>
        }
      />
      <Route
        path="/simulation/questions"
        element={
          <ProtectedRoute>
            <SimulationQuestions />
          </ProtectedRoute>
        }
      />
      <Route
        path="/talent-passport"
        element={
          <ProtectedRoute>
            <TalentPassport />
          </ProtectedRoute>
        }
      />
      <Route
        path="/study-path"
        element={
          <ProtectedRoute>
            <StudyPath />
          </ProtectedRoute>
        }
      />

      {/* Admin panel (staff only). Sections come from adminSections.js. */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route index element={<AdminHome />} />
        {adminSections.map(({ path, Component, children = [] }) => (
          <Route key={path} path={path}>
            <Route index element={<Component />} />
            {children.map((child) => (
              <Route key={child.path} path={child.path} element={<child.Component />} />
            ))}
          </Route>
        ))}
      </Route>
    </Routes>
  );
}
