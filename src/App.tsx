import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { Home } from "./pages/Home";
import { Services } from "./pages/Services";
import { Track } from "./pages/Track";
import { About } from "./pages/About";
import { Contact } from "./pages/Contact";
import { Products } from "./pages/Products";
import { Admin } from "./pages/Admin";
import { CustomerPortal } from "./pages/CustomerPortal";
import { CourierPortal } from "./pages/CourierPortal";
import { SupportPortal } from "./pages/SupportPortal";
import { AlertOverlay } from "./components/AlertOverlay";
import { SiteClosedScreen } from "./components/SiteClosedScreen";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-white">
        <SiteClosedScreen />
        <AlertOverlay />
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/services" element={<Services />} />
            <Route path="/products" element={<Products />} />
            <Route path="/track" element={<Track />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/portal" element={<CustomerPortal />} />
            <Route path="/courier" element={<CourierPortal />} />
            <Route path="/support" element={<SupportPortal />} />
          </Routes>
        </main>
        <Footer />
        <Toaster position="top-center" richColors />
      </div>
    </BrowserRouter>
  );
}
