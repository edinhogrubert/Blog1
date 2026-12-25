# Security Specification — Portal Cívico & Jornal do Mandato

## 1. Data Invariants
1. **PII Isolation**: Citizen phone/email (`citizenRequests.citizenContact`, `newsletterSubscribers.email`, `contactMessages.senderEmail`) MUST NEVER be publicly readable. Citizens track their request status exclusively through `requestTrackers/{protocolCode}` (which contains zero PII and disallows `list` queries by unauthenticated users).
2. **Atomic Dual-Write for Requests**: Creating a `citizenRequests/{protocolCode}` document MUST simultaneously create `requestTrackers/{protocolCode}` (`existsAfter`), preventing orphaned private requests or forged tracker records.
3. **RBAC Integrity**: Authenticated users registering in `users/{uid}` MUST NOT self-assign `admin` or `gestor` roles (except the bootstrapped owner email `edinho.grubert@gmail.com` with `email_verified == true`). Only an existing `admin` can promote or demote `gestor` / `admin` accounts.
4. **Municipal Scoping for Managers (`gestor`)**: Municipal managers can update `citizenRequests` and `requestTrackers` ONLY for their assigned `municipality` (or all if `admin`), and ONLY the fields `['status', 'assignedDepartment', 'managerNotes', 'updatedAt']`.
5. **Strict Timestamps & Size Bounds**: Every document write validates `createdAt == request.time` (and `updatedAt == request.time`), enforces exact `keys().hasAll(...) && keys().hasOnly(...)`, validates IDs via `^[a-zA-Z0-9_\-]+$`, and bounds every string length.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Privilege Escalation on Signup**: `users/attacker` writes `{ role: "admin" }` without being `edinho.grubert@gmail.com`.
2. **Role Self-Promotion on Update**: `users/gestor1` updates own profile `{ role: "admin", updatedAt: serverTimestamp() }`.
3. **Ghost Field Injection on Article**: Admin/User writes `articles/a1` with extra unexpected key `{ isApprovedBySenado: true }`.
4. **PII Scraping on Citizen Requests**: Unauthenticated user calls `list` or `get` on `/citizenRequests`.
5. **PII Scraping on Trackers**: Unauthenticated user calls `list` on `/requestTrackers` to enumerate all neighborhood issues.
6. **PII Scraping on Newsletter**: Authenticated `cidadao` calls `list` on `/newsletterSubscribers`.
7. **Orphaned Tracker Forgery**: Attacker writes `/requestTrackers/GAB-2026-9999` without atomically creating `/citizenRequests/GAB-2026-9999`.
8. **Cross-Municipality Tampering**: `gestor` assigned to `"Araucária"` attempts to update a `citizenRequest` belonging to `"Curitiba"`.
9. **Immutable Field Mutation**: `gestor` attempts to alter `protocolCode` or `citizenContact` when updating request status.
10. **Unverified Admin Email Spoof**: User signs in with unverified token (`email_verified == false`) claiming admin email.
11. **Oversized Payload / Denial of Wallet**: Attacker submits a comment with `content` of 50,000 characters or ID > 128 chars.
12. **Client-Forged Timestamp**: Client submits `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
