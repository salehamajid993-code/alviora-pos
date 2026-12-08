"use client";

import React, { useEffect, useState } from "react";
import { Plus, Package, Trash2 } from "lucide-react";

export interface ProductItem {
  id: number;
  name: string;
  category: string;
  price: number;
  stock: number;
}

export const PRODUCTS_STORAGE_KEY = "alviora_pos_products_v1";

export const defaultProducts: ProductItem[] = [
  { id: 1, name: "Cold Coffee", category: "Beverages", price: 120, stock: 45 },
  { id: 2, name: "Veg Club Sandwich", category: "Snacks", price: 160, stock: 30 },
  { id: 3, name: "Margherita Pizza", category: "Mains", price: 290, stock: 20 },
  { id: 4, name: "Chocolate Brownie", category: "Desserts", price: 110, stock: 25 },
  { id: 5, name: "Masala Chai", category: "Beverages", price: 50, stock: 60 },
  { id: 6, name: "French Fries", category: "Snacks", price: 130, stock: 35 },
];

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Beverages");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (saved) {
        setProducts(JSON.parse(saved));
      } else {
        setProducts(defaultProducts);
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(defaultProducts));
      }
    } catch {
      setProducts(defaultProducts);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch {
      // ignore storage errors
    }
  }, [products, loaded]);

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    const numericStock = Number(stock);

    if (!name.trim() || numericPrice <= 0) return;

    const newItem: ProductItem = {
      id: Date.now(),
      name: name.trim(),
      category,
      price: numericPrice,
      stock: numericStock >= 0 ? numericStock : 0,
    };

    setProducts((prev) => [newItem, ...prev]);
    setName("");
    setPrice("");
    setStock("");
  };

  const handleDelete = (id: number) => {
    setProducts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Package className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">Add New Product</h2>
        </div>

        <form
          onSubmit={handleAddProduct}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            placeholder="Item name (e.g. Paneer Wrap)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          >
            <option value="Beverages">Beverages</option>
            <option value="Snacks">Snacks</option>
            <option value="Mains">Mains</option>
            <option value="Desserts">Desserts</option>
          </select>

          <input
            type="number"
            placeholder="Price (₹)"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />

          <input
            type="number"
            placeholder="Stock qty"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        </form>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">
            Products Catalog ({products.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Price</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {item.name}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{item.category}</td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    ₹{item.price}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{item.stock} units</td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      aria-label="Delete product"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
