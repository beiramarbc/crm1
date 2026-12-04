import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { NotificationsProvider } from "./crm/NotificationsContext";
import { PresentationsProvider } from "./crm/PresentationsContext";
import { LeadsProvider } from "./leads/LeadsContext";
import { ClientPresentationPage } from "./pages/ClientPresentationPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { NewClientPage } from "./pages/NewClientPage";
import { NewPropertyPage } from "./pages/NewPropertyPage";
import { PresentationSendPage } from "./pages/PresentationSendPage";
import { PropertiesHomePage } from "./pages/PropertiesHomePage";
import { PropertyDetailPage } from "./pages/PropertyDetailPage";
import { SignupPage } from "./pages/SignupPage";
import { PropertiesProvider } from "./properties/PropertiesContext";
import "./App.css";

export default function App() {
  return (
    <AuthProvider>
      <NotificationsProvider>
        <LeadsProvider>
          <PropertiesProvider>
            <PresentationsProvider>
              <Routes>
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/cadastro" element={<SignupPage />} />
                <Route path="/imoveis" element={<PropertiesHomePage />} />
                <Route path="/imoveis/novo" element={<NewPropertyPage />} />
                <Route
                  path="/imoveis/:propertyId"
                  element={<PropertyDetailPage />}
                />
                <Route
                  path="/imoveis/:propertyId/apresentacao"
                  element={<PresentationSendPage />}
                />
                <Route path="/inicio" element={<HomePage />} />
                <Route path="/inicio/novo" element={<NewClientPage />} />
                <Route path="/p/:token" element={<ClientPresentationPage />} />
                <Route path="*" element={<Navigate to="/login" replace />} />
              </Routes>
            </PresentationsProvider>
          </PropertiesProvider>
        </LeadsProvider>
      </NotificationsProvider>
    </AuthProvider>
  );
}
