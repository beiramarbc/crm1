import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { LeadsProvider } from "./leads/LeadsContext";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { NewClientPage } from "./pages/NewClientPage";
import { NewPropertyPage } from "./pages/NewPropertyPage";
import { PropertiesHomePage } from "./pages/PropertiesHomePage";
import { SignupPage } from "./pages/SignupPage";
import "./App.css";

export default function App() {
  return (
    <AuthProvider>
      <LeadsProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/cadastro" element={<SignupPage />} />
          <Route path="/imoveis" element={<PropertiesHomePage />} />
          <Route path="/imoveis/novo" element={<NewPropertyPage />} />
          <Route path="/inicio" element={<HomePage />} />
          <Route path="/inicio/novo" element={<NewClientPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </LeadsProvider>
    </AuthProvider>
  );
}
