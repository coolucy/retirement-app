/* 화면 확인용 가짜 데이터. 실제 자료와 따로 저장됩니다. */
(function (root) {
  root.makeSample = function () {
    const s = Core.empty(); let n = 0, seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const add = (person, m, d, merchant, cat, amount, sub) => s.tx.push({ id: 's' + n++, person, date: `${m}-${String(d).padStart(2, '0')}`, time: '', merchant, amount: Math.round(amount / 100) * 100, cat, sub: sub || '', pay: '예시', memo: '', src: 'sample' });
    for (let i = 1; i <= 11; i++) {
      const m = '2026-' + String(i).padStart(2, '0'), v = a => -a * (0.9 + rnd() * 0.2), last = i === 11;
      add('p1', m, 25, '회사 급여', '근로소득', 2600000); add('p2', m, 21, '회사 급여', '근로소득', 2300000);
      if (i % 3 === 0) add('p2', m, 28, '강의료', '사업소득', 500000);
      add('p1', m, 26, '가족', '부부간 이체', -500000); add('p2', m, 26, '가족', '부부간 이체', 500000);
      add('p1', m, 26, '연금저축', '개인연금', -300000); add('p2', m, 26, '정기적금', '저축', -200000); add('p1', m, 7, '은행 대출', '대출이자', v(180000));
      for (const d of [1, 4, 12, 20, 27]) add('p1', m, d, '이마트', '식비', v(85000), '식재료');
      for (const d of [6, 15, 24]) add('p2', m, d, '동네국밥', '식비', v(38000), '한식');
      for (const d of [3, 9, 18, 26]) add('p1', m, d, '스타벅스', '카페/간식', v(12000), '커피/음료');
      add('p1', m, 25, '아파트관리비', '주거/통신', v(270000)); add('p2', m, 10, 'SK텔레콤', '주거/통신', -69000);
      add('p1', m, 5, '삼성생명', '보험', -180000); add('p1', m, 17, '튼튼내과', '의료/건강', v(48000));
      add('p2', m, 8, '주유소', '자동차', v(150000)); add('p1', m, 13, '쿠팡', '온라인쇼핑', v(last ? 210000 : 130000));
      add('p2', m, 16, '전자책', '문화/여가', v(last ? 42000 : 14000), '도서'); if (i === 8 || last) add('p1', m, 28, '제주호텔', '여행/숙박', last ? -480000 : -620000);
      add('p1', m, 30 > 28 && i === 2 ? 28 : 30, '다이소', '생활', v(24000));
    }
    s.people[0].birth = 1968; s.people[1].birth = 1966; s.plan = { living: 3200000, essential: 2000000, cash: 12000000, skip: ['리츠·채권'] };
    const pipe = (kind, owner, monthly, start, end) => s.pipes.push({ id: 'k' + n++, kind, owner, name: '', monthly, start, end });
    pipe('근로·사업소득', 'p1', 2600000, 58, 61); pipe('근로·사업소득', 'p2', 2300000, 60, 63); pipe('국민연금', 'p1', 900000, 64, null); pipe('국민연금', 'p2', 1200000, 64, null);
    pipe('퇴직연금', 'p2', 700000, 62, 76); pipe('개인연금', 'p1', 400000, 60, 79); pipe('배당주·배당 ETF', 'p1', 200000, 58, null);
    s.loans = [{ bank: '예시은행', name: '예시 대출', balance: 40000000, rate: 5, due: null, person: 'p1' }];
    add('p1', '2026-09', 7, '은행 대출', '대출원금', -1000000); add('p1', '2026-11', 15, '○○재단', '기부/헌금', -30000);
    s.worth = [['2026-10-31', 0.96], ['2026-11-30', 1]].map(([date, k]) => { const v = x => Math.round(x * k); return { person: 'p1', date, items: [{ cls: '입출금', name: '예시 통장', value: 3000000 }, { cls: '예금·청약', name: '예시 적금', value: v(20000000) }, { cls: '주식·ETF', name: '예시 배당 ETF', value: v(30000000) }, { cls: '주식·ETF', name: '예시 전자', value: v(8000000) }, { cls: '연금·ISA', name: '예시 연금저축', value: v(25000000) }], invest: [{ broker: '예시증권', name: '예시 배당 ETF', cost: 27000000, value: v(30000000) }, { broker: '예시증권', name: '예시 전자', cost: 9000000, value: v(8000000) }], debts: [{ bank: '예시은행', name: '예시 대출', balance: 40000000 }] }; });
    s.watch = [{ name: '전자책', limit: 20000 }]; Core.learn(s.rules, '동네국밥', '동네국밥', '식비');
    return s;
  };
})(self);
