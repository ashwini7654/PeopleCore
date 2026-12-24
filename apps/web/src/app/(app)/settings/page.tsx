"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, User } from "lucide-react";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { NotificationPreferences } from "@/types/hrms";

export default function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [savedBanner, setSavedBanner] = useState(false);

  const { data: prefs } = useQuery({
    queryKey: ["notificationPrefs"],
    queryFn: () => hrmsApi.getNotificationPreferences(),
  });

  const [formState, setFormState] = useState<NotificationPreferences>({
    emailLeaveUpdates: true,
    emailPayslipReady: true,
    emailReviewReminders: true,
    inAppShiftAlerts: true,
    weeklyDigest: false,
  });

  useEffect(() => {
    if (prefs) setFormState(prefs);
  }, [prefs]);

  const mutation = useMutation({
    mutationFn: (next: NotificationPreferences) =>
      hrmsApi.updateNotificationPreferences(next),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notificationPrefs"] });
      setSavedBanner(true);
    },
  });

  const toggleKey = (key: keyof NotificationPreferences) => {
    setSavedBanner(false);
    setFormState((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage your profile summary and notification preferences.
        </p>
      </div>

      {/* Profile Summary */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <User className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-bold text-slate-900">Profile Information</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs text-slate-500">Full Name</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {user?.name ?? "Jordan Taylor"}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Work Email</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {user?.email ?? "jordan.taylor@peoplecore.io"}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Role</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {user?.role ?? "Employee"}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Department</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {user?.department ?? "Engineering"}
            </div>
          </div>
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-bold text-slate-900">
            Notification Preferences
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {[
            {
              key: "emailLeaveUpdates" as const,
              label: "Leave Request Updates",
              desc: "Email me when a leave request is approved or rejected.",
            },
            {
              key: "emailPayslipReady" as const,
              label: "Payslip Availability",
              desc: "Notify me as soon as monthly payslips are published.",
            },
            {
              key: "emailReviewReminders" as const,
              label: "Performance Review Reminders",
              desc: "Send cycle deadlines and self-review reminders.",
            },
            {
              key: "inAppShiftAlerts" as const,
              label: "Shift & Clock-In Alerts",
              desc: "Show in-app reminders at the start of my scheduled shift.",
            },
            {
              key: "weeklyDigest" as const,
              label: "Weekly Team Digest",
              desc: "Receive a Monday summary of team birthdays and time off.",
            },
          ].map((item) => (
            <label
              key={item.key}
              className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900">{item.label}</div>
                <div className="text-xs text-slate-500">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={formState[item.key]}
                onChange={() => toggleKey(item.key)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
          ))}
        </div>

        {savedBanner && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">
            <CheckCircle2 className="h-4 w-4" />
            Preferences saved.
          </div>
        )}

        <button
          type="button"
          onClick={() => mutation.mutate(formState)}
          disabled={mutation.isPending}
          className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
        >
          Save Preferences
        </button>
      </section>
    </div>
  );
}
