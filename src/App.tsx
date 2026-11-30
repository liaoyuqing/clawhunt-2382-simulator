import { Navigate, Route, Routes } from "react-router-dom";
import SimulatorRoute from "./pages/SimulatorRoute";

export default function App() {
  return (
    <Routes>
      <Route path="/commission/simulator" element={<SimulatorRoute />} />
      <Route path="/" element={<Navigate to="/commission/simulator" replace />} />
      <Route path="*" element={<Navigate to="/commission/simulator" replace />} />
    </Routes>
  );
}
