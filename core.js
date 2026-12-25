/* 계산·분류 로직 (화면과 무관). 브라우저와 Node 테스트에서 함께 사용 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /* 분류와 묶음. 묶음에 따라 합계에 들어가는 자리가 달라짐 */
  const GROUPS = {
    income: ['근로소득', '사업소득', '금융수입', '기타수입'],
    spend: ['식비', '카페/간식', '생활', '온라인쇼핑', '패션/쇼핑', '뷰티/미용', '교통', '자동차', '주거/통신', '의료/건강',
      '문화/여가', '여행/숙박', '교육/학습', '자녀', '경조/선물', '기부/헌금', '보험', '대출이자', '금융/세금', '카드(내역 없음)', '기타'],
    save: ['개인연금', '저축', '투자'],
    debt: ['대출원금'],
    spouse: ['부부간 이체'],
    unknown: ['이체(미확인)'],
    none: ['합계 제외']
  };
  const GROUP_NAMES = { income: '수입', spend: '지출', save: '저축·투자', debt: '대출 원금', spouse: '부부간', unknown: '확인 필요', none: '제외' };
  const EXCLUDE = '합계 제외', LOAN = '대출 상환(이자·원금 나누기)', UNKNOWN = '이체(미확인)', NOCARD = '카드(내역 없음)', SPOUSE = '부부간 이체';
  const G = {}; for (const g in GROUPS) for (const c of GROUPS[g]) G[c] = g;
  // 용도를 모르는 입금은 일단 수입으로 셈. 고르는 분류가 아니라 화면에만 쓰는 이름
  const INCHECK = '확인 전 입금';
  const catOf = t => t.cat === UNKNOWN && t.amount > 0 ? INCHECK : t.cat, groupOf = t => catOf(t) === INCHECK ? 'income' : G[t.cat];
  const isCat = c => Object.prototype.hasOwnProperty.call(G, c);
  const PROTECTED = ['의료/건강', '경조/선물', '기부/헌금', '금융/세금', '대출이자', '보험', '자녀', '교육/학습', NOCARD]; // 절약 후보로 권하지 않음
  const AUTO_AFTER = 3; // 같은 답을 이만큼 하면 자동 분류

  const KEYWORDS = {
    '식비': '이마트,홈플러스,롯데마트,코스트코,하나로마트,슈퍼,마트,정육,청과,반찬,컬리,오아시스,식료품,식품,시장,수산,식당,김밥,치킨,피자,버거,맥도날드,롯데리아,배달의민족,우아한형제들,요기요,쿠팡이츠,국밥,갈비,횟집,칼국수,국수,냉면,음식점,외식,한식,중식,일식,양식,본죽,분식,점심,저녁,식사',
    '카페/간식': '스타벅스,이디야,투썸,메가커피,엠지씨,컴포즈,빽다방,커피,카페,베이커리,파리바게뜨,뚜레쥬르,제과,떡집',
    '생활': '다이소,생활용품,편의점,GS25,CU,씨유,세븐일레븐,이마트24,세탁',
    '온라인쇼핑': '쿠팡,11번가,G마켓,지마켓,옥션,SSG,홈쇼핑,넷플릭스,NETFLIX,유튜브,YOUTUBE,GOOGLE,구글,멜론,티빙,디즈니,왓챠,APPLE,구독',
    '패션/쇼핑': '백화점,아울렛,유니클로,무신사,29CM,의류,쇼핑', '뷰티/미용': '올리브영,미용실,헤어,화장품,미용',
    '주거/통신': '관리비,도시가스,한국전력,한전,전기요금,가스요금,수도요금,상하수도,월세,임대료,SK텔레콤,SKT,KT,LG유플러스,엘지유플러스,알뜰폰,통신',
    '보험': '보험,화재해상,삼성화재,현대해상,메리츠화재,삼성생명,한화생명,교보생명',
    '의료/건강': '병원,의원,약국,치과,한의원,안과,내과,외과,이비인후과,피부과,의료원,건강검진,의료,헬스',
    '교통': '택시,카카오T,티머니,버스,지하철,코레일,SRT,철도,교통', '자동차': '주유소,주유,SK에너지,GS칼텍스,오일뱅크,에쓰오일,S-OIL,충전소,주차,하이패스,도로공사,통행료,정비,세차',
    '문화/여가': 'CGV,메가박스,롯데시네마,골프,수영장,볼링,공연,티켓,서점,교보문고,문화,레저,여가', '여행/숙박': '여행,호텔,리조트,펜션,항공,야놀자,여기어때,아고다,숙박',
    '교육/학습': '학원,교육,강의', '경조/선물': '경조,축의,부의,꽃집,화원,선물', '기부/헌금': '기부,후원,헌금',
    '금융/세금': '국세,지방세,재산세,자동차세,구청,시청,세무서,건강보험공단,건강보험료,국민건강보험,과태료,세금,공과금,수수료,이용료',
    '개인연금': '연금저축,개인연금,IRP', '기타': '동물병원,반려'
  };
  const KW = [];
  for (const c in KEYWORDS) for (const k of KEYWORDS[c].split(',')) KW.push([norm(k), c]);
  KW.sort((a, b) => b[0].length - a[0].length); // 긴 단어 우선(동물병원 > 병원)

  const SALARY = /급여|월급|상여|인센티브|성과급|연말정산/;
  const INSURER = /손보|손해보험|생명보험|화재|보험/;
  const PREMIUM = /^(교보|미래|메리츠|삼성|한화|DB|KB|현대|흥국|동양|신한|라이나|농협|롯데|AIA)[^\d]{0,6}\d{2}-\d{3}$/i; // 보험료 자동이체 표기: 회사+월-회차

  function norm(s) {
    return String(s == null ? '' : s).normalize('NFKC').toUpperCase()
      .replace(/\(주\)|주식회사|\(유\)|㈜/g, '').replace(/[\s*_.,\-·]/g, '');
  }
  // 매달 숫자만 바뀌는 이름(회사11-012, 11월급여)을 같은 곳으로 보기 위한 열쇠
  function keyOf(t) {
    const s = String(t.merchant).normalize('NFKC').replace(/([^\d\s-])\s*\d{1,3}-\d{2,4}$/, '$1').replace(/\d{1,2}월분?/g, '').replace(/^\s*급$/, '급여');
    const k = norm(s).replace(/급$/, '급여') || norm(t.merchant);
    return k + (t.amount > 0 && t.ty !== '지출' ? '+' : '');
  }
  // 같은 사람에게 보내도 금액에 따라 용도가 다를 때 쓰는 열쇠. 이름만 보는 규칙보다 먼저 적용
  const amountOf = t => Math.abs(t.raw == null ? t.amount : t.raw);
  const amtKeyOf = t => keyOf(t) + '|₩' + amountOf(t);
  function keyword(text) {
    const n = norm(text);
    if (!n) return null;
    for (const [k, c] of KW) {
      // CU, KT 같은 짧은 영문은 이름 맨 앞에서만 인정
      if (/^[A-Z]{1,3}$/.test(k) ? n.startsWith(k) && !/^[A-Z]/.test(n.slice(k.length)) : n.includes(k)) return c;
    }
    return null;
  }

  const pad = n => String(n).padStart(2, '0');
  function mkDate(y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (y < 1990 || y > 2100 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  function parseDate(v, today) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return mkDate(v.getFullYear(), v.getMonth() + 1, v.getDate());
    let s = String(v).trim(), m;
    if (/^\d{5}(\.\d+)?$/.test(s)) { // 엑셀 날짜 번호
      const t = new Date(Math.round((Math.floor(+s) - 25569) * 864e5));
      return mkDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
    }
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{4,6})?$/))) return mkDate(m[1], m[2], m[3]);
    if ((m = s.match(/^(\d{4}|\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/))) return mkDate(m[1], m[2], m[3]);
    if ((m = s.match(/^(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})(?!\d)/))) { // 연도 없음: 미래면 작년으로
      const now = today || new Date();
      const y = now.getFullYear();
      const r = mkDate(y, m[1], m[2]);
      const t = `${y}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      return r && r > t ? mkDate(y - 1, m[1], m[2]) : r;
    }
    return null;
  }
  function parseAmount(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v) : null;
    let s = String(v == null ? '' : v).normalize('NFKC').trim();
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s) || /^[-−△▲]/.test(s);
    s = s.replace(/[₩\\원,\s()\-−△▲+]|KRW/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return Math.round(+s) * (neg ? -1 : 1);
  }

  const COLS = {
    date: ['이용일', '이용일자', '이용일시', '거래일', '거래일자', '거래일시', '승인일', '승인일자', '승인일시', '사용일', '사용일자', '매출일', '매출일자', '날짜', '일자', '일시'],
    merchant: ['가맹점명', '이용가맹점', '가맹점', '이용하신곳', '이용처', '사용처', '이용내용', '이용내역', '적요내용', '거래내용', '거래내역', '내용', '받는분', '기재내용', '적요', '상호'],
    amount: ['출금액', '출금금액', '출금', '찾으신금액', '지급금액', '이용금액', '국내이용금액', '승인금액', '사용금액', '매출금액', '거래금액', '금액', '결제금액', '청구금액'],
    category: ['카테고리', '업종', '업종명', '분류', '가맹점업종', '대분류'],
    status: ['취소여부', '상태', '승인구분', '매출구분', '취소구분', '거래상태', '거래구분', '승인상태']
  };
  const hnorm = s => norm(s).replace(/\(.*?\)/g, '').replace(/[()\/:]/g, '');
  function detect(rows) {
    let best = null;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const h = (rows[i] || []).map(hnorm), map = {};
      for (const f in COLS) {
        let at = -1;
        for (const k of COLS[f]) { at = h.indexOf(k); if (at >= 0) break; }
        if (at < 0) for (const k of COLS[f]) { if (k.length < 3) continue; at = h.findIndex(x => x.includes(k) && x.length < 15); if (at >= 0) break; }
        map[f] = at;
      }
      const score = (map.date >= 0) + (map.merchant >= 0) + (map.amount >= 0);
      if (!best || score > best.score) best = { header: i, map, score };
    }
    return best || { header: 0, map: { date: -1, merchant: -1, amount: -1, category: -1, status: -1 }, score: 0 };
  }

  function extract(rows, header, map, today) {
    const items = [], unread = []; let deposits = 0;
    const isBank = /출금|찾으신|지급/.test(hnorm((rows[header] || [])[map.amount]));
    for (let i = header + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      if (!r.some(c => c != null && String(c).trim() !== '')) continue;
      const date = parseDate(r[map.date], today), amount = parseAmount(r[map.amount]);
      const merchant = String(r[map.merchant] == null ? '' : r[map.merchant]).trim();
      if (isBank && date && !amount) { deposits++; continue; }
      const text = r.filter(c => c != null && c !== '').join(' ');
      if (!date && /합계|소계|총계|총\s*\d+\s*건/.test(text)) continue;
      if (!date || amount == null) { unread.push({ row: i + 1, text: text.slice(0, 120) }); continue; }
      if (amount === 0) continue;
      const status = map.status >= 0 ? String(r[map.status] || '') : '';
      items.push({
        date, merchant: merchant || '(사용처 없음)', amount,
        fileCat: map.category >= 0 ? String(r[map.category] || '').trim() : '',
        cancelled: /취소/.test(status) && !/미취소|취소불가/.test(status)
      });
    }
    // 원 거래(취소 표시)와 마이너스 행이 같이 있으면 둘 다 제외해야 두 번 빠지지 않음
    const used = new Set();
    for (const p of items) if (p.cancelled && p.amount > 0) {
      const n = items.find(x => x.amount === -p.amount && norm(x.merchant) === norm(p.merchant) && !used.has(x));
      if (n) { used.add(n); n.cancelled = true; n.paired = true; }
    }
    return { items, unread, deposits };
  }

  /* ---- 뱅크샐러드 파일 ---- */
  function isBankSalad(rows) {
    const h = (rows[0] || []).map(x => String(x || '').trim());
    return ['날짜', '시간', '타입', '대분류', '소분류', '내용', '금액', '결제수단'].every(c => h.includes(c));
  }
  function parseTime(v) {
    if (typeof v === 'number') { const s = Math.round((v % 1) * 86400) % 86400; return [s / 3600, s % 3600 / 60, s % 60].map(x => pad(Math.floor(x))).join(':'); }
    const m = String(v || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    return m ? `${pad(m[1])}:${m[2]}:${m[3] || '00'}` : '';
  }
  function readBankSalad(rows) {
    const h = rows[0].map(x => String(x || '').trim()), at = n => h.indexOf(n), items = [], unread = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i] || [], g = n => at(n) < 0 || r[at(n)] == null ? '' : r[at(n)];
      if (!r.some(c => c != null && c !== '')) continue;
      const date = parseDate(g('날짜')), amount = parseAmount(g('금액')), cur = String(g('화폐') || 'KRW');
      if (!date || amount == null || cur !== 'KRW') { unread.push({ row: i + 1, text: r.join(' ').slice(0, 120) }); continue; }
      if (!amount) continue;
      items.push({ date, time: parseTime(g('시간')), ty: String(g('타입')), c: String(g('대분류')), s: String(g('소분류')),
        merchant: String(g('내용')).trim() || '(내용 없음)', amount, pay: String(g('결제수단')), memo: String(g('메모')) });
    }
    return { items, unread };
  }
  function readLoans(rows) {
    const i = rows.findIndex(r => (r || []).includes('대출잔액')), out = [];
    if (i < 0) return out;
    const h = rows[i], g = (r, n) => r[h.indexOf(n)];
    for (const r of rows.slice(i + 1)) {
      const bal = parseAmount(g(r, '대출잔액'));
      if (!g(r, '금융사') || String(r.find(x => x)).includes('총계')) break;
      if (bal > 0) out.push({ bank: String(g(r, '금융사')), name: String(g(r, '상품명') || ''), balance: bal, rate: +g(r, '대출금리') || 0, due: parseDate(g(r, '대출만기일')) });
    }
    return out;
  }
  function readCash(rows) { // 파일을 받은 날의 통장 잔액
    const i = rows.findIndex(r => (r || []).includes('상품명') && r.includes('금액') && r.includes('항목')); if (i < 0) return [];
    const h = rows[i], a = h.indexOf('항목'), n = h.indexOf('상품명'), v = h.indexOf('금액'), out = []; let kind = '';
    for (const r of rows.slice(i + 1)) { if (r[a]) kind = String(r[a]); if (/총자산/.test(kind)) break; const x = parseAmount(r[v]); if (/자유입출금|저축성/.test(kind) && r[n] && x) out.push({ name: String(r[n]), balance: x, save: /저축성/.test(kind) || /예금|적금|청약/.test(String(r[n])) }); }
    return out;
  }
  const ASSETS = ['입출금', '예금·청약', '주식·ETF', '연금·ISA', '증권 계좌 기타', '그 밖의 자산'];
  function readWorth(rows) { // 재무현황 전체와 종목별 투자 원금
    const items = [], invest = [], j = rows.findIndex(r => (r || []).includes('투자원금') && r.includes('평가금액'));
    if (j >= 0) { const h = rows[j], g = (r, n) => r[h.indexOf(n)]; for (const r of rows.slice(j + 1)) { if (!g(r, '상품명') || /총계/.test(r.join(''))) break; invest.push({ broker: String(g(r, '금융사') || ''), name: String(g(r, '상품명')), cost: parseAmount(g(r, '투자원금')) || 0, value: parseAmount(g(r, '평가금액')) || 0 }); } }
    const i = rows.findIndex(r => (r || []).includes('상품명') && r.includes('금액') && r.includes('항목')); if (i < 0) return { items, invest };
    const h = rows[i], a = h.indexOf('항목'), n = h.indexOf('상품명'), v = h.indexOf('금액'), left = invest.map(x => x.name + '|' + x.value); let kind = '';
    for (const r of rows.slice(i + 1)) {
      if (r[a]) kind = String(r[a]); if (/총자산/.test(kind)) break; const x = parseAmount(r[v]), name = String(r[n] || kind); if (!x) continue;
      const k = left.indexOf(name + '|' + x); if (k >= 0) left.splice(k, 1);
      const cls = /저축성/.test(kind) || (/자유입출금/.test(kind) && /예금|적금|청약/.test(name)) ? ASSETS[1] : /자유입출금|전자금융|현금/.test(kind) ? ASSETS[0]
        : /연금/.test(kind) || (/투자성/.test(kind) && /연금|ISA|IRP|퇴직/.test(name)) ? ASSETS[3] : k >= 0 ? ASSETS[2] : /투자성/.test(kind) ? ASSETS[4] : ASSETS[5];
      items.push({ cls, name, value: x });
    }
    return { items, invest };
  }
  function worthNow(state, person, back) { // 사람마다 가장 최근(back=1이면 그 직전) 파일 기준
    const snaps = [], total = x => x.reduce((v, i) => v + i.value, 0);
    for (const p of state.people) if (!person || p.id === person) { const a = state.worth.filter(w => w.person === p.id).sort((x, y) => x.date < y.date ? 1 : -1), w = a[back || 0]; if (w) snaps.push(w); }
    if (!snaps.length) return null;
    const items = snaps.flatMap(w => w.items.map(i => ({ ...i, person: w.person }))), debts = snaps.flatMap(w => w.debts.map(x => ({ ...x, person: w.person }))), assets = total(items), debt = debts.reduce((v, x) => v + x.balance, 0);
    return { snaps, items, debts, assets, debt, net: assets - debt, date: snaps.map(w => w.date).sort().pop(), rows: ASSETS.map(c => ({ cls: c, list: items.filter(i => i.cls === c) })).filter(r => r.list.length).map(r => ({ ...r, total: total(r.list) })),
      invest: snaps.flatMap(w => w.invest.map(x => ({ ...x, person: w.person }))).sort((x, y) => y.value - x.value) };
  }
  // 증권사별 평가 손익과 직전 파일 대비 변화. 변화는 파일이 두 번 이상 있는 사람만 셈
  function investStats(state, person) {
    const now = worthNow(state, person); if (!now || !now.invest.length) return null;
    const prev = worthNow(state, person, 1), who = new Set(prev ? prev.snaps.map(s => s.person) : []), m = {}, get = x => m[x.broker || ''] || (m[x.broker || ''] = { broker: x.broker || '', n: 0, cost: 0, value: 0, gain: 0, delta: 0 });
    for (const x of now.invest) { const b = get(x), g = x.value - x.cost; b.n++; b.cost += x.cost; b.value += x.value; b.gain += g; if (who.has(x.person)) b.delta += g; }
    if (prev) for (const x of prev.invest) get(x).delta -= x.value - x.cost;
    const brokers = Object.values(m).sort((x, y) => y.value - x.value), sum = (l, k) => l.reduce((v, x) => v + x[k], 0), part = f => { const list = now.invest.map(x => ({ ...x, gain: x.value - x.cost })).filter(f).sort((x, y) => Math.abs(y.gain) - Math.abs(x.gain)); return { list, cost: sum(list, 'cost'), value: sum(list, 'value'), gain: sum(list, 'gain') }; };
    return { brokers, prevDate: prev ? prev.date : '', cost: sum(brokers, 'cost'), value: sum(brokers, 'value'), gain: sum(brokers, 'gain'), delta: sum(brokers, 'delta'), win: part(x => x.gain >= 0), lose: part(x => x.gain < 0) };
  }
  // 소득원마다 지금 모인 금액. 이름으로 나눈 것이라 ISA처럼 소득원이 분명하지 않은 것은 넣지 않음
  function pipeAssets(state) {
    const w = worthNow(state), out = {}; if (!w) return out;
    for (const i of w.items) { const n = i.name, k = /퇴직|IRP/i.test(n) ? '퇴직연금' : i.cls === ASSETS[3] && /연금/.test(n) ? '개인연금' : i.cls === ASSETS[2] ? (/리츠|채권|국채|회사채|통안채/.test(n) ? '리츠·채권' : '배당주·배당 ETF') : ''; if (k) out[k] = (out[k] || 0) + i.value; }
    return out;
  }
  // 일반 카드·은행 파일: 쓴 돈을 마이너스로 통일
  const fromGeneric = x => x.items.map(t => ({ date: t.date, time: '', ty: '지출', c: t.fileCat, s: '', merchant: t.merchant, amount: -t.amount,
    pay: '', memo: '', cancelled: t.cancelled && (t.amount > 0 || t.paired) }));

  /* ---- 중복 ---- */
  function splitDuplicates(items, person, existing, src) {
    const full = t => [t.date, t.time, norm(t.merchant), t.raw == null ? t.amount : t.raw, t.pay].join('|');
    const loose = t => [t.date, t.raw == null ? t.amount : t.raw].join('|');
    const have = {}, other = {}; // 같은 날 같은 금액을 두 번 쓴 경우를 살리려고 개수로 비교
    for (const t of existing) {
      if (t.person !== person || t.part) continue;
      if (t.src === src) { const k = full(t); have[k] = (have[k] || 0) + 1; }
      else { const k = loose(t); other[k] = (other[k] || 0) + 1; } // 다른 종류의 파일은 사용처 표기가 달라 날짜+금액으로 비교
    }
    const fresh = [], dups = [];
    for (const t of items) {
      const k = full(t), l = loose(t);
      if (have[k] > 0) { have[k]--; dups.push(t); } else if (other[l] > 0) { other[l]--; dups.push(t); } else fresh.push(t);
    }
    return { fresh, dups };
  }

  /* ---- 분류 ---- */
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null;
  const dayDiff = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;
  function prepare(items, loans) {
    const pairs = new Set(), used = new Set();
    const ins = items.filter(t => t.c === '내계좌이체' && t.amount > 0 && /청약|적금|예금|저축/.test(t.pay));
    for (const t of items) if (t.c === '내계좌이체' && t.amount < 0) {
      const p = ins.find(x => !used.has(x) && x.date === t.date && x.amount === -t.amount && x.pay !== t.pay);
      if (p) { used.add(p); pairs.add(t); }
    }
    const loanKeys = new Set(), hit = {};
    for (const t of items) if (t.amount < 0) for (const l of loans || []) {
      const days = -t.amount / (l.balance * l.rate / 36500), n = Math.round(days);
      if (n >= 28 && n <= 31 && Math.abs(days / n - 1) < 0.003) { const k = keyOf(t); hit[k] = (hit[k] || 0) + 1; if (hit[k] >= 2) loanKeys.add(k); }
    }
    const isBill = t => t.c === '카드대금';
    const brand = t => norm(t.merchant).replace(/카드.*/, '');
    const pays = [...new Set(items.filter(t => t.ty === '지출').map(t => t.pay))];
    const brands = [...new Set(items.filter(isBill).map(brand))].filter(b => b && pays.some(p => norm(p).includes(b)));
    const loose = pays.filter(p => p && !/통장|체크|페이|머니|포인트|현금/.test(p) && !brands.some(b => norm(p).includes(b)));
    const bills = new Map(); // 카드사 이름을 결제수단에서 못 찾으면, 청구 전 사용 내역이 있는지로 판단
    for (const t of items) if (isBill(t) && t.amount < 0 && !brands.includes(brand(t))) {
      const seen = items.filter(x => x.ty === '지출' && loose.includes(x.pay) && dayDiff(t.date, x.date) >= 10 && dayDiff(t.date, x.date) <= 60).reduce((s, x) => s - x.amount, 0);
      bills.set(t, seen >= -t.amount * 0.5);
    }
    return { pairs, loanKeys, bills };
  }
  const BS = { '급여': '근로소득', '사업수입': '사업소득', '금융수입': '금융수입', '용돈': '기타수입', '기타수입': '기타수입' };
  function classify(t, ctx, pre) {
    const key = keyOf(t), byAmt = own(ctx.rules, amtKeyOf(t)), r = byAmt || own(ctx.rules, key), out = t.amount < 0, res = (cat, ask, why, x) => ({ cat, ask, why, ...x });
    if (ctx.fund && t.pay === ctx.fund.pay && ctx.person === ctx.fund.person) return res(EXCLUDE, false, '따로 관리하는 가족 통장', { special: true });
    if (t.cancelled) return res(EXCLUDE, true, '취소된 거래', { special: true });
    if (pre.bills.has(t)) return pre.bills.get(t)
      ? res(EXCLUDE, false, '카드 사용 내역이 따로 있음', { special: true })
      : res(NOCARD, true, '카드대금은 나갔지만 사용 내역이 없음', { special: true });
    if (byAmt) return res(r.cat, false, '이름과 금액이 모두 같아 기억한 분류', { amtRule: true, byAmt: true });
    if (r) {
      if (r.always || r.streak >= AUTO_AFTER) return res(r.cat, false, r.always ? '항상 이 분류로 기억함' : `${r.streak}번 같은 답을 기억함`);
      return res(r.cat, true, r.streak ? `지난번 답을 기억함 (${r.streak}/${AUTO_AFTER})` : '미리 정해 둔 분류');
    }
    if (pre.loanKeys.has(key)) return res(LOAN, true, '대출 잔액과 금리로 계산한 이자와 같음');
    if (t.c === '카드대금') return res(EXCLUDE, false, '카드 사용 내역과 겹침');
    if (!out && t.ty !== '지출' && SALARY.test(t.merchant)) return res('근로소득', true, '급여로 보임');
    const nm = norm(t.merchant), fam = ctx.people.find(p => p.real && nm === norm(p.real));
    if (t.ty === '이체') {
      if (fam && fam.id !== ctx.person) return res(SPOUSE, true, '가족 이름과 같음');
      if (t.c === '내계좌이체') {
        if (pre.pairs.has(t)) return res('저축', false, '예금·청약 계좌로 옮긴 돈');
        if (/아이부자|용돈/.test(t.merchant) && out) return res('자녀', true, '자녀 카드 충전으로 보임');
        if (INSURER.test(t.merchant) && !out) return res('기타수입', false, '보험사에서 받은 돈');
        return res(EXCLUDE, false, '내 계좌끼리 옮긴 돈');
      }
      if (fam) return res(EXCLUDE, true, '본인 이름과 같음');
      if (/페이|머니/.test(t.merchant + t.pay)) return res(EXCLUDE, true, '간편결제 충전으로 보임');
      if (t.c === '투자') return res(out ? '투자' : '금융수입', true, '투자 관련 이체');
      const k = out && (keyword(t.memo) || keyword(t.merchant));
      if (k) return res(k, true, '이름이나 메모로 추정');
      return res(UNKNOWN, true, out ? '누구에게 왜 보냈는지 확인' : '누가 왜 보냈는지 확인');
    }
    if (t.ty === '수입') {
      if (/결산|이자/.test(t.merchant)) return res('금융수입', false, '예금 이자');
      return own(BS, t.c) ? res(BS[t.c], false, '뱅크샐러드 분류') : res('기타수입', true, '분류 없는 수입');
    }
    if (PREMIUM.test(String(t.merchant).trim())) return res('보험', t.s !== '보험', '보험료 자동이체 표기로 보임');
    if (t.s === '증권/투자') { const k = keyword(t.merchant); return res(k === '개인연금' ? k : '투자', true, k === '개인연금' ? '연금 납입으로 보임' : '지출이 아니라 투자로 보임'); }
    if (t.s === '보험') return res('보험', false, '뱅크샐러드 분류');
    if (t.s === '기부/헌금') return res('기부/헌금', false, '뱅크샐러드 분류');
    if (t.c === '금융' || !isCat(t.c)) {
      const k = keyword(t.merchant), f = keyword(t.c);
      if (k) return res(k, false, '사용처 이름으로 분류');
      if (t.s === '세금/과태료' || t.s === '은행') return res('금융/세금', false, '뱅크샐러드 분류');
      if (t.c !== '금융' && f) return res(f, false, '파일의 분류를 사용');
      return res('기타', true, '처음 보는 사용처');
    }
    return res(t.c, false, '뱅크샐러드 분류');
  }

  // 검수 화면의 한 줄 = 같은 사용처 + 같은 제안
  function buildReview(items, ctx) {
    const pre = prepare(items, ctx.loans), groups = new Map(); let n = 0;
    for (const t of items) {
      const c = classify(t, ctx, pre), k = c.special && c.ask ? 'one' + n++ : (c.amtRule ? amtKeyOf(t) : keyOf(t)) + '|' + c.cat;
      if (!groups.has(k)) groups.set(k, { key: keyOf(t), merchant: t.merchant, from: [t.ty, t.c, t.s].filter(x => x && x !== '미분류').filter((x, i, a) => a.indexOf(x) === i).join(' > '), items: [], total: 0, suggested: c.cat, always: false, ...c });
      const g = groups.get(k); g.items.push(t); g.total += t.amount;
    }
    return [...groups.values()].sort((a, b) => b.ask - a.ask || Math.abs(b.total) - Math.abs(a.total));
  }
  // 한 줄에 여러 금액이 섞여 있으면 금액마다 한 줄로 나눔
  const canSplit = g => !g.special && !g.amtRule;
  function splitByAmount(g) {
    const m = new Map(); for (const t of g.items) { const k = amountOf(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => ({ ...g, items, total: items.reduce((s, t) => s + t.amount, 0), split: true }));
  }
  function learnAmount(rules, t, cat) { rules[amtKeyOf(t)] = { name: t.merchant, cat, streak: 1, always: true, amount: amountOf(t) }; }
  function learn(rules, key, name, cat, always) {
    const old = own(rules, key);
    rules[key] = { name, cat, streak: old && old.cat === cat ? old.streak + 1 : 1, always: !!always || !!(old && old.always && old.cat === cat) };
  }
  function learnFromReview(rules, groups) {
    const by = new Map();
    for (const g of groups) {
      if (g.byAmt && !g.special) { if (!g.amtRule || g.cat !== g.suggested) learnAmount(rules, g.items[0], g.cat); continue; }
      if (g.special || (!g.ask && g.cat === g.suggested && !g.always)) continue;
      const o = by.get(g.key);
      if (o) { if (o.cat !== g.cat) o.mixed = true; } else by.set(g.key, { ...g });
    }
    for (const [k, o] of by) if (o.mixed) delete rules[k]; else learn(rules, k, o.merchant, o.cat, o.always);
  }
  function commit(groups, person, src, newId) {
    const out = [];
    for (const g of groups) for (const t of g.items) {
      const b = { person, date: t.date, time: t.time, merchant: t.merchant, pay: t.pay, memo: t.memo, src, ty: t.ty,
        sub: g.cat === t.c && t.s !== '미분류' ? t.s : '', raw: t.amount };
      if (g.cat === LOAN) { // 100만원 단위는 원금, 나머지는 이자로 나눔
        const p = Math.floor(-t.amount / 1e6) * 1e6, i = -t.amount - Math.max(p, 0);
        if (i || p <= 0) out.push({ ...b, id: newId(), cat: '대출이자', amount: p > 0 ? -i : t.amount });
        if (p > 0) out.push({ ...b, id: newId(), cat: '대출원금', amount: -p, ...(i ? { part: 1 } : {}) });
      } else out.push({ ...b, id: newId(), cat: g.cat, amount: t.amount });
    }
    return out;
  }

  /* ---- 기간 ---- */
  const typeOf = p => p.includes('~') ? 'c' : p.length === 4 ? 'y' : p.includes('Q') ? 'q' : 'm';
  // 직접 지정한 기간은 '2026-03-01~2026-05-15'
  const inPeriod = p => { if (typeOf(p) === 'c') { const [a, b] = p.split('~'); return x => x >= a && x <= b; } const s = new Set(monthsOf(p)); return x => s.has(x.slice(0, 7)); };
  const addDays = (x, n) => new Date(Date.parse(x) + n * 864e5).toISOString().slice(0, 10);
  function monthsOf(p) {
    if (typeOf(p) === 'c') { const [a, b] = p.split('~'), out = []; for (let m = a.slice(0, 7); m <= b.slice(0, 7); m = addMonths(m, 1)) out.push(m); return out; }
    const y = p.slice(0, 4), t = typeOf(p);
    if (t === 'm') return [p];
    const s = t === 'y' ? 1 : (+p[6] - 1) * 3 + 1, n = t === 'y' ? 12 : 3;
    return Array.from({ length: n }, (_, i) => `${y}-${pad(s + i)}`);
  }
  function addMonths(m, n) {
    const i = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + n;
    return `${Math.floor(i / 12)}-${pad(i % 12 + 1)}`;
  }
  function toPeriod(m, t) { return t === 'm' ? m : t === 'y' ? m.slice(0, 4) : `${m.slice(0, 4)}-Q${Math.ceil(+m.slice(5) / 3)}`; }
  function shift(p, n) { const t = typeOf(p); if (t === 'c') { const [a, b] = p.split('~'), k = (dayDiff(b, a) + 1) * n; return addDays(a, k) + '~' + addDays(b, k); } return toPeriod(addMonths(monthsOf(p)[0], n * { m: 1, q: 3, y: 12 }[t]), t); }
  function label(p) {
    const t = typeOf(p), y = p.slice(0, 4);
    if (t === 'c') return p.replace('~', ' ~ ');
    return t === 'y' ? `${y}년` : t === 'q' ? `${y}년 ${p[6]}분기(${p[6] * 3 - 2}~${p[6] * 3}월)` : `${y}년 ${+p.slice(5)}월`;
  }

  /* ---- 바꾼 이름 ----
     저장된 원본은 그대로 두고 보여 줄 때만 이름을 바꿔 사람·달마다 한 건으로 합침. 다시 올려도 중복 확인이 되고 되돌릴 수 있음 */
  const aliasOf = (s, text) => { if (!s.alias || !s.alias.length) return null; const n = norm(text); return s.alias.find(a => n.includes(norm(a.match))) || null; };
  const fundStock = (f, name) => (f.stocks || []).find(x => norm(x.match) === norm(name)); // 내 증권 계좌에 있지만 가족 통장 몫인 주식
  const inFund = (s, t) => !!s.fund && t.person === s.fund.person && t.pay === s.fund.pay;
  function aliasView(s) {
    if (s.fund) { // 가족이 함께 모으는 통장은 내 자산과 수입·지출에서 뺌
      const f = s.fund, mine = (p, n) => !(p === f.person && n === f.pay);
      s = { ...s, tx: s.tx.filter(t => !inFund(s, t)), cash: s.cash.filter(x => mine(x.person, x.name)), worth: s.worth.map(x => ({ ...x, items: x.items.filter(i => mine(x.person, i.name) && !(x.person === f.person && i.cls === ASSETS[2] && fundStock(f, i.name))), invest: x.invest.filter(i => !(x.person === f.person && fundStock(f, i.name))) })) };
    }
    if (!s.alias || !s.alias.length) return s;
    const by = new Map(), tx = [];
    for (const t of s.tx) {
      const a = aliasOf(s, t.merchant); if (!a) { tx.push(t); continue; }
      const k = [t.person, t.date.slice(0, 7), a.name, groupOf(t)].join('|'); let o = by.get(k);
      if (!o) { by.set(k, o = { id: 'alias|' + k, person: t.person, date: t.date, time: '', merchant: a.name, amount: 0, cat: t.cat, sub: '', pay: '', memo: '', src: '', ty: t.ty, ids: [], w: {} }); tx.push(o); }
      o.amount += t.amount; o.ids.push(t.id); if (t.date > o.date) o.date = t.date; o.w[t.cat] = (o.w[t.cat] || 0) + Math.abs(t.amount);
    }
    for (const o of by.values()) { o.cat = Object.keys(o.w).sort((x, y) => o.w[y] - o.w[x])[0]; delete o.w; }
    const near = n => aliasOf(s, n) || s.alias.find(x => norm(n) && norm(x.match).includes(norm(n)));
    return { ...s, tx: tx.filter(t => !t.ids || t.amount), watch: s.watch.map(x => { const y = near(x.name); return y ? { ...x, name: y.name } : x; }) };
  }
  /* ---- 가족이 함께 모으는 통장 ----
     낼 돈은 다 지난 달까지만 셈. 대신 낸 보험료도 그 달까지 넣고, 입금은 지금까지 들어온 것을 모두 넣음 */
  function fundStats(s) {
    const f = s.fund; if (!f) return null;
    const own = s.tx.filter(t => t.person === f.person), all = own.filter(t => inFund(s, t)).sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time)), from = f.start + '-01';
    const full = [...fullMonths(own)].filter(m => m >= f.start), end = full[full.length - 1] || '', months = []; if (end) for (let m = f.start; m <= end; m = addMonths(m, 1)) months.push(m);
    const isInt = t => t.amount > 0 && (t.ty === '수입' || /이자/.test(t.merchant)), has = (l, t) => l.some(k => norm(k) && norm(t.merchant).includes(norm(k)));
    const who = t => { const x = f.assign[t.id]; if (x !== undefined) return f.members.some(m => m.name === x) ? x : ''; const m = f.members.find(y => has(y.keys, t)); return m ? m.name : ''; };
    const rows = all.map(t => ({ t, before: t.date < from, kind: isInt(t) ? 'interest' : t.amount > 0 ? 'in' : who(t) ? 'back' : 'out', who: isInt(t) ? '' : who(t) })), live = rows.filter(r => !r.before);
    const members = f.members.map(m => {
      const by = {}, add = (t, v) => { const k = t.date.slice(0, 7); by[k] = (by[k] || 0) + v; }; let paid = 0, premium = 0;
      for (const r of live) if (r.who === m.name) { paid += r.t.amount; add(r.t, r.t.amount); }
      for (const t of own) if (end && t.amount < 0 && !inFund(s, t) && t.date >= from && t.date.slice(0, 7) <= end && m.premiums.some(p => has([p.match], t) && (!p.amount || p.amount === -t.amount))) { premium -= t.amount; add(t, -t.amount); }
      const due = f.due * months.length; return { name: m.name, paid, premium, total: paid + premium, due, diff: paid + premium - due, by };
    });
    // 대신 낸 보험료를 보험마다 나눠, 정산에 넣지 않은 달까지 모두 보여 주기 위한 표
    const cover = f.members.flatMap(m => m.premiums.map(p => ({ p, name: p.name || p.match, info: p.info || '', member: m.name, counted: 0, all: 0, by: {} })));
    for (const t of own) if (t.amount < 0 && !inFund(s, t)) for (const m of f.members) {
      const c = cover.find(c => c.member === m.name && has([c.p.match], t) && (!c.p.amount || c.p.amount === -t.amount)); if (!c) continue;
      const k = t.date.slice(0, 7); c.by[k] = (c.by[k] || 0) - t.amount; c.all -= t.amount; if (months.includes(k)) c.counted -= t.amount;
    }
    const sum = k => live.filter(r => r.kind === k).reduce((v, r) => v + r.t.amount, 0), snap = s.worth.filter(x => x.person === f.person).sort((x, y) => x.date < y.date ? 1 : -1)[0], bal = snap && snap.items.filter(i => i.name === f.pay), balance = bal && bal.length ? bal.reduce((v, i) => v + i.value, 0) : null;
    const stocks = (snap ? snap.invest : []).filter(i => fundStock(f, i.name)).map(i => ({ ...i, name: fundStock(f, i.name).name || i.name, gain: i.value - i.cost })), stock = stocks.reduce((v, i) => v + i.value, 0);
    return { months, end, members, cover, coverMonths: [...new Set(cover.flatMap(c => Object.keys(c.by)))].sort(), rows, spent: -sum('out') || 0, interest: sum('interest'), unknown: live.filter(r => r.kind === 'in' && !r.who), balance, stocks, stock, worth: balance === null && !stocks.length ? null : (balance || 0) + stock, date: snap ? snap.date : '',
      allMonths: [...new Set([...months, ...members.flatMap(m => Object.keys(m.by))])].sort() };
  }
  const validFund = (f, people) => f === null || (isObj(f) && (f.stocks === undefined || (Array.isArray(f.stocks) && f.stocks.every(x => isObj(x) && str(x.match) && !!norm(x.match) && (x.name === undefined || str(x.name))))) && people.some(p => p.id === f.person) && str(f.name) && str(f.pay) && !!f.pay && /^\d{4}-(0[1-9]|1[0-2])$/.test(f.start) && Number.isFinite(f.due) && f.due > 0 && isObj(f.assign) && Object.values(f.assign).every(str) && Array.isArray(f.members) && f.members.length > 0
    && new Set(f.members.map(m => m && m.name)).size === f.members.length && f.members.every(m => isObj(m) && str(m.name) && !!m.name && Array.isArray(m.keys) && m.keys.every(str) && Array.isArray(m.premiums) && m.premiums.every(p => isObj(p) && (p.name === undefined || str(p.name)) && (p.info === undefined || str(p.info)) && str(p.match) && !!norm(p.match) && Number.isFinite(p.amount))));

  // 기억한 분류를 바꿀 때 함께 바꿀 수 있는 지난 내역. 합계에서 뺀 취소 거래 등은 건드리지 않음
  const ruleTxs = (s, key, cat) => isCat(cat) ? s.tx.filter(t => (own(s.rules, amtKeyOf(t)) ? amtKeyOf(t) : keyOf(t)) === key && t.cat !== cat && t.cat !== EXCLUDE && !t.part && t.cat !== '대출이자' && t.cat !== '대출원금') : [];

  /* ---- 집계 ---- */
  const lastDay = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
  function fullMonths(txs) { // 처음과 끝의 덜 채워진 달은 평균 비교에서 제외
    let lo = null, hi = null;
    for (const t of txs) { if (!lo || t.date < lo) lo = t.date; if (!hi || t.date > hi) hi = t.date; }
    const s = new Set(); if (!lo) return s;
    for (let m = lo.slice(0, 7); m <= hi.slice(0, 7); m = addMonths(m, 1))
      if (lo <= m + '-03' && hi >= `${m}-${lastDay(m) - 2}`) s.add(m);
    return s;
  }
  // 본인 이름으로 옮겼는데 도착(출발) 계좌의 기록이 없는 돈. 그대로 두면 남은 돈으로 잘못 보임
  function lostMoves(state) {
    const real = {}; for (const p of state.people) if (p.real) real[p.id] = norm(p.real);
    const by = {}, used = new Set(), out = [];
    for (const t of state.tx) if (t.ty === '이체') { const k = t.person + '|' + Math.abs(t.amount); (by[k] = by[k] || []).push(t); }
    for (const t of state.tx) if (t.ty === '이체' && t.cat === EXCLUDE && real[t.person] && norm(t.merchant) === real[t.person]) {
      const m = by[t.person + '|' + Math.abs(t.amount)].find(x => !used.has(x) && x.amount === -t.amount && Math.abs(dayDiff(x.date, t.date)) <= 1);
      if (m) used.add(m); else out.push(t);
    }
    return out;
  }
  function summarize(state, period, person) {
    const all = state.tx.filter(t => !person || t.person === person), inP = inPeriod(period), kind = typeOf(period);
    const cur = all.filter(t => inP(t.date)), full = fullMonths(all);
    const curFull = monthsOf(period).filter(m => full.has(m) && inP(m + '-01') && inP(`${m}-${lastDay(m)}`));
    const baseM = (kind === 'c' ? [] : kind === 'm' ? [1, 2, 3].map(i => addMonths(period, -i)) : monthsOf(shift(period, -1))).filter(m => full.has(m));
    const tot = { income: 0, spend: 0, save: 0, debt: 0, spouse: 0, unknown: 0 }, by = {}, cats = {}, base = {}, inFull = {};
    const cf = new Set(curFull), bs = new Set(baseM);
    for (const t of all) {
      const m = t.date.slice(0, 7), g = groupOf(t), ct = catOf(t); if (g === 'none') continue;
      const v = g === 'income' ? t.amount : -t.amount;
      if (bs.has(m)) base[t.cat] = (base[t.cat] || 0) + v;
      if (cf.has(m)) inFull[t.cat] = (inFull[t.cat] || 0) + v;
      if (!inP(t.date)) continue;
      tot[g] += v;
      const c = cats[ct] || (cats[ct] = { cat: ct, group: g, total: 0, n: 0, by: {} });
      c.total += v; c.n++; c.by[t.person] = (c.by[t.person] || 0) + v;
      const p = by[t.person] || (by[t.person] = { income: 0, spend: 0 }); if (g in p) p[g] += v;
    }
    const list = g => (g === 'income' ? [...GROUPS.income, INCHECK] : GROUPS[g]).filter(c => cats[c]).map(c => cats[c]);
    const rows = list('spend').map(c => {
      const avg = curFull.length ? (inFull[c.cat] || 0) / curFull.length : null, b = baseM.length ? (base[c.cat] || 0) / baseM.length : null;
      const diff = avg == null || b == null ? null : avg - b;
      const verdict = PROTECTED.includes(c.cat) ? 'protected' : diff == null ? 'none' : diff >= 30000 && diff >= b * 0.2 ? 'over' : diff >= 10000 && diff >= b * 0.1 ? 'watch' : 'ok';
      return { ...c, avg, base: b, diff, verdict };
    }).sort((a, b) => b.total - a.total);
    const lost = lostMoves(state).filter(t => (!person || t.person === person) && inP(t.date)), moved = -lost.reduce((v, t) => v + t.amount, 0);
    const top = rows.filter(r => r.verdict === 'over').sort((a, b) => b.diff - a.diff)[0]; if (top) top.top = true;
    return { ...tot, net: tot.income - tot.spend, moved, lost, moves: tot.save + tot.debt + tot.spouse + tot.unknown + moved, rest: tot.income - tot.spend - tot.save - tot.debt - tot.spouse - tot.unknown - moved,
      rows, incomeRows: list('income'), saveRows: list('save'), by, txs: cur, nFull: curFull.length, nBase: baseM.length,
      last: cur.reduce((m, t) => t.date > m ? t.date : m, ''), partial: curFull.length < monthsOf(period).length,
      saving: rows.filter(r => r.verdict === 'over' || r.verdict === 'watch').reduce((s, r) => s + r.diff, 0) };
  }
  function loanStats(state, period, person) { // 낸 이자와 갚은 원금
    const a = state.tx.filter(t => (!person || t.person === person) && (t.cat === '대출이자' || t.cat === '대출원금')), inP = inPeriod(period), dates = a.map(t => t.date).sort();
    const sum = f => { const x = a.filter(f), s = c => x.filter(t => t.cat === c).reduce((v, t) => v - t.amount, 0), i = s('대출이자'), p = s('대출원금'); return { interest: i, principal: p, total: i + p, n: x.filter(t => !t.part).length }; };
    return { any: a.length > 0, from: dates[0] || '', to: dates[dates.length - 1] || '', period: sum(t => inP(t.date)), year: sum(t => t.date.startsWith(period.slice(0, 4))), all: sum(() => true),
      years: [...new Set(dates.map(x => x.slice(0, 4)))].map(y => ({ y, ...sum(t => t.date.startsWith(y)) })) };
  }
  function pieData(rows, all) { // 큰 항목 7개와 나머지. 색 번호는 전체 순위를 따라 기간이 바뀌어도 되도록 유지
    const pos = rows.filter(r => r.total > 0).sort((a, b) => b.total - a.total), few = pos.length <= 8 ? pos : pos.slice(0, 7), rest = pos.slice(few.length), total = pos.reduce((v, r) => v + r.total, 0);
    const used = new Set(), slot = {}, want = c => (all.indexOf(c) + 8) % 8;
    for (const r of few) if (!used.has(want(r.cat))) { slot[r.cat] = want(r.cat); used.add(slot[r.cat]); }
    for (const r of few) if (slot[r.cat] == null) { let i = 0; while (used.has(i)) i++; slot[r.cat] = i; used.add(i); }
    const out = few.map(r => ({ cat: r.cat, total: r.total, share: r.total / total, slot: slot[r.cat] }));
    if (rest.length) { const v = rest.reduce((x, r) => x + r.total, 0); out.push({ cat: '', total: v, share: v / total, slot: -1, cats: rest.map(r => ({ cat: r.cat, total: r.total, share: r.total / total })) }); }
    return { total, slices: out };
  }
  function allPeriods(state, t) { return [...new Set(state.tx.filter(x => G[x.cat] !== 'none').map(x => toPeriod(x.date.slice(0, 7), t)))].sort(); }
  function defaultMonth(state) { const f = [...fullMonths(state.tx)]; return f.length ? f[f.length - 1] : (allPeriods(state, 'm').pop() || null); }
  function watchStats(state, w, period, person) {
    const k = norm(w.name), hit = state.tx.filter(t => (!person || t.person === person) && k && norm(t.merchant).includes(k) && G[t.cat] === 'spend');
    const inP = inPeriod(period), y = period.slice(0, 4), sum = f => hit.filter(f).reduce((s, t) => s - t.amount, 0);
    const end = monthsOf(period).slice(-1)[0], from = addMonths(end, -11);
    return { period: sum(t => inP(t.date)), n: hit.filter(t => inP(t.date)).length, year: sum(t => t.date.startsWith(y)),
      last12: sum(t => t.date.slice(0, 7) >= from && t.date.slice(0, 7) <= end) };
  }

  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o), str = x => typeof x === 'string';
  /* ---- 은퇴 준비: 금액은 모두 지금 물가 기준 월 세후 금액 ---- */
  const PIPES = ['국민연금', '퇴직연금', '개인연금', '주택연금', '배당주·배당 ETF', '리츠·채권', '근로·사업소득'];
  const WORK = '근로·사업소득', JOINT = 'joint', LAST_AGE = 95;
  const DEFAULT_PLAN = () => ({ living: 0, essential: 0, cash: 0, skip: [] });
  function upgrade(s) { // 예전에 저장한 자료에 새 칸을 채움
    if (!isObj(s)) return s;
    if (s.pipes === undefined) s.pipes = [];
    if (s.plan === undefined) s.plan = DEFAULT_PLAN();
    if (s.uploads === undefined) s.uploads = {};
    if (s.files === undefined) s.files = [];
    if (s.cash === undefined) s.cash = [];
    if (s.alias === undefined) s.alias = [];
    if (s.fund === undefined) s.fund = null;
    if (s.fixed === undefined) s.fixed = { off: [], add: [] };
    if (s.what === undefined) s.what = {};
    if (s.worth === undefined) s.worth = [];
    if (!s.fixIns) { s.fixIns = true; if (Array.isArray(s.tx)) for (const t of s.tx) if (isObj(t) && t.ty === '이체' && t.cat === EXCLUDE && t.amount > 0 && INSURER.test(t.merchant)) t.cat = '기타수입'; } // 보험금이 내 계좌 이동으로 빠져 있던 것
    // 전에는 기부가 경조/선물 안에 들어 있었음. 직접 고친 내역은 세부 항목이 비어 있어 바뀌지 않음
    if (Array.isArray(s.tx)) for (const t of s.tx) if (isObj(t) && t.cat === '경조/선물' && t.sub === '기부/헌금') { t.cat = '기부/헌금'; t.sub = ''; }
    return s;
  }
  function planYears(s, year) {
    const me = s.people[0]; if (!me.birth) return [];
    const birth = o => o === JOINT ? me.birth : (s.people.find(p => p.id === o) || {}).birth, out = [];
    for (let y = year; y - me.birth <= LAST_AGE; y++) {
      const by = {}; let total = 0, life = 0;
      for (const p of s.pipes) {
        const b = birth(p.owner); if (!b) continue;
        const age = y - b; if (age < p.start || (p.end != null && age > p.end)) continue;
        by[p.kind] = (by[p.kind] || 0) + p.monthly; total += p.monthly; if (p.end == null && p.kind !== WORK) life += p.monthly;
      }
      out.push({ year: y, age: y - me.birth, by, total, life, work: by[WORK] || 0, gap: total - s.plan.living });
    }
    return out;
  }
  function segments(years) { // 소득 구성이 같은 해끼리 묶음
    const out = []; let key = null;
    for (const y of years) { const k = JSON.stringify(y.by); if (k !== key) out.push({ from: y, to: y }); else out[out.length - 1].to = y; key = k; }
    return out;
  }
  function planSummary(s, year) {
    const need = [], noBirth = s.people.filter(p => !p.birth && (p === s.people[0] || s.pipes.some(x => x.owner === p.id)));
    if (noBirth.length) need.push(`${noBirth.map(p => p.name).join(', ')}의 태어난 해`);
    if (!s.plan.living) need.push('은퇴 후 한 달 생활비');
    if (!s.pipes.some(p => p.kind !== WORK)) need.push('연금이나 배당 같은 소득 한 가지 이상');
    if (!s.pipes.some(p => p.kind === WORK) && !s.plan.skip.includes(WORK)) need.push('근로·사업소득과 그만둘 나이(없으면 해당 없음)');
    const missing = PIPES.filter(k => !s.plan.skip.includes(k) && !s.pipes.some(p => p.kind === k));
    const years = planYears(s, year); if (need.length) return { need, missing, years, segs: segments(years) };
    const after = years.filter(y => !y.work), L = s.plan.living, clamp = x => Math.max(0, Math.min(1, x)), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    const old = years.filter(y => y.age >= 85), ref = after.find(y => y.age >= 75) || after[after.length - 1] || years[years.length - 1];
    const non = y => y.total - y.work, shares = Object.entries(ref.by).filter(([k]) => k !== WORK).map(([, v]) => v);
    const mx = non(ref) ? Math.max(...shares) / non(ref) : 1, r = x => Math.round(x);
    const parts = [
      { name: '생활비 충당', max: 40, score: r(40 * avg(after.map(y => clamp(y.total / L)))), why: '일을 그만둔 뒤 생활비를 얼마나 채우는지' },
      { name: '평생소득', max: 25, score: r(25 * clamp(ref.life / (s.plan.essential || L))), why: `${ref.age}세에 평생 나오는 소득이 꼭 필요한 생활비를 채우는지` },
      { name: '지속성', max: 15, score: r(15 * clamp(Math.min(...old.map(non)) / L)), why: '85세 이후에도 소득이 이어지는지' },
      { name: '비상금', max: 10, score: r(10 * clamp(s.plan.cash / (L * 6))), why: '생활비 6개월 치가 있는지' },
      { name: '소득 분산', max: 10, score: r(10 * clamp((1 - mx) / 0.6)), why: '한 소득에 치우치지 않았는지' }];
    const short = after.filter(y => y.gap < 0);
    return { need, missing, years, segs: segments(years), parts, score: parts.reduce((x, p) => x + p.score, 0), ref,
      worst: short.length ? short.reduce((a, b) => b.gap < a.gap ? b : a) : null, lump: short.reduce((x, y) => x - y.gap * 12, 0), shortYears: short.length, afterFrom: after[0] || null };
  }
  function parseFileName(n) { // 홍길동님_2025-01-01~2025-12-31.zip
    const s = String(n).normalize('NFC').replace(/\.[^.]+$/, ''), p = s.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/), w = s.match(/^\s*([^_\d~]{2,20}?)\s*님(?:_|\s|$)/);
    const from = p && parseDate(p[1]), to = p && parseDate(p[2]);
    return { name: w ? w[1] : '', from: from && to && from <= to ? from : '', to: from && to && from <= to ? to : '' };
  }
  function uploadDue(s, today) { // 마지막으로 파일을 올린 지 한 달이 지난 사람
    return s.people.map(p => {
      const d = s.uploads[p.id] || s.tx.filter(t => t.person === p.id && t.src !== 'manual' && t.src !== 'sample').reduce((m, t) => t.date > m ? t.date : m, '');
      return { p, last: d, days: d ? dayDiff(today, d) : 0 };
    }).filter(x => x.days > 31);
  }

  /* ---- 고정비: 매달 비슷하게 나가는 돈 ---- */
  const KINDS = ['대출이자', '관리비·공과금', '핸드폰·통신', '보험', '가족에게 보내는 돈', '저축·연금', '후원·회비', '그 밖의 정기 결제'];
  const median = a => { const b = a.slice().sort((x, y) => x - y), i = b.length >> 1; return b.length % 2 ? b[i] : (b[i - 1] + b[i]) / 2; };
  const BILL = /관리비|가스|전기|한전|한국전력|수도|난방|열병합/, PHONE = /SKT|SK텔|SK브로|텔레콤|유플러스|LGU|알뜰폰|통신|^KT|인터넷/;
  function kindOf(t) {
    const n = norm(t.merchant), g = G[t.cat]; if (t.cat === '대출이자') return KINDS[0]; if (t.cat === '보험') return KINDS[3]; if (g === 'spouse') return KINDS[4]; if (g === 'save') return KINDS[5]; if (t.cat === '기부/헌금') return KINDS[6];
    if (PREMIUM.test(String(t.merchant).trim())) return KINDS[3]; if (BILL.test(n)) return KINDS[1]; return t.cat === '주거/통신' && PHONE.test(n) ? KINDS[2] : KINDS[7];
  }
  // 보험료를 낸 뒤 며칠 안에 같은 보험사에서 같은 금액이 돌아온 것. 나간 것과 들어온 것 둘 다 돌려줌
  function returned(txs) {
    const out = new Set(), back = txs.filter(t => t.amount > 0 && INSURER.test(t.merchant));
    for (const t of txs) if (t.amount < 0 && t.cat === '보험') { const b = back.find(x => !out.has(x.id) && x.person === t.person && x.amount === -t.amount && x.date >= t.date && dayDiff(x.date, t.date) <= 7 && norm(x.merchant).slice(0, 2) === norm(t.merchant).slice(0, 2)); if (b) { out.add(t.id); out.add(b.id); } }
    return out;
  }
  const DAILY = ['식비', '카페/간식', '생활', '온라인쇼핑', '패션/쇼핑', '뷰티/미용', '교통', '여행/숙박']; // 우연히 비슷한 금액이 되기 쉬워 더 엄하게 봄
  function fixedCosts(state, person) {
    const back = returned(state.tx); let backSum = 0;
    const list = [], has = id => state.tx.some(t => t.person === id), months = new Set();
    for (const p of state.people) if (!person || p.id === person) {
      const own = state.tx.filter(t => t.person === p.id), win = [...fullMonths(own)].slice(-12), m = {}; win.forEach(x => months.add(x));
      for (const t of own) { // 보험료처럼 이름 끝 숫자만 매달 바뀌는 것은 숫자를 떼고 묶음
        if (t.amount < 0 && back.has(t.id) && win.includes(t.date.slice(0, 7))) { backSum -= t.amount; continue; }
        if (t.amount >= 0 || t.part || t.cat === EXCLUDE || t.cat === '대출원금' || t.cat === NOCARD || !win.includes(t.date.slice(0, 7))) continue;
        if (G[t.cat] === 'spouse' && !person && state.people.some(q => q.id !== p.id && has(q.id))) continue; // 양쪽 내역이 다 있으면 집 안에서 돈 것
        const k = keyOf(t), cut = k.replace(/\d+$/, ''), key = t.cat === '대출이자' ? '대출이자|' + k : cut.replace(/\d/g, '').length > 1 ? cut : k; (m[key] = m[key] || []).push(t);
      }
      for (const key in m) {
        const a = m[key].sort((x, y) => x.date < y.date ? -1 : 1), by = {}; for (const t of a) by[t.date.slice(0, 7)] = (by[t.date.slice(0, 7)] || 0) - t.amount;
        const ms = win.filter(x => by[x]), v = ms.map(x => by[x]), mid = median(v), last = a[a.length - 1], bill = ['대출이자', '보험', '주거/통신'].includes(last.cat) || BILL.test(norm(last.merchant));
        if (ms.length < (DAILY.includes(last.cat) && kindOf(last) === KINDS[7] ? 6 : 3) || ms.length / (win.length - win.indexOf(ms[0])) < 0.75 || !win.slice(-2).some(x => by[x]) || a.length / ms.length > 2.2 || (!bill && v.filter(x => Math.abs(x / mid - 1) <= 0.15).length < ms.length * 0.6)) continue;
        list.push({ id: p.id + '|' + key, person: p.id, name: last.merchant, cat: last.cat, kind: kindOf(last), amount: median(v.slice(-3)), per: Math.max(1, Math.round(a.length / ms.length)), day: Math.round(median(a.map(t => +t.date.slice(8)))), n: ms.length, sum: v.reduce((x, y) => x + y, 0) });
      }
    }
    const off = new Set(state.fixed.off), manual = state.fixed.add.filter(x => !person || x.person === person).map(x => ({ ...x, manual: true })), on = [...list.filter(x => !off.has(x.id)), ...manual];
    const rows = KINDS.map(k => { const l = on.filter(x => x.kind === k).sort((x, y) => y.amount - x.amount); return { kind: k, list: l, total: l.reduce((v, x) => v + x.amount, 0) }; }), T = f => rows.filter(f).reduce((v, r) => v + r.total, 0);
    return { rows, backSum, off: list.filter(x => off.has(x.id)), months: [...months].sort(), total: T(() => true), must: T(r => r.kind !== KINDS[4] && r.kind !== KINDS[5]) };
  }

  /* ---- 만약에: 월급이 끊기면 모아 둔 돈으로 얼마나 버티나 ---- */
  const EASY = ['카페/간식', '온라인쇼핑', '패션/쇼핑', '뷰티/미용', '문화/여가', '여행/숙박', '기타'];
  function whatIf(state, o) {
    const months = [...fullMonths(state.tx)].slice(-(o.span || 12)), w = worthNow(state); if (!months.length) return null;
    const set = new Set(months), back = returned(state.tx), cur = state.tx.filter(t => set.has(t.date.slice(0, 7)) && !back.has(t.id)), n = months.length, sum = f => cur.filter(f).reduce((v, t) => v + t.amount, 0) / n, pay = o.loan !== 'keep';
    const WORKS = ['근로소득', '사업소득'], work = state.people.map(p => { const v = sum(t => t.person === p.id && WORKS.includes(t.cat)); return { id: p.id, name: p.name, avg: v, now: o.who === 'all' || o.who === p.id ? 0 : v }; });
    const other = sum(t => (G[t.cat] === 'income' && !WORKS.includes(t.cat)) || (t.cat === UNKNOWN && t.amount > 0)), rows = [], add = (cat, group, avg, cut) => { if (avg < 1) return; const loan = pay && w && w.debt > 0 && (cat === '대출이자' || cat === '대출원금'), c = loan ? 1 : cut; rows.push({ cat, group, avg, cut: c, loan, after: avg * (1 - c) }); };
    const cutOf = (c, d) => { const v = o.cuts && Object.prototype.hasOwnProperty.call(o.cuts, c) ? Number(o.cuts[c]) : d; return [0, 0.5, 1].includes(v) ? v : d; };
    for (const c of GROUPS.spend) add(c, EASY.includes(c) ? 'easy' : 'must', -sum(t => t.cat === c), cutOf(c, 0));
    const man = state.fixed.add.reduce((v, x) => v + (x.kind === KINDS[5] ? 0 : x.amount), 0); add('직접 넣은 고정비', 'must', man, 0);
    add(SPOUSE, 'ask', -sum(t => t.cat === SPOUSE), cutOf(SPOUSE, 0)); add(UNKNOWN, 'ask', -sum(t => t.cat === UNKNOWN && t.amount < 0), cutOf(UNKNOWN, 0));
    for (const c of GROUPS.save) add(c, 'stop', -sum(t => t.cat === c), cutOf(c, 1)); add('대출원금', 'stop', -sum(t => t.cat === '대출원금'), cutOf('대출원금', 1));
    const cls = c => w ? w.items.filter(i => i.cls === c).reduce((v, i) => v + i.value, 0) : 0, cash = cls(ASSETS[0]) + cls(ASSETS[1]), stock = cls(ASSETS[2]) * (1 - (o.drop || 0)), debt = w ? w.debt : 0, sev = Math.max(0, Number(o.sev) || 0);
    const out = rows.reduce((v, r) => v + r.after, 0), inc = work.reduce((v, x) => v + x.now, 0) + (o.extra ? other : 0), gap = out - inc, pool = cash + stock + sev - (pay ? debt : 0), last = g => g <= 0 ? Infinity : Math.max(0, pool) / g;
    const easy = rows.filter(r => r.group === 'easy').reduce((v, r) => v + r.after, 0) / 2;
    return { months, rows, work, other, cash, stock, debt, sev, out, inc, gap, pool, pay, left: last(gap), cashLeft: gap <= 0 ? Infinity : (cash + sev) / gap, easy, easyLeft: last(gap - easy), worth: w };
  }

  function validState(s) {
    return isObj(s) && s.v === 2 && Array.isArray(s.people) && s.people.length > 0 && Array.isArray(s.tx) && isObj(s.rules) && Array.isArray(s.watch) && Array.isArray(s.loans)
      && isObj(s.what) && isObj(s.fixed) && Array.isArray(s.fixed.off) && s.fixed.off.every(str) && Array.isArray(s.fixed.add) && s.fixed.add.every(x => isObj(x) && str(x.id) && str(x.name) && KINDS.includes(x.kind) && Number.isFinite(x.amount) && x.amount > 0 && s.people.some(p => p.id === x.person))
      && validFund(s.fund, s.people) && Array.isArray(s.alias) && s.alias.every(a => isObj(a) && str(a.match) && norm(a.match).length > 1 && str(a.name) && !!norm(a.name))
      && s.people.every(p => isObj(p) && /^\w+$/.test(p.id) && str(p.name) && (p.birth == null || Number.isInteger(p.birth)))
      && Array.isArray(s.pipes) && isObj(s.plan) && isObj(s.uploads) && Array.isArray(s.worth) && s.worth.every(w => isObj(w) && s.people.some(p => p.id === w.person) && /^\d{4}-\d\d-\d\d$/.test(w.date) && Array.isArray(w.items) && Array.isArray(w.invest) && Array.isArray(w.debts) && w.items.every(i => isObj(i) && str(i.cls) && str(i.name) && Number.isFinite(i.value)) && w.invest.every(i => isObj(i) && str(i.broker) && str(i.name) && Number.isFinite(i.cost) && Number.isFinite(i.value)) && w.debts.every(i => isObj(i) && str(i.bank) && str(i.name) && Number.isFinite(i.balance)))
      && Array.isArray(s.cash) && s.cash.every(c => isObj(c) && str(c.name) && str(c.date) && Number.isFinite(c.balance)) && Array.isArray(s.files) && s.files.every(f => isObj(f) && str(f.name) && str(f.from) && str(f.to) && str(f.at) && s.people.some(p => p.id === f.person)) && ['living', 'essential', 'cash'].every(k => Number.isFinite(s.plan[k])) && Array.isArray(s.plan.skip)
      && s.pipes.every(p => isObj(p) && str(p.id) && PIPES.includes(p.kind) && (p.owner === JOINT || s.people.some(x => x.id === p.owner)) && str(p.name) && Number.isFinite(p.monthly) && Number.isInteger(p.start) && (p.end === null || Number.isInteger(p.end)))
      && s.tx.every(t => isObj(t) && str(t.id) && str(t.merchant) && /^\d{4}-\d\d-\d\d$/.test(t.date) && Number.isFinite(t.amount) && isCat(t.cat) && s.people.some(p => p.id === t.person))
      && Object.values(s.rules).every(r => isObj(r) && str(r.name) && (isCat(r.cat) || r.cat === LOAN) && Number.isFinite(r.streak) && (r.amount == null || Number.isFinite(r.amount)))
      && s.watch.every(w => isObj(w) && str(w.name) && Number.isFinite(w.limit))
      && s.loans.every(l => isObj(l) && str(l.bank) && str(l.name) && Number.isFinite(l.balance) && (l.due === null || /^\d{4}-\d\d-\d\d$/.test(l.due)));
  }
  const empty = () => upgrade({ v: 2, people: [{ id: 'p1', name: '나', real: '' }, { id: 'p2', name: '남편', real: '' }], tx: [], rules: {}, watch: [], loans: [] });

  return { KINDS, fixedCosts, whatIf, ASSETS, amountOf, amtKeyOf, canSplit, splitByAmount, learnAmount, inFund, fundStats, investStats, pipeAssets, aliasOf, aliasView, ruleTxs, INCHECK, catOf, groupOf, inPeriod, addDays, pieData, readWorth, worthNow, readCash, lostMoves, loanStats, PIPES, WORK, JOINT, upgrade, planYears, segments, planSummary, parseFileName, uploadDue, GROUPS, GROUP_NAMES, G, EXCLUDE, LOAN, UNKNOWN, NOCARD, SPOUSE, AUTO_AFTER, isCat, norm, keyOf, keyword, parseDate, parseAmount, detect, extract, isBankSalad, readBankSalad, readLoans,
    fromGeneric, splitDuplicates, buildReview, learn, learnFromReview, commit, typeOf, monthsOf, addMonths, toPeriod, shift, label, fullMonths, summarize, allPeriods, defaultMonth, watchStats, validState, empty, dayDiff };
});
