import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesSource = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('Dirty Dozen security invariants are enforced in firestore.rules', () => {
  // 1. Default deny catch-all exists
  assert.match(rulesSource, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);

  // 2. Verified email enforced on admin and writes
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);

  // 3. ID poisoning guard regex and length limits enforced
  assert.match(rulesSource, /id\.size\(\) <= 128 && id\.matches/);

  // 4. Shadow field guard via hasAll and hasOnly
  assert.match(rulesSource, /data\.keys\(\)\.hasAll/);
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly/);

  // 5. No blanket allow list: if isSignedIn()
  assert.doesNotMatch(rulesSource, /allow list:\s*if\s*isSignedIn\(\)\s*;/);

  // 6. Terminal state locking on competitions
  assert.match(rulesSource, /existing\(\)\.status != 'Selesai'/);

  // 7. Immutable ownerUid and createdAt on updates
  assert.match(rulesSource, /incoming\(\)\.ownerUid == existing\(\)\.ownerUid/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);

  // 8. Server timestamp enforcement
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
});
