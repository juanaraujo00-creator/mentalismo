# Security Specification (`app_settings/acronym`)

## 1. Data Invariants
- `/app_settings/{settingId}` stores ONLY non-PII configuration (`presetKeyword`, `maskedText`, `updatedByUid`, `updatedAt`) for the single known setting ID `acronym`.
- `list` queries on `/app_settings` are strictly denied (`allow list: if false;`) to prevent collection enumeration.
- Only the verified magician admin (`juanaraujo00@gmail.com` with `email_verified == true`) can `create`, `update`, or `delete` `/app_settings/acronym`.
- Unauthenticated spectator routes (`/a`) can only `get` the exact document `/app_settings/acronym` (`settingId == 'acronym'`) so persisted masked text and preset keyword survive server hibernation.
- All timestamps (`updatedAt`) must equal `request.time`, and `updatedByUid` must equal `request.auth.uid`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated create** on `/app_settings/acronym` -> `PERMISSION_DENIED`
2. **Unauthenticated update** on `/app_settings/acronym` -> `PERMISSION_DENIED`
3. **Unauthenticated delete** on `/app_settings/acronym` -> `PERMISSION_DENIED`
4. **Unauthenticated `list`** query on `/app_settings` -> `PERMISSION_DENIED`
5. **Non-admin verified user create/update** (`other@gmail.com`) -> `PERMISSION_DENIED`
6. **Email spoofing** (`email == 'juanaraujo00@gmail.com'`, `email_verified == false`) -> `PERMISSION_DENIED`
7. **Shadow field injection** (`{ presetKeyword: '', maskedText: 'Brasil', updatedByUid: uid, updatedAt: now, isAdmin: true }`) -> `PERMISSION_DENIED`
8. **Empty `maskedText`** (`maskedText: ''`) -> `PERMISSION_DENIED`
9. **Oversized `maskedText`** (`maskedText.size() > 200`) -> `PERMISSION_DENIED`
10. **Oversized `presetKeyword`** (`presetKeyword.size() > 100`) -> `PERMISSION_DENIED`
11. **Spoofed `updatedByUid`** (`updatedByUid != request.auth.uid`) -> `PERMISSION_DENIED`
12. **Client-forged `updatedAt`** (`updatedAt != request.time`) or unknown doc ID (`settingId != 'acronym'`) -> `PERMISSION_DENIED`
