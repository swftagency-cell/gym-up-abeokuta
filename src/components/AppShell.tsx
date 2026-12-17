"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sun,
  Compass,
  Users,
  BookMarked,
  User,
  Camera,
  Building2,
  Scale,
} from "lucide-react";
import type { MeResponse } from "@/types/app";
import TodayView from "@/components/TodayView";
import DiscoverView from "@/components/DiscoverView";
import CrewView from "@/components/CrewView";
import JourneyView from "@/components/JourneyView";
import AccountView from "@/components/AccountView";
import CalorieScannerModal from "@/components/CalorieScannerModal";
import StaffAndOpsView from "@/components/StaffAndOpsView";

type TabKey = "today" | "discover" | "crew" | "journey" | "account";

export default function AppShell() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("today");
  const [roleWorkspace, setRoleWorkspace] = useState<"STAFF" | "OPS" | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadMe = useCallback(async () => {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (res.ok) {
      const data: MeResponse = await res.json();
      setMe(data);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  if (!me || !me.user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f262e] p-6 text-white">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
            Abeokuta Closed Pilot
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">GYM UP</h1>
          <p className="mt-2 text-xs text-slate-300">Loading your fitness journey...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7f7] pb-24">
      {/* Top Brand Header */}
      <header className="sticky top-0 z-30 border-b border-[#dde6e8] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              setRoleWorkspace(null);
              setActiveTab("today");
            }}
            className="flex items-center gap-2 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0f262e] text-xs font-black text-teal-300">
              GU
            </div>
            <div>
              <span className="block text-sm font-black tracking-tight text-[#0f262e]">
                GYM UP
              </span>
              <span className="block text-[10px] font-semibold text-[#0f8b7e]">
                Abeokuta Pilot · {me.backend === "laravel-php" ? "PHP Laravel API" : "v1.0"}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {me.user.role === "GYM_STAFF" && (
              <button
                type="button"
                onClick={() =>
                  setRoleWorkspace(roleWorkspace === "STAFF" ? null : "STAFF")
                }
                className="inline-flex items-center gap-1 rounded-xl bg-[#e6f6f4] px-2.5 py-1.5 text-xs font-bold text-[#0f8b7e]"
              >
                <Building2 className="h-3.5 w-3.5" />
                Staff Desk
              </button>
            )}
            {me.user.role === "OPERATOR" && (
              <button
                type="button"
                onClick={() => setRoleWorkspace(roleWorkspace === "OPS" ? null : "OPS")}
                className="inline-flex items-center gap-1 rounded-xl bg-[#e6f6f4] px-2.5 py-1.5 text-xs font-bold text-[#0f8b7e]"
              >
                <Scale className="h-3.5 w-3.5" />
                Ops
              </button>
            )}
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f8b7e] px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-[#0c7469]"
            >
              <Camera className="h-3.5 w-3.5" />
              Scan Meal
            </button>
          </div>
        </div>
      </header>

      {/* Main Mobile-First Container */}
      <main className="mx-auto max-w-xl px-4 pt-4">
        {roleWorkspace ? (
          <StaffAndOpsView
            mode={roleWorkspace}
            onBack={() => setRoleWorkspace(null)}
          />
        ) : (
          <>
            {activeTab === "today" && (
              <TodayView
                me={me}
                onRefreshMe={loadMe}
                onOpenScanner={() => setScannerOpen(true)}
                onNavigate={(t) => setActiveTab(t)}
              />
            )}
            {activeTab === "discover" && <DiscoverView />}
            {activeTab === "crew" && <CrewView currentUserId={me.user.id} />}
            {activeTab === "journey" && (
              <JourneyView
                onRefreshMe={loadMe}
                onOpenScanner={() => setScannerOpen(true)}
              />
            )}
            {activeTab === "account" && (
              <AccountView
                me={me}
                onRefreshMe={loadMe}
                onOpenRoleWorkspace={(ws) => setRoleWorkspace(ws)}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom 5-Tab Navigation (Blueprint Section 05, p.8) */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#dde6e8] bg-white/95 backdrop-blur-xs"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 px-2 py-2">
          {(
            [
              { id: "today", label: "Today", icon: Sun },
              { id: "discover", label: "Discover", icon: Compass },
              { id: "crew", label: "Crew", icon: Users },
              { id: "journey", label: "Journey", icon: BookMarked },
              { id: "account", label: "Account", icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = !roleWorkspace && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRoleWorkspace(null);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
                  active ? "text-[#0f8b7e]" : "text-slate-500 hover:text-[#0f262e]"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : "stroke-2"}`} />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Scan & Track My Calories Modal */}
      <CalorieScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSaved={loadMe}
      />
    </div>
  );
}
