// Reference security test cases for Metro Dash Firestore Rules (Dirty Dozen)
export const FIRESTORE_SECURITY_TESTS = [
  { name: 'Deny unauthenticated read on /users/{uid}', expected: 'PERMISSION_DENIED' },
  { name: 'Deny cross-user read on /users/{otherUid}/private/info', expected: 'PERMISSION_DENIED' },
  { name: 'Deny collection list on /users', expected: 'PERMISSION_DENIED' },
  { name: 'Deny uid spoofing on create', expected: 'PERMISSION_DENIED' },
  { name: 'Deny shadow field (isAdmin) via hasOnly gate', expected: 'PERMISSION_DENIED' },
  { name: 'Deny negative coins or highScore', expected: 'PERMISSION_DENIED' },
  { name: 'Deny invalid selectedCharacter enum', expected: 'PERMISSION_DENIED' },
  { name: 'Deny oversized unlockedCharacters/achievements array (> 20)', expected: 'PERMISSION_DENIED' },
  { name: 'Deny invalid path ID > 128 chars or special chars', expected: 'PERMISSION_DENIED' },
  { name: 'Deny forged createdAt/updatedAt != request.time', expected: 'PERMISSION_DENIED' },
  { name: 'Deny mutating immutable uid or createdAt on update', expected: 'PERMISSION_DENIED' },
  { name: 'Deny oversized aiAssets dataUrl (> 450000 bytes)', expected: 'PERMISSION_DENIED' },
] as const;
