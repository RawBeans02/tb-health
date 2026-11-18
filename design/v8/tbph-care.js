/* TB PH "My care" preview data.
   DEMO ONLY. Sample records are kept in this browser so the design can be clicked through.
   Nothing is sent anywhere. The real feature keeps records on the server behind sign-in,
   and a health worker sees a record only after the patient shares it. See HANDOFF.md, "My care". */
(function () {
  'use strict';
  var KEY = 'tbph-care-demo-v4';
  var STAGES = ['screening', 'testing', 'intensive', 'continuation', 'done'];
  // How a person says they feel. The list, and which complaints are flagged, need the consulting doctor's review.
  var FEEL = ['fine', 'nausea', 'appetite', 'joint', 'rash', 'tingling', 'dizzy', 'yellow', 'vision', 'other'];
  var FEEL_FLAG = ['yellow', 'vision'];
  var WHY = ['forgot', 'unwell', 'ranout', 'away', 'other'];
  var HOWS = ['call', 'text', 'visit'];
  var LABELS = {
    en: { feel: { fine: 'I feel fine', nausea: 'Nausea or vomiting', appetite: 'No appetite', joint: 'Joint pain', rash: 'Skin rash or itching', tingling: 'Numbness or tingling in hands or feet', dizzy: 'Dizziness', yellow: 'Yellow eyes or skin', vision: 'Blurred vision', other: 'Something else' },
      why: { forgot: 'I forgot', unwell: 'I felt unwell', ranout: 'I ran out of medicine', away: 'I was away from home', other: 'Something else' },
      how: { call: 'Phone call', text: 'Text message', visit: 'Home or clinic visit' },
      checked: { all: 'all of them', some: 'some of them', none: 'not yet' } },
    fil: { feel: { fine: 'Maayos ang pakiramdam ko', nausea: 'Pagduduwal o pagsusuka', appetite: 'Walang ganang kumain', joint: 'Pananakit ng kasukasuan', rash: 'Pantal o pangangati ng balat', tingling: 'Pamamanhid o pangingilig ng kamay o paa', dizzy: 'Pagkahilo', yellow: 'Paninilaw ng mata o balat', vision: 'Panlalabo ng paningin', other: 'Iba pa' },
      why: { forgot: 'Nakalimutan ko', unwell: 'Masama ang pakiramdam ko', ranout: 'Naubusan ako ng gamot', away: 'Wala ako sa bahay', other: 'Iba pa' },
      how: { call: 'Tawag sa telepono', text: 'Text message', visit: 'Pagbisita sa bahay o klinika' },
      checked: { all: 'lahat', some: 'ilan pa lang', none: 'wala pa' } }
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function today() { return iso(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function diff(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }
  function uid(p) { return p + Math.random().toString(36).slice(2, 8); }
  function now() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  // Mark every dose as taken from one date to another, except the listed days (counted back from the end date).
  function fill(rec, from, to, missed) {
    for (var d = from; d <= to; d = addDays(d, 1)) {
      if (missed.indexOf(diff(to, d)) >= 0) continue;
      rec.meds.forEach(function (m) { m.times.forEach(function (t) { rec.taken[d + '|' + m.id + '|' + t] = t; }); });
    }
  }

  function seed() {
    var t = today(), y = addDays(t, -1);
    var CLINIC = { code: 'LCP-0817', name: 'Lung Center of the Philippines, TB DOTS' };
    function patient(id, name, stage, startedAgo, missed, extra) {
      var onTx = stage === 'intensive' || stage === 'continuation' || stage === 'done';
      var started = onTx ? addDays(t, -startedAgo) : '';
      var r = {
        id: id, name: name, stage: stage, started: started, months: 6,
        meds: (stage === 'intensive' || stage === 'continuation')
          ? [{ id: 'm1', name: 'TB medicines (fixed-dose tablets)', amount: 'As prescribed', times: ['07:00'], note: 'before breakfast', by: 'doctor' }] : [],
        taken: {}, consults: [], results: [],
        feels: [], weights: [], why: {}, questions: [], home: null, follow: [],
        shared: [{ code: CLINIC.code, name: CLINIC.name, since: started || addDays(t, -startedAgo) }],
        next: null, updated: y
      };
      if (r.meds.length) fill(r, started, y, missed);
      return Object.assign(r, extra || {});
    }
    var me = patient('p-me', 'Sample patient', 'continuation', 68, [3, 9], {
      consults: [
        { id: 'c2', date: addDays(t, -12), place: 'Lung Center of the Philippines (LCP)', who: 'TB-DOTS nurse', notes: 'Weight checked. Sputum collected for the month 2 test. Refill given for 4 weeks.', next: addDays(t, 16), by: 'patient' },
        { id: 'c1', date: addDays(t, -68), place: 'Lung Center of the Philippines (LCP)', who: 'Doctor', notes: 'Started treatment. Come back every 4 weeks for a refill and a check.', next: addDays(t, -40), by: 'patient' }
      ],
      results: [
        { id: 'r2', date: addDays(t, -10), kind: 'smear', text: 'Negative (month 2 follow-up)' },
        { id: 'r1', date: addDays(t, -70), kind: 'xpert', text: 'TB detected. Rifampicin resistance not detected.' }
      ],
      next: { date: addDays(t, 16), place: 'Lung Center of the Philippines (LCP)', placeId: 'PH-DOTS-00817' },
      feels: [{ date: addDays(t, -1), items: ['nausea'], note: '' }, { date: addDays(t, -5), items: ['fine'], note: '' }],
      weights: [{ date: addDays(t, -12), kg: 54.1 }, { date: addDays(t, -40), kg: 53.2 }, { date: addDays(t, -68), kg: 52 }],
      questions: [
        { id: 'q2', date: addDays(t, -2), text: 'Can I take my tablets after eating?', answer: '', by: '', on: '' },
        { id: 'q1', date: addDays(t, -20), text: 'When is my next sputum test?', answer: 'At your next visit. Bring your sputum cup.', by: 'TB-DOTS nurse', on: addDays(t, -12) }
      ],
      home: { total: 5, under5: 1, checked: 'some' }
    });
    me.why[addDays(t, -10)] = 'away';
    var list = [
      me,
      patient('p-2', 'Jose R.', 'intensive', 21, [0, 1, 2], { updated: addDays(t, -2), results: [{ id: 'r1', date: addDays(t, -23), kind: 'xpert', text: 'TB detected. Rifampicin resistance not detected.' }],
        feels: [{ date: addDays(t, -2), items: ['nausea', 'appetite'], note: 'The tablets upset my stomach.' }], weights: [{ date: addDays(t, -7), kg: 57.4 }, { date: addDays(t, -21), kg: 58 }],
        questions: [{ id: 'q1', date: addDays(t, -2), text: 'Can I take the tablets after eating?', answer: '', by: '', on: '' }], home: { total: 4, under5: 2, checked: 'none' } }),
      patient('p-3', 'Ana L.', 'continuation', 131, [], { next: { date: addDays(t, 5), place: 'Lung Center of the Philippines (LCP)', placeId: 'PH-DOTS-00817' },
        feels: [{ date: addDays(t, -1), items: ['fine'], note: '' }], weights: [{ date: addDays(t, -12), kg: 54.8 }, { date: addDays(t, -40), kg: 53.6 }, { date: addDays(t, -70), kg: 52.4 }, { date: addDays(t, -100), kg: 51 }, { date: addDays(t, -131), kg: 49.5 }],
        home: { total: 3, under5: 0, checked: 'all' } }),
      patient('p-4', 'Ramon D.', 'intensive', 9, [4], { feels: [{ date: addDays(t, -1), items: ['yellow'], note: '' }], weights: [{ date: addDays(t, -9), kg: 61 }], home: { total: 6, under5: 1, checked: 'some' } }),
      patient('p-5', 'Liza M.', 'testing', 3, [], { updated: addDays(t, -2) }),
      patient('p-6', 'Pedro C.', 'done', 186, [], { updated: addDays(t, -6) })
    ];
    list[1].why[addDays(t, -3)] = 'unwell'; list[1].why[addDays(t, -2)] = 'unwell';
    var db = { v: 1, session: null, patients: {} };
    list.forEach(function (p) { db.patients[p.id] = p; });
    return db;
  }

  var db = null;
  function load() {
    if (db) return db;
    try { var raw = localStorage.getItem(KEY); if (raw) { var j = JSON.parse(raw); if (j && j.v === 1 && j.patients && j.patients['p-me']) db = j; } } catch (e) {}
    if (!db) db = seed();
    return db;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  function rec(id) { return load().patients[id || 'p-me'] || null; }
  function touch(r) { r.updated = today(); save(); }

  function dueOn(r, d) { if (!r.started || d < r.started || r.stage === 'done') return 0; var n = 0; r.meds.forEach(function (m) { n += m.times.length; }); return n; }
  function tookOn(r, d) { var n = 0; r.meds.forEach(function (m) { m.times.forEach(function (t) { if (r.taken[d + '|' + m.id + '|' + t]) n++; }); }); return n; }

  var API = {
    STAGES: STAGES, today: today, addDays: addDays,
    session: function () { return load().session; },
    signIn: function (role, name) {
      load(); db.session = { role: role === 'doctor' ? 'doctor' : 'patient', name: String(name || '').trim() };
      if (db.session.role === 'patient' && db.session.name) db.patients['p-me'].name = db.session.name;
      save(); return db.session;
    },
    signOut: function () { load(); db.session = null; save(); },
    reset: function () { db = seed(); save(); },
    patient: rec,
    // One row per dose for a date: what to take, when, and whether it was marked as taken.
    doses: function (id, d) {
      var r = rec(id), out = []; if (!r || !dueOn(r, d)) return out;
      r.meds.forEach(function (m) { m.times.forEach(function (t) { out.push({ medId: m.id, name: m.name, amount: m.amount, note: m.note, time: t, at: r.taken[d + '|' + m.id + '|' + t] || '' }); }); });
      return out.sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    },
    toggle: function (id, d, medId, time) {
      var r = rec(id); if (!r) return; var k = d + '|' + medId + '|' + time;
      if (r.taken[k]) delete r.taken[k]; else r.taken[k] = now();
      touch(r);
    },
    // The last n days. state: '1' all doses taken, '0' a dose was missed, 'x' nothing due or today still open.
    days: function (id, n) {
      var r = rec(id), t = today(), out = []; if (!r) return out;
      for (var i = n - 1; i >= 0; i--) {
        var d = addDays(t, -i), du = dueOn(r, d), tk = tookOn(r, d);
        out.push({ date: d, due: du, taken: tk, state: !du ? 'x' : (tk >= du ? '1' : (d === t ? 'x' : '0')) });
      }
      return out;
    },
    summary: function (id, n) {
      var ds = API.days(id, n), full = 0, missed = 0, streak = 0;
      ds.forEach(function (x) { if (x.state === '1') full++; if (x.state === '0') missed++; });
      for (var i = ds.length - 1; i >= 0; i--) { if (ds[i].state === 'x' && i === ds.length - 1) continue; if (ds[i].state === '0') streak++; else break; }
      return { full: full, missed: missed, counted: full + missed, streak: streak };
    },
    progress: function (id) {
      var r = rec(id); if (!r || !r.started) return null;
      var total = r.months * 30, day = Math.max(1, Math.min(total, diff(today(), r.started) + 1));
      return { day: day, total: total, month: Math.min(r.months, Math.floor((day - 1) / 30) + 1), months: r.months, pct: Math.round(day / total * 100) };
    },
    // What a health worker sees first: who needs a check-in.
    status: function (id) {
      var r = rec(id); if (!r) return 'new';
      if (r.stage === 'done') return 'done';
      if (r.stage === 'screening' || r.stage === 'testing') return 'new';
      var w = API.reason(id); return w.open ? 'check' : 'ok';
    },
    // Why someone needs a check-in: missed doses, or a flagged complaint they reported. A check-in logged afterwards settles it.
    reason: function (id) {
      var r = rec(id), t = today(), out = { missed: 0, streak: 0, flagged: [], unwell: [], lastFollow: null, open: false }; if (!r) return out;
      var s = API.summary(id, 7); out.missed = s.missed; out.streak = s.streak;
      var lastMiss = ''; API.days(id, 7).forEach(function (x) { if (x.state === '0') lastMiss = x.date; });
      var trigger = (s.missed >= 2 || s.streak >= 2) ? lastMiss : '';
      (r.feels || []).forEach(function (x) {
        if (diff(t, x.date) > 6) return;
        x.items.forEach(function (k) { if (k !== 'fine' && out.unwell.indexOf(k) < 0) out.unwell.push(k); });
        if (diff(t, x.date) <= 2) x.items.forEach(function (k) { if (FEEL_FLAG.indexOf(k) >= 0) { if (out.flagged.indexOf(k) < 0) out.flagged.push(k); if (x.date > trigger) trigger = x.date; } });
      });
      out.lastFollow = (r.follow && r.follow[0]) || null;
      out.open = !!trigger && !(out.lastFollow && out.lastFollow.date >= trigger);
      return out;
    },
    patients: function () {
      var order = { check: 0, ok: 1, new: 2, done: 3 };
      return Object.keys(load().patients).map(function (k) { return db.patients[k]; })
        .filter(function (p) { return p.shared && p.shared.length; })
        .sort(function (a, b) { return order[API.status(a.id)] - order[API.status(b.id)] || (a.name < b.name ? -1 : 1); });
    },
    addConsult: function (id, o) { var r = rec(id); if (!r) return; r.consults.unshift(Object.assign({ id: uid('c') }, o)); if (o.next) r.next = { date: o.next, place: o.place || '', placeId: '' }; touch(r); },
    addResult: function (id, o) { var r = rec(id); if (!r) return; r.results.unshift(Object.assign({ id: uid('r') }, o)); touch(r); },
    addMed: function (id, o) { var r = rec(id); if (!r) return; r.meds.push({ id: uid('m'), name: o.name, amount: o.amount || '', times: [o.time || '07:00'], note: o.note || '', by: o.by || 'patient' }); if (!r.started) { r.started = today(); } touch(r); },
    removeMed: function (id, medId) { var r = rec(id); if (!r) return; r.meds = r.meds.filter(function (m) { return m.id !== medId; }); touch(r); },
    setStage: function (id, s) { var r = rec(id); if (!r || STAGES.indexOf(s) < 0) return; r.stage = s; if ((s === 'intensive' || s === 'continuation') && !r.started) r.started = today(); touch(r); },
    // One calendar month (m is 0 to 11). state: '1' every dose taken, '0' a dose was missed, 't' today and still open, 'x' nothing due or a day still to come.
    month: function (id, y, m) {
      var r = rec(id), t = today(), out = [], n = new Date(y, m + 1, 0).getDate(); if (!r) return out;
      for (var i = 1; i <= n; i++) {
        var d = iso(new Date(y, m, i)), du = d > t ? 0 : dueOn(r, d), tk = du ? tookOn(r, d) : 0;
        out.push({ date: d, day: i, due: du, taken: tk, state: !du ? 'x' : (tk >= du ? '1' : (d === t ? 't' : '0')) });
      }
      return out;
    },
    // Daily reminder: only the choice and the time are kept here. Sending it is the app's job (see the build plan).
    reminder: function (id) { var r = rec(id); return (r && r.reminder) || { on: false, time: '' }; },
    setReminder: function (id, on, time) { var r = rec(id); if (!r) return; r.reminder = { on: !!on, time: String(time || '') }; touch(r); },
    // The code a patient shows, as text or as a QR code, so a health worker can find their record. Made once. Sample only.
    code: function (id) {
      var r = rec(id); if (!r) return '';
      if (!r.code) { var n = ''; for (var i = 0; i < 8; i++) n += Math.floor(Math.random() * 10); r.code = 'TBPH-' + n.slice(0, 4) + '-' + n.slice(4); save(); }
      return r.code;
    },
    share: function (id, code) { var r = rec(id), c = String(code || '').trim().toUpperCase(); if (!r || !c) return false; if (r.shared.some(function (x) { return x.code === c; })) return true; r.shared.push({ code: c, name: 'Health worker (' + c + ')', since: today() }); touch(r); return true; },
    unshare: function (id, code) { var r = rec(id); if (!r) return; r.shared = r.shared.filter(function (x) { return x.code !== code; }); touch(r); },
    // --- Added 18 Nov 2026: how the person feels, why a dose was missed, weight, questions, household, check-ins ---
    FEEL: FEEL, FEEL_FLAG: FEEL_FLAG, WHY: WHY, HOWS: HOWS, LABELS: LABELS,
    feels: function (id) { var r = rec(id); return (r && r.feels) || []; },
    feelOn: function (id, d) { return API.feels(id).filter(function (x) { return x.date === d; })[0] || null; },
    setFeel: function (id, o) {
      var r = rec(id); if (!r) return;
      r.feels = (r.feels || []).filter(function (x) { return x.date !== o.date; });
      r.feels.push({ date: o.date, items: (o.items || []).filter(function (k) { return FEEL.indexOf(k) >= 0; }), note: String(o.note || '') });
      r.feels.sort(function (a, b) { return a.date < b.date ? 1 : -1; }); touch(r);
    },
    weights: function (id) { var r = rec(id); return (r && r.weights) || []; },
    addWeight: function (id, o) {
      var r = rec(id), kg = Math.round(parseFloat(o.kg) * 10) / 10; if (!r || !(kg >= 2 && kg <= 300)) return false;
      r.weights = (r.weights || []).filter(function (x) { return x.date !== o.date; }); r.weights.push({ date: o.date, kg: kg });
      r.weights.sort(function (a, b) { return a.date < b.date ? 1 : -1; }); touch(r); return true;
    },
    // Missed days in the last n days, newest first, each with the reason if the person gave one.
    missed: function (id, n) {
      var r = rec(id); if (!r) return [];
      return API.days(id, n).filter(function (x) { return x.state === '0'; }).reverse().map(function (x) { return { date: x.date, why: (r.why || {})[x.date] || '' }; });
    },
    setWhy: function (id, d, why) { var r = rec(id); if (!r || WHY.indexOf(why) < 0) return; r.why = r.why || {}; r.why[d] = why; touch(r); },
    questions: function (id) { var r = rec(id); return (r && r.questions) || []; },
    addQuestion: function (id, text) { var r = rec(id); if (!r) return; r.questions = r.questions || []; r.questions.unshift({ id: uid('q'), date: today(), text: String(text || '').trim(), answer: '', by: '', on: '' }); touch(r); },
    answer: function (id, qid, text, by) { var r = rec(id); if (!r) return; (r.questions || []).forEach(function (q) { if (q.id === qid) { q.answer = String(text || '').trim(); q.by = by || ''; q.on = today(); } }); touch(r); },
    // Household: counts only. No names or details of other people are kept.
    home: function (id) { var r = rec(id); return (r && r.home) || null; },
    setHome: function (id, o) {
      var r = rec(id); if (!r) return;
      var n = Math.max(0, Math.min(40, parseInt(o.total, 10) || 0)), k = Math.max(0, Math.min(n, parseInt(o.under5, 10) || 0));
      r.home = { total: n, under5: k, checked: ['all', 'some', 'none'].indexOf(o.checked) >= 0 ? o.checked : 'none' }; touch(r);
    },
    follows: function (id) { var r = rec(id); return (r && r.follow) || []; },
    addFollow: function (id, o) { var r = rec(id); if (!r) return; r.follow = r.follow || []; r.follow.unshift({ date: today(), how: HOWS.indexOf(o.how) >= 0 ? o.how : 'call', note: String(o.note || '').trim(), by: o.by || '' }); touch(r); }
  };
  window.TBPH_CARE = API;
})();
