import {test} from 'node:test';import assert from 'node:assert/strict';import {findCodes} from '../public/otp.js';
test('OTP context, deduplication and ordinary dates',()=>{assert.deepEqual(findCodes('OTP: 123456','Code: 123456'),['123456']);assert.deepEqual(findCodes('','Mã xác minh là AB12CD'),['AB12CD']);assert.deepEqual(findCodes('','Ngày 2026, điện thoại 0901234567'),[]);});
