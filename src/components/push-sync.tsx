"use client";

import { useEffect } from "react";
import { enablePush } from "@/lib/push-client";

/** O endereço de aviso pode mudar sozinho: confere a cada abertura do app. */
export function PushSync() {
  useEffect(() => { void enablePush(); }, []);
  return null;
}
