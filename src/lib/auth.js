import { apiRequest, clearAuthSession, getStoredSession, saveAuthSession } from "@/lib/api";

// Requests can finish after logout, another login, or a selected-role change.
// Only the session and auth operation that started a request may update it.
let authOperation = 0;
const sessionChangedMessage = "Your sign-in changed while this request was running. Please try again.";

function isCurrentSession(token, operation) {
  return operation === authOperation && (getStoredSession()?.token || null) === token;
}

export function getCurrentUser() {
  return getStoredSession()?.user || null;
}

export function isAdmin() {
  return getCurrentUser()?.role === "admin";
}

export async function refreshCurrentUser() {
  const session = getStoredSession();
  if (!session?.token) return null;
  const operation = authOperation;
  const userSnapshot = JSON.stringify(session.user);
  const isCurrentRefresh = () => isCurrentSession(session.token, operation)
    && JSON.stringify(getStoredSession()?.user) === userSnapshot;
  try {
    const response = await apiRequest("auth/me", { auth: session.token });
    if (!isCurrentRefresh()) return getCurrentUser();
    saveAuthSession({ ...getStoredSession(), user: response.user });
    return response.user;
  } catch (error) {
    if (!isCurrentRefresh()) return getCurrentUser();
    if (error.status === 401 || error.status === 403) clearAuthSession();
    throw error;
  }
}

// Learner picks the role they are acting as (#4). Their module/section access is then filtered.
export async function selectRole(roleId) {
  const session = getStoredSession();
  if (!session?.token) return { success: false, error: "Please sign in before selecting a role." };
  const operation = ++authOperation;
  try {
    const response = await apiRequest("auth/select-role", {
      method: "POST",
      auth: session.token,
      body: { role_id: roleId ?? null },
    });
    if (!isCurrentSession(session.token, operation)) return { success: false, error: sessionChangedMessage };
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
  const previousToken = getStoredSession()?.token || null;
  const operation = ++authOperation;
  try {
    const response = await apiRequest("auth/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });
    if (!isCurrentSession(previousToken, operation)) return { success: false, error: sessionChangedMessage };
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
  authOperation += 1;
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
