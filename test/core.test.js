const C = require('../core.js'), Z = require('../zip.js'), test = require('node:test'), A = require('node:assert'), fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process'), zlib = require('zlib');
const now = new Date(2026, 11, 22); let id = 0; const nid = () => 'x' + id++;
const ctx = o => ({ rules: {}, people: [{ id: 'p1', name: '나', real: '홍길순' }, { id: 'p2', name: '남편', real: '홍길동' }], person: 'p1', loans: [], ...o });
const T = (ty, c, s, merchant, amount, o) => ({ date: '2026-11-10', time: '10:00:00', ty, c, s, merchant, amount, pay: '통장', memo: '', ...o });
const one = (t, o) => C.buildReview([t], ctx(o))[0];
test('날짜·금액', () => {
  for (const v of ['2026.12.03', '2026-12-03 11:20', 20261203, '26/12/03', '2026년 12월 3일', '12/03', 46359]) A.equal(C.parseDate(v, now), '2026-12-03', String(v));
  A.equal(C.parseDate('2026-02-31', now), null); A.equal(C.parseAmount('12,300원'), 12300); A.equal(C.parseAmount('(5,000)'), -5000);
});
test('이름에서 매달 바뀌는 숫자만 무시', () => {
  A.equal(C.keyOf({ merchant: '교보11-012', amount: -1 }), C.keyOf({ merchant: '교보01-002', amount: -1 }));
  A.equal(C.keyOf({ merchant: '(주)회사 11월급', amount: 1 }), C.keyOf({ merchant: '(주)회사 9월급여', amount: 1 }));
  A.notEqual(C.keyOf({ merchant: '이마트24', amount: -1 }), C.keyOf({ merchant: '이마트', amount: -1 }));
  A.notEqual(C.keyOf({ merchant: '홍길순', amount: -1, ty: '이체' }), C.keyOf({ merchant: '홍길순', amount: 1, ty: '이체' }));
});
test('뱅크샐러드 오분류 교정', () => {
  A.equal(one(T('이체', '저축', '미분류', '(주)회사 10월급', 5e6)).cat, '근로소득');
  A.equal(one(T('지출', '금융', '증권/투자', '연금저축', -3e5)).cat, '개인연금');
  A.equal(one(T('지출', '금융', '증권/투자', '메리츠08-016', -3e4)).cat, '보험');
  A.equal(one(T('지출', '문화/여가', '도서', '교보11-012', -1e5)).cat, '보험');
  A.equal(one(T('이체', '이체', '미분류', '홍길동', -2e6)).cat, C.SPOUSE);
  A.equal(one(T('이체', '카드대금', '미분류', '하나카드', -2e6), {}).ask, true);
  A.equal(one(T('지출', '식비', '한식', '밥집', -9000)).ask, false);
  A.equal(one(T('수입', '급여', '미분류', '2026년결산', 500)).cat, '금융수입');
});
test('저축은 한 번만', () => {
  const g = C.buildReview([T('이체', '내계좌이체', '미분류', '기업은행이체', -100000), T('이체', '내계좌이체', '미분류', '홍길순', 100000, { pay: '보통예금(IBK)' })], ctx());
  A.deepEqual(g.map(x => x.cat).sort(), ['저축', C.EXCLUDE].sort());
});
test('대출: 이자 인식, 원금 분리, 다시 올려도 중복', () => {
  const day = 50000000 * 5 / 36500, m = '1234-1', L = [{ balance: 50000000, rate: 5 }];
  const it = [T('지출', '금융', '증권/투자', m, -Math.round(day * 30)), T('지출', '금융', '증권/투자', m, -Math.round(day * 31), { date: '2026-10-10' }), T('지출', '금융', '증권/투자', m, -1001234, { date: '2026-09-10' })];
  const g = C.buildReview(it, ctx({ loans: L })); A.equal(g.length, 1); A.equal(g[0].cat, C.LOAN);
  const tx = C.commit(g, 'p1', 'bs', nid); A.equal(tx.length, 4); A.equal(tx.find(t => t.cat === '대출원금').amount, -1e6);
  A.equal(tx.reduce((s, t) => s + t.amount, 0), it.reduce((s, t) => s + t.amount, 0));
  A.equal(C.splitDuplicates(it, 'p1', tx, 'bs').fresh.length, 0);
});
test('카드대금: 사용 내역이 없을 때만 지출로', () => {
  const g = C.buildReview([T('이체', '카드대금', '미분류', '신한카드', -5e5, { date: '2026-03-27' }), T('이체', '카드대금', '미분류', '신한카드', -1e5, { date: '2026-10-27' }),
    T('지출', '생활', '마트', '가게', -1e5, { date: '2026-09-20', pay: '가나카드' }), T('이체', '카드대금', '미분류', '하나카드', -1e5), T('지출', '생활', '마트', '가게', -1e5, { pay: '다라 하나카드' })], ctx());
  A.deepEqual(g.filter(x => x.cat === C.NOCARD).map(x => x.total), [-5e5]);
});
test('일반 카드 파일: 취소와 마이너스 행', () => {
  const rows = [['이용내역'], ['이용일자', '이용가맹점', '이용금액(원)', '업종', '취소여부'], ['2026.12.01', '스타벅스', '5,000', '', ''], ['2026.12.01', '스타벅스', '5,000', '', ''],
    ['2026.12.03', '이마트', '30,000', '', '취소'], ['2026.12.03', '이마트', '-30,000', '', '취소'], ['합계', '', '10,000']];
  const d = C.detect(rows), it = C.fromGeneric(C.extract(rows, d.header, d.map, now)), g = C.buildReview(it, ctx());
  A.equal(g.filter(x => x.cat !== C.EXCLUDE).reduce((s, x) => s + x.total, 0), -10000);
  A.equal(C.splitDuplicates(it, 'p1', [{ person: 'p1', src: 'bs', date: '2026-12-01', merchant: '스타벅스코리아', raw: -5000 }], 'card').dups.length, 1);
});
test('기억: 묻다가 3번 같으면 자동', () => {
  const rules = {}, t = T('이체', '이체', '', '아무개', -10000);
  for (let i = 0; i < 3; i++) { const g = C.buildReview([t], ctx({ rules })); A.equal(g[0].ask, true); g[0].cat = '식비'; C.learnFromReview(rules, g); }
  A.equal(one(t, { rules }).ask, false); C.learn(rules, C.keyOf(t), '아무개', '자녀'); A.equal(one(t, { rules }).ask, true);
});
test('집계: 부부간 이체는 합치면 0, 덜 찬 달은 비교 제외', () => {
  const s = C.empty(), a = (person, date, cat, amount) => s.tx.push({ id: nid(), person, date, merchant: 'x', cat, amount });
  a('p1', '2026-09-25', '식비', -9e5); a('p1', '2026-10-01', '식비', -1e5); a('p1', '2026-11-01', '식비', -2e5); a('p1', '2026-11-30', '근로소득', 5e6);
  a('p1', '2026-11-05', C.SPOUSE, -2e6); a('p2', '2026-11-05', C.SPOUSE, 2e6); a('p1', '2026-11-06', '저축', -3e5); a('p1', '2026-12-05', '식비', -5e4);
  const m = C.summarize(s, '2026-11'); A.equal(m.net, 4800000); A.equal(m.spouse, 0); A.equal(m.rest, 4500000); A.equal(m.rows[0].base, 1e5); A.equal(m.rows[0].verdict, 'over');
  A.equal(C.summarize(s, '2026-11', 'p1').spouse, 2e6); A.equal(C.defaultMonth(s), '2026-11'); A.equal(C.shift('2026-Q1', -1), '2025-Q4'); A.ok(C.validState(s));
});
test('비밀번호 zip: 암호화한 파일을 열고, 틀린 비밀번호는 거부 (unzip으로 교차 확인)', async () => {
  const body = Buffer.from('안녕 '.repeat(500)), comp = zlib.deflateRawSync(body), crc = Z.crc(body), pw = 'pw1!';
  let k = [0x12345678, 0x23456789, 0x34567890]; const st = (c, b) => { c = (c ^ b) >>> 0; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; return c >>> 0; };
  const up = b => { k[0] = st(k[0], b); k[1] = Number((BigInt(k[1] + (k[0] & 255)) * 134775813n + 1n) & 0xffffffffn); k[2] = st(k[2], k[1] >>> 24); };
  for (const b of Buffer.from(pw)) up(b);
  const plain = Buffer.concat([Buffer.alloc(11, 7), Buffer.from([crc >>> 24]), comp]);
  const enc = Buffer.from(plain.map(b => { const t = (k[2] | 2) & 0xffff, r = b ^ (((t * (t ^ 1)) >>> 8) & 255); up(b); return r; }));
  const L = Buffer.alloc(30), D = Buffer.alloc(46), E = Buffer.alloc(22), n = Buffer.from('a.txt');
  L.writeUInt32LE(0x04034b50); L.writeUInt16LE(20, 4); L.writeUInt16LE(1, 6); L.writeUInt16LE(8, 8); L.writeUInt32LE(crc, 14); L.writeUInt32LE(enc.length, 18); L.writeUInt32LE(body.length, 22); L.writeUInt16LE(5, 26);
  D.writeUInt32LE(0x02014b50); D.writeUInt16LE(20, 4); D.writeUInt16LE(20, 6); L.copy(D, 8, 6, 28); E.writeUInt32LE(0x06054b50); E.writeUInt16LE(1, 8); E.writeUInt16LE(1, 10); E.writeUInt32LE(51, 12); E.writeUInt32LE(35 + enc.length, 16);
  const z = Buffer.concat([L, n, enc, D, n, E]), ab = z.buffer.slice(z.byteOffset, z.byteOffset + z.length), f = Z.list(ab)[0];
  A.equal(Buffer.from(await Z.read(ab, f, pw)).compare(body), 0);
  await A.rejects(Z.read(ab, f, 'bad'), { code: 'WRONG_PW' }); await A.rejects(Z.read(ab, f), { code: 'NEED_PW' });
  const p = path.join(os.tmpdir(), 'rt-test.zip'); fs.writeFileSync(p, z);
  try { A.equal(execFileSync('unzip', ['-p', '-P', pw, p]).compare(body), 0); } finally { fs.unlinkSync(p); }
});

test('은퇴 준비: 공동은 한 번, 부족액과 점수, 예전 자료 이어 쓰기', () => {
  const s = C.empty(); A.ok(C.planSummary(s, 2026).need.length === 4); s.people[0].birth = 1966; s.people[1].birth = 1964; s.plan.living = 3e6; s.plan.essential = 2e6; s.plan.cash = 9e6;
  const p = (kind, owner, monthly, start, end) => s.pipes.push({ id: nid(), kind, owner, name: '', monthly, start, end });
  p(C.WORK, 'p1', 4e6, 50, 62); p('국민연금', 'p2', 1e6, 65, null); p('주택연금', C.JOINT, 1e6, 63, null); p('퇴직연금', 'p1', 1e6, 63, 72);
  const r = C.planSummary(s, 2026), a = n => r.years.find(y => y.age === n);
  A.equal(a(60).total, 4e6); A.equal(a(63).total, 3e6); A.equal(a(73).gap, -1e6); A.equal(r.worst.age, 73); A.equal(r.shortYears, 23); A.equal(r.lump, 23 * 12e6);
  A.deepEqual(r.parts.map(x => x.score), [31, 25, 10, 5, 8]); A.equal(r.score, 79); A.deepEqual(r.missing, ['개인연금', '배당주·배당 ETF', '리츠·채권']); A.ok(C.validState(s));
  const old = C.empty(); delete old.pipes; delete old.plan; delete old.uploads; A.ok(!C.validState(old)); A.ok(C.validState(C.upgrade(old)));
});
test('올릴 때 알림', () => { const s = C.empty(); s.uploads.p1 = '2026-11-01'; A.deepEqual(C.uploadDue(s, '2026-12-22').map(x => [x.p.id, x.days]), [['p1', 51]]); A.equal(C.uploadDue(s, '2026-11-30').length, 0); });

test('파일 이름에서 이름과 기간 읽기', () => {
  A.deepEqual(C.parseFileName('홍길순님_2025-01-01~2025-12-31.zip'), { name: '홍길순', from: '2025-01-01', to: "2025-12-31" });
  A.deepEqual(C.parseFileName('홍길순님_2025-01-01~2025-12-31 (1).zip'.normalize('NFD')), { name: '홍길순', from: '2025-01-01', to: "2025-12-31" });
  A.deepEqual(C.parseFileName('2025-01-01~2025-12-31.xlsx'), { name: '', from: '2025-01-01', to: "2025-12-31" });
  A.deepEqual(C.parseFileName('카드이용내역.xls'), { name: '', from: '', to: '' });
});

test('백업 암호: 열기, 틀린 비밀번호, 바뀐 파일', async () => {
  const L = require('../lock.js'), o = await L.seal('{"가":1}', '비밀번호열글자이상!!'); A.ok(!JSON.stringify(o).includes('가'));
  A.equal(await L.open(o, '비밀번호열글자이상!!'), '{"가":1}'); await A.rejects(L.open(o, '틀린비밀번호입니다아'));
  await A.rejects(L.open({ ...o, data: (o.data[0] === 'A' ? 'B' : 'A') + o.data.slice(1) }, '비밀번호열글자이상!!'));
});

test('기부 항목 분리와 예전 내역 옮기기', () => {
  A.equal(one(T('지출', '경조/선물', '기부/헌금', '아무재단', -10000)).cat, '기부/헌금'); A.equal(one(T('지출', '경조/선물', '선물', '꽃집', -10000)).cat, '경조/선물');
  const s = C.empty(), a = (cat, sub) => s.tx.push({ id: nid(), person: 'p1', date: '2026-11-01', merchant: 'x', cat, sub, amount: -1 }); a('경조/선물', '기부/헌금'); a('경조/선물', '선물'); a('경조/선물', '');
  C.upgrade(s); A.deepEqual(s.tx.map(t => t.cat), ['기부/헌금', '경조/선물', '경조/선물']); A.ok(C.validState(s));
});
test('대출: 이자와 원금 따로 합계', () => {
  const s = C.empty(), a = (date, cat, amount, part) => s.tx.push({ id: nid(), person: 'p1', date, merchant: 'x', cat, amount, ...(part ? { part } : {}) });
  a('2025-12-07', '대출이자', -200000); a('2026-01-07', '대출이자', -1234); a('2026-01-07', '대출원금', -1e6, 1); a('2026-02-07', '대출이자', -190000);
  const L = C.loanStats(s, '2026-01'); A.deepEqual(L.period, { interest: 1234, principal: 1e6, total: 1001234, n: 1 }); A.equal(L.year.interest, 191234); A.equal(L.all.n, 3); A.equal(L.years.length, 2); A.equal(C.loanStats(s, '2026-01', 'p2').any, false);
});

test('도착 계좌를 모르는 이동은 남은 돈에서 분리', () => {
  const s = C.empty(); s.people[0].real = '홍길순'; const a = (date, merchant, cat, amount, ty = '이체') => s.tx.push({ id: nid(), person: 'p1', date, merchant, cat, amount, ty });
  a('2026-11-01', '급여', '근로소득', 3e6, '수입'); a('2026-11-02', '홍길순', C.EXCLUDE, -5e5); a('2026-11-03', '홍길순', C.EXCLUDE, -2e5); a('2026-11-03', '홍길순', C.EXCLUDE, 2e5); a('2026-11-05', '은행이체', '저축', -1e5); a('2026-11-05', '홍길순', C.EXCLUDE, 1e5);
  const m = C.summarize(s, '2026-11'); A.equal(m.moved, 5e5); A.equal(m.lost.length, 1); A.equal(m.rest, 24e5); s.tx[1].cat = '투자'; const n = C.summarize(s, '2026-11'); A.equal(n.moved, 0); A.equal(n.rest, 24e5);
});
test('통장 잔액 읽기와 분기 이름', () => {
  A.deepEqual(C.readCash([['항목', '상품명', '', '금액', '항목', '상품명', '', '금액'], ['자유입출금 자산', '가통장', '', 1000, '장기대출', '대출', '', 9], ['', '나통장', '', 500], ['저축성 자산', '청약', '', 7], ['총자산', '', '', 1]]), [{ name: '가통장', balance: 1000, save: false }, { name: '나통장', balance: 500, save: false }, { name: '청약', balance: 7, save: true }]);
  A.equal(C.label('2026-Q4'), '2026년 4분기(10~12월)');
});

test('재무현황 읽기: 종류 나누기, 종목 원금, 순자산', () => {
  const r = C.readWorth([['항목', '상품명', '', '금액'], ['자유입출금 자산', '가통장', '', 1000], ['', '보통예금', '', 500], ['저축성 자산', '청약', '', 700], ['투자성 자산', '가주식', '', 300], ['', '가주식', '', 200], ['', '연금저축계좌', '', 400], ['', '종합', '', 50], ['보험 자산', '보험', '', 0], ['부동산', '집', '', 9000], ['총자산', '', '', 0], [],
    ['투자상품종류', '금융사', '상품명', '', '투자원금', '평가금액'], ['주식', 'A증권', '가주식', '', 600, 300], ['주식', 'B증권', '가주식', '', 100, 200], ['총계', '', '보유상품개수', '', '', '']]);
  A.deepEqual(r.items.map(i => i.cls), ['입출금', '예금·청약', '예금·청약', '주식·ETF', '주식·ETF', '연금·ISA', '증권 계좌 기타', '그 밖의 자산']); A.equal(r.invest.length, 2);
  const s = C.empty(), snap = (person, date, k) => s.worth.push({ person, date, items: [{ cls: '입출금', name: 'x', value: k }], invest: [], debts: [{ bank: 'b', name: 'n', balance: 100 }] }); A.equal(C.worthNow(s), null);
  snap('p1', '2026-11-30', 500); snap('p1', '2026-12-31', 900); snap('p2', '2026-12-10', 300); const w = C.worthNow(s); A.equal(w.assets, 1200); A.equal(w.net, 1000); A.equal(C.worthNow(s, 'p1').net, 800); A.ok(C.validState(s));
});

test('기간 직접 지정과 원그래프 비율', () => {
  const p = '2026-03-10~2026-04-08'; A.deepEqual(C.monthsOf(p), ['2026-03', '2026-04']); A.equal(C.shift(p, -1), '2026-02-08~2026-03-09'); A.equal(C.typeOf(p), 'c');
  const s = C.empty(), a = (date, cat, amount) => s.tx.push({ id: nid(), person: 'p1', date, merchant: 'x', cat, amount });
  a('2026-03-09', '식비', -1); a('2026-03-10', '식비', -300); a('2026-04-08', '생활', -100); a('2026-04-09', '생활', -1); a('2026-04-01', '교통', 50);
  const m = C.summarize(s, p); A.equal(m.spend, 350); const d = C.pieData(m.rows, ['식비', '생활', '교통']); A.equal(d.total, 400); A.deepEqual(d.slices.map(x => [x.cat, x.share, x.slot]), [['식비', 0.75, 0], ['생활', 0.25, 1]]);
  const many = C.GROUPS.spend.slice(0, 12).map((cat, i) => ({ cat, total: 100 - i })), e = C.pieData(many, many.map(x => x.cat)); A.equal(e.slices.length, 8); A.equal(e.slices[7].cats.length, 5); A.equal(new Set(e.slices.map(x => x.slot)).size, 8); A.ok(Math.abs(e.slices.reduce((v, x) => v + x.share, 0) - 1) < 1e-9);
});

test('남은 돈의 합계는 항상 수입 − 지출과 같음', () => {
  const cats = Object.keys(C.G); let seed = 11; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  for (let k = 0; k < 40; k++) {
    const s = C.empty(); s.people[0].real = '홍길순';
    for (let i = 0; i < 60; i++) s.tx.push({ id: nid(), person: rnd(2) ? 'p1' : 'p2', date: '2026-0' + (1 + rnd(9)) + '-15', merchant: rnd(3) ? 'x' : '홍길순', ty: rnd(2) ? '이체' : '지출', cat: cats[rnd(cats.length)], amount: (rnd(2) ? 1 : -1) * (1 + rnd(9) * 1000) });
    for (const p of ['2026', '2026-Q2', '2026-03', '2026-02-10~2026-05-20']) for (const who of ['', 'p1', 'p2']) { const m = C.summarize(s, p, who); A.equal(m.save + m.debt + m.spouse + m.moved + m.unknown + m.rest, m.net); A.equal(m.income - m.spend, m.net); A.equal(m.net - m.moves, m.rest); }
  }
});

test('용도를 모르는 입금은 수입, 출금은 이동한 돈', () => {
  const s = C.empty(), a = (cat, amount, ty = '이체', merchant = 'x') => s.tx.push({ id: nid(), person: 'p1', date: '2026-11-05', merchant, ty, cat, amount });
  a(C.UNKNOWN, 3e5); a(C.UNKNOWN, -1e5); a(C.EXCLUDE, 5e4, '이체', '가나손보 홍길순'); delete s.fixIns; C.upgrade(s);
  const m = C.summarize(s, '2026-11'); A.equal(m.income, 35e4); A.deepEqual(m.incomeRows.map(r => r.cat), ['기타수입', C.INCHECK]); A.equal(m.unknown, 1e5); A.equal(m.moves, 1e5); A.equal(m.rest, 25e4); A.ok(C.validState(s));
  s.tx[2].cat = C.EXCLUDE; C.upgrade(s); A.equal(s.tx[2].cat, C.EXCLUDE);
});

test('바꾼 이름: 달마다 한 건으로 합치고 원본과 합계는 그대로', () => {
  const s = C.empty(), a = (date, amount, merchant, cat = '문화/여가', person = 'p1') => s.tx.push({ id: nid(), person, date, time: '10:00:00', merchant, ty: '지출', cat, amount, raw: amount, pay: '가나카드', memo: '', src: 'bs' });
  a('2026-10-02', -1000, '가상서점'); a('2026-10-20', -2000, '가상 서점(충전)'); a('2026-11-03', -500, '가상서점'); a('2026-10-05', -700, '다른가게'); a('2026-10-07', -300, '가상서점', '문화/여가', 'p2'); a('2026-10-08', -900, '가상서점', C.EXCLUDE);
  s.watch.push({ name: '가상서점', limit: 0 }); A.equal(C.aliasView(s), s);
  s.alias.push({ match: '가상서점', name: '모임비' }); A.ok(C.validState(s)); const v = C.aliasView(s);
  A.deepEqual(v.tx.filter(t => t.ids && t.cat !== C.EXCLUDE).map(t => [t.person, t.date, t.merchant, t.amount, t.ids.length]), [['p1', '2026-10-20', '모임비', -3000, 2], ['p1', '2026-11-03', '모임비', -500, 1], ['p2', '2026-10-07', '모임비', -300, 1]]);
  A.ok(!JSON.stringify([v.tx, v.watch]).includes('가상')); for (const p of ['2026-10', '2026-11', '2026']) A.equal(C.summarize(v, p).spend, C.summarize(s, p).spend);
  A.equal(C.watchStats(v, v.watch[0], '2026', '').year, 3800); A.equal(s.tx.length, 6);
  A.equal(C.splitDuplicates(s.tx.filter(t => t.person === 'p1').map(t => ({ ...t })), 'p1', s.tx, 'bs').fresh.length, 0);
  s.alias.push({ match: '-', name: 'x' }); A.ok(!C.validState(s));
});
test('기억한 분류를 바꾸면 지난 내역도 대상이 됨', () => {
  const s = C.empty(), a = (cat, merchant = '가상서점') => s.tx.push({ id: nid(), person: 'p1', date: '2026-10-02', merchant, ty: '지출', cat, amount: -1000 });
  a('기타'); a('식비'); a(C.EXCLUDE); a('기타', '다른가게'); A.equal(C.ruleTxs(s, C.keyOf(s.tx[0]), '식비').length, 1); A.equal(C.ruleTxs(s, C.keyOf(s.tx[0]), C.LOAN).length, 0);
});

test('증권사별 손익, 지난 파일 대비 변화, 소득원별 모인 금액', () => {
  const s = C.empty(), I = (broker, name, cost, value) => ({ broker, name, cost, value }), W = (person, date, invest, items = []) => s.worth.push({ person, date, invest, items, debts: [] });
  A.equal(C.investStats(s), null); A.deepEqual(C.pipeAssets(s), {});
  W('p1', '2026-10-31', [I('가증권', '갑', 1000, 900), I('나증권', '을', 500, 600)]);
  let v = C.investStats(s); A.equal(v.prevDate, ''); A.equal(v.gain, 0);
  W('p1', '2026-11-30', [I('가증권', '갑', 1000, 700)], [{ cls: '주식·ETF', name: '갑', value: 700 }, { cls: '연금·ISA', name: '연금저축', value: 50 }, { cls: '연금·ISA', name: 'ISA', value: 9 }, { cls: '연금·ISA', name: '퇴직연금 IRP', value: 30 }, { cls: '주식·ETF', name: '가나리츠', value: 20 }]);
  W('p2', '2026-11-30', [I('가증권', '병', 100, 150)]);
  v = C.investStats(s); A.equal(v.prevDate, '2026-10-31'); A.equal(v.gain, -250); A.equal(v.delta, -300);
  A.deepEqual(v.brokers.map(b => [b.broker, b.gain, b.delta]), [['가증권', -250, -200], ['나증권', 0, -100]]); A.equal(v.win.gain + v.lose.gain, v.gain);
  A.deepEqual(C.pipeAssets(s), { '배당주·배당 ETF': 700, '개인연금': 50, '퇴직연금': 30, '리츠·채권': 20 });
});

test('가족 통장: 내 통계에서 빠지고, 다 지난 달까지만 정산', () => {
  const s = C.empty(), a = (date, amount, merchant, pay = '모임통장', ty = '이체') => { const id = nid(); s.tx.push({ id, person: 'p1', date, time: '', merchant, ty, cat: C.UNKNOWN, amount, raw: amount, pay, memo: '', src: 'bs' }); return id; };
  a('2026-01-01', -10, '가게', '내통장'); a('2026-01-20', 90000, '홍길동'); a('2026-02-10', 20000, '홍길동'); a('2026-02-11', -7000, '병원'); a('2026-02-28', 5, '통장 이자', '모임통장', '수입');
  a('2026-02-20', -23000, '가나보험02', '내통장'); a('2026-02-20', -999, '가나보험77', '내통장'); a('2026-03-20', -23000, '가나보험03', '내통장'); a('2026-04-05', -23000, '가나보험04', '내통장'); const x = a('2026-04-06', 20000, '아무개');
  s.fund = { name: '모임', person: 'p1', pay: '모임통장', start: '2026-02', due: 20000, assign: {}, members: [{ name: '나', keys: [], premiums: [{ match: '가나보험', amount: 23000 }] }, { name: '동생', keys: ['홍길동'], premiums: [] }] };
  s.worth.push({ person: 'p1', date: '2026-04-06', items: [{ cls: '입출금', name: '모임통장', value: 777 }, { cls: '입출금', name: '내통장', value: 100 }], invest: [], debts: [] }); s.cash = [{ person: 'p1', name: '모임통장', balance: 777, date: '2026-04-06' }]; A.ok(C.validState(s));
  let r = C.fundStats(s); A.equal(r.end, '2026-03'); A.deepEqual(r.members.map(m => [m.name, m.total, m.due, m.diff]), [['나', 46000, 40000, 6000], ['동생', 20000, 40000, -20000]]);
  A.equal(r.spent, 7000); A.equal(r.interest, 5); A.equal(r.balance, 777); A.equal(r.unknown.length, 1);
  A.deepEqual(r.cover.map(c => [c.name, c.counted, c.all, Object.keys(c.by).length]), [['가나보험', 46000, 69000, 3]]); s.fund.members[0].premiums[0].name = '가'; A.equal(C.fundStats(s).cover[0].name, '가'); A.ok(C.validState(s));
  s.fund.assign[x] = '동생'; r = C.fundStats(s); A.equal(r.members[1].diff, 0); A.equal(r.unknown.length, 0);
  const v = C.aliasView(s); A.ok(v.tx.every(t => t.pay === '내통장')); A.equal(C.worthNow(v).assets, 100); A.equal(v.cash.length, 0); A.equal(C.summarize(v, '2026').income, 0); A.equal(C.summarize(v, '2026').unknown, 70009);
  A.ok(C.buildReview([{ date: '2026-04-07', time: '', ty: '이체', c: '이체', s: '', merchant: '홍길동', amount: 5, pay: '모임통장', memo: '' }], { rules: {}, people: s.people, person: 'p1', loans: [], fund: s.fund }).every(g => !g.ask));
  s.fund.start = '2026-13'; A.ok(!C.validState(s));
});
test('기억: 이름과 금액이 모두 같을 때만', () => {
  const rules = {}, a = T('이체', '이체', '', '아무개', -70000), b = T('이체', '이체', '', '아무개', -11000), mk = () => C.buildReview([a, b, a], ctx({ rules }));
  const g = mk(); A.equal(g.length, 1); A.ok(C.canSplit(g[0]));
  const s = C.splitByAmount(g[0]); A.deepEqual(s.map(x => [x.items.length, x.total]), [[2, -140000], [1, -11000]]);
  s[0].cat = '자녀'; s[0].byAmt = true; s[1].cat = '식비'; C.learnFromReview(rules, s);
  const n = mk(); A.deepEqual(n.map(x => [x.cat, x.ask, x.items.length]).sort(), [['식비', true, 1], ['자녀', false, 2]]);
  A.equal(one({ ...a, amount: 70000 }, { rules }).cat, C.UNKNOWN); // 받은 돈은 다른 규칙
  C.learn(rules, C.keyOf(a), '아무개', '기타'); A.equal(one(a, { rules }).cat, '자녀');
  const st = C.empty(); st.rules = rules; st.tx = C.commit(mk(), 'p1', 'bs', nid); st.tx.forEach(t => { t.cat = '생활'; });
  A.equal(C.ruleTxs(st, C.keyOf(a), '식비').length, 1); A.equal(C.ruleTxs(st, C.amtKeyOf(a), '식비').length, 2); A.ok(C.validState(st));
});
test('기억: 카드·자동이체 지출도 금액별로', () => {
  const rules = {}, a = T('지출', '생활', '', '아무가게', -70000), b = { ...a, amount: -11000 }, g = C.buildReview([a, b], ctx({ rules }));
  A.ok(C.canSplit(g[0])); C.learnAmount(rules, a, '대출원금'); A.equal(one(a, { rules }).cat, '대출원금'); A.equal(one(b, { rules }).cat, '생활');
});
test('꾸민 엑셀을 다시 읽으면 값이 같음', async () => {
  const X = require('../lib/xlsx.full.min.js'), Xls = require('../xls.js');
  const u = await Xls.build([Xls.auto('표 하나', [['항목', '금액', '비중'], ['가 & <나>', 1234.4, '12.5%'], ['합계', -5, '100%']], [10, 10, 10]), { name: '둘', rows: [[{ v: 3, s: 'num', f: '1+2' }]], widths: [9], filter: 1 }]);
  const w = X.read(u); A.deepEqual(w.SheetNames, ['표 하나', '둘']); A.deepEqual(X.utils.sheet_to_json(w.Sheets['표 하나'], { header: 1 }), [['항목', '금액', '비중'], ['가 & <나>', 1234, 0.125], ['합계', -5, 1]]); A.equal(w.Sheets['둘'].A1.f, '1+2');
});
test('고정비 찾기와 만약에 계산', () => {
  const s = C.empty(), a = (m, d, merchant, cat, amount, person = 'p1') => s.tx.push({ id: nid(), person, date: `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, time: '', merchant, cat, amount, ty: '', pay: '', memo: '', src: 'bs' });
  for (let m = 1; m <= 6; m++) { a(m, 1, '회사', '근로소득', 3000000); a(m, 5, `가나손${100 + m}`, '보험', m < 4 ? -50000 : -60000); a(m, 7, '은행', '대출이자', -100000); a(m, 9, '아파트관리비', '주거/통신', -100000 - m * 30000); a(m, 11, '들쭉날쭉', '식비', -10000 * m * m); a(m, 20, '배우자', C.SPOUSE, -1000000); a(m, 28, '적금', '저축', -200000); for (let d = 10; d < 20; d++) a(m, d, '버스', '교통', -1500); }
  let r = C.fixedCosts(s); const k = n => r.rows.find(x => x.kind === n); A.equal(k('보험').total, 60000); A.equal(k('대출이자').total, 100000); A.equal(k('관리비·공과금').total, 250000); A.equal(k('가족에게 보내는 돈').total, 1000000); A.equal(k('저축·연금').total, 200000); A.equal(k('그 밖의 정기 결제').total, 0); A.equal(r.must, 410000);
  s.fixed.off.push(k('보험').list[0].id); s.fixed.add.push({ id: 'm1', name: '인터넷', kind: '핸드폰·통신', amount: 30000, person: 'p1' }); A.ok(C.validState(s)); r = C.fixedCosts(s); A.equal(r.must, 380000); A.equal(r.off.length, 1);
  s.fixed = { off: [], add: [] }; s.worth.push({ person: 'p1', date: '2026-06-30', items: [{ cls: '입출금', name: 'ㄱ', value: 5000000 }, { cls: '주식·ETF', name: 'ㄴ', value: 20000000 }], invest: [], debts: [{ bank: '', name: '', balance: 10000000 }] });
  const w = C.whatIf(s, { who: 'p1', drop: 0.5, loan: 'pay', span: 3 }), food = (160000 + 250000 + 360000) / 3, out = 60000 + 250000 + food + 15000 + 1000000; A.equal(w.pool, 5000000); A.ok(Math.abs(w.out - out) < 1); A.equal(w.inc, 0); A.ok(Math.abs(w.left - 5000000 / out) < 0.01);
  A.equal(C.whatIf(s, { who: 'none' }).left, Infinity); A.equal(C.whatIf(s, { who: 'p1', loan: 'keep' }).pool, 25000000); A.ok(Math.abs(C.whatIf(s, { who: 'p1', drop: 0.5, span: 3, cuts: { [C.SPOUSE]: 1 } }).out - (out - 1000000)) < 1);
  s.tx.push({ ...s.tx[0], id: nid(), person: 'p2' }); A.equal(C.fixedCosts(s).rows[4].total, 0);
});
test('돌아온 보험료와 우연히 반복된 소비는 고정비에서 뺌', () => {
  const s = C.empty(), a = (m, d, merchant, cat, amount) => s.tx.push({ id: nid(), person: 'p1', date: `2026-0${m}-${d}`, time: '', merchant, cat, amount, ty: '', pay: '', memo: '', src: 'bs' });
  for (let m = 1; m <= 5; m++) { a(m, '01', '회사', '근로소득', 3000000); a(m, 10, '가나손0' + (100 + m), '보험', -40000); a(m, 12, '가나손해보험', '기타수입', 40000); a(m, 10, '가나손0' + (200 + m), '보험', -30000); a(m, 15, '동네국수', '식비', -7000); a(m, 28, '미래11-0' + (10 + m), '생활', -14000); }
  const r = C.fixedCosts(s); A.equal(r.backSum, 160000); A.equal(r.rows[3].total, 44000); A.equal(r.total, 44000); A.equal(C.whatIf(s, { who: 'p1' }).rows.find(x => x.cat === '보험').avg, 30000);
});
test('가족 통장 몫인 주식은 내 자산에서 빼고 가족 통장에 더함', () => {
  const s = C.empty(), w = (person, v) => ({ person, date: '2026-06-30', debts: [], items: [{ cls: '입출금', name: '모임통장', value: 100000 }, { cls: '주식·ETF', name: '가나 전자', value: v }, { cls: '주식·ETF', name: '다라전자', value: 5000 }], invest: [{ broker: 'ㄱ', name: '가나 전자', cost: 90000, value: v }, { broker: 'ㄱ', name: '다라전자', cost: 6000, value: 5000 }] });
  s.worth.push(w('p1', 70000), w('p2', 30000)); s.fund = { name: '모임', person: 'p1', pay: '모임통장', start: '2026-02', due: 20000, assign: {}, members: [{ name: '나', keys: [], premiums: [] }] };
  A.equal(C.fundStats(s).worth, 100000); s.fund.stocks = [{ match: '가나전자', name: '가나' }]; A.ok(C.validState(s));
  const f = C.fundStats(s); A.equal(f.balance, 100000); A.equal(f.worth, 170000); A.equal(f.stocks[0].gain, -20000); A.equal(f.stocks[0].name, '가나');
  const v = C.aliasView(s); A.equal(C.worthNow(v, 'p1').assets, 5000); A.equal(C.worthNow(v, 'p1').invest.length, 1); A.equal(C.worthNow(v, 'p2').assets, 135000); A.equal(s.worth[0].invest.length, 2);
  s.fund.stocks = [{ match: '' }]; A.ok(!C.validState(s));
});
