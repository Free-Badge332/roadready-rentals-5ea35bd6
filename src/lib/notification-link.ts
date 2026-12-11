/** Returns a safe in-app path for a notification link, or a role fallback. */
export function notificationTarget(link: string | null | undefined): string {
  if (link && /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@/?%#]*$/.test(link)) return link;
  return "/dashboard";
}
