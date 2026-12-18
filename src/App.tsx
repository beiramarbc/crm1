import { Navigate, Route, Routes } from "react-router-dom";
import { AgendaProvider } from "./agenda/AgendaContext";
import { AuthProvider } from "./auth/AuthContext";
import { NotificationsProvider } from "./crm/NotificationsContext";
import { PresentationsProvider } from "./crm/PresentationsContext";
import { VitrinesProvider } from "./crm/VitrinesContext";
import { LeadsProvider } from "./leads/LeadsContext";
import { AdminBrokersPage } from "./pages/AdminBrokersPage";
import { AdminEditBrokerPage } from "./pages/AdminEditBrokerPage";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { AdminNewBrokerPage } from "./pages/AdminNewBrokerPage";
import { AdminPage } from "./pages/AdminPage";
import { AdminSignupPage } from "./pages/AdminSignupPage";
import { AgendaPage } from "./pages/AgendaPage";
import { BrokerAccessPage } from "./pages/BrokerAccessPage";
import { BrokerProfilePage } from "./pages/BrokerProfilePage";
import { ClientPresentationPage } from "./pages/ClientPresentationPage";
import { ClientPresentationVitrinePage } from "./pages/ClientPresentationVitrinePage";
import { ClientPresentationVitrinePropertyPage } from "./pages/ClientPresentationVitrinePropertyPage";
import { ClientVitrinePage } from "./pages/ClientVitrinePage";
import { ClientVitrinePropertyPage } from "./pages/ClientVitrinePropertyPage";
import { ClientsListPage } from "./pages/ClientsListPage";
import { HomePage } from "./pages/HomePage";
import { LeadHistoryPage } from "./pages/LeadHistoryPage";
import { LoginPage } from "./pages/LoginPage";
import { NewClientPage } from "./pages/NewClientPage";
import { EditPropertyPage } from "./pages/EditPropertyPage";
import { NewPropertyPage } from "./pages/NewPropertyPage";
import { PresentationSendPage } from "./pages/PresentationSendPage";
import { PropertiesHomePage } from "./pages/PropertiesHomePage";
import { PropertyDetailPage } from "./pages/PropertyDetailPage";
import { PropertyZonePage } from "./pages/PropertyZonePage";
import { SignupPage } from "./pages/SignupPage";
import { VitrinePage } from "./pages/VitrinePage";
import { VitrineSendPage } from "./pages/VitrineSendPage";
import { PropertiesProvider } from "./properties/PropertiesContext";
import { ThemeProvider } from "./theme/ThemeContext";
import "./App.css";

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NotificationsProvider>
          <LeadsProvider>
            <AgendaProvider>
              <PropertiesProvider>
                <PresentationsProvider>
                  <VitrinesProvider>
                    <Routes>
                      <Route path="/" element={<Navigate to="/login" replace />} />
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/cadastro" element={<SignupPage />} />
                      <Route path="/admin/login" element={<AdminLoginPage />} />
                      <Route path="/admin/cadastro" element={<AdminSignupPage />} />
                      <Route path="/admin" element={<AdminPage />} />
                      <Route
                        path="/admin/corretor/novo"
                        element={<AdminNewBrokerPage />}
                      />
                      <Route
                        path="/admin/corretores"
                        element={<AdminBrokersPage />}
                      />
                      <Route
                        path="/admin/corretor/:email/editar"
                        element={<AdminEditBrokerPage />}
                      />
                      <Route path="/acesso/:token" element={<BrokerAccessPage />} />
                      <Route path="/imoveis" element={<PropertiesHomePage />} />
                      <Route path="/imoveis/novo" element={<NewPropertyPage />} />
                      <Route
                        path="/imoveis/:propertyId/editar"
                        element={<EditPropertyPage />}
                      />
                      <Route
                        path="/imoveis/zona/:zoneId"
                        element={<PropertyZonePage />}
                      />
                      <Route path="/imoveis/vitrine" element={<VitrinePage />} />
                      <Route
                        path="/imoveis/vitrine/compartilhar"
                        element={<VitrineSendPage />}
                      />
                      <Route
                        path="/imoveis/:propertyId"
                        element={<PropertyDetailPage />}
                      />
                      <Route
                        path="/imoveis/:propertyId/apresentacao"
                        element={<PresentationSendPage />}
                      />
                      <Route path="/perfil" element={<BrokerProfilePage />} />
                      <Route path="/inicio" element={<HomePage />} />
                      <Route path="/inicio/novo" element={<NewClientPage />} />
                      <Route path="/inicio/lista" element={<ClientsListPage />} />
                      <Route
                        path="/inicio/lead/:leadId"
                        element={<LeadHistoryPage />}
                      />
                      <Route path="/agenda" element={<AgendaPage />} />
                      <Route
                        path="/p/:token"
                        element={<ClientPresentationPage />}
                      />
                      <Route
                        path="/p/:token/vitrine"
                        element={<ClientPresentationVitrinePage />}
                      />
                      <Route
                        path="/p/:token/vitrine/imovel/:propertyId"
                        element={<ClientPresentationVitrinePropertyPage />}
                      />
                      <Route path="/v/:token" element={<ClientVitrinePage />} />
                      <Route
                        path="/v/:token/imovel/:propertyId"
                        element={<ClientVitrinePropertyPage />}
                      />
                      <Route path="*" element={<Navigate to="/login" replace />} />
                    </Routes>
                  </VitrinesProvider>
                </PresentationsProvider>
              </PropertiesProvider>
            </AgendaProvider>
          </LeadsProvider>
        </NotificationsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
