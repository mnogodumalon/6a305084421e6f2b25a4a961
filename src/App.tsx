import '@/lib/sentry';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import AdminPage from '@/pages/AdminPage';
import KundenverwaltungPage from '@/pages/KundenverwaltungPage';
import KatzenerfassungPage from '@/pages/KatzenerfassungPage';
import ZusatzleistungenPage from '@/pages/ZusatzleistungenPage';
import BuchungsverwaltungPage from '@/pages/BuchungsverwaltungPage';
import PublicFormKundenverwaltung from '@/pages/public/PublicForm_Kundenverwaltung';
import PublicFormKatzenerfassung from '@/pages/public/PublicForm_Katzenerfassung';
import PublicFormZusatzleistungen from '@/pages/public/PublicForm_Zusatzleistungen';
import PublicFormBuchungsverwaltung from '@/pages/public/PublicForm_Buchungsverwaltung';
// <public:imports>
// </public:imports>
// <custom:imports>
const NeueBuchungPage = lazy(() => import('@/pages/intents/NeueBuchungPage'));
const CheckInPage = lazy(() => import('@/pages/intents/CheckInPage'));
// </custom:imports>

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/6a3050852e0656d476a5ea3d" element={<PublicFormKundenverwaltung />} />
              <Route path="public/6a30508529d39d2825d9ff33" element={<PublicFormKatzenerfassung />} />
              <Route path="public/6a3050845f58acb9cac272a4" element={<PublicFormZusatzleistungen />} />
              <Route path="public/6a30508571126efb1d6a3d90" element={<PublicFormBuchungsverwaltung />} />
              {/* <public:routes> */}
              {/* </public:routes> */}
              <Route element={<Layout />}>
                <Route index element={<DashboardOverview />} />
                <Route path="kundenverwaltung" element={<KundenverwaltungPage />} />
                <Route path="katzenerfassung" element={<KatzenerfassungPage />} />
                <Route path="zusatzleistungen" element={<ZusatzleistungenPage />} />
                <Route path="buchungsverwaltung" element={<BuchungsverwaltungPage />} />
                <Route path="admin" element={<AdminPage />} />
                {/* <custom:routes> */}
                <Route path="intents/neue-buchung" element={<Suspense fallback={null}><NeueBuchungPage /></Suspense>} />
                <Route path="intents/check-in" element={<Suspense fallback={null}><CheckInPage /></Suspense>} />
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
