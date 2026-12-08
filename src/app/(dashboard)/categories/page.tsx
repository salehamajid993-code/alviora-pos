"use client";

import React, { useEffect, useState } from "react";
import { FolderTree, Plus, Trash2 } from "lucide-react";
import {
  PRODUCTS_STORAGE_KEY,
  defaultProducts,
  type ProductItem,
} from "../products/page";

const CATEGORIES_STORAGE_KEY = "alviora_pos_categories_v1";
const defaultCategories = ["Beverages", "Snacks", "Mains", "Desserts"];

export default function CategoriesPage() {
  const [categories, setCategories] = useState<string[]>(defaultCategories);
  const [products, setProducts] = useState<ProductItem[]>(defaultProducts);
  const [newCategory, setNewCategory] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const savedCats = localStorage.getItem(CATEGORIES_STORAGE_KEY);
      if (savedCats) {
        setCategories(JSON.parse(savedCats));
      } else {
        localStorage.setItem(
          CATEGORIES_STORAGE_KEY,
          JSON.stringify(defaultCategories)
        );
      }

      const savedProds = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (savedProds) {
        setProducts(JSON.parse(savedProds));
      }
    } catch {
      // ignore storage errors
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
    } catch {
      // ignore storage errors
    }
  }, [categories, loaded]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategory.trim();
    if (!clean) return;
    if (!categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCategories((prev) => [...prev, clean]);
    }
    setNewCategory("");
  };

  const handleDeleteCategory = (catName: string) => {
    setCategories((prev) => prev.filter((c) => c !== catName));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <FolderTree className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">Manage Categories</h2>
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-wrap gap-3">
          <input
            type="text"
            placeholder="New category name (e.g. Combos)"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="min-w-56 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Add Category</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => {
          const count = products.filter(
            (p) => p.category.toLowerCase() === cat.toLowerCase()
          ).length;

          return (
            <div
              key={cat}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">{cat}</h3>
                <p className="mt-1 text-xs text-slate-500">{count} products</p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteCategory(cat)}
                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                aria-label={`Delete ${cat}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
