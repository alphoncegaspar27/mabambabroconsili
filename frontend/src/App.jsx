
import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import About  from "./pages/About";
import Academics from "./pages/Academics";
import Events from "./pages/Events";
import EventDetail from "./pages/EventDetail";
import Feedback from "./pages/Feedback";
import Contact from "./pages/Contact";
import PortalLogin from "./pages/PortalLogin";
import StudentResults from "./pages/StudentResults";

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const TeacherDashboard = lazy(() => import("./pages/TeacherDashboard"));

function StaffDashboard({ children }) {
  return (
    <>
      <div className="portal-navbar"><Navbar /></div>
      <Suspense fallback={<main className="portal-loading">Loading staff workspace...</main>}>
        {children}
      </Suspense>
    </>
  );
}

const router = createBrowserRouter([
  { path: "/student/login", element: <PortalLogin role="student" /> },
  { path: "/student/results", element: <StudentResults /> },
  { path: "/student/password", element: <StudentResults changePassword /> },
  { path: "/staff/login", element: <PortalLogin role="staff" /> },
  { path: "/admin/login", element: <PortalLogin role="admin" /> },
  { path: "/headmaster/login", element: <PortalLogin role="headmaster" /> },
  { path: "/headmaster", element: <StaffDashboard><AdminDashboard role="headmaster" /></StaffDashboard> },
  { path: "/teacher/login", element: <PortalLogin role="teacher" /> },
  { path: "/teacher", element: <StaffDashboard><TeacherDashboard /></StaffDashboard> },
  { path: "/admin", element: <StaffDashboard><AdminDashboard /></StaffDashboard> },
  {
    element: <MainLayout />,
    children: [
      {
        path: "/",
        element: <Home />,
      },
      {
        path: "/about",
        element: <About />,
      },
      /*
      {
        path: "/Academics",
        element: <Academics />,
      },*/
      {
        path: "/events/:eventId",
        element: <EventDetail />,
      },
      {
        path: "/Events",
        element: <Events />,
      },
      { path: "/feedback", 
        element: <Feedback /> 
      },
      { path: "/contact", 
        element: <Contact /> 
      },
    ],
  },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
