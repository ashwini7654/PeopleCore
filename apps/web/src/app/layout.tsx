import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "PeopleCore — Employee Lifecycle, Attendance, Leave & Payroll",
  description:
    "Modern HRMS & Workforce Management platform for onboarding, attendance, leave, payroll, performance, and AI-assisted HR workflows.",
  icons: {
    icon: "/peoplecore-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
