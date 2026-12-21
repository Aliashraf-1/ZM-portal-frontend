import { apiRequest } from "@/lib/api";

export async function getApplications() {
  const response = await apiRequest("admin/applications");
  return response.applications || [];
}

export async function saveApplication(application) {
  return apiRequest("applications", { method: "POST", body: application });
}

export async function getApplicationQuiz(applicationId) {
  const response = await apiRequest(`applications/${applicationId}/quiz`);
  return response.quiz;
}

export async function submitApplicationTest(applicationId, answers) {
  return apiRequest(`applications/${applicationId}/quiz/submit`, {
    method: "POST",
    body: { answers },
  });
}
