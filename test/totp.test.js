import {test} from 'node:test';import assert from 'node:assert/strict';import {totp,base32Decode} from '../public/pages-ui.js';
test('RFC 6238 SHA1 test vector (last six digits) and invalid key',async()=>{assert.equal(await totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',59000),'287082');assert.throws(()=>base32Decode('not-a-valid-key!'))});
