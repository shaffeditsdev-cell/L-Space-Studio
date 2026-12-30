// Admin workspace: the full studio app, unchanged, with its data loaded from and saved to the server.
import { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Home from "./pages/Home.jsx";
import { LeadList, LeadDetail } from "./pages/Leads.jsx";
import { ProjectList, ProjectDetail, ProjectForm, ProjectScan } from "./pages/Projects.jsx";
import { DeckList, DeckDetail } from "./pages/Designs.jsx";
import { ScheduleList, ScheduleDetail } from "./pages/Schedule.jsx";
import { QuotationList, InvoiceList, DocEditor } from "./pages/Billing.jsx";
import { PaymentList } from "./pages/Payments.jsx";
import Money from "./pages/Money.jsx";
import People from "./pages/People.jsx";
import Clients, { ClientDetail } from "./pages/Clients.jsx";
import Daily from "./pages/Daily.jsx";
import Todo from "./pages/Todo.jsx";
import ViewAsClient from "./pages/client/ViewAsClient.jsx";
import { startSync } from "./store/sync.js";
import { startVoiceBar } from "./components/voiceBar.js";
import { Loading } from "./App.jsx";

export default function AdminApp() {
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState("");
  const load = () => { setErr(""); startSync().then(() => { startVoiceBar(); setReady(true); }, (e) => setErr(e.message)); };
  useEffect(() => { document.title = "LSPACE Studio"; load(); }, []);
  if (err) return <main className="auth"><div className="card"><h2 style={{ marginTop: 0 }}>Could not load studio data</h2><p className="m">{err}</p><button className="p" onClick={load}>Try again</button></div></main>;
  if (!ready) return <Loading />;
  return (
    <Routes>
      <Route path="view-as-client/:job/*" element={<ViewAsClient />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="leads" element={<LeadList />} />
        <Route path="leads/:id" element={<LeadDetail />} />
        <Route path="projects" element={<ProjectList />} />
        <Route path="projects/new" element={<ProjectForm />} />
        <Route path="projects/:id" element={<ProjectDetail />} />
        <Route path="projects/:id/edit" element={<ProjectForm />} />
        <Route path="projects/:id/scan" element={<ProjectScan />} />
        <Route path="designs" element={<DeckList />} />
        <Route path="designs/:id" element={<DeckDetail />} />
        <Route path="schedule" element={<ScheduleList />} />
        <Route path="schedule/:id" element={<ScheduleDetail />} />
        <Route path="quotations" element={<QuotationList />} />
        <Route path="quotations/:id/:qid?" element={<DocEditor inv={false} />} />
        <Route path="invoices" element={<InvoiceList />} />
        <Route path="invoices/:id" element={<DocEditor inv={true} />} />
        <Route path="payments" element={<PaymentList />} />
        <Route path="money" element={<Money />} />
        <Route path="daily" element={<Daily />} />
        <Route path="todo" element={<Todo />} />
        <Route path="people" element={<People />} />
        <Route path="clients" element={<Clients />} />
        <Route path="clients/:id" element={<ClientDetail />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
