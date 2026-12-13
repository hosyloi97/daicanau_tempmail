// Conservative matching: context is required; never treat arbitrary phone/date as OTP.
export function findCodes(subject='',body=''){
 const texts=[String(subject||''),String(body||'')],found=new Set();
 const context='(?:otp|(?:verification|security|confirmation|authentication|login|one[- ]time|access|validation|verification pin)\\s+(?:code|pin|password)|code|mã\\s+(?:xác minh|xác thực|bảo mật|đăng nhập|otp|xác nhận))';
 const patterns=[new RegExp(context+'\\s*(?:(?:is|là|của bạn là|your code is)\\s*)?[:：=\\-]?\\s*([A-Z0-9]{4,10})(?![A-Z0-9-])','giu'),new RegExp('(?:^|[^A-Z0-9])([A-Z0-9]{4,10})\\s+(?:is\\s+(?:your\\s+)?|là\\s+)'+context,'giu')];
 function add(x){if(!x||!/[0-9]/.test(x)||!/^([0-9]{4,8}|[A-Z0-9]{4,10})$/i.test(x)||/^\d{9,}$/.test(x)||/^(19|20)\d{2}$/.test(x))return;found.add(x)}
 for(const text of texts)for(const p of patterns){for(const m of text.matchAll(p))add(m[1]);}
 if(!found.size&&new RegExp(context,'iu').test(texts[0]))for(const m of texts[1].matchAll(/^\s*([0-9]{4,8})\s*$/gm))add(m[1]);
 return [...found].slice(0,5)
}
