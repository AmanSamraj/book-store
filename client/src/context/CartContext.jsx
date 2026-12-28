import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'chapter-leaf:cart:v1';

function readSavedCart() {
  if (typeof window === 'undefined') return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string'
      && Number.isInteger(item.quantity) && item.quantity > 0 && Number.isFinite(Number(item.price)))
      .map((item) => ({ ...item, price: Number(item.price) }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readSavedCart);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => { setHydrated(true); }, []);
  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try { window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items)); }
    catch { /* The in-memory cart remains available when storage is blocked or full. */ }
  }, [items, hydrated]);

  const addItem = (book) => setItems((current) => {
    const existing = current.find((item) => item.id === book.id);
    return existing ? current.map((item) => item.id === book.id ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { ...book, quantity: 1 }];
  });
  const removeItem = (id) => setItems((current) => current.filter((item) => item.id !== id));
  const value = useMemo(() => ({ items, addItem, removeItem, clear: () => setItems([]), count: items.reduce((sum, item) => sum + item.quantity, 0) }), [items]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
