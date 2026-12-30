// Only this application-owned endpoint receives a bearer token. Document URLs can
// also be external, so attaching Authorization to every PDF URL would leak it.
export function isProtectedPdfUrl(source, resourceId, origin) {
  const id = String(resourceId ?? "");
  if (!/^[1-9]\d*$/.test(id) || typeof source !== "string" || !origin) return false;
  try {
    const url = new URL(source, origin);
    return url.origin === origin
      && !url.username && !url.password && !url.search && !url.hash
      && url.pathname === `/api/training/resources/${id}/content`;
  } catch {
    return false;
  }
}

export function privatePdfHeaders(token) {
  if (typeof token !== "string" || !token.trim()) {
    throw Object.assign(new Error("Authentication required"), { status: 401 });
  }
  return { Accept: "application/pdf", Authorization: `Bearer ${token}` };
}

export function pdfErrorMessage(error, action = "loaded") {
  if (error?.status === 401) return "Your session has expired. Sign in again to view this PDF.";
  if (error?.status === 403) return "You do not have permission to view this PDF. Contact your administrator if you need access.";
  if (error?.name === "PasswordException") return "This PDF is password-protected. Upload an unlocked copy to read it here.";
  if (error?.name === "MissingPDFException" || error?.status === 404) return "This PDF file could not be found. Check its link or upload the file again.";
  if (error?.name === "InvalidPDFException" || error?.status === 422) return "This file is not a readable PDF. Check the document and upload a valid copy.";
  if (error?.status >= 500) return "The document service is temporarily unavailable. Please retry shortly.";
  if (/worker|dynamically imported module/i.test(String(error?.message || ""))) {
    return "The PDF reader could not start. Refresh this page and retry. Contact your administrator if the problem continues.";
  }
  return `The PDF could not be ${action}. Check the file link and connection, then retry.`;
}

export function pdfDownloadName(title) {
  const name = String(title || "document").replace(/[\\/<>:"|?*\u0000-\u001f]/g, "_").trim() || "document";
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}
