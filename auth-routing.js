export function isAdminUser(user) {
  return user?.app_metadata?.role === "admin";
}

export function getPostLoginPath(user) {
  return isAdminUser(user) ? "admin.html" : "account.html";
}
