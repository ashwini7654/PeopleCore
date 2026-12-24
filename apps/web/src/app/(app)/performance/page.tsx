"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, CheckCircle2, Star, Target } from "lucide-react";
import { hrmsApi } from "@/lib/api/client";

export default function PerformancePage() {
  const queryClient = useQueryClient();
  const [selfReflection, setSelfReflection] = useState("");
  const [reflectionSaved, setReflectionSaved] = useState(false);

  const { data: goals = [] } = useQuery({
    queryKey: ["goals"],
    queryFn: () => hrmsApi.getGoals(),
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews"],
    queryFn: () => hrmsApi.getReviews(),
  });

  const progressMutation = useMutation({
    mutationFn: ({ id, progress }: { id: string; progress: number }) =>
      hrmsApi.updateGoalProgress(id, progress),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfReflection.trim()) return;
    setReflectionSaved(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Performance & Goals</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Track OKRs, submit your self-review, and read manager feedback.
        </p>
      </div>

      {/* Goals */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-bold text-slate-900">Active Goals</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {goals.map((goal) => (
            <div
              key={goal.id}
              className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {goal.category}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      goal.status === "Completed"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-brand-50 text-brand-700"
                    }`}
                  >
                    {goal.status}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-slate-900">{goal.title}</h3>
                <p className="text-xs text-slate-500 mt-1">Due: {goal.dueDate}</p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Progress</span>
                  <span>{goal.progress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-600 rounded-full transition-all"
                    style={{ width: `${goal.progress}%` }}
                  />
                </div>
                {goal.progress < 100 && (
                  <button
                    type="button"
                    onClick={() =>
                      progressMutation.mutate({
                        id: goal.id,
                        progress: Math.min(100, goal.progress + 15),
                      })
                    }
                    className="mt-3 text-xs font-semibold text-brand-600 hover:text-brand-700"
                  >
                    + Log 15% Progress
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Self Review */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Award className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              H2 2026 Self-Review
            </h2>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Summarize your key wins, impact, and growth areas for this cycle.
          </p>
          <form onSubmit={handleSaveReflection} className="space-y-3">
            <textarea
              rows={4}
              value={selfReflection}
              onChange={(e) => {
                setSelfReflection(e.target.value);
                setReflectionSaved(false);
              }}
              placeholder="Write your self-reflection notes..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {reflectionSaved && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">
                <CheckCircle2 className="h-4 w-4" />
                Self-review saved for manager review.
              </div>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
            >
              Submit Self-Review
            </button>
          </form>
        </section>

        {/* Manager Feedback */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">Manager Feedback</h2>
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{rev.cycle}</div>
                    <div className="text-xs text-slate-500">
                      {rev.reviewerName} • {rev.reviewerTitle}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {rev.rating.toFixed(1)}
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{rev.summary}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
