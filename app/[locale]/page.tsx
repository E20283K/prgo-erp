"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const { isAuthenticated, checkAuthSession } = useWorkspaceStore(
    useShallow((s) => ({ isAuthenticated: s.isAuthenticated, checkAuthSession: s.checkAuthSession }))
  );

  useEffect(() => {
    checkAuthSession().finally(() => {
      setMounted(true);
    });
  }, [checkAuthSession]);

  if (!mounted) {
    return (
      <div
        suppressHydrationWarning
        className="min-h-screen w-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950"
      />
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <AppLayout>
      {null}
    </AppLayout>
  );
}
