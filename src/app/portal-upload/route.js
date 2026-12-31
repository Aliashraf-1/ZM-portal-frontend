import { relayUpload } from "../../lib/upload-relay.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request) { return relayUpload(request); }
export function POST(request) { return relayUpload(request); }
