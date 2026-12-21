"use client";

import { useEffect } from "react";
import { refreshCurrentUser } from "@/lib/auth";

export default function AuthBootstrap() {
  useEffect(() => {
    refreshCurrentUser().catch(() => {});
  }, []);

  return null;
}
