/** Which chat the media tabs were opened from, read off the screens underneath them. */
export function chatFromRoutes(
  routes: readonly { name: string; params?: object }[],
): { chatId: string; useV2: boolean } | null {
  for (let i = routes.length - 1; i >= 0; i -= 1) {
    const { name, params } = routes[i]!;
    const p = (params ?? {}) as { conversationId?: unknown; isGroup?: boolean; isV1Chat?: boolean };
    if (p.conversationId == null || p.conversationId === '') continue;
    // Same rule as InboxProvider: groups and v2-native DMs use the v2 endpoints.
    return { chatId: String(p.conversationId), useV2: name === 'GroupInfo' || !!p.isGroup || !p.isV1Chat };
  }
  return null;
}
