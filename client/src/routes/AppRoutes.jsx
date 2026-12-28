import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Navbar } from '../components/Navbar.jsx';
import { Footer } from '../components/Footer.jsx';
import { ProtectedRoute } from './ProtectedRoute.jsx';
import BookDetail from '../pages/BookDetail.jsx';
import Cart from '../pages/Cart.jsx';
import Login from '../pages/Login.jsx';
import Register from '../pages/Register.jsx';
import CustomerDashboard from '../pages/CustomerDashboard.jsx';
import HomePage from '../pages/HomePage.jsx';
import OrderConfirmationPage from '../pages/OrderConfirmationPage.jsx';

const CheckoutPage = lazy(() => import('../pages/CheckoutPage.jsx'));
const SellerDashboard = lazy(() => import('../pages/SellerDashboard.jsx'));
const AdminDashboard = lazy(() => import('../pages/AdminDashboard.jsx'));

function NotFound() {
  return <main className="page-shell py-24 text-center"><p className="eyebrow">Lost between the pages?</p><h1 className="mt-3 font-display text-4xl">That shelf isn’t here.</h1><Link className="mt-6 inline-block text-olive underline" to="/">Back to the bookstore</Link></main>;
}

export default function AppRoutes() {
  return <BrowserRouter><div className="flex min-h-screen flex-col"><Navbar /><div className="flex-1"><Suspense fallback={<main className="page-shell py-16 text-center text-sm text-muted" role="status">Opening this page…</main>}><Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/books" element={<HomePage showHero={false} />} />
    <Route path="/books/:bookId" element={<BookDetail />} />
    <Route path="/cart" element={<Cart />} />
    <Route path="/login" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route element={<ProtectedRoute allowedRoles={['customer', 'seller', 'owner']} />}>
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/orders/:orderId" element={<OrderConfirmationPage />} />
    </Route>
    <Route element={<ProtectedRoute allowedRoles={['customer']} />}><Route path="/dashboard" element={<CustomerDashboard />} /></Route>
    <Route element={<ProtectedRoute allowedRoles={['seller']} />}><Route path="/seller" element={<SellerDashboard />} /></Route>
    <Route element={<ProtectedRoute allowedRoles={['owner']} />}><Route path="/owner" element={<AdminDashboard />} /></Route>
    <Route path="*" element={<NotFound />} />
  </Routes></Suspense></div><Footer /></div></BrowserRouter>;
}
