import { createContext, useContext, useMemo, useState } from 'react';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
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
