import { apiRequest, clearAuthSession, getStoredSession, saveAuthSession } from "@/lib/api";

export function getCurrentUser() {
  return getStoredSession()?.user || null;
}

export function isAdmin() {
  return getCurrentUser()?.role === "admin";
}

export async function refreshCurrentUser() {
  const session = getStoredSession();
  if (!session?.token) return null;
  try {
    const response = await apiRequest("auth/me");
    saveAuthSession({ ...session, user: response.user });
    return response.user;
  } catch (error) {
    if (error.status === 401 || error.status === 403) clearAuthSession();
    throw error;
  }
}

// Learner picks the role they are acting as (#4). Their module/section access is then filtered.
export async function selectRole(roleId) {
  try {
    const response = await apiRequest("auth/select-role", {
      method: "POST",
      body: { role_id: roleId ?? null },
    });
    saveAuthSession({ ...getStoredSession(), user: response.user });
    return { success: true, user: response.user };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// Whether the current user has a selected role that scopes their access.
export function hasSelectedRole(user = getCurrentUser()) {
  return Boolean(user && user.roles?.length && user.selectedRoleId);
}


export async function login(email, password) {
  try {
    const response = await apiRequest("auth/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });
    saveAuthSession({ token: response.token, user: response.user });
    return { success: true, user: response.user };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function signup(name, email, password, passwordConfirmation = password) {
  try {
    const response = await apiRequest("auth/register", {
      method: "POST",
      auth: false,
      body: { name, email, password, password_confirmation: passwordConfirmation },
    });
    return { success: true, user: response.user };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export function logout() {
  const token = getStoredSession()?.token;
  clearAuthSession();
  if (token) apiRequest("auth/logout", { method: "POST", auth: token }).catch(() => {});
}

export async function getAllUsers() {
  const response = await apiRequest("admin/users");
  return response.users || [];
}

export async function getUserDetail(userId) {
  const response = await apiRequest(`admin/users/${encodeURIComponent(userId)}`);
  return response;
}

// Delete a user account (#4). The backend removes the user and all related data.
export async function deleteUser(userId) {
  return apiRequest(`admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
}
