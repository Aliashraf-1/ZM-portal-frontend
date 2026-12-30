import { proxyModuleRead } from "../../lib/module-read.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request) {
  return proxyModuleRead(request);
}
