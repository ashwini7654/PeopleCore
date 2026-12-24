"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Lock, Search } from "lucide-react";
import { EmptyState, TableSkeleton } from "@/components/ui/status-pill";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { DocumentCategory } from "@/types/hrms";

const CATEGORIES: Array<DocumentCategory | "All"> = [
  "All",
  "Policies",
  "Contracts",
  "Tax Forms",
];

export default function DocumentsPage() {
  const { user } = useAuth();
  const role = user?.role ?? "Employee";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<DocumentCategory | "All">("All");

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ["documents", role, query, category],
    queryFn: () => hrmsApi.getDocuments(role, query, category),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Document Vault</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Role-scoped access to company policies, employment contracts, and tax forms.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents or owners..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <div className="inline-flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                category === cat
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Document List */}
      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents match"
          description="Try clearing your search or switching document categories."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-start justify-between gap-4 hover:border-brand-300 transition-colors"
            >
              <div className="flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">{doc.title}</h2>
                    {doc.restrictedToRoles && (
                      <span
                        title="Restricted to HR / Payroll / Admin"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold"
                      >
                        <Lock className="h-2.5 w-2.5" />
                        Restricted
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {doc.category} • {doc.owner} • Updated {doc.updatedAt}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{doc.fileSize}</div>
                </div>
              </div>
              <button
                type="button"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                View
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
