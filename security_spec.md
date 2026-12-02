# Metro Dash Firestore Security Specification

## 1. Data Invariants
1. A `/users/{userId}` document can only be read or written by the authenticated user whose `request.auth.uid == userId`.
2. `/users/{userId}/private/info` isolates PII (`email`) and can only be read or written by `request.auth.uid == userId`.
3. `/users/{userId}/aiAssets/{assetId}` can only be created, read, or deleted by the owning user, with strict payload size caps (`dataUrl.size() <= 450000`) and validated asset kinds.
4. `uid`, `createdAt`, and document IDs are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. No unauthenticated access or cross-user reads/lists are permitted anywhere in Firestore.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read of `/users/userA` -> `PERMISSION_DENIED`
2. Cross-user read of `/users/userB/private/info` by `userA` -> `PERMISSION_DENIED`
3. List query on `/users` collection by any signed-in user -> `PERMISSION_DENIED`
4. Identity spoofing: `userA` creating `/users/userA` with `uid: "userB"` -> `PERMISSION_DENIED`
5. Shadow field injection: `userA` creating `/users/userA` with extra key `isAdmin: true` -> `PERMISSION_DENIED`
6. Negative coin injection: `userA` updating `coins: -500` -> `PERMISSION_DENIED`
7. Invalid character enum: `userA` updating `selectedCharacter: "hacker"` -> `PERMISSION_DENIED`
8. Unbounded array attack: `userA` setting `unlockedCharacters` with > 10 items -> `PERMISSION_DENIED`
9. Resource poisoning: 1.5KB junk string in `{assetId}` path -> `PERMISSION_DENIED`
10. Timestamp tampering: creating `/users/userA` with past `createdAt` != `request.time` -> `PERMISSION_DENIED`
11. Immutable field mutation: updating `uid` or `createdAt` on `/users/userA` -> `PERMISSION_DENIED`
12. Oversized AI asset payload (> 450KB `dataUrl`) in `/users/userA/aiAssets/a1` -> `PERMISSION_DENIED`
