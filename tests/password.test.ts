import { expect, test } from 'vitest';
import bcrypt from 'bcryptjs';

// Created with bcryptjs 2.4.3 before upgrading; existing accounts must keep working.
const legacyHash = '$2a$04$.A71xCf/gxD6iJwJ0Rv/SuD62CxjzhB5ok4NLTxAB62BkPiwV7pqS';

test('bcryptjs 3 verifies existing bcryptjs 2 password hashes', async () => {
   expect(await bcrypt.compare('Legacy-password-123!', legacyHash)).toBe(true);
   expect(await bcrypt.compare('wrong-password', legacyHash)).toBe(false);
});

test('new hashes preserve the requested work factor and password verification', async () => {
   const password = 'New-password-123!';
   const hash = await bcrypt.hash(password, 4);
   expect(hash).not.toContain(password);
   expect(bcrypt.getRounds(hash)).toBe(4);
   expect(await bcrypt.compare(password, hash)).toBe(true);
   expect(await bcrypt.compare('wrong-password', hash)).toBe(false);
});
