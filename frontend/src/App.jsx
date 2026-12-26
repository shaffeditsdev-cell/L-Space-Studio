// Top-level routing by role. Each area is its own lazily loaded bundle, so a client's browser never
// downloads the studio workspace. These redirects are for comfort; the API enforces every role on the server.
//
//   /login              the one sign-in page. The account decides which side opens.
//   /studio-login, /client   older addresses of the same page. Signed-in clients see a neutral 404 on the first.
//   /client/dashboard   client portal (clients only)
//   everything else     the studio workspace: full app for admin, assigned work for team
import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./lib/auth.js";
import { Login } from "./pages/Login.jsx";
import { useTheme } from "./lib/theme.jsx";
import SwitchedLogin from "./components/SwitchedLogin.jsx";
import NotFound from "./pages/NotFound.jsx";

const AdminApp = lazy(() => import("./AdminApp.jsx"));
const TeamApp = lazy(() => import("./pages/team/TeamApp.jsx"));
const ClientApp = lazy(() => import("./pages/client/ClientApp.jsx"));

export function Loading() { useTheme("auth"); return <main><p className="m pulse" role="status" style={{ marginTop: 80, textAlign: "center" }}>Loading…</p></main>; }

function Workspace({ user }) {
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "admin") return <AdminApp />;
  if (user.role === "team") return <TeamApp />;
  return <ClientOnStudioPath />;
}

// A client on a studio path: the home page goes to their dashboard, anything else is "not found".
function ClientOnStudioPath() {
  return <Routes><Route index element={<Navigate to="/client/dashboard" replace />} /><Route path="*" element={<NotFound />} /></Routes>;
}

export default function App() {
  const { status, user } = useAuth();
  if (status === "loading") return <Loading />;
  const role = user?.role;
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={!user ? <Login /> : <Navigate to={role === "client" ? "/client/dashboard" : "/"} replace />} />
        <Route path="/studio-login" element={role === "client" ? <NotFound /> : user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/client" element={!user ? <Login /> : role === "client" ? <Navigate to="/client/dashboard" replace /> : <Navigate to="/" replace />} />
        <Route path="/client/*" element={!user ? <Navigate to="/login" replace /> : role === "client" ? <ClientApp /> : <Navigate to="/" replace />} />
        <Route path="/*" element={<Workspace user={user} />} />
      </Routes>
      <SwitchedLogin />
    </Suspense>
  );
}
