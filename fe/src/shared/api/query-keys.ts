export const queryKeys = {
  me: ['me'] as const,
  groups: ['groups'] as const,
  group: (id: string) => ['groups', id] as const,
  members: (groupId: string) => ['groups', groupId, 'members'] as const,
  sessions: (groupId: string) => ['groups', groupId, 'sessions'] as const,
  session: (groupId: string, sessionId: string) =>
    ['groups', groupId, 'sessions', sessionId] as const,
  messages: (groupId: string) => ['groups', groupId, 'messages'] as const,
  files: (groupId: string) => ['groups', groupId, 'files'] as const,
  discussionBadge: (groupId: string) => ['groups', groupId, 'discussion-badge'] as const,
  notifications: ['notifications'] as const,
  adminOverview: (q: string) => ['admin', 'overview', q] as const,
  adminGroups: (q: string) => ['admin', 'groups', q] as const,
  adminUsers: (q: string) => ['admin', 'users', q] as const,
}
