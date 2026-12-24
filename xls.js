/* 색, 선, 칸 너비가 들어간 엑셀 파일 만들기. 읽기는 lib/xlsx가 맡고, 무료판이 못 하는 꾸미기만 여기서 함
   cell: 값 그대로, 또는 { v 값, s 모양, f 수식 } / sheet: { name, rows, widths, merges, freeze, filter, wide } */
(function (root, make) { const x = make(); if (typeof module === 'object' && module.exports) module.exports = x; else root.Xls = x; })(this, function () {
  'use strict';
  const NUM = '#,##0;[Red]-#,##0;"–"', PCT = '0.0%', GREEN = '123F33', line = 'C9D3CE';
  const T = { title: { b: 1, sz: 20, color: GREEN }, h2: { b: 1, sz: 13, color: GREEN }, sub: { color: '5B6763' }, head: { b: 1, color: 'FFFFFF', fill: GREEN, border: line, align: 'center', wrap: 1 }, head2: { sz: 9, color: '3D4A45', fill: 'E3EEE9', border: line, align: 'center', wrap: 1 },
    txt: { border: line }, mid: { border: line, align: 'center' }, num: { border: line, fmt: NUM }, pct: { border: line, fmt: PCT }, big: { b: 1, sz: 15, border: line, fmt: '#,##0"원"', align: 'center', fill: 'F3F8F5' },
    tot: { b: 1, border: line, fill: 'DCEBE4', top: 1 }, totn: { b: 1, border: line, fill: 'DCEBE4', top: 1, fmt: NUM }, totp: { b: 1, border: line, fill: 'DCEBE4', top: 1, fmt: PCT } };
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26), at = (r, c) => col(c) + (r + 1);
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PK = 'http://schemas.openxmlformats.org/package/2006/';

  function styles() {
    const pool = first => { const a = first.slice(); return { a, id: x => { let i = a.indexOf(x); if (i < 0) i = a.push(x) - 1; return i; } }; };
    const font = s => `<font>${s.b ? '<b/>' : ''}<sz val="${s.sz || 11}"/><color rgb="FF${s.color || '17201D'}"/><name val="맑은 고딕"/><family val="2"/></font>`;
    const F = pool([font({})]), L = pool(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']), B = pool(['<border><left/><right/><top/><bottom/><diagonal/></border>']), N = pool([]), X = pool(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);
    const side = (n, c, k) => `<${n} style="${k || 'thin'}"><color rgb="FF${c}"/></${n}>`;
    return { id(s) {
      const f = F.id(font(s)), l = s.fill ? L.id(`<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0, n = s.fmt ? 164 + N.id(s.fmt) : 0;
      const b = s.border ? B.id(`<border>${side('left', s.border)}${side('right', s.border)}${s.top ? side('top', GREEN, 'medium') : side('top', s.border)}${side('bottom', s.border)}<diagonal/></border>`) : 0;
      return X.id(`<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${s.align ? ` horizontal="${s.align}"` : s.border ? ` horizontal="${s.fmt ? 'right' : 'left'}" indent="1"` : ''}${s.wrap ? ' wrapText="1"' : ''}/></xf>`);
    }, xml: () => { const w = (t, a) => `<${t} count="${a.length}">${a.join('')}</${t}>`;
      return `${HEAD}<styleSheet xmlns="${NS}">${N.a.length ? w('numFmts', N.a.map((x, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(x)}"/>`)) : ''}${w('fonts', F.a)}${w('fills', L.a)}${w('borders', B.a)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${w('cellXfs', X.a)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`; } };
  }

  /* ---- zip ---- */
  const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = u => { let c = ~0; for (const b of u) c = TAB[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
  async function zip(files) {
    const out = [], dir = []; let pos = 0; const put = (list, sizes) => { const u = new Uint8Array(sizes.reduce((a, [n]) => a + n, 0)), d = new DataView(u.buffer); let p = 0; for (const [n, v] of sizes) { n === 2 ? d.setUint16(p, v, true) : d.setUint32(p, v, true); p += n; } list.push(u); return u.length; };
    for (const [name, text] of files) {
      const n = new TextEncoder().encode(name), raw = new TextEncoder().encode(text), z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
      const info = [[2, 20], [2, 0], [2, 8], [2, 0], [2, 0x5A21], [4, crc(raw)], [4, z.length], [4, raw.length], [2, n.length], [2, 0]], start = pos;
      pos += put(out, [[4, 0x04034b50], ...info]); out.push(n, z); pos += n.length + z.length;
      put(dir, [[4, 0x02014b50], [2, 20], ...info, [2, 0], [2, 0], [2, 0], [4, 0], [4, start]]); dir.push(n);
    }
    const len = dir.reduce((a, u) => a + u.length, 0); put(dir, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, len], [4, pos], [2, 0]]);
    const all = [...out, ...dir], u = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of all) { u.set(x, p); p += x.length; } return u;
  }

  function sheetXml(sh, st) {
    const cell = (c, r, i) => {
      const o = c && typeof c === 'object' ? c : { v: c }, s = o.s ? ` s="${st.id(typeof o.s === 'string' ? T[o.s] : o.s)}"` : '', ref = at(r, i); if (o.v == null || o.v === '') return s ? `<c r="${ref}"${s}/>` : '';
      return typeof o.v === 'number' ? `<c r="${ref}"${s}>${o.f ? `<f>${esc(o.f)}</f>` : ''}<v>${o.v}</v></c>` : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
    };
    const rows = sh.rows.map((r, i) => `<row r="${i + 1}" ht="${r.h || 21}" customHeight="1">${r.map((c, k) => cell(c, i, k)).join('')}</row>`).join(''), w = Math.max(1, ...sh.rows.map(r => r.length));
    return `${HEAD}<worksheet xmlns="${NS}"><sheetPr><tabColor rgb="FF${GREEN}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">${sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="21"/><cols>${sh.widths.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${sh.filter ? `<autoFilter ref="A${sh.filter}:${at(sh.rows.length - 1, w - 1)}"/>` : ''}${sh.merges && sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.wide ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  function build(sheets) {
    const st = styles(), S = sheets.map(s => sheetXml(s, st)), each = f => sheets.map((s, i) => f(i + 1, s)).join(''), n = sheets.length;
    return zip([['[Content_Types].xml', `${HEAD}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${each(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`],
      ['_rels/.rels', `${HEAD}<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${each((i, s) => `<sheet name="${esc(s.name.replace(/[\\/?*:[\]]/g, ' ').slice(0, 31))}" sheetId="${i}" r:id="rId${i}"/>`)}</sheets>${sheets.some(s => s.filter) ? `<definedNames>${sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(s.name)}'!$A$${s.filter}:$${col(Math.max(...s.rows.map(r => r.length)) - 1)}$${s.rows.length}</definedName>` : '').join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PK}relationships">${each(i => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`)}<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', st.xml()], ...S.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, x])]);
  }
  // 값만 있는 표에 모양 입히기: 첫 줄 제목, 글자만 있는 줄은 표 머리, 합계는 진하게
  const SUM = /^(합계|총자산|순자산|올린 내역 전체|최종 남은 돈)$/, isPct = c => typeof c === 'string' && /^-?[\d.]+%$/.test(c);
  function auto(name, rows, widths) {
    const blank = r => !r || !r.some(c => c !== '' && c != null); let band = 0, freeze = 0, wide = 0;
    const out = rows.map((r, i) => {
      if (blank(r)) return []; const solo = r.filter(c => c !== '' && c != null).length === 1 && typeof r[0] === 'string';
      if (solo) return Object.assign([{ v: r[0], s: i ? 'h2' : 'title' }], i ? {} : { h: 34 });
      const head = r.every(c => typeof c === 'string' && !isPct(c)) && (blank(rows[i - 1]) || rows[i - 1].length === 1); if (blank(rows[i - 1])) wide = 0; if (head) { band = 0; wide = r.length; if (!i) freeze = 1; return Object.assign(r.map(v => ({ v, s: 'head' })), { h: 26 }); }
      const sum = SUM.test(r[0]), fill = !sum && band++ % 2 ? { fill: 'F5F9F7' } : {};
      return [...r, ...Array(Math.max(0, wide - r.length)).fill('')].map(c => isPct(c) ? { v: parseFloat(c) / 100, s: sum ? 'totp' : { ...T.pct, ...fill } } : typeof c === 'number' ? { v: Math.round(c), s: sum ? 'totn' : { ...T.num, ...fill } } : { v: c, s: sum ? 'tot' : { ...T.txt, ...fill } });
    });
    return { name, rows: out, widths, freeze, wide: widths.reduce((a, b) => a + b, 0) > 95 };
  }
  return { build, auto, T, at, col };
});
