export function sanitizeDatabaseUrl(rawUrl: string): string {
  if (!rawUrl || !rawUrl.startsWith('postgresql://')) return rawUrl;

  try {
    const proto = 'postgresql://';
    const withoutProto = rawUrl.substring(proto.length);
    const lastAtIndex = withoutProto.lastIndexOf('@');
    if (lastAtIndex === -1) return rawUrl;

    const credentialsPart = withoutProto.substring(0, lastAtIndex);
    const hostPart = withoutProto.substring(lastAtIndex + 1);

    const firstColonIndex = credentialsPart.indexOf(':');
    if (firstColonIndex === -1) return rawUrl;

    const username = credentialsPart.substring(0, firstColonIndex);
    const rawPassword = credentialsPart.substring(firstColonIndex + 1);

    // If password is not already encoded, encode it
    const encodedPassword = encodeURIComponent(decodeURIComponent(rawPassword));
    return `${proto}${username}:${encodedPassword}@${hostPart}`;
  } catch {
    return rawUrl;
  }
}
