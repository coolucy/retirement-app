(function () {
  'use strict';
  const C = Core, $ = q => document.querySelector(q);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = n => Math.round(n).toLocaleString('ko-KR').replace(/^-/, '−'), sign = n => (Math.round(n) > 0 ? '+' : '') + won(n);
  const man = n => Math.abs(n) >= 1e4 ? won(n / 1e4) + '만' : won(n);
  const pct = (a, b) => b > 0 ? (Math.round(a / b * 1000) / 10).toLocaleString('ko-KR').replace(/^-/, '−') + '%' : '–';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const mask = s => String(s).replace(/\d{7,}/g, m => '•••' + m.slice(-4));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  /* 저장: 이 브라우저 안의 IndexedDB. 예시와 실제 자료는 칸이 다름 */
  let dbp;
  const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('retirement-app', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const dbDo = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('s', mode), r = f(t.objectStore('s')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  let S = C.empty(), demo = false, view = 'home';
  const ui = { person: '', type: 'm', period: null, open: null, q: '', cat: '', month: '', limit: 200 };
  let up = null, busy = false, vc = null;
  const V = () => vc || (vc = C.aliasView(S));
  const nm = s => { const a = C.aliasOf(S, s); return a ? a.name : mask(s); };
  async function save() {
    try { await dbDo('readwrite', s => s.put(S, demo ? 'demo' : 'real')); return true; }
    catch (e) { toast('저장하지 못했습니다. 설정에서 백업 파일을 먼저 받아 주세요. (' + (e && e.name) + ')', 9000); return false; }
  }
  let tt; function toast(m, ms) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, ms || 4000); }
  const pname = id => (S.people.find(p => p.id === id) || { name: '?' }).name;
  const opts = (sel, extra) => (extra || '') + Object.keys(C.GROUPS).map(g => `<optgroup label="${C.GROUP_NAMES[g]}">${C.GROUPS[g].map(c => `<option${c === sel ? ' selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>`).join('');
  const loanOpt = sel => `<option${sel === C.LOAN ? ' selected' : ''}>${C.LOAN}</option>`;
  const seg = (act, list, cur) => `<div class="seg">${list.map(([v, l]) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;

  // 전체를 100%로 본 가로 막대. 같은 색이 아래 표의 이름 앞에도 붙음
  const dot = c => `<i class="dot" style="background:${c}"></i>`, incCol = c => `var(--s${Math.max(0, [...C.GROUPS.income, C.INCHECK].indexOf(c))})`, clsCol = c => { const i = C.ASSETS.indexOf(c); return i < 0 || i > 7 ? 'var(--sx)' : `var(--s${i})`; };
  function stack(rows, name) {
    const a = rows.filter(r => r[1] > 0), T = a.reduce((v, r) => v + r[1], 0); if (a.length < 2) return '';
    return `<div class="stack" role="img" aria-label="${name} 구성. 아래 표에 같은 값이 있습니다.">${a.map(([n, v, c]) => `<span style="flex:${v / T} 1 0;background:${c}" data-tip="${esc(`${n}\n${won(v)}원, ${pct(v, T)}`)}"></span>`).join('')}</div>`;
  }

  /* ---------- 요약 ---------- */
  const VERDICT = { ok: ['', '평소 수준'], watch: ['watch', '조금 늘어남'], over: ['over', '많이 늘어남'], protected: ['', '절약 대상 아님'], none: ['', '비교 자료 없음'] };
  function home() {
    if (!S.tx.length) return `<section><h2>은행·카드 내역을 올리면 시작됩니다</h2><p>뱅크샐러드에서 받은 zip 파일을 그대로 올릴 수 있습니다. 내역은 이 컴퓨터의 브라우저 안에만 저장됩니다.</p>
      <div class="row" style="margin-top:14px"><button class="btn main" data-act="view" data-v="upload">내역 올리기</button>${demo ? '' : '<button class="btn" data-act="demo">예시로 먼저 보기</button>'}<button class="btn" data-act="view" data-v="settings">이름·백업 설정</button></div></section>`;
    if (!ui.period) ui.period = C.toPeriod(C.defaultMonth(V()) || today().slice(0, 7), ui.type);
    const s = C.summarize(V(), ui.period, ui.person), P = ui.person ? S.people.filter(p => p.id === ui.person) : S.people, many = P.length > 1;
    const has = id => S.tx.some(t => t.person === id), noFile = S.people.filter(p => !has(p.id));
    const alerts = S.loans.filter(l => l.due && C.dayDiff(l.due, today()) <= 120).map(l => {
      const d = C.dayDiff(l.due, today()); return `<div class="note"><b>대출 만기 ${d >= 0 ? d + '일 남음' : '지남'}</b> ${esc(l.bank)} ${man(l.balance)}원, ${esc(l.due)}. 연장이나 상환 계획을 은행에 확인하세요.</div>`; }).join('');
    const ps = ui.type === 'c' ? [] : C.allPeriods(V(), ui.type), list = ps.includes(ui.period) ? ps : [...ps, ui.period].sort();
    const head = P.map(p => `<th class="n">${esc(p.name)}</th>`).join(''), cells = r => many ? P.map(p => `<td class="n">${r.by[p.id] ? won(r.by[p.id]) : '–'}</td>`).join('') : '';
    const foot = k => many ? P.map(p => `<td class="n">${won((s.by[p.id] || {})[k] || 0)}</td>`).join('') : '';
    const cols = (ui.type === 'm' ? 5 : 6) + (many ? P.length : 0);
    const watch = V().watch.map(w => ({ w, x: C.watchStats(V(), w, ui.period, ui.person), months: C.monthsOf(ui.period).length }));
    const cut = s.rows.filter(r => r.verdict === 'over' || r.verdict === 'watch').sort((a, b) => b.diff - a.diff);
    const due = demo ? '' : C.uploadDue(S, today()).map(x => `<div class="note row between"><span><b>${esc(x.p.name)}의 내역을 올릴 때가 됐습니다.</b> 마지막은 ${x.last}, ${x.days}일 전입니다.${x.days > 120 ? ' 카드사에 따라 최근 6개월만 조회되니 서둘러 주세요.' : ''}</span><button class="btn small" data-act="view" data-v="upload">올리기</button></div>`).join('');
    return `${alerts}${due}
    <div class="row between"><div class="row">${seg('type', [['m', '월'], ['q', '분기'], ['y', '연'], ['c', '기간 지정']], ui.type)}
      <div class="row" style="gap:4px"><button class="btn" data-act="move" data-v="-1" aria-label="이전 기간">◀</button>${ui.type === 'c' ? `<input type="date" data-cus="0" value="${ui.period.split('~')[0]}" aria-label="시작일"><span>~</span><input type="date" data-cus="1" value="${ui.period.split('~')[1]}" aria-label="마지막 날">` : `<select data-ch="period" aria-label="기간">${list.map(p => `<option value="${p}"${p === ui.period ? ' selected' : ''}>${C.label(p)}</option>`).join('')}</select>`}<button class="btn" data-act="move" data-v="1" aria-label="다음 기간">▶</button></div></div>
      <div class="row">${seg('person', [['', '부부 합산'], ...S.people.map(p => [p.id, p.name])], ui.person)}<button class="btn" data-act="excel">엑셀로 저장</button></div></div>
    <section class="hero"><dl class="big"><div><dt>총수입</dt><dd class="cin">${won(s.income)}원</dd>${sumBtn('income')}</div><div><dt>총지출</dt><dd class="cout">${won(s.spend)}원</dd>${sumBtn('spend')}<div class="sub">수입의 ${pct(s.spend, s.income)}</div></div><div class="net"><dt>${s.net >= 0 ? '수입이 더 많음' : '지출이 더 많음'}</dt><dd class="${s.net >= 0 ? 'plus' : 'minus'}">${sign(s.net)}원</dd><span class="sub">총수입 − 총지출. 저축, 대출 원금, 가족에게 보낸 돈을 빼기 전</span></div></dl><div class="eq"><span>${sign(s.net)}원</span><span>− 이동한 돈 <b>${won(s.moves)}원</b></span><span>= 최종 남은 돈 <b class="${s.rest >= 0 ? 'plus' : 'minus'}">${sign(s.rest)}원</b></span></div>${sumPanel(s)}
      <p class="sub" style="margin-top:10px">${ui.type === 'm' ? '' : `${C.label(ui.period)} 전체를 더한 금액입니다. `}${s.last ? `${esc(s.last)}까지의 내역` : '이 기간의 내역이 없습니다'}${s.partial && s.last ? '. 아직 다 채워지지 않은 달이 있습니다' : ''}${!ui.person && noFile.length ? `. ${esc(noFile.map(p => p.name).join(', '))} 내역은 아직 없습니다` : ''}</p></section>
    ${movesView(s, noFile)}
    <section><h2>지출</h2>${pieView(s)}<button class="btn small" data-act="rows" aria-expanded="${!!ui.rows}" style="margin-top:10px">${ui.rows ? '항목별 지출표 접기' : '항목별 지출표 펼치기'}</button>${!ui.rows ? '' : `<p class="sub" style="margin-top:10px">${s.nBase ? (ui.type === 'm' ? `평소는 직전 ${s.nBase}개월 평균` : `평소는 ${C.label(C.shift(ui.period, -1))}의 한 달 평균(${s.nBase}개월)`) + '입니다. 항목을 누르면 어디에 썼는지 나옵니다.' : '항목을 누르면 어디에 썼는지 나옵니다. ' + (ui.type === 'c' ? '평소와의 비교는 월, 분기, 연에서 볼 수 있습니다.' : '비교할 지난 자료가 쌓이면 평소와 비교해 드립니다.')}</p>`}
      ${!ui.rows ? '' : `<div class="scroll"><table><thead><tr><th>항목</th>${many ? head : ''}<th class="n">합계</th><th class="n">비중</th>${ui.type === 'm' ? '' : '<th class="n">한 달 평균</th>'}<th class="n">평소와 차이</th><th>판단</th></tr></thead><tbody>
      ${s.rows.map(r => { const v = VERDICT[r.verdict]; return `<tr><td><button class="link" data-act="open" data-v="${esc(r.cat)}" aria-expanded="${ui.open === r.cat}">${esc(r.cat)}</button></td>${cells(r)}<td class="n"><b>${won(r.total)}</b></td><td class="n">${pct(r.total, s.spend)}</td>${ui.type === 'm' ? '' : `<td class="n">${r.avg == null ? '–' : won(r.avg)}</td>`}<td class="n">${r.diff == null ? '–' : sign(r.diff) + (r.base > 0 ? `<div class="sub">${r.diff > 0 ? '+' : ''}${pct(r.diff, r.base)}</div>` : '')}</td><td><span class="tag ${v[0]}">${r.top ? '절약 1순위' : v[1]}</span></td></tr>${ui.open === r.cat ? `<tr class="detail"><td colspan="${cols}">${drill(s, r.cat)}</td></tr>` : ''}`; }).join('') || `<tr><td colspan="${cols}">지출이 없습니다.</td></tr>`}
      </tbody><tfoot><tr><td>합계</td>${foot('spend')}<td class="n">${won(s.spend)}</td><td class="n">${s.spend > 0 ? '100%' : '–'}</td><td colspan="${ui.type === 'm' ? 2 : 3}"></td></tr></tfoot></table></div>`}</section>
    ${loanView()}
    <section><h2>아낄 수 있는 곳</h2>${cut.length ? cutTable(s, cut) : `<p>${s.nBase && s.nFull ? '평소보다 눈에 띄게 늘어난 항목이 없습니다.' : '비교할 자료가 부족해 아직 판단하지 않았습니다.'}</p>`}
      ${watch.length ? `<div class="scroll" style="margin-top:10px"><table><thead><tr><th>줄이고 싶은 지출</th><th class="n">${C.label(ui.period)}</th><th class="n">${ui.period.slice(0, 4)}년 합계</th><th class="n">최근 12개월</th><th class="n">한 달 한도</th><th></th></tr></thead><tbody>${watch.map(({ w, x, months }) => `<tr><td>${esc(w.name)}</td><td class="n">${won(x.period)} (${x.n}번)</td><td class="n">${won(x.year)}</td><td class="n">${won(x.last12)}</td><td class="n">${w.limit ? won(w.limit) : '정하지 않음'}</td><td>${w.limit ? (x.period > w.limit * months ? `<span class="tag over">${won(x.period - w.limit * months)}원 넘음</span>` : '<span class="tag">한도 안</span>') : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <button class="btn small" data-act="view" data-v="rules" style="margin-top:12px">줄이고 싶은 지출 관리</button></section>
    <section><h2>수입</h2>${stack(s.incomeRows.map(r => [r.cat, r.total, incCol(r.cat)]), '수입')}<div class="scroll"><table><thead><tr><th>항목</th>${many ? head : ''}<th class="n">합계</th><th class="n">비중</th></tr></thead><tbody>${s.incomeRows.map(r => `<tr><td>${s.incomeRows.length > 1 ? dot(incCol(r.cat)) : ''}${esc(r.cat)}</td>${cells(r)}<td class="n"><b>${won(r.total)}</b></td><td class="n">${pct(r.total, s.income)}</td></tr>`).join('') || `<tr><td colspan="${cols}">수입이 없습니다.</td></tr>`}</tbody><tfoot><tr><td>합계</td>${foot('income')}<td class="n">${won(s.income)}</td><td class="n">${s.income > 0 ? '100%' : '–'}</td></tr></tfoot></table></div></section>
    ${trend()}`;
  }
  function cutTable(s, cut) { // 평소보다 늘어난 항목과, 그 항목에서 돈을 많이 쓴 곳
    const many = ui.type !== 'm', most = c => { const m = {}; for (const t of s.txs) if (C.catOf(t) === c) { const k = C.norm(t.merchant), o = m[k] || (m[k] = { n: t.merchant, v: 0 }); o.v -= t.amount; } return Object.values(m).filter(o => o.v > 0).sort((a, b) => b.v - a.v).slice(0, 3).map(o => `${esc(mask(o.n))} ${won(o.v)}원`).join(', '); };
    return `<p>평소보다 <b>한 달에 약 ${won(s.saving)}원</b>을 더 썼습니다. 이만큼 줄이면 평소 수준이 됩니다.</p><p class="sub">평소는 ${ui.type === 'm' ? `직전 ${s.nBase}개월의` : `${C.label(C.shift(ui.period, -1))}의`} 한 달 평균입니다. 한 번만 산 물건도 들어 있어, 모두 줄여야 한다는 뜻은 아닙니다. 항목을 누르면 내역이 나옵니다.</p>
    <div class="scroll" id="cut"><table><thead><tr><th>항목</th><th class="n">${many ? '한 달 평균' : C.label(ui.period)}</th><th class="n">평소 한 달</th><th class="n">더 쓴 돈</th><th>${many ? '이 기간에 ' : ''}많이 쓴 곳</th></tr></thead><tbody>${cut.map(r => `<tr><td><button class="link" data-act="seecat" data-v="${esc(r.cat)}">${esc(r.cat)}</button></td><td class="n">${won(r.avg)}</td><td class="n">${won(r.base)}</td><td class="n cout"><b>${sign(r.diff)}원</b></td><td class="sub">${most(r.cat)}</td></tr>`).join('')}</tbody><tfoot><tr><td>합계</td><td></td><td></td><td class="n">${sign(s.saving)}원</td><td></td></tr></tfoot></table></div>`;
  }
  function movesView(s, noFile) { // 수입도 지출도 아닌 돈: 돈의 자리나 주인만 바뀜
    const lost = new Set(s.lost), G = t => C.groupOf(t), none = t => G(t) === 'none' && !lost.has(t) && t.amount < 0;
    const A = [['save', '저축·투자', s.save, t => G(t) === 'save', s.saveRows.map(r => `${r.cat} ${man(r.total)}`).join(', ')], ['debt', '대출 원금 상환', s.debt, t => G(t) === 'debt', '빚을 줄인 돈. 이자는 지출에 들어감'],
      ['spouse', '부부간 이체', s.spouse, t => G(t) === 'spouse', !ui.person && s.spouse && noFile.length ? `${noFile.map(p => p.name).join(', ')} 내역을 올리면 실제 쓴 곳이 나옴` : '가족끼리 옮긴 돈'],
      ['moved', '내 다른 계좌로 보낸 돈', s.moved, t => lost.has(t), '도착한 계좌의 기록이 없음'], ['unknown', '용도 확인 전 이체', s.unknown, t => G(t) === 'unknown', '쓴 돈이면 분류를 바꾸면 총지출에 들어감']].filter(r => Math.round(r[2]));
    const sum = f => s.txs.filter(f).reduce((v, t) => v - t.amount, 0), B = [['card', '카드대금', t => none(t) && /카드/.test(t.merchant), '카드로 쓴 내역이 이미 지출에 들어 있음'], ['self', '내 계좌 이동·충전', t => none(t) && !/카드/.test(t.merchant), '내 돈을 내 계좌나 간편결제로 옮긴 것']].map(r => [r[0], r[1], sum(r[2]), r[2], r[3]]).filter(r => r[2]);
    const row = ([k, n, v, f, why], p) => { const l = ui.mv === k ? s.txs.filter(f).sort((x, y) => y.date.localeCompare(x.date)) : [];
      return `<tr><td><button class="link" data-act="mv" data-v="${k}" aria-expanded="${ui.mv === k}">${n}</button></td><td class="n">${s.txs.filter(f).length}건</td><td class="n">${won(v)}원</td><td class="n">${p ? pct(v, s.income) : '–'}</td><td class="sub">${esc(why)}</td></tr>${l.length ? `<tr class="detail"><td colspan="5"><table><tbody>${l.slice(0, 60).map(t => `<tr><td style="white-space:nowrap">${esc(t.date)}</td><td>${esc(mask(t.merchant))}</td><td>${esc(t.cat)}</td><td class="n ${t.amount > 0 ? 'cin' : 'cout'}">${sign(t.amount)}원</td><td class="sub">${esc(t.pay || '')}${t.memo ? ` (${esc(t.memo)})` : ''}</td></tr>`).join('')}</tbody></table>${l.length > 60 ? `<p>그 밖에 ${l.length - 60}건</p>` : ''}${k === 'moved' ? '<button class="btn small" data-act="seelost">분류 정하기</button>' : k === 'unknown' ? `<button class="btn small" data-act="seecat" data-v="${C.UNKNOWN}">분류 정하기</button>` : ''}</td></tr>` : ''}`; };
    return `<section><h2>이동한 돈</h2><p class="sub">수입도 지출도 아닌 돈입니다. 쓴 것이 아니라 저축, 대출 상환, 가족에게로 자리만 옮겼습니다. 항목을 누르면 내역이 나옵니다.</p>
    <div class="scroll"><table><thead><tr><th>항목</th><th class="n">건수</th><th class="n">금액</th><th class="n">수입 대비</th><th>설명</th></tr></thead><tbody>${A.map(r => row(r, 1)).join('') || '<tr><td colspan="5">이동한 돈이 없습니다.</td></tr>'}</tbody><tfoot><tr><td>이동한 돈 합계</td><td></td><td class="n" id="movesum">${won(s.moves)}원</td><td class="n">${pct(s.moves, s.income)}</td><td></td></tr><tr><td>최종 남은 돈</td><td></td><td class="n ${s.rest >= 0 ? 'plus' : 'minus'}" id="restsum">${sign(s.rest)}원</td><td class="n">${pct(s.rest, s.income)}</td><td class="sub">총수입 − 총지출 − 이동한 돈</td></tr></tfoot></table></div>
    ${B.length ? `<h3 style="margin-top:20px">두 번 세지 않으려고 뺀 기록</h3><p class="sub">같은 돈이 두 번 적힌 것이라 어느 합계에도 넣지 않습니다.</p><div class="scroll"><table><tbody>${B.map(r => row(r, 0)).join('')}</tbody></table></div>` : ''}${cashView()}</section>`;
  }
  function cashView() {
    const a = V().cash.filter(c => !ui.person || c.person === ui.person); if (!a.length) return '';
    const row = (n, l) => { const t = l.reduce((x, c) => x + c.balance, 0); return l.length ? `<tr><td>${n}</td><td class="n"><b>${won(t)}원</b></td><td class="sub">${l.map(c => `${esc(c.name)} ${won(c.balance)}원`).join(', ')}</td></tr>` : ''; };
    return `<h3 style="margin-top:20px">실제 잔액 <span class="sub">${esc(a.map(c => c.date).sort().pop())} 파일 기준</span></h3><div class="scroll"><table><tbody>${row('바로 쓸 수 있는 돈', a.filter(c => !c.save))}${row('저축해 둔 돈', a.filter(c => c.save))}${row('합계', a).replace(/<td class="sub">.*<\/td>/, '<td></td>').replace('<tr>', '<tr class="sum">')}</tbody></table></div>`;
  }
  function loanView() {
    const L = C.loanStats(V(), ui.period, ui.person); const left = S.loans.filter(l => !ui.person || l.person === ui.person), owe = left.reduce((v, l) => v + l.balance, 0), mon = left.reduce((v, l) => v + (l.rate ? l.balance * l.rate / 1200 : 0), 0);
    if (!L.any && !left.length) return '';
    const row = (n, x, sum) => `<tr${sum ? ' class="sum"' : ''}><td>${n}</td><td class="n">${won(x.interest)}</td><td class="n">${won(x.principal)}</td><td class="n"><b>${won(x.total)}</b></td><td class="n">${x.n}번</td></tr>`;
    return `<section id="loans"><h2>대출</h2><dl class="stats">${left.length ? `<div><dt>남은 대출 합계${left.length > 1 ? ` (${left.length}건)` : ''}</dt><dd id="owe">${won(owe)}원</dd></div>` : ''}${mon ? `<div><dt>한 달 이자 (지금 금리로 약)</dt><dd>${won(mon)}원</dd></div>` : ''}${L.any ? `<div><dt>지금까지 낸 이자</dt><dd>${won(L.all.interest)}원</dd></div><div><dt>지금까지 갚은 원금</dt><dd>${won(L.all.principal)}원</dd></div>` : ''}</dl>
    ${left.length ? `<div class="scroll"><table><thead><tr><th>은행</th><th>대출</th><th class="n">금리</th><th class="n">만기</th><th class="n">남은 금액</th></tr></thead><tbody>${left.map(l => `<tr><td>${esc(l.bank)}</td><td>${esc(mask(l.name))}</td><td class="n">${l.rate ? l.rate + '%' : '–'}</td><td class="n">${l.due ? esc(l.due) : '–'}</td><td class="n"><b>${won(l.balance)}원</b></td></tr>`).join('')}</tbody><tfoot><tr><td>합계</td><td></td><td></td><td></td><td class="n">${won(owe)}원</td></tr></tfoot></table></div>` : ''}
    ${L.any ? `<h3 style="margin-top:22px">갚은 내역</h3><div class="scroll"><table><thead><tr><th>기간</th><th class="n">낸 이자</th><th class="n">갚은 원금</th><th class="n">합계</th><th class="n">횟수</th></tr></thead><tbody>${row(C.label(ui.period), L.period)}${ui.type === 'y' ? '' : row(ui.period.slice(0, 4) + '년', L.year)}${row(`올린 내역 전체<div class="sub">${L.from} ~ ${L.to}</div>`, L.all, true)}</tbody></table></div>
    <p class="sub">이자는 지출에 들어가고, 원금은 빚을 줄인 돈이라 지출에 넣지 않습니다. 한 번에 100만원 넘게 낸 날은 100만원 단위를 원금, 나머지를 이자로 나눈 추정이라 은행 기록과 조금 다를 수 있습니다.</p>` : ''}</section>`;
  }
  const sumBtn = k => `<button class="btn small" data-act="sum" data-v="${k}" aria-expanded="${ui.sum === k}">${ui.sum === k ? '접기' : '들어간 항목 보기'}</button>`;
  function sumPanel(s) { // 총수입·총지출에 들어간 항목과 뺀 항목
    if (!ui.sum) return ''; const inc = ui.sum === 'income', rows = inc ? s.incomeRows : s.rows, tot = inc ? s.income : s.spend, c = inc ? 'cin' : 'cout', G = t => C.G[t.cat];
    const pick = f => { const a = s.txs.filter(f); return [a.reduce((v, t) => v + Math.abs(t.amount), 0), a.length]; }, dir = t => inc ? t.amount > 0 : t.amount < 0;
    const out = (inc ? [['부부간에 받은 돈', t => G(t) === 'spouse', '가족끼리 옮긴 돈이라 새로 번 돈이 아님'], ['내 계좌로 들어온 이동', t => G(t) === 'none', '내 돈을 옮기거나 충전한 것'], ['저축·투자에서 돌아온 돈', t => G(t) === 'save', '원래 내 돈']]
      : []).map(([n, f, w]) => [n, pick(t => f(t) && dir(t)), w]).filter(x => x[1][1]);
    return `<div class="picked" style="margin-top:16px"><h3>${inc ? '총수입' : '총지출'}에 들어간 항목</h3><div class="scroll"><table><tbody>${rows.map(r => `<tr><td><button class="link" data-act="sumcat" data-v="${esc(r.cat)}" aria-expanded="${ui.sumcat === r.cat}">${esc(r.cat)}</button></td><td class="n">${r.n}건</td><td class="n ${c}">${won(r.total)}원</td><td class="n">${pct(r.total, tot)}</td></tr>${ui.sumcat === r.cat ? `<tr class="detail"><td colspan="4">${drill(s, r.cat)}</td></tr>` : ''}`).join('')}</tbody><tfoot><tr><td>${inc ? '총수입' : '총지출'}</td><td class="n">${rows.reduce((v, r) => v + r.n, 0)}건</td><td class="n" id="paneltotal">${won(tot)}원</td><td class="n">${tot > 0 ? '100%' : '–'}</td></tr></tfoot></table></div>
    <p class="sub">항목을 누르면 자세히 나옵니다.${inc ? '' : ' 환불받은 돈은 그 항목에서 뺀 금액입니다. 총지출에 넣지 않은 돈은 아래 이동한 돈에 있습니다.'}</p>${out.length ? `<h3 style="margin-top:16px">${inc ? '들어왔지만 총수입에서 뺀 돈' : '나갔지만 총지출에서 뺀 돈'}</h3><div class="scroll"><table><tbody>${out.map(([n, [v, k], w]) => `<tr><td>${n}</td><td class="n">${k}건</td><td class="n cnone">${won(v)}원</td><td class="sub">${w}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
  }
  function pieView(s) {
    const tot = {}; for (const t of V().tx) if (C.G[t.cat] === 'spend') tot[t.cat] = (tot[t.cat] || 0) - t.amount;
    const D = C.pieData(s.rows, Object.keys(tot).sort((a, b) => tot[b] - tot[a])); if (!D.total) return '';
    const ETC = '그 밖의 항목', key = x => x.cat || ETC, col = x => x.slot < 0 ? 'var(--sx)' : `var(--s${x.slot})`, etc = D.slices.find(x => !x.cat), inEtc = etc && etc.cats.find(c => c.cat === ui.pick);
    const cur = D.slices.find(x => key(x) === ui.pick) || (inEtc ? etc : null), show = inEtc ? { ...inEtc } : cur;
    const pt = (r, a) => `${(150 + r * Math.sin(a)).toFixed(2)},${(150 - r * Math.cos(a)).toFixed(2)}`; let at = 0;
    const arcs = D.slices.map(x => { const a = at, b = at += Math.min(x.share, 0.99999) * Math.PI * 2, big = b - a > Math.PI ? 1 : 0, mid = (a + b) / 2;
      return `<path d="M${pt(140, a)}A140,140 0 ${big} 1 ${pt(140, b)}L${pt(94, b)}A94,94 0 ${big} 0 ${pt(94, a)}Z" fill="${col(x)}" class="${cur && cur !== x ? 'dim' : ''}" role="button" tabindex="0" aria-label="${esc(key(x))} ${pct(x.total, D.total)}" data-act="pick" data-v="${esc(key(x))}" data-tip="${esc(`${key(x)}\n${won(x.total)}원, ${pct(x.total, D.total)}`)}"/>` + (x.share >= 0.06 ? `<text x="${pt(117, mid).split(',')[0]}" y="${+pt(117, mid).split(',')[1] + 5}" text-anchor="middle" style="fill:${cur && cur !== x ? 'var(--ink)' : [1, 2, 3, 4, -1].includes(x.slot) ? '#191919' : '#fff'}">${Math.round(x.share * 100)}%</text>` : ''); }).join('');
    const list = show && !show.cat ? `<table><tbody>${etc.cats.map(c => `<tr><td><button class="link" data-act="pick" data-v="${esc(c.cat)}">${esc(c.cat)}</button></td><td class="n">${pct(c.total, D.total)}</td><td class="n cout">${won(c.total)}원</td></tr>`).join('')}</tbody></table>` : show ? drill(s, show.cat) : '';
    return `<div class="pie"><svg viewBox="0 0 300 300" role="group" aria-label="지출 항목별 비율 원그래프">${arcs}<text class="c1" x="150" y="${show ? 130 : 140}" text-anchor="middle">${esc(show ? show.cat || ETC : '총지출')}</text><text class="c2" x="150" y="${show ? 157 : 167}" text-anchor="middle">${won(show ? show.total : D.total)}원</text>${show ? `<text class="c1" x="150" y="180" text-anchor="middle">${pct(show.total, D.total)}</text>` : ''}</svg>
    <div class="keys">${D.slices.map(x => `<button data-act="pick" data-v="${esc(key(x))}" aria-pressed="${cur === x}"><i style="background:${col(x)}"></i><span>${esc(key(x))}</span><span class="meter"><i style="width:${(x.total / D.slices.reduce((m, y) => Math.max(m, y.total), 1) * 100).toFixed(1)}%;background:${col(x)}"></i></span><b>${won(x.total)}원</b><span class="r">${pct(x.total, D.total)}</span></button>`).join('')}<div class="total"><span>합계</span><b>${won(D.total)}원</b><span class="r">100%</span></div></div></div>
    ${show ? `<div class="picked"><div class="row between"><h3>${esc(show.cat || ETC)} <span class="sub">${won(show.total)}원, 지출의 ${pct(show.total, D.total)}</span></h3><button class="btn small" data-act="pick" data-v="">닫기</button></div><div class="scroll">${list}</div></div>` : '<p class="sub">원그래프나 항목 이름을 누르면 어디에 썼는지 나옵니다.</p>'}`;
  }
  function drill(s, cat) {
    const m = {}; for (const t of s.txs) if (C.catOf(t) === cat) { const k = C.norm(t.merchant), o = m[k] || (m[k] = { name: t.merchant, sub: t.sub, n: 0, v: 0 }); o.n++; o.v += C.G[cat] === 'income' ? t.amount : -t.amount; }
    const a = Object.values(m).sort((x, y) => y.v - x.v);
    return `<table><tbody>${a.slice(0, 12).map(o => `<tr><td>${esc(mask(o.name))}</td><td>${esc(o.sub || '')}</td><td class="n">${o.n}번</td><td class="n">${won(o.v)}원</td></tr>`).join('')}</tbody></table>${a.length > 12 ? `<p>그 밖에 ${a.length - 12}곳, ${won(a.slice(12).reduce((x, o) => x + o.v, 0))}원</p>` : ''}<button class="btn small" data-act="seecat" data-v="${esc(cat)}">건별로 보기</button>`;
  }
  function trendData() {
    if (ui.type === 'c') return C.monthsOf(ui.period).slice(-24).map(p => ({ p, s: C.summarize(V(), p, ui.person) }));
    const ps = C.allPeriods(V(), ui.type), end = ps.length && ps[ps.length - 1] > ui.period ? ps[ps.length - 1] : ui.period;
    const n = { m: 12, q: 8, y: 5 }[ui.type], a = []; for (let i = n - 1; i >= 0; i--) a.push(C.shift(end, -i));
    while (a.length > 1 && a[0] < ps[0]) a.shift();
    return a.map(p => ({ p, s: C.summarize(V(), p, ui.person) }));
  }
  function trend() {
    const d = trendData(), sum = k => d.reduce((v, x) => v + x.s[k], 0), I = sum('income'), O = sum('spend'), W = 1000, H = 290, L = 62, B = 34, T = 26, max = Math.max(1, ...d.map(x => Math.max(x.s.income, x.s.spend)));
    const pow = 10 ** Math.floor(Math.log10(max / 4)), st = [1, 2, 2.5, 5, 10].map(k => k * pow).find(k => k * 4 >= max), top = st * 4;
    const y = v => T + (H - T - B) * (1 - Math.max(0, v) / top), band = (W - L) / d.length, bw = Math.min(26, band * 0.32), tag = (x, v, end) => d.length > 12 || !Math.round(v) ? '' : `<text class="v" x="${x}" y="${y(v) - 6}" text-anchor="${end}">${man(v)}</text>`;
    const bar = (x, v, c) => { const h = y(0) - y(v), r = Math.min(4, h); return h < 0.5 ? '' : `<path fill="${c}" d="M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z"/>`; };
    const short = p => ui.type === 'm' || ui.type === 'c' ? +p.slice(5) + '월' : ui.type === 'q' ? `${p.slice(2, 4)}년 ${p[6]}분기` : p + '년';
    return `<section><div class="row between"><h2>수입과 지출 흐름</h2><div class="legend"><span><i style="background:var(--in)"></i>수입 합계 <b>${won(I)}원</b></span><span><i style="background:var(--out)"></i>지출 합계 <b>${won(O)}원</b></span></div></div>
    <div class="scroll end"><svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:900px;display:block" role="img" aria-label="기간별 수입과 지출 막대그래프. 아래 표에 같은 값이 있습니다.">
    ${[0, 1, 2, 3, 4].map(i => `<line x1="${L}" x2="${W}" y1="${y(st * i)}" y2="${y(st * i)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(st * i) + 4}" text-anchor="end">${st * i ? man(st * i) : 0}</text>`).join('')}
    ${d.map((x, i) => { const c = L + band * (i + 0.5); return bar(c - bw - 1, x.s.income, 'var(--in)') + bar(c + 1, x.s.spend, 'var(--out)') + tag(c - 1, x.s.income, 'end') + tag(c + 1, x.s.spend, 'start') + `<text x="${c}" y="${H - 12}" text-anchor="middle">${short(x.p)}</text><rect class="hit" tabindex="0" x="${L + band * i}" y="0" width="${band}" height="${H - B}" data-tip="${esc(`${C.label(x.p)}\n수입 ${won(x.s.income)}원\n지출 ${won(x.s.spend)}원\n차이 ${sign(x.s.net)}원`)}"/>`; }).join('')}</svg></div>
    <div class="scroll"><table><thead><tr><th>기간</th><th class="n">수입</th><th class="n">지출</th><th class="n">지출 비율</th><th class="n">플러스/마이너스</th><th class="n">이동한 돈</th><th class="n">최종 남은 돈</th><th class="n">그중 저축·투자</th><th class="n">저축 비율</th></tr></thead><tbody>${d.slice().reverse().map(x => `<tr><td>${C.label(x.p)}${x.s.partial ? ' <span class="sub">일부</span>' : ''}</td><td class="n cin">${won(x.s.income)}</td><td class="n cout">${won(x.s.spend)}</td><td class="n">${x.s.partial && ui.type === 'm' ? '–' : pct(x.s.spend, x.s.income)}</td><td class="n ${x.s.net >= 0 ? 'plus' : 'minus'}">${sign(x.s.net)}</td><td class="n">${won(x.s.moves)}</td><td class="n">${sign(x.s.rest)}</td><td class="n">${won(x.s.save)}</td><td class="n">${x.s.partial && ui.type === 'm' ? '–' : pct(x.s.save, x.s.income)}</td></tr>`).join('')}</tbody>${d.length > 1 ? `<tfoot id="trendsum"><tr><td>합계</td><td class="n cin">${won(I)}</td><td class="n cout">${won(O)}</td><td class="n">${pct(O, I)}</td><td class="n ${sum('net') >= 0 ? 'plus' : 'minus'}">${sign(sum('net'))}</td><td class="n">${won(sum('moves'))}</td><td class="n">${sign(sum('rest'))}</td><td class="n">${won(sum('save'))}</td><td class="n">${pct(sum('save'), I)}</td></tr></tfoot>` : ''}</table></div><p class="sub">비율은 그 기간 수입 대비입니다.${ui.type === 'c' ? ' 여기서는 지정한 기간이 걸친 달 전체를 보여 줍니다.' : ''}</p></section>`;
  }

  /* ---------- 자산 ---------- */
  function investView(w, many) {
    const v = C.investStats(V(), ui.person); if (!v) return '';
    const gain = x => `<td class="n ${x >= 0 ? 'plus' : 'minus'}">${sign(x)}</td>`, bn = b => esc(b || '증권사 표시 없음'), D = !!v.prevDate;
    const part = (n, p) => p.list.length ? `<tr class="sum"><td>${n} ${p.list.length}개</td>${many ? '<td></td>' : ''}<td></td><td class="n">${won(p.cost)}</td><td class="n">${won(p.value)}</td>${gain(p.gain)}<td class="n">${pct(p.gain, p.cost)}</td><td class="n">${pct(p.value, w.assets)}</td></tr>${p.list.map(x => `<tr><td>${esc(x.name)}</td>${many ? `<td>${esc(pname(x.person))}</td>` : ''}<td>${bn(x.broker)}</td><td class="n">${won(x.cost)}</td><td class="n"><b>${won(x.value)}</b></td>${gain(x.gain)}<td class="n">${pct(x.gain, x.cost)}</td><td class="n">${pct(x.value, w.assets)}</td></tr>`).join('')}` : '';
    return `<section id="brokers"><h2>증권사별 손익</h2><div class="scroll"><table><thead><tr><th>증권사</th><th class="n">산 금액</th><th class="n">지금 금액</th><th class="n">손익</th><th class="n">수익률</th>${D ? '<th class="n">지난 파일보다</th>' : ''}</tr></thead><tbody>${v.brokers.map(b => `<tr><td>${bn(b.broker)}</td><td class="n">${won(b.cost)}</td><td class="n"><b>${won(b.value)}</b></td>${gain(b.gain)}<td class="n">${pct(b.gain, b.cost)}</td>${D ? gain(b.delta) : ''}</tr>`).join('')}</tbody><tfoot><tr><td>합계</td><td class="n">${won(v.cost)}</td><td class="n">${won(v.value)}</td>${gain(v.gain)}<td class="n">${pct(v.gain, v.cost)}</td>${D ? gain(v.delta) : ''}</tr></tfoot></table></div>
    <p class="sub">${D ? `지난 파일은 ${esc(v.prevDate)} 기준입니다. 그 사이에 주식을 팔았다면 판 주식의 손익이 빠진 만큼도 변화에 들어 있습니다.` : '다음 파일을 올리면 지난 파일보다 손익이 얼마나 변했는지도 나옵니다.'} 아직 팔지 않은 상태의 손익이고, 받은 배당과 세금은 들어 있지 않습니다.</p></section>
    <section id="stocks"><h2>종목별 손익</h2><div class="scroll"><table><thead><tr><th>종목</th>${many ? '<th>누구</th>' : ''}<th>증권사</th><th class="n">산 금액</th><th class="n">지금 금액</th><th class="n">손익</th><th class="n">수익률</th><th class="n">총자산 중</th></tr></thead><tbody>${part('손실 종목', v.lose)}${part('이익 종목', v.win)}</tbody></table></div></section>`;
  }
  function worthView() {
    const w = C.worthNow(V(), ui.person), bar = `<div class="row">${seg('person', [['', '부부 합산'], ...S.people.map(p => [p.id, p.name])], ui.person)}</div>`;
    if (!w) return `${bar}<section><h2>아직 자산 정보가 없습니다</h2><p>뱅크샐러드 파일을 올리면 첫 번째 시트의 재무현황을 읽습니다. 이미 올린 파일도 한 번 더 올리고 확인을 누르면 됩니다. 내역은 중복되지 않습니다.</p><button class="btn main" data-act="view" data-v="upload" style="margin-top:12px">파일 올리기</button></section>`;
    const many = !ui.person && w.snaps.length > 1, who = o => many ? `<td>${esc(pname(o.person))}</td>` : '', th = many ? '<th>누구</th>' : '', none = ui.person ? [] : S.people.filter(p => !w.snaps.some(x => x.person === p.id));
    const top = w.invest[0], top2 = w.invest.slice(0, 2).reduce((a, x) => a + x.value, 0), cash = w.items.filter(i => i.cls === '입출금').reduce((a, x) => a + x.value, 0);
    const due = S.loans.filter(l => (!ui.person || l.person === ui.person) && l.due && C.dayDiff(l.due, today()) >= 0 && C.dayDiff(l.due, today()) <= 120), dueSum = due.reduce((a, l) => a + l.balance, 0);
    const hist = [...new Set(S.worth.filter(x => !ui.person || x.person === ui.person).map(x => x.date))].sort().reverse().slice(0, 13).map(dt => ({ dt, x: C.worthNow({ ...V(), worth: V().worth.filter(y => y.date <= dt) }, ui.person) }));
    const gain = v => `<td class="n ${v >= 0 ? 'plus' : 'minus'}">${sign(v)}</td>`;
    return `${bar}<section class="hero"><dl class="big"><div><dt>총자산</dt><dd>${won(w.assets)}원</dd></div><div><dt>대출</dt><dd>${won(w.debt)}원</dd><span class="sub">총자산의 ${pct(w.debt, w.assets)}</span></div><div class="net"><dt>순자산</dt><dd class="${w.net >= 0 ? 'plus' : 'minus'}">${won(w.net)}원</dd></div></dl><p class="sub" style="margin-top:10px">${esc(w.date)} 파일 기준입니다. 집이나 전세금은 파일에 없으면 빠집니다.${none.length ? ` ${esc(none.map(p => p.name).join(', '))}의 자산은 아직 없습니다.` : ''}</p></section>
    ${dueSum > cash ? `<div class="note"><b>곧 만기인 대출 ${man(dueSum)}원</b>보다 바로 쓸 수 있는 돈(${man(cash)}원)이 적습니다. 연장이 안 될 때 어떻게 갚을지 정해 두세요.</div>` : ''}
    ${top && top.value >= w.assets * 0.2 ? `<div class="note"><b>${esc(top.name)} 한 종목이 총자산의 ${pct(top.value, w.assets)}입니다.</b>${w.invest.length > 2 && top2 >= w.assets * 0.4 ? ` 가장 큰 두 종목을 합치면 ${pct(top2, w.assets)}입니다.` : ''} 이 주가가 크게 움직이면 은퇴자금도 함께 움직입니다.</div>` : ''}
    <section><h2>자산 구성</h2>${stack(w.rows.map(r => [r.cls, r.total, clsCol(r.cls)]), '자산')}<div class="scroll"><table><thead><tr><th>종류</th><th class="n">금액</th><th class="n">비중</th><th>내용</th></tr></thead><tbody>${w.rows.map(r => `<tr><td>${w.rows.length > 1 ? dot(clsCol(r.cls)) : ''}${r.cls}</td><td class="n"><b>${won(r.total)}</b></td><td class="n">${pct(r.total, w.assets)}</td><td class="sub">${r.list.slice().sort((a, b) => b.value - a.value).slice(0, 4).map(i => `${esc(i.name)} ${man(i.value)}원`).join(', ')}${r.list.length > 4 ? ` 외 ${r.list.length - 4}개` : ''}</td></tr>`).join('')}</tbody><tfoot><tr><td>총자산</td><td class="n">${won(w.assets)}</td><td class="n">100%</td><td></td></tr></tfoot></table></div></section>
    ${investView(w, many)}
    ${w.debts.length ? `<section><h2>대출</h2><div class="scroll"><table><tbody>${w.debts.map(x => `<tr>${who(x)}<td>${esc(x.bank)}</td><td>${esc(mask(x.name))}</td><td class="n"><b>${won(x.balance)}원</b></td></tr>`).join('')}</tbody><tfoot><tr><td>대출 합계</td>${many ? '<td></td>' : ''}<td></td><td class="n">${won(w.debt)}원</td></tr></tfoot></table></div></section>` : ''}
    ${hist.length > 1 ? `<section><h2>순자산 변화</h2><div class="scroll"><table><thead><tr><th>파일 기준일</th><th class="n">총자산</th><th class="n">대출</th><th class="n">순자산</th><th class="n">변화</th></tr></thead><tbody>${hist.map((h, i) => `<tr><td>${esc(h.dt)}</td><td class="n">${won(h.x.assets)}</td><td class="n">${won(h.x.debt)}</td><td class="n"><b>${won(h.x.net)}</b></td>${hist[i + 1] ? gain(h.x.net - hist[i + 1].x.net) : '<td class="n">–</td>'}</tr>`).join('')}</tbody></table></div></section>` : '<p class="sub">다음 달 파일을 올리면 순자산이 얼마나 변했는지도 나옵니다.</p>'}`;
  }

  /* ---------- 고정비 ---------- */
  const kindCol = k => `var(--s${C.KINDS.indexOf(k)})`, personSeg = () => `<div class="row">${seg('person', [['', '부부 합산'], ...S.people.map(p => [p.id, p.name])], ui.person)}</div>`;
  const fixName = i => { if (i.manual || C.aliasOf(S, i.name)) return nm(i.name); const s = i.name.replace(/\d{5,}[-\d]*/g, '').replace(/\s*\d{2}\s*-\s*\d{2,3}$/, '').replace(/([^\d\s])\d{2,3}(\s\d{1,2})?$/, '$1').trim(); return (s.length > 1 ? nm(s) : i.cat + ' 자동이체') + (i.per > 1 ? ` (한 달 ${i.per}건)` : ''); }; // 계좌·전화번호와 회차는 빼고 보여 줌
  const NEED = [['관리비·공과금', '관리비·전기·가스'], ['핸드폰·통신', '핸드폰·인터넷']];
  function fixedView() {
    const r = C.fixedCosts(V(), ui.person), s = r.months.length ? r.months.reduce((v, m) => v + C.summarize(V(), m, ui.person).income, 0) / r.months.length : 0, miss = NEED.filter(([k]) => !r.rows.find(x => x.kind === k).list.length), rows = r.rows.filter(x => x.list.length), send = r.rows[4].total, save = r.rows[5].total;
    if (!r.months.length && !rows.length) return `${personSeg()}<section><h2>아직 고정비를 찾을 수 없습니다</h2><p>석 달 이상의 내역이 있어야 매달 나가는 돈을 찾을 수 있습니다.</p><button class="btn main" data-act="view" data-v="upload" style="margin-top:12px">내역 올리기</button></section>`;
    return `${personSeg()}<section class="hero"><dl class="big"><div><dt>가족에게 보내는 돈</dt><dd>${won(send)}원</dd></div><div><dt>저축·연금</dt><dd>${won(save)}원</dd></div><div class="net"><dt>꼭 나가는 고정비 (한 달)</dt><dd id="fixmust">${won(r.must)}원</dd><span class="sub">세 가지를 모두 더하면 ${won(r.total)}원${s > 0 ? `, 수입의 ${pct(r.total, s)}` : ''}</span></div></dl></section>
    ${miss.length ? `<div class="note"><b>${miss.map(x => x[1]).join(', ')} 요금은 올린 내역에서 찾지 못했습니다.</b> 다른 사람의 통장이나 카드에서 나간다면 그 내역을 올리거나, 아래에서 직접 넣어 주세요.</div>` : ''}
    <section id="fixed"><h2>매달 나가는 돈</h2><p class="sub">최근 ${r.months.length}개월에서 매달 비슷하게 나간 것을 자동으로 찾았습니다. 한 달 금액은 최근 석 달의 가운데 값입니다. 고정비가 아니면 빼기를 누르세요.${r.backSum ? ` 낸 뒤 며칠 안에 그대로 돌아온 보험료 ${won(r.backSum)}원은 뺐습니다.` : ''}</p>${stack(rows.map(x => [x.kind, x.total, kindCol(x.kind)]), '고정비')}
      <div class="scroll"><table><thead><tr><th>내용</th><th class="n">한 달</th><th class="n">1년이면</th><th class="n">나가는 날</th>${ui.person ? '' : '<th>누구</th>'}<th></th></tr></thead><tbody>${rows.map(x => `<tr class="sum kind"><td>${dot(kindCol(x.kind))}${x.kind}</td><td class="n">${won(x.total)}원</td><td class="n">${won(x.total * 12)}원</td><td></td>${ui.person ? '' : '<td></td>'}<td></td></tr>${x.list.map(i => `<tr><td class="in">${esc(fixName(i))}</td><td class="n">${won(i.amount)}</td><td class="n">${won(i.amount * 12)}</td><td class="n">${i.manual ? '직접 넣음' : i.day + '일쯤'}</td>${ui.person ? '' : `<td>${esc(pname(i.person))}</td>`}<td class="n"><button class="btn small" data-act="${i.manual ? 'fixdel' : 'fixoff'}" data-v="${esc(i.id)}">${i.manual ? '삭제' : '빼기'}</button></td></tr>`).join('')}`).join('')}</tbody><tfoot><tr><td>합계</td><td class="n">${won(r.total)}원</td><td class="n">${won(r.total * 12)}원</td><td></td>${ui.person ? '' : '<td></td>'}<td></td></tr></tfoot></table></div>
      ${r.off.length ? `<details><summary>고정비에서 뺀 것 ${r.off.length}개</summary>${r.off.map(i => `<p class="row">${esc(fixName(i))} ${won(i.amount)}원 <button class="btn small" data-act="fixon" data-v="${esc(i.id)}">되돌리기</button></p>`).join('')}</details>` : ''}</section>
    <section><h2>직접 넣기</h2><p class="sub">내역에 안 나오는 고정비를 넣습니다. 이 화면과 만약에 계산에만 쓰고, 지출 합계에는 더하지 않습니다.</p><form data-form="fixed" class="row" style="align-items:end;margin-top:10px"><label class="f">종류<select name="kind">${C.KINDS.map((k, i) => `<option${i === 1 ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label class="f">내용<input name="name" required maxlength="30" size="14" placeholder="예: 아파트 관리비"></label><label class="f">한 달 금액(원)<input name="amount" required inputmode="numeric" size="11"></label><label class="f">누구<select name="person">${S.people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><button class="btn main">추가</button></form></section>`;
  }

  /* ---------- 만약에 ---------- */
  const long = m => m === Infinity ? '계속' : m >= 600 ? '50년 넘게' : m < 1 ? '한 달 미만' : [Math.floor(m / 12) ? Math.floor(m / 12) + '년' : '', Math.floor(m % 12) ? Math.floor(m % 12) + '개월' : ''].filter(Boolean).join(' ');
  const eok = n => { const m = Math.round(n / 1e4), e = Math.floor(m / 1e4); return e > 0 ? `${won(e)}억${m % 1e4 ? ' ' + won(m % 1e4) + '만' : ''}` : man(n); };
  function whatOpt() { const w = S.what, drop = Number(w.drop); return { who: w.who === 'all' || w.who === 'none' || S.people.some(p => p.id === w.who) ? w.who : S.people[0].id, span: [3, 6, 12].includes(Number(w.span)) ? Number(w.span) : 12, drop: [0, 0.1, 0.3, 0.5].includes(drop) ? drop : 0, loan: w.loan === 'keep' ? 'keep' : 'pay', sev: Number(w.sev) || 0, extra: !!w.extra, cuts: w.cuts && typeof w.cuts === 'object' ? w.cuts : {} }; }
  function whatTodo(r, o) { // 급한 순서로 해결할 것
    const T = [], add = (h, b) => T.push([h, b]), inv = r.worth ? r.worth.invest : [], all = inv.reduce((v, x) => v + x.value, 0), top = inv.slice(0, 2).reduce((v, x) => v + x.value, 0), row = c => r.rows.find(x => x.cat === c);
    for (const l of S.loans) if (l.due && C.dayDiff(l.due, today()) <= 365) { const d = C.dayDiff(l.due, today()); add(`대출 ${man(l.balance)}원의 만기가 ${d >= 0 ? d + '일 남았습니다' : '지났습니다'}`, '소득이 없으면 연장이 어려울 수 있습니다. 그만두기 전에 은행에 연장 조건을 물어보고, 안 될 때 무엇을 팔아 갚을지 정하세요.'); }
    if (r.pool < 0) add('가진 돈으로 대출을 다 갚지 못합니다', `${won(-r.pool)}원이 모자랍니다.`);
    if (r.gap > 0 && r.cashLeft < 6) add(`바로 쓸 수 있는 현금이 ${long(r.cashLeft)} 치입니다`, `여섯 달을 버티려면 현금이 ${won(r.gap * 6 - r.cash - r.sev)}원 더 있어야 합니다. 모자라면 주가가 낮을 때도 주식을 팔아야 합니다.`);
    if (all && inv.length > 2 && top / all >= 0.5) add(`주식의 ${pct(top, all)}가 두 종목에 몰려 있습니다`, `${inv.slice(0, 2).map(x => esc(x.name)).join(', ')}의 주가에 따라 버티는 기간이 크게 달라집니다. 위의 주가 칸을 바꿔 확인해 보세요.`);
    if (row(C.SPOUSE) && row(C.SPOUSE).after) add(`가족에게 보내는 돈이 한 달 ${won(row(C.SPOUSE).avg)}원입니다`, '어디에 쓰는지 알아야 줄일 수 있는지 정할 수 있습니다. 받는 사람의 내역을 올리면 실제 쓴 곳으로 바뀝니다.');
    if (row(C.UNKNOWN) && row(C.UNKNOWN).after >= 1e4) add(`용도를 모르는 이체가 한 달 ${won(row(C.UNKNOWN).avg)}원입니다`, '전체 내역에서 분류를 정하면 꼭 필요한 돈인지 알 수 있습니다.');
    if (o.who !== 'none') add('건강보험, 실업급여, 국민연금을 확인하세요', '가족의 피부양자가 될 수 있는지, 실업급여를 받을 수 있는 퇴사인지, 연금을 10년 이상 냈는지에 따라 달라집니다. 이 계산에는 넣지 않았습니다.');
    return T;
  }
  function whatView() {
    const o = whatOpt(), r = C.whatIf(V(), o); if (!r) return '<section><h2>아직 계산할 수 없습니다</h2><p>한 달 이상 채워진 내역이 있어야 합니다.</p><button class="btn main" data-act="view" data-v="upload" style="margin-top:12px">내역 올리기</button></section>';
    const opt = (k, list, cur) => `<select data-what="${k}">${list.map(([v, l]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`, me = S.people.find(p => p.id === o.who) || S.people[0], age = me.birth && r.left < 600 && r.gap > 0 ? `${esc(me.name)} ${Math.floor(+today().slice(0, 4) - me.birth + r.left / 12)}세 무렵까지` : '';
    const GN = { must: '꼭 필요한 지출', easy: '줄이기 쉬운 지출', ask: '확인이 필요한 돈', stop: '멈출 수 있는 저축과 상환' }, todo = whatTodo(r, o), noFile = S.people.filter(p => !S.tx.some(t => t.person === p.id));
    return `<section><h2>어떤 상황인가요?</h2><div class="row" style="align-items:end;margin-top:10px"><label class="f">일을 그만두는 사람${opt('who', [...S.people.map(p => [p.id, p.name]), ['all', '모두'], ['none', '없음']], o.who)}</label><label class="f">주가${opt('drop', [[0, '지금 그대로'], [0.1, '10% 내림'], [0.3, '30% 내림'], [0.5, '50% 내림']], o.drop)}</label><label class="f">대출${opt('loan', [['pay', '모두 갚음'], ['keep', '계속 연장됨']], o.loan)}</label><label class="f">퇴직금(원)<input data-what="sev" inputmode="numeric" size="12" value="${o.sev || ''}" placeholder="모르면 비워 두기"></label><label class="f">평균을 낼 기간${opt('span', [[3, '최근 3개월'], [6, '최근 6개월'], [12, '최근 12개월']], o.span)}</label></div>
      <p style="margin-top:12px"><label><input type="checkbox" data-what="extra"${o.extra ? ' checked' : ''}> 월급 말고 들어오던 돈(한 달 ${won(r.other)}원)도 계속 들어온다고 보기</label></p></section>
    <section class="hero"><dl class="big"><div><dt>한 달에 나가는 돈</dt><dd class="cout">${won(r.out)}원</dd></div><div><dt>한 달에 들어오는 돈</dt><dd class="cin">${won(r.inc)}원</dd></div><div class="net"><dt>모아 둔 돈으로 버티는 기간</dt><dd id="runway" class="${r.left >= 120 ? 'plus' : 'minus'}">${r.gap <= 0 ? '모자라지 않음' : long(r.left)}</dd><span class="sub">${r.gap > 0 ? `매달 ${won(r.gap)}원씩 모자람${age ? ', ' + age : ''}` : `매달 ${won(-r.gap)}원 남음`}</span></div></dl>
      <div class="eq"><span>현금 ${eok(r.cash)}</span><span>+ 주식 ${eok(r.stock)}</span>${r.sev ? `<span>+ 퇴직금 ${eok(r.sev)}</span>` : ''}${r.pay && r.debt ? `<span>− 대출 ${eok(r.debt)}</span>` : ''}<span>= 쓸 수 있는 돈 <b>${won(r.pool)}원</b></span></div>
      <p class="sub" style="margin-top:10px">${C.label(r.months[0])}부터 ${C.label(r.months[r.months.length - 1])}까지 ${r.months.length}개월 평균으로 계산합니다. 물가, 세금, 건강보험료 변화, 투자 수익은 넣지 않았고 연금 계좌와 집은 빼고 계산합니다.${noFile.length ? ` ${esc(noFile.map(p => p.name).join(', '))} 내역이 없어 실제와 다를 수 있습니다.` : ''}</p></section>
    <section id="todo"><h2>먼저 해결할 것</h2><ol class="todo">${todo.map(([h, b]) => `<li><b>${h}</b><div class="sub">${b}</div></li>`).join('')}</ol></section>
    <section id="cuts"><h2>무엇을 줄일까</h2><p>${r.gap > 0 && r.easy >= 1 ? `줄이기 쉬운 지출을 지금보다 절반으로 줄이면 한 달 <b>${won(r.easy)}원</b>을 아끼고, 버티는 기간이 <b>${long(r.left)}에서 ${long(r.easyLeft)}</b>${r.easyLeft === Infinity ? '으로' : '로'} 바뀝니다.` : '오른쪽 칸을 바꾸면 위의 기간이 바로 다시 계산됩니다.'}</p><div class="scroll"><table><thead><tr><th>항목</th><th class="n">한 달 평균</th><th>어떻게</th><th class="n">바꾼 뒤</th></tr></thead><tbody>${['must', 'easy', 'ask', 'stop'].map(g => { const l = r.rows.filter(x => x.group === g).sort((a, b) => b.avg - a.avg), T = k => l.reduce((v, x) => v + x[k], 0); return l.length ? `<tr class="sum kind"><td>${GN[g]}</td><td class="n">${won(T('avg'))}원</td><td></td><td class="n">${won(T('after'))}원</td></tr>${l.map(x => `<tr><td class="in">${esc(x.cat)}</td><td class="n">${won(x.avg)}</td><td>${x.loan ? '<span class="sub">대출을 갚아 없어짐</span>' : x.cat === '직접 넣은 고정비' ? '<span class="sub">고정비 탭에서 고침</span>' : `<select data-cut="${esc(x.cat)}" aria-label="${esc(x.cat)} 줄이기">${[[0, '그대로'], [0.5, '절반으로'], [1, '멈춤']].map(([v, n]) => `<option value="${v}"${v === x.cut ? ' selected' : ''}>${n}</option>`).join('')}</select>`}</td><td class="n">${won(x.after)}</td></tr>`).join('')}` : ''; }).join('')}</tbody><tfoot><tr><td>합계</td><td class="n">${won(r.rows.reduce((v, x) => v + x.avg, 0))}원</td><td></td><td class="n">${won(r.out)}원</td></tr></tfoot></table></div></section>
    <section><h2>더 자세히 물어보기</h2><p>이 화면의 숫자를 글로 복사해 Claude 같은 AI나 상담사에게 보여 주고 물어볼 수 있습니다. 통장 이름, 계좌 번호, 실명은 넣지 않고 종목 이름과 금액만 넣습니다.</p><button class="btn" data-act="copywhat" style="margin-top:10px">분석 자료 복사하기</button></section>`;
  }
  function whatText() {
    const o = whatOpt(), r = C.whatIf(V(), o), strip = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'), inv = r.worth ? r.worth.invest : [];
    return [`[상황] 일을 그만두는 사람: ${o.who === 'all' ? '모두' : o.who === 'none' ? '없음' : pname(o.who)}, 주가 ${Math.round(o.drop * 100)}% 하락, 대출 ${r.pay ? '모두 갚음' : '계속 연장'}`, `기준: ${r.months[0]} ~ ${r.months[r.months.length - 1]} 월평균`, '', `한 달 나가는 돈 ${won(r.out)}원, 들어오는 돈 ${won(r.inc)}원, 버티는 기간 ${r.gap <= 0 ? '모자라지 않음' : long(r.left)}`, `현금 ${won(r.cash)}원, 주식 ${won(r.stock)}원, 퇴직금 ${won(r.sev)}원, 대출 ${won(r.debt)}원`,
      ...S.loans.map(l => `대출: ${won(l.balance)}원, 금리 ${l.rate || '?'}%, 만기 ${l.due || '모름'}`), ...r.work.map(x => `일해서 번 돈(${x.name}): 월 ${won(x.avg)}원`), '', '[지금 월평균 → 바꾼 뒤]', ...r.rows.map(x => `${x.cat}: ${won(x.avg)}원 → ${won(x.after)}원`), '', '[주식]', ...inv.slice(0, 10).map(x => `${x.name}: 산 금액 ${won(x.cost)}원, 지금 ${won(x.value)}원`), '', '[앱이 찾은 문제]', ...whatTodo(r, o).map(x => '- ' + strip(x[0])), '', '이 상황에서 먼저 해결할 것과 줄일 것을 순서대로 알려 줘.'].join('\n');
  }

  /* ---------- 가족 통장 ---------- */
  const fmon = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`, listText = m => m.premiums.map(p => (p.name ? p.name + '=' : '') + p.match + (p.amount ? ':' + p.amount : '')).join(', ');
  const fsay = (m, due) => m.diff < 0 ? `${won(-m.diff)}원 더 내야 함` : m.diff === 0 ? '딱 맞음' : m.premium ? `${won(m.diff)}원 가져가도 됨` : `${won(m.diff)}원 미리 냄${m.diff >= due ? ` (${Math.floor(m.diff / due)}달 치)` : ''}`;
  const coverSay = (r, k) => r.months.includes(k) ? '정산에 넣음' : k < S.fund.start ? '시작 전이라 뺌' : '달이 끝나면 넣음';
  function coverView(r) { // 통장에 넣는 부모님 보험료를 누구 보험인지 나눠서
    const c = r.cover, T = f => c.reduce((v, x) => v + f(x), 0), many = c.length > 1; if (!r.coverMonths.length) return '';
    const line = (n, f, say, sum) => `<tr${sum ? ' class="sum"' : ''}><td>${n}</td>${c.map(x => `<td class="n">${f(x) ? won(f(x)) : '–'}</td>`).join('')}${many ? `<td class="n"><b>${won(T(f))}</b></td>` : ''}<td class="sub">${say}</td></tr>`;
    return `<section id="cover"><h2>부모님 보험료</h2><p class="sub">통장에 넣는 대신 낸 부모님 보험료입니다. 정산에는 ${fmon(S.fund.start)}부터 다 지난 달까지만 넣습니다.</p><div class="scroll"><table><thead><tr><th>달</th>${c.map(x => `<th class="n">${esc(x.name)}${x.info ? `<div class="ins">${esc(x.info)}</div>` : ''}</th>`).join('')}${many ? '<th class="n">합계</th>' : ''}<th>정산</th></tr></thead><tbody>${r.coverMonths.slice().reverse().map(k => line(fmon(k), x => x.by[k] || 0, coverSay(r, k))).join('')}</tbody><tfoot>${line('정산에 넣은 합계', x => x.counted, r.months.length + '달')}${line('올린 내역 전체', x => x.all, r.coverMonths.length + '달')}</tfoot></table></div></section>`;
  }
  function fundBrief(r) { // 메신저에 붙여 넣을 세 줄. 받는 사람이 가족이라 더 냄, 덜 냄으로만 적음
    const f = S.fund, n = r.months.length, out = r.rows.filter(x => !x.before && x.kind === 'out'), same = r.end.slice(0, 4) === f.start.slice(0, 4);
    const span = !n ? '' : n === 1 ? fmon(r.end) : `${f.start.slice(0, 4)}년 ${+f.start.slice(5)}${same ? '' : '월'}~${same ? +r.end.slice(5) + '월' : fmon(r.end)}`;
    return [`[${f.name} 정산] ${span ? span + ', ' : ''}한 사람 월 ${won(f.due)}원`,
      ...(n ? [r.members.map(m => `${m.name} ${m.diff ? `${won(Math.abs(m.diff))}원 ${m.diff > 0 ? '더 냄' : '덜 냄'}` : '딱 맞음'}${m.premium ? '(부모님 보험료 포함)' : ''}`).join(', ')] : []),
      [r.spent ? `쓴 돈 ${won(r.spent)}원${out.length < 3 ? `(${out.map(x => nm(x.t.merchant)).join(', ')})` : ''}` : '', r.worth == null ? '' : `${r.stocks.length ? `지금 모인 돈 ${won(r.worth)}원(통장 ${won(r.balance || 0)}원, ${r.stocks.map(x => `${x.name} 주식 ${won(x.value)}원`).join(', ')}, ` : `지금 잔액 ${won(r.worth)}원(`}${+r.date.slice(5, 7)}/${+r.date.slice(8)} 기준)`].filter(Boolean).join(', ')].filter(Boolean).join('\n');
  }
  async function copyText(t, msg) {
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch (x) { /* 아래에서 알림 */ } a.remove(); }
    toast(ok ? msg : '복사하지 못했습니다. 글을 끌어서 선택한 뒤 복사해 주세요.');
  }
  function fundView() {
    const f = S.fund, r = C.fundStats(S), n = r.months.length, ms = r.allMonths.slice().reverse(), KIND = { in: '입금', out: '쓴 돈', back: '가져간 돈', interest: '이자' };
    const line = ({ t, before, kind, who }) => `<tr><td style="white-space:nowrap">${esc(t.date)}</td><td>${esc(nm(t.merchant))}${t.memo ? `<div class="sub">${esc(t.memo)}</div>` : ''}</td><td class="n ${t.amount > 0 ? 'cin' : 'cout'}">${sign(t.amount)}원</td><td>${before ? '<span class="sub">시작 전</span>' : KIND[kind]}</td><td>${before || kind === 'interest' ? '' : `<select data-fund="${esc(t.id)}" aria-label="누구 몫"><option value="">${t.amount > 0 ? '모름' : '부모님께 씀'}</option>${f.members.map(m => `<option${m.name === who ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`}</td></tr>`;
    return `<section><div class="row between"><h2>카톡으로 보낼 요약</h2><button class="btn main" data-act="copybrief">복사하기</button></div><p id="brief">${esc(fundBrief(r))}</p></section>
    <section class="hero"><dl class="big"><div><dt>${r.stocks.length ? '모인 돈 (통장 + 주식)' : '통장 잔액'}</dt><dd id="fundworth">${r.worth == null ? '–' : won(r.worth) + '원'}</dd><span class="sub">${r.stocks.length ? `통장 ${won(r.balance || 0)}원 + 주식 ${won(r.stock)}원, ` : ''}${r.date ? esc(r.date) + ' 파일 기준' : '파일을 올리면 나옵니다'}</span></div><div><dt>${fmon(f.start)}부터 쓴 돈</dt><dd>${won(r.spent)}원</dd></div><div><dt>한 사람이 내는 돈</dt><dd>월 ${won(f.due)}원</dd></div></dl><p class="sub" style="margin-top:10px">함께 모으는 돈이라 내 자산과 수입·지출에는 넣지 않습니다.</p></section>
    ${r.unknown.length ? `<div class="note">누구 몫인지 모르는 입금이 ${r.unknown.length}건 있습니다. 아래 통장 내역에서 골라 주세요.</div>` : ''}
    <section id="fund"><div class="row between"><h2>정산</h2><button class="btn" data-act="fundxls">정산표 엑셀로 저장</button></div><p class="sub">${n ? `${fmon(f.start)}부터 ${fmon(r.end)}까지 ${n}달, 한 사람이 ${won(f.due * n)}원씩 내는 것으로 계산합니다. 아직 다 지나지 않은 달은 넣지 않습니다.` : '아직 다 지난 달이 없어 낼 돈을 계산하지 않았습니다.'}</p>
      <div class="scroll"><table><thead><tr><th>누구</th><th class="n">통장에 넣은 돈</th><th class="n">부모님 보험료</th><th class="n">낸 돈 합계</th><th class="n">낼 돈</th><th>결과</th></tr></thead><tbody>${r.members.map(m => `<tr><td>${esc(m.name)}</td><td class="n">${won(m.paid)}</td><td class="n">${m.premium ? won(m.premium) : '–'}</td><td class="n"><b>${won(m.total)}</b></td><td class="n">${won(m.due)}</td><td class="${m.diff < 0 ? 'minus' : 'plus'}"><b>${fsay(m, f.due)}</b></td></tr>`).join('')}</tbody></table></div></section>
    ${r.stocks.length ? `<section id="fundstock"><h2>함께 가진 주식</h2><p class="sub">내 증권 계좌에 있지만 ${esc(f.name)} 몫이라 내 자산에서는 뺐습니다. 정산의 낸 돈에는 넣지 않습니다.</p><div class="scroll"><table><thead><tr><th>종목</th><th class="n">지금 금액</th><th class="n">산 금액</th><th class="n">손익</th><th class="n">수익률</th></tr></thead><tbody>${r.stocks.map(x => `<tr><td>${esc(x.name)}<div class="sub">${esc(x.broker || '')}</div></td><td class="n"><b>${won(x.value)}</b></td><td class="n">${won(x.cost)}</td><td class="n ${x.gain >= 0 ? 'plus' : 'minus'}">${sign(x.gain)}</td><td class="n">${pct(x.gain, x.cost)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    ${coverView(r)}
    ${ms.length ? `<section><h2>달마다 낸 돈</h2><div class="scroll"><table><thead><tr><th>달</th>${r.members.map(m => `<th class="n">${esc(m.name)}</th>`).join('')}</tr></thead><tbody>${ms.map(k => `<tr><td>${fmon(k)}</td>${r.members.map(m => `<td class="n">${m.by[k] ? won(m.by[k]) : '<span class="sub">없음</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : ''}
    <section><h2>통장 내역</h2><div class="scroll"><table><thead><tr><th>날짜</th><th>내용</th><th class="n">금액</th><th>종류</th><th>누구 몫</th></tr></thead><tbody>${r.rows.filter(x => x.kind !== 'interest').map(line).join('') || '<tr><td colspan="5">내역이 없습니다.</td></tr>'}</tbody></table></div>${r.interest ? `<p class="sub">이자는 ${fmon(f.start)}부터 모두 ${won(r.interest)}원입니다.</p>` : ''}</section>
    <section><details><summary>기준 고치기</summary><form data-form="fund" style="display:grid;gap:12px;margin-top:12px"><div class="row"><label class="f">시작한 달<input type="month" name="start" required value="${f.start}"></label><label class="f">한 사람이 내는 돈(원)<input name="due" required inputmode="numeric" size="10" value="${f.due}"></label></div>
      ${[...f.members, { name: '', keys: [], premiums: [] }].map((m, i) => `<div class="row"><label class="f">${m.name ? '이름' : '사람 추가'}<input name="n${i}" value="${esc(m.name)}" maxlength="12" size="8"></label><label class="f">통장에 찍히는 이름<input name="k${i}" value="${esc(m.keys.join(', '))}" maxlength="80" size="16" autocomplete="off"></label><label class="f">부모님 보험 (누구=사용처:금액)<input name="p${i}" value="${esc(listText(m))}" maxlength="120" size="26" autocomplete="off"></label></div>`).join('')}
      <div><button class="btn main">저장</button></div></form><p class="sub">여러 개는 쉼표로 나눠 적습니다. 이름을 비우면 그 사람이 빠집니다.</p></details></section>`;
  }
  const saveXls = async (name, sheets) => { try { download(name, new Blob([await Xls.build(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); } catch (e) { toast('엑셀을 만들지 못했습니다. 크롬이나 엣지의 최신 버전에서 다시 해 주세요.'); } };
  function fundExcel() { // 가족에게 보내는 파일이라 결과는 더 냄, 덜 냄으로만 적음
    const f = S.fund, r = C.fundStats(S), n = r.months.length, T = Xls.T, c = (v, s, x) => ({ v, s, ...(x ? { f: x } : {}) }), h = (o, x) => Object.assign(o, { h: x }), heads = l => h(l.map(v => c(v, 'head')), 26), total = (a, k) => a.reduce((v, x) => v + k(x), 0);
    const span = n ? `${fmon(f.start)} ~ ${fmon(r.end)} (${n}달), 한 사람 월 ${won(f.due)}원` : fmon(f.start) + '부터', top = t => [h([c(t, 'title')], 36), [c(span, 'sub')], []], sheets = [];
    const res = m => m.diff === 0 ? c('딱 맞음', T.mid) : c(`${won(Math.abs(m.diff))}원 ${m.diff > 0 ? '더 냄' : '덜 냄'}`, { ...T.mid, b: 1, color: m.diff > 0 ? '17704A' : 'B04A12', fill: m.diff > 0 ? 'E6F4EC' : 'FDEDE3' });
    const M = r.members, C1 = r.cover, a = 9, z = a + M.length - 1, S1 = [...top(f.name + ' 정산'), heads(['통장 잔액', '', '쓴 돈', '', '한 사람이 낼 돈', '']), h([c(r.balance == null ? '' : r.balance, 'big'), c('', 'big'), c(r.spent, 'big'), c('', 'big'), c(f.due * n, 'big'), c('', 'big')], 34), [c(r.date ? `잔액은 ${r.date} 기준` : '', 'sub')], [c('정산', 'h2')],
      heads(['이름', '통장에 넣은 돈', '부모님 보험료', '낸 돈 합계', '낼 돈', '결과']), ...M.map((m, i) => h([c(m.name, { ...T.txt, b: 1 }), c(m.paid, 'num'), c(m.premium, 'num'), c(m.total, { ...T.num, b: 1 }, `B${a + i}+C${a + i}`), c(m.due, 'num'), res(m)], 25)),
      h([c('합계', 'tot'), ...[['B', m => m.paid], ['C', m => m.premium], ['D', m => m.total], ['E', m => m.due]].map(([q, k]) => c(total(M, k), 'totn', `SUM(${q}${a}:${q}${z})`)), c('', 'tot')], 25)], merges = ['A4:B4', 'C4:D4', 'E4:F4', 'A5:B5', 'C5:D5', 'E5:F5'];
    if (C1.length && n) { const o = S1.length + 4; S1.push([], [c('부모님 보험료', 'h2')], heads(['누구', '보험 이름', '', '', '낸 달', '낸 돈']), ...C1.map(x => h([c(x.name, { ...T.txt, b: 1 }), c(x.info || x.p.match, 'txt'), c('', 'txt'), c('', 'txt'), c(r.months.filter(k => x.by[k]).length + '달', 'mid'), c(x.counted, 'num')], 25)), h([c('합계', 'tot'), c('', 'tot'), c('', 'tot'), c('', 'tot'), c('', 'tot'), c(total(C1, x => x.counted), 'totn', `SUM(F${o}:F${o + C1.length - 1})`)], 25)); for (let i = -1; i <= C1.length; i++) merges.push(`B${o + i}:D${o + i}`); }
    if (r.stocks.length) { const o = S1.length + 4, e = o + r.stocks.length - 1; S1.push([], [c('함께 가진 주식', 'h2')], heads(['종목', '산 금액', '지금 금액', '손익']), ...r.stocks.map((x, i) => h([c(x.name, { ...T.txt, b: 1 }), c(x.cost, 'num'), c(x.value, 'num'), c(x.gain, 'num', `C${o + i}-B${o + i}`)], 25)), h([c('통장 + 주식', 'tot'), c('', 'tot'), c(r.worth, 'totn', `SUM(C${o}:C${e})+A5`), c('', 'tot')], 25)); }
    sheets.push({ name: '정산', rows: S1, widths: [18, 17, 17, 17, 17, 21], merges });
    // 표 하나짜리 시트: 달마다 여러 사람의 금액과 세로 합계
    const grid = (name, title, cols, keys, val, note) => { const s0 = 5, e0 = s0 + keys.length - 1, lines = keys.map((k, i) => { const v = cols.map(x => val(x, k)), z = i % 2 ? { fill: 'F5F9F7' } : {}; return [c(fmon(k), { ...T.txt, ...z }), ...v.map(x => c(x, { ...T.num, ...z })), c(v.reduce((p, q) => p + q, 0), { ...T.num, b: 1, ...z }, `SUM(B${s0 + i}:${Xls.col(cols.length)}${s0 + i})`), ...(note ? [c(note(k), { ...T.mid, color: '5B6763', ...z })] : [])]; });
      const sum = keys.length ? [[c('합계', 'tot'), ...[...cols, null].map((x, i) => c(total(keys, k => x ? val(x, k) : total(cols, y => val(y, k))), 'totn', `SUM(${Xls.col(i + 1)}${s0}:${Xls.col(i + 1)}${e0})`)), ...(note ? [c('', 'tot')] : [])]] : [];
      return { name, rows: [...top(title), heads(['달', ...cols.map(x => x.name), '합계', ...(note ? ['정산'] : [])]), ...lines, ...sum], widths: [16, ...cols.map(() => 19), 17, ...(note ? [20] : [])], freeze: 4 }; };
    sheets.push(grid('달마다', '달마다 낸 돈', M, r.allMonths, (m, k) => m.by[k] || 0));
    if (r.coverMonths.length) { const g = grid('보험료', '부모님 보험료', C1, r.coverMonths, (x, k) => x.by[k] || 0, k => coverSay(r, k)); g.rows.push([c('정산에 넣은 합계', 'tot'), ...C1.map(x => c(x.counted, 'totn')), c(total(C1, x => x.counted), 'totn'), c(n + '달', { ...T.tot, align: 'center' })]); if (C1.some(x => x.info)) g.rows.push([], ...C1.map(x => [c(`${x.name}: ${x.info || x.p.match}`, 'sub')])); g.widths[0] = 19; sheets.push(g); }
    const L = r.rows.filter(x => !x.before).reverse(), open = r.balance == null ? null : r.balance - total(L, x => x.t.amount); let run = open;
    sheets.push({ name: '통장 내역', freeze: 4, widths: [14, 24, 18, 16, 16, 16], rows: [...top('통장에 들어오고 나간 돈'), heads(['날짜', '내용', '누구', '들어온 돈', '나간 돈', '잔액']), [c('', 'txt'), c('시작할 때 잔액', 'txt'), c('', 'txt'), c('', 'num'), c('', 'num'), c(open == null ? '' : open, 'num')],
      ...L.map((x, i) => { const v = x.t.amount, y = i % 2 ? {} : { fill: 'F5F9F7' }, q = i + 6; if (run != null) run += v; return [c(x.t.date, { ...T.mid, ...y }), c(nm(x.t.merchant), { ...T.txt, ...y }), c(x.kind === 'interest' ? '이자' : x.who || (v > 0 ? '모름' : '부모님께 씀'), { ...T.mid, ...y }), c(v > 0 ? v : '', { ...T.num, color: '1F5BC4', ...y }), c(v < 0 ? -v : '', { ...T.num, color: 'B04A12', ...y }), run == null ? c('', { ...T.num, ...y }) : c(run, { ...T.num, b: 1, ...y }, `F${q - 1}+D${q}-E${q}`)]; }),
      ...(L.length ? [[c('합계', 'tot'), c('', 'tot'), c('', 'tot'), c(total(L, x => Math.max(0, x.t.amount)), 'totn', `SUM(D6:D${L.length + 5})`), c(total(L, x => Math.max(0, -x.t.amount)), 'totn', `SUM(E6:E${L.length + 5})`), c('', 'tot')]] : [])] });
    return saveXls(`${f.name.replace(/[\\/:*?"<>|\s]/g, '')}_정산_${r.end || f.start}.xlsx`, sheets);
  }

  /* ---------- 은퇴 준비 ---------- */
  const HINT = { '국민연금': '국민연금공단 홈페이지나 앱의 예상연금 조회', '퇴직연금': '금융감독원 통합연금포털 또는 가입한 금융사', '개인연금': '금융감독원 통합연금포털 또는 가입한 금융사', '주택연금': '한국주택금융공사 예상연금 조회', '배당주·배당 ETF': '증권사 앱의 최근 1년 배당 내역 ÷ 12', '리츠·채권': '증권사 앱의 최근 1년 분배금·이자 ÷ 12', '근로·사업소득': '올린 내역의 월평균' };
  const owner = id => id === C.JOINT ? '공동' : pname(id);
  const span = p => `${p.start}세부터 ${p.end == null ? '평생' : p.end + '세까지'}`;
  function recent() { // 최근 12개월 가운데 다 채워진 달만
    const m = [...C.fullMonths(V().tx)].slice(-12), set = new Set(m), sum = f => m.length ? V().tx.filter(t => set.has(t.date.slice(0, 7)) && f(t)).reduce((a, t) => a + t.amount, 0) / m.length : 0;
    return { n: m.length, spend: -sum(t => C.G[t.cat] === 'spend'), must: -sum(t => ['식비', '생활', '교통', '자동차', '주거/통신', '의료/건강', '보험', '금융/세금', '대출이자'].includes(t.cat)), work: id => sum(t => t.person === id && ['근로소득', '사업소득'].includes(t.cat)), pension: -sum(t => t.cat === '개인연금') };
  }
  function planView() {
    const year = +today().slice(0, 4), r = C.planSummary(S, year), P = S.people, rc = recent(), L = S.plan.living, me = P[0];
    const noFile = P.filter(p => !S.tx.some(t => t.person === p.id));
    const pa = C.pipeAssets(V()), hasPa = Object.keys(pa).length > 0, owners = [...P.map(p => p.id), C.JOINT], at = r.ref || r.years.find(y => y.age >= 75);
    const head = r.need.length ? `<section><h2>점수를 내려면 더 필요합니다</h2><p>${r.need.map(esc).join(', ')}</p><p class="sub">아래에서 입력하면 바로 계산합니다.</p></section>`
      : `<section class="hero"><dl class="big"><div><dt>${r.missing.length ? '임시 점수' : '통합 점수'}</dt><dd>${r.score}점 / 100점</dd></div><div><dt>목표 생활비</dt><dd>${won(L)}원</dd></div><div class="net"><dt>${r.worst ? `가장 부족할 때 (${esc(me.name)} ${r.worst.age}세)` : '일을 그만둔 뒤'}</dt><dd class="${r.worst ? 'minus' : 'plus'}">${r.worst ? `월 ${won(r.worst.gap)}원` : '부족하지 않음'}</dd></div></dl>
      ${r.worst ? `<p style="margin-top:12px">일을 그만둔 뒤 ${r.shortYears}년 동안 생활비가 모자랍니다. 모두 메우려면 목돈으로 약 <b>${man(r.lump)}원</b>이 필요합니다.</p>` : ''}${r.missing.length ? `<p class="sub">아직 입력하지 않은 소득: ${r.missing.join(', ')}. 입력하면 점수가 달라집니다.</p>` : ''}</section>
      <section><h2>점수 기준</h2><div class="scroll"><table><thead><tr><th>기준</th><th class="n">점수</th><th>보는 것</th></tr></thead><tbody>${r.parts.map(p => `<tr><td>${p.name}</td><td class="n"><b>${p.score}</b> / ${p.max}</td><td class="sub">${esc(p.why)}</td></tr>`).join('')}</tbody></table></div><p class="sub">배점은 공인 기준이 아니라 이 앱이 정한 것입니다. 두 분 모두 생존하고 물가와 투자 수익은 변하지 않는다고 보고 계산합니다.</p></section>`;
    return `${head}
    <section><h2>소득원 7가지</h2><p class="sub">세금과 건강보험료를 뺀, 지금 물가 기준의 한 달 금액으로 적으세요. 주택연금처럼 나눌 수 없는 것은 공동으로 넣으면 합계에 한 번만 들어갑니다.</p>
      <div class="scroll"><table><thead><tr><th>소득원</th>${owners.map(o => `<th class="n">${esc(owner(o))}</th>`).join('')}<th class="n">월 합계</th>${hasPa ? '<th class="n">지금 모인 금액</th>' : ''}<th class="n">${at ? `${at.age}세 생활비 중` : '생활비 중'}</th><th></th></tr></thead><tbody>
      ${C.PIPES.map(k => { const a = S.pipes.filter(p => p.kind === k), v = o => a.filter(p => p.owner === o).reduce((x, p) => x + p.monthly, 0), skip = S.plan.skip.includes(k);
        return `<tr><td>${k}</td>${owners.map(o => `<td class="n">${v(o) ? won(v(o)) : '–'}</td>`).join('')}<td class="n"><b>${a.length ? won(a.reduce((x, p) => x + p.monthly, 0)) : '–'}</b></td>${hasPa ? `<td class="n">${pa[k] ? won(pa[k]) + (k === '배당주·배당 ETF' ? '<div class="sub">주식·ETF 전체</div>' : '') : '–'}</td>` : ''}<td class="n">${at && L && a.length ? Math.round((at.by[k] || 0) / L * 100) + '%' : '–'}</td><td>${a.length ? '' : skip ? `<span class="tag">해당 없음</span> <button class="btn small" data-act="skip" data-v="${esc(k)}">되돌리기</button>` : `<span class="tag watch">입력 필요</span> <button class="btn small" data-act="skip" data-v="${esc(k)}">해당 없음</button>`}</td></tr>`; }).join('')}</tbody></table></div>
      ${hasPa ? '<p class="sub">지금 모인 금액은 자산 화면에서 가져온 참고 값입니다. 매달 받는 돈이 아니라서 합계와 점수에는 넣지 않습니다. 주식·ETF에는 배당을 주지 않는 종목도 들어 있을 수 있습니다.</p>' : ''}
      ${S.pipes.length ? `<details open><summary>입력한 소득 ${S.pipes.length}개</summary><div class="scroll"><table><tbody>${S.pipes.map(p => `<tr><td>${p.kind}${p.name ? `<div class="sub">${esc(p.name)}</div>` : ''}</td><td>${esc(owner(p.owner))}</td><td class="n">월 ${won(p.monthly)}원</td><td>${span(p)}</td><td class="n"><button class="btn small" data-act="editpipe" data-v="${esc(p.id)}">고치기</button> <button class="btn small" data-act="delpipe" data-v="${esc(p.id)}">삭제</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}
      ${pipeForm(rc)}</section>
    <section><h2>기본 정보</h2>${rc.n ? `<p class="sub">최근 ${rc.n}개월 평균 지출은 월 ${won(rc.spend)}원, 그중 식비·주거·의료처럼 꼭 필요한 지출은 월 ${won(rc.must)}원입니다.${noFile.length ? ` ${esc(noFile.map(p => p.name).join(', '))} 내역이 없어 실제보다 적을 수 있습니다.` : ''}</p>` : ''}
      <form data-form="plan" class="row" style="align-items:end;margin-top:10px">${P.map(p => `<label class="f">${esc(p.name)} 태어난 해<input name="b_${p.id}" value="${p.birth || ''}" inputmode="numeric" size="6" placeholder="예: 1970"></label>`).join('')}
      ${[['living', '은퇴 후 한 달 생활비(원)', rc.spend], ['essential', '그중 꼭 필요한 금액(원)', rc.must], ['cash', '비상금(원)', 0]].map(([k, l, h]) => `<label class="f">${l}<input name="${k}" value="${S.plan[k] || ''}" inputmode="numeric" size="13" placeholder="${h > 0 ? '참고: ' + won(Math.ceil(h / 1e4) * 1e4) : ''}"></label>`).join('')}<button class="btn main">저장</button></form></section>
    ${r.years.length && S.pipes.length ? future(r) : ''}`;
  }
  function pipeForm(rc) {
    const e = S.pipes.find(p => p.id === ui.edit) || {}, k = e.kind || ui.kind || C.PIPES[0], work = k === C.WORK && rc.n ? S.people.map(p => [p, rc.work(p.id)]).filter(x => x[1] > 0) : [];
    return `<h3 style="margin-top:18px">${e.id ? '소득 고치기' : '소득 추가'}</h3><form data-form="pipe" class="row" style="align-items:end;margin-top:8px"><label class="f">소득원<select name="kind" data-kind>${C.PIPES.map(x => `<option${x === k ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="f">누구<select name="owner">${[...S.people.map(p => p.id), C.JOINT].map(o => `<option value="${o}"${o === (e.owner || (k === '주택연금' ? C.JOINT : 'p1')) ? ' selected' : ''}>${esc(owner(o))}</option>`).join('')}</select></label>
    <label class="f">한 달 금액(원)<input name="monthly" required inputmode="numeric" size="12" value="${e.monthly || ''}"></label><label class="f">받기 시작하는 나이<input name="start" required type="number" min="19" max="100" value="${e.start == null ? '' : e.start}" style="width:110px"></label>
    <label class="f">끝나는 나이<input name="end" type="number" min="19" max="120" value="${e.end == null ? '' : e.end}" placeholder="비우면 평생" style="width:130px"></label><label class="f">메모<input name="name" maxlength="40" size="12" value="${esc(e.name || '')}"></label>
    <button class="btn main">${e.id ? '고친 내용 저장' : '추가'}</button>${e.id ? '<button type="button" class="btn" data-act="editpipe" data-v="">취소</button>' : ''}</form>
    <p class="sub">${k} 금액 확인: ${HINT[k]}${work.length ? '. ' + work.map(([p, v]) => `${esc(p.name)} 월 ${won(v)}원`).join(', ') : ''}${k === '개인연금' && rc.pension > 0 ? `. 지금 월 ${won(rc.pension)}원씩 붓고 있습니다` : ''}${k === C.WORK || k === '주택연금' ? '' : '. 공동 소득의 나이는 첫 번째 사람 기준입니다'}</p>`;
  }
  function future(r) {
    const d = r.years, W = 1000, H = 290, X = 62, B = 34, T = 24, L = S.plan.living, max = Math.max(1, L, ...d.map(y => y.total)), pow = 10 ** Math.floor(Math.log10(max / 4)), st = [1, 2, 2.5, 5, 10].map(k => k * pow).find(k => k * 4 >= max), top = st * 4;
    const y = v => T + (H - T - B) * (1 - v / top), band = (W - X) / d.length, bw = Math.min(24, band - 2), used = C.PIPES.map((k, i) => [k, i]).filter(([k]) => S.pipes.some(p => p.kind === k)), me = S.people[0].name;
    return `<section><h2>나이별 소득</h2><p class="sub">${esc(me)} 나이 기준입니다. 점선은 목표 생활비입니다.</p><div class="legend">${used.map(([k, i]) => `<span><i style="background:var(--k${i})"></i>${k} <b>월 ${man(S.pipes.filter(p => p.kind === k).reduce((v, p) => v + p.monthly, 0))}원</b></span>`).join('')}</div>
    <div class="scroll"><svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:900px;display:block" role="img" aria-label="나이별 소득 누적 막대그래프. 아래 표에 구간별 값이 있습니다.">${[0, 1, 2, 3, 4].map(i => `<line x1="${X}" x2="${W}" y1="${y(st * i)}" y2="${y(st * i)}" stroke="var(--line)"/><text x="${X - 8}" y="${y(st * i) + 4}" text-anchor="end">${st * i ? man(st * i) : 0}</text>`).join('')}
    ${d.map((x, i) => { let v = 0; const c = X + band * (i + 0.5); return used.map(([k, j]) => { const a = x.by[k] || 0; if (!a) return ''; const y1 = y(v + a), h = y(v) - y1 - (v ? 2 : 0); v += a; return `<rect x="${c - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(1, h)}" fill="var(--k${j})"/>`; }).join('') + (x.age % 5 === 0 ? `<text x="${c}" y="${H - 12}" text-anchor="middle">${x.age}세</text>` : '') + `<rect class="hit" tabindex="0" x="${X + band * i}" y="0" width="${band}" height="${H - B}" data-tip="${esc(`${x.year}년, ${x.age}세\n${used.filter(([k]) => x.by[k]).map(([k]) => `${k} ${won(x.by[k])}원`).join('\n')}\n합계 ${won(x.total)}원${L ? `\n생활비와 차이 ${sign(x.gap)}원` : ''}`)}"/>`; }).join('')}
    ${r.segs.map(g => { const i = d.findIndex(x => x.age === g.from.age), n = g.to.age - g.from.age + 1; return i < 0 || n * band < 46 || !g.from.total ? '' : `<text class="v" x="${X + band * (i + n / 2)}" y="${y(g.from.total) - 6}" text-anchor="middle">${man(g.from.total)}</text>`; }).join('')}
    ${L ? `<line x1="${X}" x2="${W}" y1="${y(L)}" y2="${y(L)}" stroke="var(--sub)" stroke-width="1.5" stroke-dasharray="6 4" pointer-events="none"/><text x="${W}" y="${y(L) - 6}" text-anchor="end">생활비 ${man(L)}</text>` : ''}</svg></div>
    <div class="scroll"><table><thead><tr><th>${esc(me)} 나이</th><th>들어오는 소득</th><th class="n">월 합계</th><th class="n">생활비와 차이</th></tr></thead><tbody>${r.segs.map(g => `<tr><td style="white-space:nowrap">${g.from.age === g.to.age ? g.from.age : g.from.age + '~' + g.to.age}세</td><td>${Object.keys(g.from.by).join(', ') || '없음'}</td><td class="n">${won(g.from.total)}</td><td class="n ${L ? g.from.gap >= 0 ? 'plus' : 'minus' : ''}">${L ? sign(g.from.gap) : '–'}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  /* ---------- 올리기와 검수 ---------- */
  function upload() {
    if (up && up.step === 'map') return mapView();
    if (up && up.step === 'review') return reviewView();
    return `<section><h2>내역 올리기</h2><p>뱅크샐러드 zip 또는 엑셀, 카드사·은행 엑셀과 CSV를 읽습니다. 매달 1년 치를 올려도 새 내역만 추가합니다.</p>
    <form data-form="file" style="display:grid;gap:14px;margin-top:14px"><div class="row"><label class="f">누구의 내역인가요? (필수)<select name="person" data-who required><option value="">선택하세요</option>${S.people.map(p => `<option value="${p.id}">${esc(p.name)}${p.real ? ` (${esc(p.real)})` : ''}</option>`).join('')}<option value="new">새 사람 추가</option></select></label>
    <label class="f" id="realbox" hidden>통장 실명 (필수)<input name="real" maxlength="20" size="12" autocomplete="off"></label>
    <label class="f">zip 비밀번호 (있을 때만)<input type="password" name="pw" autocomplete="off"></label></div>
    <div class="drop"><p>파일을 여기에 끌어다 놓거나 선택하세요</p><input type="file" name="file" accept=".zip,.xlsx,.xls,.csv" aria-label="내역 파일" data-file></div><p id="fileinfo" role="status" hidden></p>
    <div><button class="btn main"${busy ? ' disabled' : ''}>${busy ? '읽는 중' : '읽고 검수하기'}</button></div></form><p class="sub">비밀번호는 저장하지 않습니다. 파일은 인터넷으로 보내지 않습니다.</p></section>
    ${S.files.length ? `<section><h2>올린 파일</h2><div class="scroll"><table><thead><tr><th>누구</th><th>내역 기간</th><th>파일</th><th>올린 날</th></tr></thead><tbody>${S.files.slice().reverse().slice(0, 12).map(f => `<tr><td>${esc(pname(f.person))}</td><td>${esc(f.from)} ~ ${esc(f.to)}</td><td>${esc(f.name)}</td><td>${esc(f.at)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section><h2>직접 입력</h2><p class="sub">파일에 없는 소득이나 현금 지출을 넣습니다.</p><form data-form="manual" class="row" style="align-items:end;margin-top:10px">
    <label class="f">사람<select name="person">${S.people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><label class="f">날짜<input type="date" name="date" required value="${today()}"></label>
    <label class="f">분류<select name="cat">${opts('근로소득')}</select></label><label class="f">내용<input name="merchant" required maxlength="60" size="14"></label><label class="f">금액(원)<input name="amount" required inputmode="numeric" size="10"></label>
    <label class="f">몇 달 반복<input type="number" name="n" min="1" max="24" value="1" style="width:90px"></label><button class="btn">추가</button></form></section>`;
  }
  function fileChosen() { // 파일 이름에서 사람과 기간을 읽어 채움
    const f = $('[data-file]').files[0], box = $('#fileinfo'), sel = $('[data-who]'); if (!f) return;
    const i = C.parseFileName(f.name), p = i.name && S.people.find(x => x.real && C.norm(x.real) === C.norm(i.name)); box.hidden = false;
    sel.value = p ? p.id : ''; whoChanged(); $('[name=real]').value = i.name;
    box.innerHTML = (p ? `파일 이름에서 <b>${esc(i.name)}</b>님의 내역으로 확인했습니다.` : i.name ? `<b>${esc(i.name)}</b>님은 처음입니다. 누구인지 위에서 골라 주세요.` : '파일 이름에 사람 이름이 없습니다. 누구의 내역인지 위에서 골라 주세요.') + (i.from ? ` 기간은 ${i.from} ~ ${i.to}입니다.` : ' 기간은 내역을 읽은 뒤 확인을 받겠습니다.');
  }
  function whoChanged() { const v = $('[data-who]').value, p = S.people.find(x => x.id === v), need = !!v && !(p && p.real), b = $('#realbox'); b.hidden = !need; b.querySelector('input').required = need; }
  const ERR = { NEED_PW: 'zip 비밀번호를 입력해 주세요.', WRONG_PW: '비밀번호가 맞지 않습니다. 다시 입력해 주세요.', AES: '이 zip의 암호 방식은 아직 열 수 없습니다. 압축을 푼 엑셀 파일을 올려 주세요.', BAD: '파일이 손상되었거나 zip 형식이 아닙니다.', BIG: '파일이 너무 큽니다.', NOFILE: 'zip 안에 엑셀 파일이 없습니다.', LOCKED: '엑셀 자체에 비밀번호가 걸려 있습니다. 엑셀에서 암호를 푼 복사본을 올려 주세요.' };
  function readBook(u) {
    if (u[0] === 0x50 || u[0] === 0xD0) return XLSX.read(u, { type: 'array', raw: true });
    let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { s = new TextDecoder('euc-kr').decode(u); }
    return XLSX.read(s.replace(/^\uFEFF/, ''), { type: 'string', raw: true });
  }
  async function readFile(f, person, pw, real) {
    const buf = await f.arrayBuffer(); let u = new Uint8Array(buf);
    if (/\.zip$/i.test(f.name)) { const e = Zip.list(buf).find(x => /\.(xlsx?|csv)$/i.test(x.name)); if (!e) throw { code: 'NOFILE' }; u = await Zip.read(buf, e, pw); }
    let wb; try { wb = readBook(u); } catch (e) { throw /password|encrypt/i.test(e && e.message) ? { code: 'LOCKED' } : e; }
    const before = JSON.stringify(S.people), info = C.parseFileName(f.name);
    if (person === 'new') { person = 'p' + newId(); S.people.push({ id: person, name: real, real }); } else if (real) S.people.find(p => p.id === person).real = real;
    const rows = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }), all = wb.SheetNames.map(rows);
    const bs = all.find(C.isBankSalad); up = { person, file: f.name, info, before };
    if (bs) { const st = all.find(r => r.some(x => x.includes('대출잔액'))); const r = C.readBankSalad(bs); return review({ ...r, src: 'bs', loans: C.readLoans(st || []), hasStatus: !!st, cash: C.readCash(st || []), worth: st ? C.readWorth(st) : null }); }
    let best = null; for (const r of all) { const d = C.detect(r); if (!best || d.score > best.d.score) best = { r, d }; }
    if (!best || !best.r.length) { S.people = JSON.parse(before); throw { code: 'BAD' }; }
    Object.assign(up, { step: 'map', rows: best.r, header: best.d.header, map: best.d.map });
  }
  function mapView() {
    const h = up.rows[up.header] || [], sel = (k, l, opt) => `<label class="f">${l}<select data-map="${k}">${opt ? '<option value="-1">없음</option>' : '<option value="-1">선택하세요</option>'}${h.map((c, i) => String(c).trim() ? `<option value="${i}"${up.map[k] === i ? ' selected' : ''}>${esc(String(c).slice(0, 30))}</option>` : '').join('')}</select></label>`;
    return `<section><h2>어느 칸인지 확인해 주세요</h2><p>${esc(up.file)} 파일을 ${esc(pname(up.person))}의 내역으로 읽습니다.</p><div class="row" style="margin:12px 0"><label class="f">제목 줄<select data-map="header">${up.rows.slice(0, 40).map((r, i) => `<option value="${i}"${i === up.header ? ' selected' : ''}>${i + 1}번째 줄</option>`).join('')}</select></label>${sel('date', '날짜')}${sel('merchant', '사용처')}${sel('amount', '쓴 금액')}${sel('category', '분류', 1)}${sel('status', '취소 표시', 1)}</div>
    <div class="scroll"><table><tbody>${up.rows.slice(up.header, up.header + 5).map((r, i) => `<tr>${h.map((_, j) => i ? `<td>${esc(nm(r[j]))}</td>` : `<th>${esc(r[j])}</th>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:14px"><button class="btn main" data-act="mapok">이대로 검수하기</button><button class="btn" data-act="cancelup">취소</button></div></section>`;
  }
  function review(r) {
    const { fresh, dups } = C.splitDuplicates(r.items, up.person, S.tx, r.src), dates = fresh.map(t => t.date).sort();
    const groups = C.buildReview(fresh, { rules: S.rules, people: S.people, person: up.person, loans: r.loans || [], fund: S.fund });
    // 카드사 파일을 올리면 '내역 없음'으로 잡아 둔 카드대금과 겹침
    const bills = r.src === 'card' && dates.length ? S.tx.filter(t => t.person === up.person && t.cat === C.NOCARD && C.dayDiff(t.date, dates[0]) >= 0 && C.dayDiff(t.date, dates[dates.length - 1]) <= 60) : [];
    const span = r.items.map(t => t.date).sort(), f = up.info;
    up = { ...up, step: 'review', from: f.from || span[0] || '', to: f.to || span[span.length - 1] || '', out: f.from ? r.items.filter(t => t.date < f.from || t.date > f.to).length : 0, src: r.src, groups, dups, unread: r.unread, deposits: r.deposits || 0, loans: r.loans || [], cash: r.cash || [], worth: r.worth, hasStatus: r.hasStatus, bills: bills.map(t => t.id), billsOn: true, open: {} };
  }
  const gname = g => esc(nm(g.merchant)) + (g.items.length > 1 ? ` <span class="sub">${g.items.length}건</span>` : '');
  function monthSums(g) { const m = {}; for (const t of g.items) { const k = t.date.slice(0, 7); m[k] = (m[k] || 0) + t.amount; } return Object.keys(m).sort().reverse().map(k => `${C.label(k)} <b>${sign(m[k])}원</b>`).join('<br>'); }
  function remember(g, i, al) {
    if (g.special) return ''; if (g.amtRule) return `<span class="sub">${won(C.amountOf(g.items[0]))}원일 때만</span>`;
    const pays = !al && C.canSplit(g), n = pays ? new Set(g.items.map(C.amountOf)).size : 0;
    return (g.byAmt ? '' : `<label><input type="checkbox" data-always="${i}"${g.always ? ' checked' : ''}> 다음부터 묻지 않기</label>`)
      + (n === 1 ? `<label style="display:block"><input type="checkbox" data-byamt="${i}"${g.byAmt ? ' checked' : ''}> ${won(C.amountOf(g.items[0]))}원일 때만 기억</label>` : n > 1 ? `<button class="btn small" data-act="gsplit" data-v="${i}" style="display:block;margin-top:4px">금액별로 나누기</button>` : '');
  }
  function reviewRow(g, i) {
    const al = C.aliasOf(S, g.merchant);
    return `<tr><td class="w"><button class="link" data-act="gopen" data-v="${i}" aria-expanded="${!!up.open[i]}">${gname(g)}</button></td><td class="n ${g.cat === C.EXCLUDE ? 'cnone' : g.total > 0 ? 'cin' : 'cout'}">${sign(g.total)}원</td><td class="w sub">${al ? '' : esc(g.from || '')}</td><td class="w"><select data-group="${i}" aria-label="${esc(nm(g.merchant))} 분류">${opts(g.cat, loanOpt(g.cat))}</select></td><td class="w sub">${esc(g.why)}</td><td class="w">${remember(g, i, al)}</td></tr>
    ${up.open[i] ? `<tr class="detail"><td colspan="6" class="w">${al ? monthSums(g) : g.items.slice(0, 60).map(t => `${esc(t.date)} ${esc(t.time.slice(0, 5))} ${esc(mask(t.merchant))} <b>${sign(t.amount)}원</b> ${esc(t.pay)}${t.memo ? ` (메모: ${esc(t.memo)})` : ''}`).join('<br>')}</td></tr>` : ''}`;
  }
  function reviewView() {
    const G = up.groups.map((g, i) => [g, i]), cnt = a => a.reduce((s, [g]) => s + g.items.length, 0);
    const ask = G.filter(([g]) => g.ask), big = ask.filter(([g]) => Math.abs(g.total) >= 30000), small = ask.filter(([g]) => Math.abs(g.total) < 30000), auto = G.filter(([g]) => !g.ask);
    const table = a => `<div class="scroll"><table class="rev"><thead><tr><th>사용처</th><th class="n">금액</th><th>파일의 분류</th><th>바꿀 분류</th><th>이유</th><th></th></tr></thead><tbody>${a.map(([g, i]) => reviewRow(g, i)).join('')}</tbody></table></div>`;
    if (!G.length) return `<section><h2>새로 추가할 내역이 없습니다</h2><p>${up.dups.length ? `파일의 ${won(up.dups.length)}건은 이미 저장되어 있습니다.` : '파일에서 읽을 수 있는 내역을 찾지 못했습니다.'}</p><button class="btn" data-act="${up.dups.length ? 'approve' : 'cancelup'}" style="margin-top:12px">확인</button></section>`;
    return `<section><h2>이렇게 정리할까요?</h2><p>${esc(pname(up.person))}의 새 내역 ${won(cnt(G))}건 가운데 ${won(cnt(auto))}건은 자동으로 분류했습니다. <b>아래 ${big.length + small.length}곳만 확인해 주세요.</b></p>
    <div class="row" style="align-items:end;margin:10px 0"><label class="f">내역 시작일<input type="date" data-span="from" value="${up.from}"></label><label class="f">내역 마지막 날<input type="date" data-span="to" value="${up.to}"></label><span class="sub">${up.info.from ? '파일 이름에서 읽은 기간입니다.' : '파일 이름에 기간이 없어 내역에서 찾았습니다. 맞는지 확인해 주세요.'}${up.out ? ` 이 기간을 벗어난 내역이 ${up.out}건 있습니다.` : ''}</span></div>
    <p class="sub">사용처를 누르면 날짜, 금액, 메모가 나옵니다.${up.dups.length ? ` 이미 저장된 ${won(up.dups.length)}건은 뺐습니다.` : ''}${up.deposits ? ` 입금 ${up.deposits}건은 읽지 않았습니다.` : ''}</p>
    ${up.bills.length ? `<div class="note" style="margin:12px 0"><label><input type="checkbox" data-bills${up.billsOn ? ' checked' : ''}> 이 카드 내역이 들어오므로, 전에 '${C.NOCARD}'으로 잡은 ${up.bills.length}건(${won(-S.tx.filter(t => up.bills.includes(t.id)).reduce((s, t) => s + t.amount, 0))}원)은 지출에서 뺍니다</label></div>` : ''}
    ${up.unread.length ? `<details><summary>읽지 못한 줄 ${up.unread.length}개</summary>${up.unread.slice(0, 30).map(u => `<p class="sub">${u.row}번째 줄: ${esc(nm(u.text))}</p>`).join('')}</details>` : ''}
    ${big.length ? table(big) : ''}${small.length ? `<details><summary>금액이 작은 곳 ${small.length}곳 (3만원 미만)</summary>${table(small)}</details>` : ''}${auto.length ? `<details><summary>자동으로 분류한 ${auto.length}곳 보기</summary>${table(auto)}</details>` : ''}
    <div class="bar row"><button class="btn main" data-act="approve">모두 승인하고 저장</button><button class="btn" data-act="cancelup">취소</button></div></section>`;
  }
  async function approve() {
    if (!up.from || !up.to || up.from > up.to) { toast('내역 기간을 확인해 주세요.'); return; }
    const old = S; S = JSON.parse(JSON.stringify(S));
    if (up.billsOn) for (const t of S.tx) if (up.bills.includes(t.id)) { t.cat = C.EXCLUDE; t.sub = ''; }
    const add = C.commit(up.groups, up.person, up.src, newId); S.tx.push(...add); C.learnFromReview(S.rules, up.groups);
    if (!(S.uploads[up.person] > up.to)) S.uploads[up.person] = up.to;
    S.files.push({ person: up.person, name: up.file, from: up.from, to: up.to, at: today() });
    if (up.hasStatus) S.cash = [...S.cash.filter(c => c.person !== up.person), ...up.cash.map(c => ({ ...c, person: up.person, date: up.to }))];
    if (up.worth && up.worth.items.length) S.worth = [...S.worth.filter(w => !(w.person === up.person && w.date === up.to)), { person: up.person, date: up.to, ...up.worth, debts: up.loans.map(l => ({ bank: l.bank, name: l.name, balance: l.balance })) }];
    if (up.hasStatus) S.loans = [...S.loans.filter(l => l.person !== up.person), ...up.loans.map(l => ({ ...l, person: up.person }))];
    if (!await save()) { S = old; return; }
    toast(`${won(add.length)}건을 저장했습니다. 설정에서 백업도 받아 두세요.`); up = null; view = 'home'; ui.period = null;
  }

  /* ---------- 전체 내역 ---------- */
  function filtered() {
    const q = C.norm(ui.q), lost = ui.lost && new Set(C.lostMoves(V()));
    return V().tx.filter(t => (!lost || lost.has(t)) && (!ui.person || t.person === ui.person) && (!ui.cat || C.catOf(t) === ui.cat) && (!ui.month || C.inPeriod(ui.month)(t.date)) && (!q || C.norm(t.merchant + t.memo + t.pay).includes(q))).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  }
  function listView() {
    const a = filtered(), used = new Set(V().tx.map(C.catOf)), months = [...new Set(V().tx.map(t => t.date.slice(0, 7)))].sort().reverse();
    return `<section><h2>전체 내역</h2><div class="row" style="margin:10px 0">${seg('person', [['', '모두'], ...S.people.map(p => [p.id, p.name])], ui.person)}
    <select data-ch="month" aria-label="월"><option value="">모든 기간</option>${ui.month && C.typeOf(ui.month) !== 'm' ? `<option value="${ui.month}" selected>${C.label(ui.month)}</option>` : ''}${months.map(m => `<option value="${m}"${m === ui.month ? ' selected' : ''}>${C.label(m)}</option>`).join('')}</select>
    <select data-ch="cat" aria-label="분류"><option value="">모든 분류</option>${[...Object.keys(C.G), C.INCHECK].filter(c => used.has(c)).map(c => `<option${c === ui.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <form data-form="search" class="row"><input name="q" type="search" placeholder="사용처, 메모 검색" value="${esc(ui.q)}" aria-label="검색"><button class="btn">찾기</button></form></div>
    ${ui.lost ? '<div class="note row between" style="margin-bottom:10px"><span>도착한 계좌의 기록이 없는 이동만 보고 있습니다. 어디로 보냈는지 기억나면 저축, 투자처럼 분류를 정해 주세요.</span><button class="btn small" data-act="alllist">전체 보기</button></div>' : ''}<p class="sub">${won(a.length)}건, 합계 ${sign(a.reduce((s, t) => s + t.amount, 0))}원. 분류를 바꾸면 이름만 볼지, 금액까지 볼지 골라서 기억합니다. <span class="cin">+ 들어온 돈</span>, <span class="cout">− 나간 돈</span>, <span class="cnone">회색은 합계에서 뺀 이동</span></p>
    <div class="scroll"><table><thead><tr><th>날짜</th><th>사람</th><th>내용</th><th class="n">금액</th><th>분류</th><th></th></tr></thead><tbody>${a.slice(0, ui.limit).map(t => `<tr><td style="white-space:nowrap">${esc(t.date)}</td><td>${esc(pname(t.person))}</td><td>${esc(mask(t.merchant))}<div class="sub">${esc([t.pay, t.memo].filter(Boolean).join(', '))}</div></td><td class="n ${C.G[t.cat] === 'none' ? 'cnone' : t.amount > 0 ? 'cin' : 'cout'}">${sign(t.amount)}</td><td><select data-tx="${esc(t.id)}" aria-label="분류">${opts(t.cat)}</select></td><td>${t.src === 'manual' ? `<button class="btn small" data-act="deltx" data-v="${esc(t.id)}">삭제</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">조건에 맞는 내역이 없습니다.</td></tr>'}</tbody></table></div>
    ${a.length > ui.limit ? '<button class="btn" data-act="more" style="margin-top:12px">더 보기</button>' : ''}</section>`;
  }
  // 여러 답 가운데 하나를 고르는 창. 닫으면 빈 값
  function choose(title, list) {
    return new Promise(ok => {
      const d = document.createElement('dialog'); d.setAttribute('aria-labelledby', 'choose-title');
      d.innerHTML = `<form method="dialog"><h2 id="choose-title">${esc(title)}</h2>${list.map(([v, a, b]) => `<button class="btn pick" value="${v}"><b>${esc(a)}</b><span class="sub">${esc(b)}</span></button>`).join('')}<button class="btn small" value="">취소</button></form>`;
      d.addEventListener('submit', e => e.stopPropagation()); // 아래 공통 submit 처리가 창 닫기를 막지 않게
      d.addEventListener('close', () => { d.remove(); ok(d.returnValue); }); document.body.append(d); d.showModal();
    });
  }
  async function changeTx(id, cat) {
    const L = V().tx, t = L.find(x => x.id === id), key = C.keyOf(t), near = L.filter(x => x !== t && x.cat === t.cat && !x.part && C.keyOf(x) === key && x.person === t.person && x.cat !== '대출이자');
    const own = x => !x.ids && Object.prototype.hasOwnProperty.call(S.rules, C.amtKeyOf(x)), pay = !t.ids, amt = C.amountOf(t), sameAmt = near.filter(x => C.amountOf(x) === amt), same = near.filter(x => !own(x) || C.amountOf(x) === amt);
    const no = [C.NOCARD, '대출이자', '대출원금'].includes(cat), past = n => n ? `저장된 다른 ${n}건도 바꾸고, ` : '';
    let how = 'name';
    if (pay || same.length) {
      how = await choose(`"${mask(t.merchant)}" ${won(amt)}원을 '${cat}'(으)로 바꿉니다. 어디까지 적용할까요?`, [
        ...(pay ? [['amt', `이름과 금액이 모두 같을 때만 (${won(amt)}원)`, past(sameAmt.length) + '앞으로도 이 금액이면 자동으로 분류합니다.']] : []),
        ['name', '이름이 같으면 금액과 상관없이 모두', past(same.length) + (no || cat === C.EXCLUDE ? '앞으로 올리는 내역에는 적용하지 않습니다.' : '앞으로도 이 분류를 제안합니다.')],
        ['one', '이번 한 건만', '기억하지 않습니다.']]);
      if (!how) return;
    }
    const ids = new Set([t, ...(how === 'amt' ? sameAmt : how === 'name' ? same : [])].flatMap(x => x.ids || [x.id])), hit = S.tx.filter(x => ids.has(x.id)), keys = new Map(hit.map(x => [C.keyOf(x), x.merchant]));
    for (const x of hit) { x.cat = cat; x.sub = ''; }
    const keep = how === 'amt' || (how === 'name' && !no && cat !== C.EXCLUDE);
    if (how === 'name' && !t.ids) delete S.rules[C.amtKeyOf(t)]; // 금액 규칙이 남아 있으면 이름 규칙이 가려짐
    if (how === 'amt') C.learnAmount(S.rules, t, cat); else if (keep) for (const [k, n] of keys) C.learn(S.rules, k, n, cat);
    if (await save()) toast(keep ? `${won(hit.length)}건을 바꾸고 기억했습니다.` : `${won(hit.length)}건을 바꿨습니다.`);
  }

  async function changeRule(key, cat) {
    const r = S.rules[key], old = C.ruleTxs(S, key, cat); r.cat = cat; r.streak = 1; r.always = r.amount != null;
    const all = old.length > 0 && confirm(`이미 저장된 "${nm(r.name)}" 내역 ${old.length}건도 '${cat}'(으)로 바꿀까요? 통계도 함께 바뀝니다.\n\n취소를 누르면 앞으로 올리는 내역에만 적용합니다.`);
    if (all) for (const t of old) { t.cat = cat; t.sub = ''; }
    if (await save()) toast(all ? `지난 내역 ${old.length}건과 통계까지 바꿨습니다.` : '앞으로 올리는 내역부터 이 분류를 씁니다.');
  }

  /* ---------- 기억, 설정 ---------- */
  function rulesView() {
    const r = Object.entries(S.rules).sort((a, b) => a[1].name.localeCompare(b[1].name));
    return `<section><h2>줄이고 싶은 지출</h2><p class="sub">이름이 들어간 지출을 모아 월, 연 합계를 보여 주고 한도를 넘으면 알려 드립니다.</p>
    <div class="scroll"><table><tbody>${V().watch.map((w, i) => `<tr><td>${esc(w.name)}</td><td><label class="row sub">한 달 한도(원)<input data-limit="${i}" value="${w.limit || ''}" inputmode="numeric" size="9" placeholder="없음"></label></td><td class="n"><button class="btn small" data-act="delwatch" data-v="${i}">삭제</button></td></tr>`).join('')}</tbody></table></div>
    <form data-form="watch" class="row" style="margin-top:10px"><input name="name" required maxlength="40" placeholder="사용처 이름" aria-label="사용처 이름"><input name="limit" inputmode="numeric" size="12" placeholder="한 달 한도" aria-label="한 달 한도"><button class="btn">추가</button></form></section>
    <section><h2>기억한 분류 ${r.length}곳</h2><p class="sub">같은 답을 ${C.AUTO_AFTER}번 하면 묻지 않고 자동으로 분류합니다. 금액이 적힌 줄은 이름과 금액이 모두 같을 때만 쓰고, 이름만 보는 줄보다 먼저 적용합니다.</p><div class="scroll"><table><thead><tr><th>사용처</th><th>분류</th><th>상태</th><th></th></tr></thead><tbody>${r.map(([k, x]) => `<tr><td>${esc(nm(x.name))}${x.amount != null ? ` <b>${won(x.amount)}원일 때만</b>` : ''}${k.split('|₩')[0].endsWith('+') ? ' <span class="sub">들어온 돈</span>' : ''}</td><td><select data-rule="${esc(k)}" aria-label="분류">${opts(x.cat, loanOpt(x.cat))}</select></td><td>${x.always || x.streak >= C.AUTO_AFTER ? '자동' : `물어봄 (${x.streak}/${C.AUTO_AFTER})`}</td><td class="n"><button class="btn small" data-act="delrule" data-v="${esc(k)}">잊기</button></td></tr>`).join('') || '<tr><td colspan="4">내역을 올리고 승인하면 여기에 쌓입니다.</td></tr>'}</tbody></table></div></section>`;
  }
  function settings() {
    return `<section><h2>사람</h2><p class="sub">통장에 찍히는 실명을 적으면 부부간 이체를 알아봅니다.</p><form data-form="people" style="display:grid;gap:10px;margin-top:10px">${S.people.map(p => `<div class="row"><label class="f">부르는 이름<input name="n_${p.id}" value="${esc(p.name)}" required maxlength="12" size="10"></label><label class="f">통장 실명<input name="r_${p.id}" value="${esc(p.real || '')}" maxlength="20" size="12" autocomplete="off"></label></div>`).join('')}<div class="row"><button class="btn main">이름 저장</button><button type="button" class="btn" data-act="addperson">사람 추가</button></div></form></section>
    <section><h2>백업</h2><p>브라우저 기록을 지우거나 컴퓨터를 바꾸면 자료가 사라집니다. 내역을 올린 뒤에는 백업 파일을 받아 자료 폴더에 넣어 두세요. 휴대폰으로 옮길 때도 이 파일을 씁니다.</p>
      <form data-form="backup" class="row" style="align-items:end;margin-top:12px"><label class="f">백업 비밀번호 (10자 이상)<input type="password" name="pw" minlength="10" required autocomplete="new-password"></label><label class="f">한 번 더<input type="password" name="pw2" required autocomplete="new-password"></label><button class="btn main">백업 파일 받기</button></form>
      <p class="sub">비밀번호는 어디에도 저장하지 않습니다. 잊으면 백업을 열 수 없으니 따로 적어 두세요.</p>
      ${ui.enc ? '<form data-form="unlock" class="note row" style="align-items:end;margin-top:12px"><label class="f">불러올 백업의 비밀번호<input type="password" name="pw" required autocomplete="off"></label><button class="btn main">열기</button><button type="button" class="btn" data-act="noenc">취소</button></form>' : ''}<div class="row" style="margin-top:12px"><label class="btn">백업·설정 파일 불러오기<input type="file" accept=".json" data-restore hidden></label></div></section>
    ${installView()}
    ${demo ? '' : `<section><h2>예시와 초기화</h2><div class="row"><button class="btn" data-act="demo">예시 화면 보기</button><button class="btn" data-act="wipe">저장된 자료 모두 지우기</button></div></section>`}`;
  }
  const web = /^https?:$/.test(location.protocol), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; let installer = null;
  function installView() {
    if (!web || standalone) return '';
    return `<section><h2>앱으로 설치</h2>${installer ? '<p>홈 화면이나 바탕화면에서 바로 열 수 있습니다.</p><button class="btn main" data-act="install" style="margin-top:10px">설치하기</button>' : '<p>아이폰: 사파리에서 공유 버튼을 누르고 <b>홈 화면에 추가</b>를 고르세요.</p><p>갤럭시: 크롬 메뉴에서 <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 고르세요.</p>'}<p class="sub">설치한 뒤 홈 화면의 앱을 열고 백업 파일을 불러오세요. 아이폰은 사파리와 설치한 앱의 자료가 따로 저장됩니다.</p></section>`;
  }
  function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); }
  function excel() {
    vc = null;
    const s = C.summarize(V(), ui.period, ui.person), P = S.people, book = [], who = ui.person ? pname(ui.person) : '부부 합산';
    const add = (n, rows, w) => book.push(Xls.auto(n, rows.map(r => r.map(c => c == null ? '' : c)), w));
    const P1 = (a, b) => b > 0 ? pct(a, b).replace('%', '').replace('−', '-').replace(/,/g, '') + '%' : '';
    add('요약', [[`${C.label(ui.period)} ${who}`], [], ['구분', '금액(원)'], ['총수입', s.income], ['총지출', s.spend], ['플러스/마이너스', s.net], ['이동한 돈', s.moves], ['최종 남은 돈', s.rest], [], ['이동한 돈의 내용'], ['저축·투자', s.save], ['대출 원금', s.debt], ['부부간 이체', s.spouse], ['내 다른 계좌로 보낸 돈', s.moved], ['용도 확인 전 이체', s.unknown]].map((r, i) => i === 2 ? [...r, '수입 대비'] : r.length > 1 ? [...r, P1(r[1], s.income)] : r), [24, 18, 14]);
    const byP = (rows, k) => [['항목', ...P.map(p => p.name), '합계', '비중'], ...rows.map(r => [r.cat, ...P.map(p => r.by[p.id] || 0), r.total, P1(r.total, s[k])]), ['합계', ...P.map(p => (s.by[p.id] || {})[k] || 0), s[k], P1(s[k], s[k])]];
    add('수입', byP(s.incomeRows, 'income'), [18, 15, 15, 15, 10]);
    const sp = byP(s.rows, 'spend'); sp[0].push('한 달 평균', '평소', '차이', '판단'); s.rows.forEach((r, i) => sp[i + 1].push(r.avg, r.base, r.diff, r.top ? '절약 1순위' : VERDICT[r.verdict][1])); add('지출 분류', sp, [18, 15, 15, 15, 10, 15, 15, 15, 18]);
    for (const [t, n] of [['m', '월별'], ['q', '분기별'], ['y', '연별']]) {
      const ps = C.allPeriods(V(), t).map(p => [p, C.summarize(V(), p, ui.person)]), cats = C.GROUPS.spend.filter(c => ps.some(([, x]) => x.rows.some(r => r.cat === c)));
      add(n, [['기간', '수입', '지출', '지출 비율', '플러스/마이너스', '이동한 돈', '최종 남은 돈', '저축·투자', '저축 비율', ...cats], ...ps.map(([p, x]) => [C.label(p), x.income, x.spend, P1(x.spend, x.income), x.net, x.moves, x.rest, x.save, P1(x.save, x.income), ...cats.map(c => (x.rows.find(r => r.cat === c) || { total: 0 }).total)])], [24, 14, 14, 12, 16, 14, 14, 14, 12, ...cats.map(() => 13)]);
    }
    const wn = C.worthNow(V(), ui.person);
    if (wn) add('자산', [[`${wn.date} 파일 기준`], [], ['총자산', wn.assets], ['대출', wn.debt], ['순자산', wn.net], [], ['종류', '이름', '금액', '총자산 중'], ...wn.rows.flatMap(r => r.list.map(i => [r.cls, i.name, i.value, P1(i.value, wn.assets)])), [], ['종목', '증권사', '산 금액', '지금 금액', '손익', '수익률'], ...wn.invest.map(x => [x.name, x.broker, x.cost, x.value, x.value - x.cost, P1(x.value - x.cost, x.cost)])], [24, 24, 16, 16, 16, 10]);
    const iv = C.investStats(V(), ui.person);
    if (iv) add('증권사별 손익', [['증권사', '산 금액', '지금 금액', '손익', '수익률', ...(iv.prevDate ? [`${iv.prevDate} 파일보다`] : [])], ...[...iv.brokers, { ...iv, broker: '합계' }].map(b => [b.broker || '증권사 표시 없음', b.cost, b.value, b.gain, P1(b.gain, b.cost), ...(iv.prevDate ? [b.delta] : [])])], [20, 16, 16, 16, 10, 22]);
    const ln = C.loanStats(V(), ui.period, ui.person);
    if (ln.any) add('대출 상환', [['기간', '낸 이자', '갚은 원금', '합계', '횟수'], [C.label(ui.period), ln.period.interest, ln.period.principal, ln.period.total, ln.period.n], [], ...ln.years.map(x => [x.y + '년', x.interest, x.principal, x.total, x.n]), ['올린 내역 전체', ln.all.interest, ln.all.principal, ln.all.total, ln.all.n]], [20, 14, 14, 14, 8]);
    const pl = C.planSummary(S, +today().slice(0, 4));
    if (S.pipes.length) add('은퇴 준비', [...(pl.score == null ? [] : [[pl.missing.length ? '임시 점수' : '통합 점수', pl.score], ...pl.parts.map(p => [`${p.name} (${p.max}점 만점)`, p.score]), []]), ['소득원', '누구', '월 금액', '시작 나이', '끝 나이', '메모'], ...S.pipes.map(p => [p.kind, owner(p.owner), p.monthly, p.start, p.end == null ? '평생' : p.end, p.name]), [], [`${S.people[0].name} 나이`, '소득', '월 합계', '생활비와 차이'], ...pl.segs.map(g => [`${g.from.age}~${g.to.age}세`, Object.keys(g.from.by).join(', '), g.from.total, S.plan.living ? g.from.gap : ''])], [24, 30, 14, 14, 12, 20]);
    add('상세 내역', [['날짜', '시간', '사람', '내용', '금액', '묶음', '분류', '세부', '결제수단', '메모'], ...s.txs.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, t.time, pname(t.person), mask(t.merchant), t.amount, C.GROUP_NAMES[C.groupOf(t)], C.catOf(t), t.sub, t.pay, t.memo])], [12, 10, 8, 30, 14, 12, 18, 14, 24, 20]);
    book[book.length - 1].filter = 1; return saveXls(`은퇴자금_${C.label(ui.period).replace(/ /g, '')}_${who.replace(/ /g, '')}.xlsx`, book);
  }
  async function restore(f) {
    let j; try { j = JSON.parse(await f.text()); } catch { return toast('읽을 수 없는 파일입니다.'); }
    if (j && j.kind === Lock.KIND) { ui.enc = j; render(); $('[data-form=unlock] input').focus(); return; }
    return applyBackup(j);
  }
  async function applyBackup(j) {
    if (j && j.kind === 'setup') { // 이름·미리 정한 분류만 더하고 내역은 건드리지 않음
      const n = JSON.parse(JSON.stringify(S));
      (j.people || []).forEach((p, i) => { if (n.people[i]) Object.assign(n.people[i], { name: String(p.name), real: String(p.real || '') }); });
      for (const k in j.rules || {}) if (!Object.prototype.hasOwnProperty.call(n.rules, k)) n.rules[k] = j.rules[k];
      for (const w of j.watch || []) if (!n.watch.some(x => x.name === w.name)) n.watch.push(w);
      for (const x of j.alias || []) { // 바꿔 부를 이름은 설정 파일로만 정함. 이름을 비우면 원래대로
        n.alias = n.alias.filter(y => C.norm(y.match) !== C.norm(x.match)); if (x.name) n.alias.push({ match: String(x.match), name: String(x.name) });
      }
      if (j.fund) { // 이름이 바뀌었으면(was) 직접 고른 '누구 몫'도 새 이름으로 옮김
        const as = n.fund ? n.fund.assign : {}, M = j.fund.members || []; for (const k in as) { const m = M.find(x => x.was === as[k]); if (m) as[k] = m.name; else if (as[k] && !M.some(x => x.name === as[k])) delete as[k]; }
        n.fund = { assign: as, ...j.fund, person: n.people[0].id };
      }
      if (!C.validState(n)) return toast('설정 파일의 내용이 올바르지 않습니다.');
      S = n; if (await save()) toast('설정 파일을 적용했습니다.'); return render();
    }
    C.upgrade(j); if (!C.validState(j)) return toast('이 앱의 백업 파일이 아니거나 내용이 손상되었습니다.');
    if (S.tx.length && !confirm(`지금 저장된 ${won(S.tx.length)}건을 백업 파일의 ${won(j.tx.length)}건으로 바꿀까요?`)) return;
    for (const x of S.alias) if (!j.alias.some(y => C.norm(y.match) === C.norm(x.match))) j.alias.push(x); // 옛 백업을 불러와도 숨긴 이름이 다시 나오지 않게
    if (!j.fund && S.fund && j.people.some(p => p.id === S.fund.person)) j.fund = S.fund;
    S = j; ui.period = null; if (await save()) toast('백업을 불러왔습니다.'); render();
  }

  /* ---------- 화면 ---------- */
  const VIEWS = { home: ['요약', home], worth: ['자산', worthView], fund: ['가족 통장', fundView], fixed: ['고정비', fixedView], what: ['만약에', whatView], plan: ['은퇴 준비', planView], upload: ['내역 올리기', upload], list: ['전체 내역', listView], rules: ['분류 기억', rulesView], settings: ['설정·백업', settings] };
  function render(top) {
    vc = null; if (view === 'fund' && !S.fund) view = 'home';
    $('#nav').innerHTML = Object.entries(VIEWS).filter(([k]) => k !== 'fund' || S.fund).map(([k, v]) => `<button data-act="view" data-v="${k}"${k === view ? ' aria-current="page"' : ''}>${esc(k === 'fund' ? S.fund.name : v[0])}</button>`).join('');
    $('#banner').innerHTML = demo ? '<div class="note row">지금 보이는 숫자는 모두 가짜 예시입니다. <button class="btn small" data-act="real">내 자료로 돌아가기</button></div>' : '';
    $('#main').innerHTML = VIEWS[view][1](); $('#tip').hidden = true;
    for (const x of document.querySelectorAll('.scroll.end')) x.scrollLeft = x.scrollWidth; // 좁은 화면에서는 최근 달부터 보이게
    const n = $('#nav'), c = n.querySelector('[aria-current]'); if (c) n.scrollLeft = c.offsetLeft - n.offsetLeft - 40; if (top) scrollTo(0, 0);
  }
  const num = v => { const n = C.parseAmount(v); return n == null ? null : Math.abs(n); };
  const ACT = {
    view: v => { view = v; ui.lost = false; render(true); }, seelost: () => { ui.lost = true; ui.cat = ''; ui.q = ''; ui.month = ui.period; view = 'list'; render(true); }, alllist: () => { ui.lost = false; ui.month = ''; render(); }, mv: v => { ui.mv = ui.mv === v ? '' : v; render(); }, sum: v => { ui.sum = ui.sum === v ? '' : v; ui.sumcat = ''; render(); }, sumcat: v => { ui.sumcat = ui.sumcat === v ? '' : v; render(); }, pick: v => { ui.pick = ui.pick === v ? '' : v; render(); }, type: v => { if (v === 'c') { if (ui.type !== 'c') { const m = C.monthsOf(ui.period); ui.period = `${m[0]}-01~${C.addDays(C.addMonths(m[m.length - 1], 1) + '-01', -1)}`; ui.type = 'c'; } return render(); } const last = ui.period ? C.monthsOf(ui.period).filter(m => S.tx.some(t => t.date.startsWith(m))).pop() || C.monthsOf(ui.period)[0] : C.defaultMonth(V()); ui.type = v; ui.period = C.toPeriod(last, v); render(); },
    person: v => { ui.person = v; render(); }, move: v => { ui.period = C.shift(ui.period, +v); render(); }, rows: () => { ui.rows = !ui.rows; render(); }, open: v => { ui.open = ui.open === v ? null : v; render(); },
    seecat: v => { ui.cat = v; ui.month = ui.period; ui.q = ''; ui.limit = 200; view = 'list'; render(true); }, more: () => { ui.limit += 300; render(); },
    skip: async v => { const k = S.plan.skip; S.plan.skip = k.includes(v) ? k.filter(x => x !== v) : [...k, v]; await save(); render(); },
    editpipe: v => { ui.edit = v; ui.kind = ''; render(); const f = $('[data-form=pipe] [name=monthly]'); if (v && f) f.focus(); },
    delpipe: async v => { if (confirm('이 소득을 삭제할까요?')) { S.pipes = S.pipes.filter(p => p.id !== v); await save(); render(); } },
    copybrief: () => copyText($('#brief').textContent, '복사했습니다. 카톡 대화창에 붙여 넣으세요.'), copywhat: () => copyText(whatText(), '복사했습니다. 물어볼 곳에 붙여 넣으세요.'),
    fixoff: async v => { S.fixed.off.push(v); await save(); render(); }, fixon: async v => { S.fixed.off = S.fixed.off.filter(x => x !== v); await save(); render(); }, fixdel: async v => { S.fixed.add = S.fixed.add.filter(x => x.id !== v); await save(); render(); },
    fundxls: fundExcel, excel, mapok: () => { if (up.map.date < 0 || up.map.merchant < 0 || up.map.amount < 0) return toast('날짜, 사용처, 쓴 금액 칸을 골라 주세요.'); const x = C.extract(up.rows, up.header, up.map); review({ items: C.fromGeneric(x), unread: x.unread, deposits: x.deposits, src: 'card' }); render(true); },
    cancelup: () => { if (up) S.people = JSON.parse(up.before); up = null; render(true); }, gopen: v => { up.open[v] = !up.open[v]; keepOpen(render); },
    gsplit: v => { const n = C.splitByAmount(up.groups[+v]); up.groups.splice(+v, 1, ...n); up.open = {}; keepOpen(render); },
    approve: async () => { await approve(); render(true); },
    deltx: async v => { if (confirm('이 내역을 삭제할까요?')) { S.tx = S.tx.filter(t => t.id !== v); await save(); render(); } },
    delrule: async v => { delete S.rules[v]; await save(); render(); }, delwatch: async v => { S.watch.splice(+v, 1); await save(); render(); },
    addperson: async () => { S.people.push({ id: 'p' + newId(), name: '가족' + (S.people.length + 1), real: '' }); await save(); render(); },
    noenc: () => { ui.enc = null; render(); }, install: async () => { const i = installer; installer = null; if (i) await i.prompt(); render(); },
    demo: async () => { demo = true; S = makeSample(); up = null; ui.period = null; ui.person = ''; view = 'home'; render(true); },
    real: async () => { demo = false; S = await load(); up = null; ui.period = null; ui.person = ''; view = 'home'; render(true); },
    wipe: async () => { if (confirm('저장된 내역과 분류 기억을 모두 지울까요? 백업 파일이 없으면 되돌릴 수 없습니다.')) { S = C.empty(); await save(); ui.period = null; render(); } }
  };
  function keepOpen(f) { const o = [...document.querySelectorAll('#main details')].map(d => d.open); f(); document.querySelectorAll('#main details').forEach((d, i) => d.open = !!o[i]); }
  addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act](b.dataset.v); });
  addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('path[data-act]')) { e.preventDefault(); const v = e.target.dataset.v; ACT.pick(v); const n = [...document.querySelectorAll('path[data-act]')].find(x => x.dataset.v === v); if (n) n.focus(); } });
  addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    if ('file' in d) fileChosen();
    else if ('who' in d) whoChanged();
    else if (d.cus) { const p = ui.period.split('~'); p[+d.cus] = t.value; if (!t.value || p[0] > p[1]) { toast('시작일이 마지막 날보다 늦지 않게 골라 주세요.'); render(); } else { ui.period = p.join('~'); render(); } }
    else if (d.span) up[d.span] = t.value;
    else if ('kind' in d) { if (!ui.edit) { const f = new FormData(t.form); ui.kind = t.value; render(); for (const k of ['monthly', 'start', 'end', 'name']) $(`[data-form=pipe] [name=${k}]`).value = f.get(k); } }
    else if (d.ch) { ui[d.ch] = t.value; ui.limit = 200; render(); }
    else if (d.map) { if (d.map === 'header') { up.header = +t.value; up.map = C.detect([up.rows[up.header]]).map; } else up.map[d.map] = +t.value; render(); }
    else if (d.fund) { S.fund.assign[d.fund] = t.value; if (await save()) toast('바꿨습니다.'); keepOpen(render); }
    else if (d.group) { const g = up.groups[+d.group]; g.cat = t.value; if (g.split && !g.byAmt) { g.byAmt = true; keepOpen(render); } }
    else if (d.byamt) { up.groups[+d.byamt].byAmt = t.checked; keepOpen(render); }
    else if (d.always) up.groups[+d.always].always = t.checked;
    else if ('bills' in d) up.billsOn = t.checked;
    else if (d.what) { S.what[d.what] = d.what === 'extra' ? t.checked : d.what === 'sev' ? num(t.value) || 0 : t.value; await save(); render(); }
    else if (d.cut) { S.what.cuts = { ...whatOpt().cuts, [d.cut]: Number(t.value) }; await save(); render(); }
    else if (d.tx) { await changeTx(d.tx, t.value); render(); }
    else if (d.rule) { await changeRule(d.rule, t.value); render(); }
    else if (d.limit) { S.watch[+d.limit].limit = num(t.value) || 0; if (await save()) toast('한도를 저장했습니다.'); }
    else if ('restore' in d && t.files[0]) restore(t.files[0]);
  });
  addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), k = f.dataset.form;
    if (k === 'file') {
      if (!v.file || !v.file.size) return toast('파일을 선택해 주세요.');
      const real = (v.real || '').trim(), who = S.people.find(p => p.id === v.person), fn = C.parseFileName(v.file.name).name; if (!v.person || (!(who && who.real) && !real)) return toast('누구의 내역인지와 통장 실명을 입력해 주세요.');
      if (fn && C.norm(fn) !== C.norm(who && who.real || real)) return toast(`파일은 ${fn}님의 것인데 ${who && who.real || real}님을 골랐습니다. 사람을 다시 확인해 주세요.`, 7000);
      if (!(who && who.real) && S.people.some(p => p !== who && p.real && C.norm(p.real) === C.norm(real))) return toast('이미 등록된 이름입니다. 목록에서 그 사람을 골라 주세요.');
      if (busy) return; busy = true; const b = f.querySelector('button'); b.disabled = true; b.textContent = '읽는 중';
      try { await readFile(v.file, v.person, v.pw, who && who.real ? '' : real); busy = false; render(true); }
      catch (x) { up = null; busy = false; b.disabled = false; b.textContent = '읽고 검수하기'; toast(ERR[x && x.code] || '파일을 읽지 못했습니다. 뱅크샐러드 zip이나 엑셀 파일인지 확인해 주세요.', 7000); }
    } else if (k === 'manual') {
      const a = num(v.amount), n = Math.min(24, Math.max(1, +v.n || 1)); if (!a) return toast('금액을 숫자로 입력해 주세요.');
      for (let i = 0; i < n; i++) { const m = C.addMonths(v.date.slice(0, 7), i), last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), amt = C.G[v.cat] === 'income' ? a : -a;
        S.tx.push({ id: newId(), person: v.person, date: `${m}-${String(Math.min(+v.date.slice(8), last)).padStart(2, '0')}`, time: '', merchant: v.merchant.trim(), amount: amt, raw: amt, cat: v.cat, sub: '', pay: '직접 입력', memo: '', src: 'manual', ty: '' }); }
      ui.period = null; if (await save()) toast(n > 1 ? `${n}달 치를 추가했습니다.` : '추가했습니다.'); render();
    } else if (k === 'backup') {
      if (v.pw.length < 10) return toast('비밀번호를 10자 이상으로 정해 주세요.'); if (v.pw !== v.pw2) return toast('두 비밀번호가 다릅니다.');
      try { download(`은퇴자금_백업_${today()}.json`, new Blob([JSON.stringify(await Lock.seal(JSON.stringify(S), v.pw))], { type: 'application/json' })); f.reset(); toast('암호를 건 백업 파일을 만들었습니다.'); }
      catch (x) { toast('백업을 만들지 못했습니다. 크롬이나 엣지의 최신 버전에서 다시 해 주세요.'); }
    } else if (k === 'unlock') {
      let j; try { j = JSON.parse(await Lock.open(ui.enc, v.pw)); } catch (x) { return toast('비밀번호가 맞지 않거나 파일이 손상되었습니다.'); }
      ui.enc = null; await applyBackup(j); render();
    } else if (k === 'pipe') {
      const m = num(v.monthly), st = +v.start, en = v.end === '' ? null : +v.end; if (!m) return toast('한 달 금액을 숫자로 입력해 주세요.'); if (en != null && en < st) return toast('끝나는 나이가 시작 나이보다 빠릅니다.');
      const p = { id: ui.edit || newId(), kind: v.kind, owner: v.owner, name: v.name.trim(), monthly: m, start: st, end: en }, i = S.pipes.findIndex(x => x.id === p.id);
      if (i >= 0) S.pipes[i] = p; else S.pipes.push(p); S.plan.skip = S.plan.skip.filter(x => x !== v.kind); ui.edit = ''; if (await save()) toast('저장했습니다.'); render();
    } else if (k === 'plan') {
      const y = +today().slice(0, 4); for (const p of S.people) { const b = v['b_' + p.id].trim(); if (b && !(+b >= 1920 && +b <= y - 10 && Number.isInteger(+b))) return toast('태어난 해를 1970처럼 네 자리로 입력해 주세요.'); }
      for (const p of S.people) p.birth = +v['b_' + p.id] || null; for (const q of ['living', 'essential', 'cash']) S.plan[q] = num(v[q]) || 0; if (await save()) toast('저장했습니다.'); render();
    } else if (k === 'search') { ui.q = v.q; ui.limit = 200; render(); }
    else if (k === 'watch') { if (!C.norm(v.name)) return; S.watch.push({ name: v.name.trim(), limit: num(v.limit) || 0 }); await save(); render(); }
    else if (k === 'fixed') { const a = num(v.amount); if (!a) return toast('금액을 숫자로 입력해 주세요.'); S.fixed.add.push({ id: 'm' + newId(), name: v.name.trim() || v.kind, kind: v.kind, amount: a, person: v.person }); if (await save()) toast('추가했습니다.'); render(); }
    else if (k === 'fund') {
      const split = x => x.split(',').map(y => y.trim()).filter(Boolean), members = [], due = num(v.due), n = JSON.parse(JSON.stringify(S));
      for (let i = 0; v['n' + i] !== undefined; i++) if (v['n' + i].trim()) members.push({ name: v['n' + i].trim(), keys: split(v['k' + i]), premiums: split(v['p' + i]).map(x => { const i = x.indexOf('='), [q, z] = x.slice(i + 1).split(':'); return { ...(i > 0 ? { name: x.slice(0, i).trim() } : {}), match: q.trim(), amount: num(z) || 0, ...(old => old && old.info ? { info: old.info } : {})(S.fund.members.flatMap(m => m.premiums).find(p => p.match === q.trim() && p.amount === (num(z) || 0))) }; }) });
      S.fund.members.forEach((m, i) => { const to = (v['n' + i] || '').trim(); if (to && to !== m.name) for (const q in n.fund.assign) if (S.fund.assign[q] === m.name) n.fund.assign[q] = to; });
      Object.assign(n.fund, { start: v.start, due, members }); if (!C.validState(n)) return toast('시작한 달, 금액, 이름을 확인해 주세요. 같은 이름은 두 번 쓸 수 없습니다.');
      S = n; if (await save()) toast('저장했습니다.'); render();
    } else if (k === 'people') { for (const p of S.people) { p.name = v['n_' + p.id].trim() || p.name; p.real = v['r_' + p.id].trim(); } if (await save()) toast('이름을 저장했습니다.'); render(); }
  });
  const tip = e => { const h = e.target.closest && e.target.closest('[data-tip]'), t = $('#tip'); if (!h) return void (t.hidden = true); t.textContent = h.dataset.tip; t.hidden = false; const r = h.getBoundingClientRect(); t.style.left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px'; t.style.top = Math.max(8, r.top - 4) + 'px'; };
  addEventListener('pointerover', tip); addEventListener('focusin', tip);
  addEventListener('dragover', e => { e.preventDefault(); const d = $('.drop'); if (d) d.classList.add('on'); });
  addEventListener('drop', e => { e.preventDefault(); const i = $('.drop input'), d = $('.drop'); if (d) d.classList.remove('on'); if (i && e.dataTransfer.files.length) { i.files = e.dataTransfer.files; fileChosen(); } });
  addEventListener('dragleave', () => { const d = $('.drop'); if (d) d.classList.remove('on'); });
  if (web) {
    const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
    if (navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (view === 'settings' && !document.activeElement.closest('form')) render(); });
  }
  async function load() { try { const s = await dbDo('readonly', s => s.get('real')); C.upgrade(s); if (s && !C.validState(s)) { toast('저장된 자료를 읽지 못했습니다. 백업 파일을 불러와 주세요.', 9000); return C.empty(); } return s || C.empty(); } catch (e) { toast('이 브라우저에서는 저장할 수 없습니다. 크롬이나 엣지에서 열어 주세요.', 9000); return C.empty(); } }
  load().then(s => { S = s; render(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); });
})();
