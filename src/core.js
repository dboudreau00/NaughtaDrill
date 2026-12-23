(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaughtaDrill = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = '2.1.0';
  const TOOL = 'naughtadrill ';
  const SCENARIO_SCHEMA = 'naughtadrill.scenario/1';
  const SESSION_SCHEMA = 'naughtadrill.session/1';
  const EVIDENCE_SCHEMA = 'naughtadrill.evidence/1';

  const EXERCISE_TYPES = [
    { id: 'walkthrough', label: 'Walkthrough' },
    { id: 'tabletop', label: 'Tabletop' },
    { id: 'simulation', label: 'Simulation' },
    { id: 'failover-test', label: 'Failover test' },
    { id: 'restore-test', label: 'Restore test' },
    { id: 'notification-test', label: 'Notification test' },
    { id: 'full-interruption', label: 'Full interruption' }
  ];
  const DECISION_TAGS = [
    { id: 'declare', label: 'Declare' },
    { id: 'contain', label: 'Contain' },
    { id: 'escalate', label: 'Escalate' },
    { id: 'notify', label: 'Notify' },
    { id: 'communicate', label: 'Communicate' },
    { id: 'recover', label: 'Recover' },
    { id: 'legal', label: 'Legal' }
  ];
  const CATEGORIES = [
    { id: 'plan', label: 'Plan' },
    { id: 'people', label: 'People' },
    { id: 'process', label: 'Process' },
    { id: 'tooling', label: 'Tooling' },
    { id: 'communication', label: 'Communication' },
    { id: 'third-party', label: 'Third party' }
  ];
  const EXPECT_STATES = ['pending', 'done', 'partial', 'missed'];
  const RATINGS = ['met', 'partial', 'not_met'];
  const PRIORITIES = ['high', 'medium', 'low'];
  const LOG_KINDS = ['clock', 'inject', 'decision', 'note', 'expect', 'amend'];
  const OUTCOMES = ['met', 'partial', 'not_met'];

  const LIMITS = { short: 200, text: 4000, long: 20000, list: 50, injects: 200, participants: 100, findings: 200, actions: 200, log: 5000, plans: 20 };

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (ms) => new Date(ms).toISOString();
  const hex = (u8) => Array.prototype.map.call(u8, (b) => b.toString(16).padStart(2, '0')).join('');
  const utf8 = (s) => new TextEncoder().encode(s);

  const BAD_CHARS = (() => {
    const ranges = [[0, 8], [11, 12], [14, 31], [127, 127], [0x202a, 0x202e], [0x2066, 0x2069]];
    return new RegExp('[' + ranges.map((r) => String.fromCharCode(r[0]) + '-' + String.fromCharCode(r[1])).join('') + ']', 'g');
  })();

  function cleanText(v, max) {
    if (typeof v !== 'string') return '';
    return v.replace(BAD_CHARS, '').slice(0, max == null ? LIMITS.text : max);
  }

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256Bytes(bytes) {
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const len = bytes.length;
    const padded = new Uint8Array(Math.ceil((len + 9) / 64) * 64);
    padded.set(bytes);
    padded[len] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor((len * 8) / 4294967296));
    view.setUint32(padded.length - 4, (len * 8) >>> 0);
    const w = new Uint32Array(64);
    for (let off = 0; off < padded.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15];
        const y = w[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    const out = new Uint8Array(32);
    const ov = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i]);
    return out;
  }

  const sha256Hex = (str) => hex(sha256Bytes(utf8(str)));

  function canonical(v) {
    if (v === null) return 'null';
    const t = typeof v;
    if (t === 'string') return JSON.stringify(v);
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'number') {
      if (!Number.isFinite(v)) throw new Error('Cannot hash a number that is not finite');
      return JSON.stringify(v);
    }
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (t === 'object') {
      const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
      return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
    }
    throw new Error('Cannot hash a value of type ' + t);
  }

  function randomId(len) {
    const n = len || 8;
    const b = new Uint8Array(n);
    const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (c && c.getRandomValues) c.getRandomValues(b);
    else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
    return hex(b);
  }

  function fmtElapsed(ms) {
    const t = Math.max(0, Math.floor((ms || 0) / 1000));
    return Math.floor(t / 3600) + ':' + pad(Math.floor((t % 3600) / 60)) + ':' + pad(t % 60);
  }

  function fmtUtc(s) {
    return typeof s === 'string' && s.length >= 16 ? s.slice(0, 10) + ' ' + s.slice(11, 16) + ' UTC' : '';
  }

  const typeLabel = (id) => (EXERCISE_TYPES.find((t) => t.id === id) || { label: id || '' }).label;
  const tagLabel = (id) => (DECISION_TAGS.find((t) => t.id === id) || { label: id || '' }).label;
  const categoryLabel = (id) => (CATEGORIES.find((t) => t.id === id) || { label: id || '' }).label;
  const ratingLabel = (r) => ({ met: 'Met', partial: 'Partially met', not_met: 'Not met' }[r] || 'Not rated');
  const expectLabel = (r) => ({ done: 'Done', partial: 'Partial', missed: 'Missed', pending: 'Not assessed' }[r] || 'Not assessed');
  const priorityLabel = (r) => ({ high: 'High', medium: 'Medium', low: 'Low' }[r] || r || '');

  const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
  const SEMVER_RE = /^\d+\.\d+\.\d+$/;
  const TAG_RE = /^[a-z][a-z-]{0,23}$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function validateScenario(input) {
    const errors = [];
    const fail = (path, msg) => errors.push(path + ': ' + msg);
    if (!isObj(input)) return { ok: false, errors: ['scenario: must be an object'], scenario: null };

    const text = (v, path, max, required) => {
      if (v === undefined && !required) return '';
      if (typeof v !== 'string') { fail(path, 'must be text'); return ''; }
      if (v.length > max) { fail(path, 'is longer than ' + max + ' characters'); return v.slice(0, max); }
      BAD_CHARS.lastIndex = 0;
      if (BAD_CHARS.test(v)) { fail(path, 'contains control or direction characters'); return ''; }
      if (required && !v.trim()) fail(path, 'is required');
      return v;
    };
    const list = (v, path, max, each) => {
      if (v === undefined) return [];
      if (!Array.isArray(v)) { fail(path, 'must be a list'); return []; }
      if (v.length > max) fail(path, 'has more than ' + max + ' items');
      return v.slice(0, max).map((x, i) => each(x, path + '[' + i + ']'));
    };
    const ident = (v, path, re) => {
      if (typeof v !== 'string' || !re.test(v)) { fail(path, 'must be lowercase letters, digits and hyphens'); return ''; }
      // ids become object keys in a session, and the session importer refuses these keys
      if (v === 'constructor' || v === 'prototype') { fail(path, 'cannot be "' + v + '"'); return ''; }
      return v;
    };

    if (input.schema !== SCENARIO_SCHEMA) fail('schema', 'must be "' + SCENARIO_SCHEMA + '"');
    const out = { schema: SCENARIO_SCHEMA };
    out.id = ident(input.id, 'id', ID_RE);
    out.version = typeof input.version === 'string' && SEMVER_RE.test(input.version) ? input.version : (fail('version', 'must look like 1.0.0'), '');
    out.title = text(input.title, 'title', LIMITS.short, true);
    out.kind = input.kind === 'tabletop' || input.kind === 'technical' ? input.kind : (fail('kind', 'must be "tabletop" or "technical"'), 'tabletop');
    out.summary = text(input.summary, 'summary', 1000, true);
    out.duration = Number.isInteger(input.duration) && input.duration >= 5 && input.duration <= 1440 ? input.duration : (fail('duration', 'must be whole minutes from 5 to 1440'), 60);
    out.audience = text(input.audience, 'audience', LIMITS.short, false);
    out.assumptions = list(input.assumptions, 'assumptions', LIMITS.list, (x, p) => text(x, p, 500, true));

    const roleIds = new Set();
    out.roles = list(input.roles, 'roles', 30, (r, p) => {
      if (!isObj(r)) { fail(p, 'must be an object'); return { id: '', name: '' }; }
      const id = ident(r.id, p + '.id', ID_RE);
      if (roleIds.has(id)) fail(p + '.id', 'is used twice');
      roleIds.add(id);
      return { id, name: text(r.name, p + '.name', 60, true) };
    });

    const objIds = new Set();
    out.objectives = list(input.objectives, 'objectives', 30, (o, p) => {
      if (!isObj(o)) { fail(p, 'must be an object'); return { id: '', text: '', criterion: '' }; }
      const id = ident(o.id, p + '.id', ID_RE);
      if (objIds.has(id)) fail(p + '.id', 'is used twice');
      objIds.add(id);
      return { id, text: text(o.text, p + '.text', 400, true), criterion: text(o.criterion, p + '.criterion', 400, true) };
    });

    const injIds = new Set();
    out.injects = list(input.injects, 'injects', LIMITS.injects, (n, p) => {
      if (!isObj(n)) { fail(p, 'must be an object'); return null; }
      const id = ident(n.id, p + '.id', ID_RE);
      if (injIds.has(id)) fail(p + '.id', 'is used twice');
      injIds.add(id);
      const at = Number.isInteger(n.at) && n.at >= 0 && n.at <= 10080 ? n.at : (fail(p + '.at', 'must be whole minutes from 0 to 10080'), 0);
      return {
        id,
        at,
        clock: text(n.clock, p + '.clock', 40, false),
        phase: text(n.phase, p + '.phase', 60, false),
        title: text(n.title, p + '.title', LIMITS.short, true),
        from: text(n.from, p + '.from', 100, false),
        body: text(n.body, p + '.body', LIMITS.text, true),
        roles: list(n.roles, p + '.roles', 12, (r, q) => {
          const rid = ident(r, q, ID_RE);
          if (rid && !roleIds.has(rid)) fail(q, 'is not a declared role');
          return rid;
        }),
        tags: list(n.tags, p + '.tags', 8, (t, q) => ident(t, q, TAG_RE)),
        questions: list(n.questions, p + '.questions', 12, (x, q) => text(x, q, 500, true)),
        expect: list(n.expect, p + '.expect', 12, (x, q) => text(x, q, 500, true)),
        notes: text(n.notes, p + '.notes', 2000, false)
      };
    }).filter(Boolean);
    if (!out.injects.length) fail('injects', 'needs at least one inject');
    out.disclaimer = text(input.disclaimer, 'disclaimer', 600, false);
    return { ok: errors.length === 0, errors, scenario: out };
  }

  const scenarioHash = (sc) => sha256Hex(canonical(sc));
  const genesis = (id) => sha256Hex('naughtadrill/1:' + id);
  const chainHead = (s) => (s.log.length ? s.log[s.log.length - 1].hash : genesis(s.id));
  const objectivesHash = (objs) => sha256Hex(canonical(objs.map((o) => ({ id: o.id, text: o.text, criterion: o.criterion }))));
  const contentHash = (s) => sha256Hex(canonical(Object.assign({}, s, { seal: null, updatedAt: '' })));

  function newSession(opts) {
    const o = opts || {};
    const now = o.now == null ? Date.now() : o.now;
    const sc = o.scenario || null;
    const s = {
      schema: SESSION_SCHEMA,
      id: o.id || randomId(),
      tool: 'naughtadrill ' + VERSION,
      createdAt: iso(now),
      updatedAt: iso(now),
      meta: {
        name: sc ? sc.title : 'Untitled exercise',
        type: sc && sc.kind === 'technical' ? 'simulation' : 'tabletop',
        date: DATE_RE.test(o.date) ? o.date : iso(now).slice(0, 10),
        facilitator: '', scribe: '', sponsor: '', location: '', scope: '', limitations: '',
        plans: [],
        rtoTarget: '', rtoMeasured: '', rpoTarget: '', rpoMeasured: ''
      },
      scenario: sc ? { id: sc.id, version: sc.version, title: sc.title, hash: scenarioHash(sc), custom: !!o.custom, data: sc } : null,
      participants: [],
      objectives: sc ? sc.objectives.map((ob) => ({ id: ob.id, text: ob.text, criterion: ob.criterion, rating: '', measured: '', comment: '' })) : [],
      injects: {},
      adhoc: [],
      log: [],
      findings: [],
      actions: [],
      clock: { state: 'idle', runStartedAt: null, accumulatedMs: 0, startedAt: '', endedAt: '' },
      result: { outcome: '', observations: '', lessons: '' },
      signoff: [{ role: 'Facilitator', name: '', date: '' }, { role: 'Executive sponsor', name: '', date: '' }],
      seal: null
    };
    if (sc) {
      for (const inj of sc.injects) {
        s.injects[inj.id] = { status: 'pending', releasedAt: '', ms: 0, expect: inj.expect.map((t) => ({ text: t, status: 'pending', at: '', ms: 0 })) };
      }
    }
    return s;
  }

  function cloneSetup(s, opts) {
    const o = opts || {};
    const sc = s.scenario ? s.scenario.data : null;
    const n = newSession({ scenario: sc, custom: s.scenario ? s.scenario.custom : false, id: o.id, now: o.now, date: o.date });
    const m = s.meta;
    Object.assign(n.meta, {
      name: m.name, type: m.type, facilitator: m.facilitator, scribe: m.scribe, sponsor: m.sponsor, location: m.location,
      scope: m.scope, limitations: m.limitations, plans: m.plans.map((p) => ({ name: p.name, version: p.version })),
      rtoTarget: m.rtoTarget, rpoTarget: m.rpoTarget
    });
    n.participants = s.participants.map((p) => ({ id: p.id, name: p.name, role: p.role, present: true }));
    n.objectives = s.objectives.map((ob) => ({ id: ob.id, text: ob.text, criterion: ob.criterion, rating: '', measured: '', comment: '' }));
    return n;
  }

  function elapsedMs(s, now) {
    const c = s.clock;
    const t = now == null ? Date.now() : now;
    return c.accumulatedMs + (c.state === 'running' ? Math.max(0, t - c.runStartedAt) : 0);
  }

  function assertEditable(s) {
    if (s.seal) throw new Error('This exercise is sealed and cannot be changed');
  }

  function assertLive(s) {
    assertEditable(s);
    if (s.clock.state === 'idle') throw new Error('Start the exercise first');
  }

  // operations call this before they change anything, so a full log never leaves a change unrecorded
  function assertRoom(s) {
    if (s.log.length >= LIMITS.log) throw new Error('The log is full');
  }

  function append(s, kind, fields, now) {
    assertRoom(s);
    const f = fields || {};
    const entry = { n: s.log.length + 1, t: iso(now), ms: elapsedMs(s, now), kind };
    if (f.text) entry.text = cleanText(f.text, LIMITS.text);
    if (f.by) entry.by = cleanText(f.by, 60);
    if (f.tags && f.tags.length) entry.tags = f.tags.slice(0, 8).map((t) => cleanText(t, 24));
    if (f.inject) entry.inject = cleanText(f.inject, 64);
    if (f.ref) entry.ref = f.ref;
    if (f.status) entry.status = f.status;
    if (f.idx !== undefined && f.idx !== null) entry.idx = f.idx;
    if (f.clock) entry.clock = cleanText(f.clock, 40);
    if (f.objectivesHash) entry.objectivesHash = f.objectivesHash;
    entry.prev = chainHead(s);
    entry.hash = sha256Hex(canonical(entry));
    s.log.push(entry);
    s.updatedAt = iso(now);
    return entry;
  }

  function startExercise(s, now) {
    assertEditable(s);
    if (s.clock.state !== 'idle') throw new Error('The exercise has already started');
    if (!s.meta.name.trim()) throw new Error('Name the exercise first');
    assertRoom(s);
    s.clock.state = 'running';
    s.clock.runStartedAt = now;
    s.clock.startedAt = iso(now);
    return append(s, 'clock', { text: 'Exercise started. Objectives and success criteria locked.', objectivesHash: objectivesHash(s.objectives) }, now);
  }

  function pauseExercise(s, now) {
    assertEditable(s);
    if (s.clock.state !== 'running') throw new Error('The exercise is not running');
    assertRoom(s);
    s.clock.accumulatedMs = elapsedMs(s, now);
    s.clock.state = 'paused';
    s.clock.runStartedAt = null;
    return append(s, 'clock', { text: 'Paused' }, now);
  }

  function resumeExercise(s, now) {
    assertEditable(s);
    if (s.clock.state !== 'paused') throw new Error('The exercise is not paused');
    assertRoom(s);
    s.clock.state = 'running';
    s.clock.runStartedAt = now;
    return append(s, 'clock', { text: 'Resumed' }, now);
  }

  function endExercise(s, now) {
    assertEditable(s);
    if (s.clock.state !== 'running' && s.clock.state !== 'paused') throw new Error('The exercise is not in progress');
    assertRoom(s);
    s.clock.accumulatedMs = elapsedMs(s, now);
    s.clock.state = 'ended';
    s.clock.runStartedAt = null;
    s.clock.endedAt = iso(now);
    return append(s, 'clock', { text: 'Exercise ended' }, now);
  }

  function recoverRunning(s, countGap, now) {
    assertEditable(s);
    if (s.clock.state !== 'running') return null;
    if (countGap) return append(s, 'clock', { text: 'Page reopened, time counted' }, now);
    assertRoom(s);
    const seen = Date.parse(s.updatedAt);
    s.clock.accumulatedMs = elapsedMs(s, Number.isFinite(seen) ? Math.min(seen, now) : now);
    s.clock.state = 'paused';
    s.clock.runStartedAt = null;
    return append(s, 'clock', { text: 'Paused at last activity, page was closed' }, now);
  }

  function injectList(s) {
    const out = [];
    if (s.scenario) {
      for (const inj of s.scenario.data.injects) out.push(Object.assign({ adhoc: false }, inj, { state: s.injects[inj.id] }));
    }
    for (const a of s.adhoc) out.push(a);
    return out;
  }

  function findInject(s, id) {
    const hit = injectList(s).find((x) => x.id === id);
    if (!hit) throw new Error('No such inject');
    return hit;
  }

  function releaseInject(s, id, now) {
    assertLive(s);
    if (s.clock.state !== 'running') throw new Error('Resume the exercise to release an inject');
    const inj = findInject(s, id);
    // a skipped inject can still be played: the log keeps both the skip and the release
    if (inj.state.status === 'released') throw new Error('That inject was already released');
    assertRoom(s);
    inj.state.status = 'released';
    inj.state.releasedAt = iso(now);
    inj.state.ms = elapsedMs(s, now);
    return append(s, 'inject', { text: inj.title, inject: id, clock: inj.clock, status: 'released' }, now);
  }

  function skipInject(s, id, now) {
    assertLive(s);
    const inj = findInject(s, id);
    if (inj.state.status !== 'pending') throw new Error('That inject was already ' + inj.state.status);
    assertRoom(s);
    inj.state.status = 'skipped';
    return append(s, 'inject', { text: inj.title, inject: id, status: 'skipped' }, now);
  }

  function addAdhocInject(s, f, now) {
    assertLive(s);
    if (s.clock.state !== 'running') throw new Error('Resume the exercise to release an inject');
    if (s.adhoc.length >= 50) throw new Error('Too many ad hoc injects');
    const title = cleanText(f.title, LIMITS.short).trim();
    if (!title) throw new Error('Give the inject a title');
    assertRoom(s);
    const used = new Set(injectList(s).map((x) => x.id));
    let k = s.adhoc.length + 1;
    while (used.has('adhoc-' + k)) k++;
    const id = 'adhoc-' + k;
    const expect = (f.expect || []).map((t) => cleanText(t, 500).trim()).filter(Boolean).slice(0, 12);
    const inj = {
      id, adhoc: true, at: 0, clock: cleanText(f.clock || '', 40), phase: 'Ad hoc', title,
      from: cleanText(f.from || '', 100), body: cleanText(f.body || '', LIMITS.text), roles: [], tags: [], questions: [], expect, notes: '',
      state: { status: 'released', releasedAt: iso(now), ms: elapsedMs(s, now), expect: expect.map((t) => ({ text: t, status: 'pending', at: '', ms: 0 })) }
    };
    s.adhoc.push(inj);
    append(s, 'inject', { text: title, inject: id, clock: inj.clock, status: 'released' }, now);
    return inj;
  }

  function markExpect(s, injectId, idx, status, now) {
    assertLive(s);
    if (!EXPECT_STATES.includes(status)) throw new Error('Unknown status');
    const inj = findInject(s, injectId);
    const ex = inj.state.expect[idx];
    if (!ex) throw new Error('No such expected action');
    if (inj.state.status !== 'released') throw new Error('Release the inject before assessing it');
    assertRoom(s);
    ex.status = status;
    ex.at = status === 'pending' ? '' : iso(now);
    ex.ms = status === 'pending' ? 0 : elapsedMs(s, now);
    return append(s, 'expect', { text: ex.text, inject: injectId, idx, status }, now);
  }

  function logEntry(s, kind, f, now) {
    assertLive(s);
    if (kind !== 'decision' && kind !== 'note') throw new Error('Unknown entry type');
    const text = cleanText(f.text, 2000).trim();
    if (!text) throw new Error('Write something first');
    return append(s, kind, { text, by: f.by, tags: kind === 'decision' ? f.tags : [], inject: f.inject }, now);
  }

  function amendEntry(s, ref, text, now) {
    assertLive(s);
    const target = s.log[ref - 1];
    if (!target || (target.kind !== 'decision' && target.kind !== 'note')) throw new Error('Only decisions and notes can be amended');
    const clean = cleanText(text, 2000).trim();
    if (!clean) throw new Error('Write the correction first');
    return append(s, 'amend', { text: clean, ref }, now);
  }

  function nextId(list, prefix) {
    let max = 0;
    for (const x of list) {
      const m = /^[a-z]+-?(\d+)$/.exec(x.id || '');
      if (m) max = Math.max(max, Number(m[1]));
    }
    return prefix + (max + 1);
  }

  function addParticipant(s, f) {
    assertEditable(s);
    if (s.participants.length >= LIMITS.participants) throw new Error('Too many participants');
    const p = { id: nextId(s.participants, 'p'), name: cleanText(f.name, 100).trim(), role: cleanText(f.role, 60).trim(), present: f.present !== false };
    if (!p.name) throw new Error('Give the participant a name');
    s.participants.push(p);
    return p;
  }

  // one line per person: name, then role, split by a tab (a spreadsheet) or by the first comma or semicolon
  function parsePeople(text) {
    const out = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const at = raw.includes('\t') ? raw.indexOf('\t') : raw.search(/[,;]/);
      const name = cleanText(at < 0 ? raw : raw.slice(0, at), 100).trim();
      const role = at < 0 ? '' : cleanText(raw.slice(at + 1).split('\t')[0], 60).trim();
      if (!name || (!out.length && /^name$/i.test(name))) continue;
      out.push({ name, role });
    }
    return out;
  }

  function findingFields(f) {
    const text = cleanText(f.text, LIMITS.text).trim();
    if (!text) throw new Error('Describe the finding');
    return {
      kind: f.kind === 'strength' ? 'strength' : 'gap',
      category: CATEGORIES.some((c) => c.id === f.category) ? f.category : 'process',
      text,
      rootCause: cleanText(f.rootCause || '', LIMITS.text).trim(),
      inject: cleanText(f.inject || '', 64)
    };
  }

  function addFinding(s, f) {
    assertEditable(s);
    if (s.findings.length >= LIMITS.findings) throw new Error('Too many findings');
    const item = Object.assign({ id: nextId(s.findings, 'f') }, findingFields(f));
    s.findings.push(item);
    return item;
  }

  function updateFinding(s, id, f) {
    assertEditable(s);
    const item = s.findings.find((x) => x.id === id);
    if (!item) throw new Error('No such finding');
    return Object.assign(item, findingFields(f));
  }

  function actionFields(f) {
    const text = cleanText(f.text, LIMITS.text).trim();
    if (!text) throw new Error('Describe the action');
    return {
      text,
      owner: cleanText(f.owner || '', 100).trim(),
      due: DATE_RE.test(f.due || '') ? f.due : '',
      priority: PRIORITIES.includes(f.priority) ? f.priority : 'medium',
      finding: cleanText(f.finding || '', 64)
    };
  }

  function addAction(s, f) {
    assertEditable(s);
    if (s.actions.length >= LIMITS.actions) throw new Error('Too many actions');
    const item = Object.assign({ id: nextId(s.actions, 'a') }, actionFields(f), { status: 'open' });
    s.actions.push(item);
    return item;
  }

  function updateAction(s, id, f) {
    assertEditable(s);
    const item = s.actions.find((x) => x.id === id);
    if (!item) throw new Error('No such action');
    return Object.assign(item, actionFields(f));
  }

  function assertList(listName) {
    if (!['participants', 'findings', 'actions'].includes(listName)) throw new Error('Unknown list');
  }

  function removeItem(s, listName, id) {
    assertEditable(s);
    assertList(listName);
    const index = s[listName].findIndex((x) => x.id === id);
    if (index < 0) return null;
    const item = s[listName].splice(index, 1)[0];
    const linked = [];
    // the next finding can take this id again, so actions must not keep pointing at it
    if (listName === 'findings') for (const a of s.actions) if (a.finding === id) { a.finding = ''; linked.push(a.id); }
    return { listName, item, index, linked };
  }

  // puts back what removeItem returned, under a new id when the old one was taken in the meantime
  function restoreItem(s, removed) {
    assertEditable(s);
    assertList(removed.listName);
    const list = s[removed.listName];
    const item = Object.assign({}, removed.item);
    if (list.some((x) => x.id === item.id)) item.id = nextId(list, item.id.replace(/\d+$/, ''));
    list.splice(Math.min(removed.index, list.length), 0, item);
    if (removed.listName === 'findings') for (const a of s.actions) if (removed.linked.includes(a.id) && !a.finding) a.finding = item.id;
    return item;
  }

  function verifyChain(s) {
    const issues = [];
    let prev = genesis(s.id);
    let lastMs = 0;
    s.log.forEach((en, i) => {
      const label = 'entry ' + (i + 1);
      if (en.n !== i + 1) issues.push(label + ' is numbered ' + en.n);
      if (en.prev !== prev) issues.push(label + ' does not follow ' + (i ? 'entry ' + i : 'the start of the log'));
      const rest = Object.assign({}, en);
      delete rest.hash;
      let again = '';
      try { again = sha256Hex(canonical(rest)); } catch (e) { again = ''; }
      if (again !== en.hash) issues.push(label + ' was changed');
      if (typeof en.ms === 'number' && en.ms < lastMs) issues.push(label + ' goes back in time');
      lastMs = typeof en.ms === 'number' ? en.ms : lastMs;
      prev = en.hash;
    });
    return { ok: issues.length === 0, issues };
  }

  function summarize(s, now) {
    const list = injectList(s);
    const first = Object.create(null);
    let decisions = 0;
    let notes = 0;
    for (const en of s.log) {
      if (en.kind === 'decision') {
        decisions++;
        for (const t of en.tags || []) if (!(t in first)) first[t] = en.ms;
      }
      if (en.kind === 'note') notes++;
    }
    const exp = { done: 0, partial: 0, missed: 0, pending: 0 };
    for (const inj of list) {
      if (inj.state.status === 'released') for (const x of inj.state.expect) exp[x.status] = (exp[x.status] || 0) + 1;
    }
    const obj = { met: 0, partial: 0, not_met: 0, unrated: 0 };
    for (const o of s.objectives) obj[o.rating || 'unrated']++;
    const firstDecision = s.log.find((en) => en.kind === 'decision');
    const open = s.actions.filter((a) => a.status !== 'closed').length;
    return {
      injectsTotal: list.length,
      injectsReleased: list.filter((x) => x.state.status === 'released').length,
      injectsSkipped: list.filter((x) => x.state.status === 'skipped').length,
      decisions,
      notes,
      firstByTag: first,
      firstDecisionMs: firstDecision ? firstDecision.ms : null,
      expectations: exp,
      objectives: obj,
      gaps: s.findings.filter((f) => f.kind === 'gap').length,
      strengths: s.findings.filter((f) => f.kind === 'strength').length,
      actionsTotal: s.actions.length,
      actionsOpen: open,
      actionsHigh: s.actions.filter((a) => a.priority === 'high').length,
      elapsedMs: elapsedMs(s, now)
    };
  }

  function minutes(v) {
    const n = Number(String(v || '').trim());
    return String(v || '').trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
  }

  function buildEvidence(s, opts) {
    const o = opts || {};
    const sm = summarize(s, s.clock.endedAt ? Date.parse(s.clock.endedAt) : undefined);
    const present = s.participants.filter((p) => p.present);
    const byRole = Object.create(null);
    for (const p of present) byRole[p.role || 'Unassigned'] = (byRole[p.role || 'Unassigned'] || 0) + 1;
    const participants = { count: s.participants.length, present: present.length, byRole };
    if (o.includeNames) participants.names = present.map((p) => p.name);
    const rec = {
      schema: EVIDENCE_SCHEMA,
      tool: { name: 'naughtadrill', version: o.version || VERSION },
      exercise: {
        id: s.id,
        name: s.meta.name,
        type: s.meta.type,
        date: s.meta.date,
        startedAt: s.clock.startedAt,
        endedAt: s.clock.endedAt,
        elapsedMinutes: Math.round((s.clock.accumulatedMs / 60000) * 10) / 10,
        scope: s.meta.scope,
        limitations: s.meta.limitations,
        location: s.meta.location
      },
      plans: s.meta.plans.map((p) => ({ name: p.name, version: p.version })),
      scenario: s.scenario ? { id: s.scenario.id, version: s.scenario.version, title: s.scenario.title, sha256: s.scenario.hash, custom: !!s.scenario.custom } : null,
      participants,
      recovery: {
        rtoTargetMinutes: minutes(s.meta.rtoTarget),
        rtoMeasuredMinutes: minutes(s.meta.rtoMeasured),
        rpoTargetMinutes: minutes(s.meta.rpoTarget),
        rpoMeasuredMinutes: minutes(s.meta.rpoMeasured)
      },
      objectives: s.objectives.map((ob) => ({ id: ob.id, text: ob.text, criterion: ob.criterion, rating: ob.rating, measured: ob.measured })),
      summary: {
        injectsReleased: sm.injectsReleased,
        injectsTotal: sm.injectsTotal,
        decisions: sm.decisions,
        expectations: sm.expectations,
        gaps: sm.gaps,
        strengths: sm.strengths,
        actions: sm.actionsTotal,
        highPriorityActions: sm.actionsHigh
      },
      result: { outcome: s.result.outcome, observations: s.result.observations, lessons: s.result.lessons },
      signoff: s.signoff.map((x) => ({ role: x.role, name: x.name, date: x.date })),
      log: { entries: s.log.length, head: chainHead(s) },
      content: { sha256: contentHash(s) },
      sealedAt: o.sealedAt || ''
    };
    return rec;
  }

  function sealSession(s, opts, now) {
    assertEditable(s);
    if (s.clock.state !== 'ended') throw new Error('End the exercise before sealing it');
    const includeNames = !!(opts && opts.includeNames);
    const sealedAt = iso(now);
    // the record names the version that sealed it, and a later version has to rebuild that same record
    s.tool = TOOL + VERSION;
    const record = buildEvidence(s, { includeNames, sealedAt });
    const sha256 = sha256Hex(canonical(record));
    s.seal = { at: sealedAt, includeNames, head: chainHead(s), recordHash: sha256 };
    s.updatedAt = sealedAt;
    return { record, sha256 };
  }

  // Up to 2.0.1 the exercise kept only the version that created it, which can differ from the one that sealed it
  const OLD_SEALERS = ['0.1.0', '2.0.0', '2.0.1'];

  // the record as it was sealed, or as the file would make it now when nothing matches the seal
  function sealedRecord(s) {
    const own = s.tool.startsWith(TOOL) ? s.tool.slice(TOOL.length) : VERSION;
    const make = (version) => buildEvidence(s, { includeNames: s.seal.includeNames, sealedAt: s.seal.at, version });
    const hit = [own].concat(OLD_SEALERS).find((v) => sha256Hex(canonical(make(v))) === s.seal.recordHash);
    return make(hit || own);
  }

  function evidenceFile(s) {
    if (!s.seal) return '';
    const record = sealedRecord(s);
    return JSON.stringify({ record, sha256: sha256Hex(canonical(record)) }, null, 2) + '\n';
  }

  // the shape of a file written by evidenceFile; a matching hash alone does not make a file evidence
  function isEvidence(o) {
    const r = isObj(o) ? o.record : null;
    return isObj(r) && r.schema === EVIDENCE_SCHEMA && typeof o.sha256 === 'string' &&
      isObj(r.exercise) && isObj(r.log) && typeof r.log.head === 'string' && isObj(r.content) && typeof r.content.sha256 === 'string';
  }

  function verifySession(s) {
    const checks = [];
    const add = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail || '' });
    add('Schema', s.schema === SESSION_SCHEMA, s.schema);
    const chain = verifyChain(s);
    add('Log chain', chain.ok, chain.ok ? s.log.length + ' entries, head ' + chainHead(s).slice(0, 16) : chain.issues.join('; '));
    if (s.scenario) {
      const again = (() => { try { return scenarioHash(s.scenario.data); } catch (e) { return ''; } })();
      add('Scenario unchanged', again === s.scenario.hash, again === s.scenario.hash ? s.scenario.id + ' ' + s.scenario.version : 'the embedded scenario differs from its recorded hash');
    }
    const start = s.log.find((en) => en.kind === 'clock' && en.objectivesHash);
    if (start) {
      const now = objectivesHash(s.objectives);
      add('Objectives unchanged since start', now === start.objectivesHash, now === start.objectivesHash ? s.objectives.length + ' objectives' : 'an objective or its success criterion was edited after the start');
    }
    if (s.seal) {
      let again = '';
      try { again = sha256Hex(canonical(sealedRecord(s))); } catch (e) { again = ''; }
      add('Evidence record', again === s.seal.recordHash, again === s.seal.recordHash ? 'sha256 ' + again.slice(0, 16) : 'the exercise was changed after it was sealed');
      add('Log head at seal', s.seal.head === chainHead(s), s.seal.head === chainHead(s) ? '' : 'entries were added or removed after the seal');
    } else {
      add('Sealed', false, 'draft: not sealed yet');
    }
    return { ok: checks.every((c) => c.ok), sealed: !!s.seal, checks };
  }

  function matchesRecorded(s, hexValue) {
    const v = String(hexValue || '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(v)) return { ok: false, detail: 'That is not a 64 character SHA-256 hash' };
    if (s.seal && s.seal.recordHash === v) return { ok: true, detail: 'Matches the evidence record hash' };
    if (chainHead(s) === v) return { ok: true, detail: 'Matches the log head' };
    return { ok: false, detail: 'Matches neither the evidence record hash nor the log head' };
  }

  function csvCell(v) {
    let t = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }

  const csv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

  function actionsCsv(s) {
    const rows = [['id', 'action', 'owner', 'due', 'priority', 'status', 'finding', 'exercise', 'exercise_date', 'exercise_id']];
    for (const a of s.actions) rows.push([a.id, a.text, a.owner, a.due, a.priority, a.status, a.finding, s.meta.name, s.meta.date, s.id]);
    return csv(rows);
  }

  function registerRowCsv(s) {
    const sm = summarize(s, s.clock.endedAt ? Date.parse(s.clock.endedAt) : undefined);
    const plans = s.meta.plans.map((p) => p.name + (p.version ? ' ' + p.version : '')).join('; ');
    const head = ['exercise_id', 'name', 'type', 'date', 'started', 'ended', 'elapsed_minutes', 'scope', 'limitations', 'plans', 'scenario', 'scenario_version', 'participants',
      'rto_target_min', 'rto_measured_min', 'rpo_target_min', 'rpo_measured_min', 'result', 'objectives_met', 'objectives_total', 'gaps', 'actions_open', 'evidence_sha256'];
    const row = [s.id, s.meta.name, s.meta.type, s.meta.date, s.clock.startedAt, s.clock.endedAt, Math.round((s.clock.accumulatedMs / 60000) * 10) / 10, s.meta.scope, s.meta.limitations, plans,
      s.scenario ? s.scenario.title : '', s.scenario ? s.scenario.version : '', s.participants.filter((p) => p.present).length,
      s.meta.rtoTarget, s.meta.rtoMeasured, s.meta.rpoTarget, s.meta.rpoMeasured, s.result.outcome, sm.objectives.met, s.objectives.length, sm.gaps, sm.actionsOpen, s.seal ? s.seal.recordHash : ''];
    return csv([head, row]);
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const block = (t) => String(t || '').split(/\n{2,}/).filter((x) => x.trim()).map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');

  const REPORT_CSS = [
    'body{margin:0;background:#fff;color:#14181d;font:14px/1.5 ui-sans-serif,system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}',
    'main{max-width:860px;margin:0 auto;padding:32px 28px 56px}',
    '.kicker{margin:0;color:#6b7480;font-size:12px;letter-spacing:.08em;text-transform:uppercase}',
    'h1{margin:4px 0 2px;font-size:26px;line-height:1.2}',
    'h2{margin:30px 0 8px;padding-bottom:4px;border-bottom:1px solid #d5d9df;font-size:16px}',
    '.sub{margin:0 0 16px;color:#4a525c}',
    'table{width:100%;border-collapse:collapse;margin:8px 0;font-size:13px}',
    'th,td{padding:6px 8px;border:1px solid #d5d9df;text-align:left;vertical-align:top}',
    'th{background:#f2f4f7;font-weight:600}',
    'dl.glance{display:grid;grid-template-columns:170px 1fr;gap:0;margin:8px 0;border:1px solid #d5d9df}',
    'dl.glance dt,dl.glance dd{margin:0;padding:6px 8px;border-bottom:1px solid #e6e9ee}',
    'dl.glance dt{background:#f2f4f7;font-weight:600}',
    '.chip{display:inline-block;padding:0 6px;border:1px solid #b9c0ca;border-radius:4px;font-size:12px}',
    '.muted{color:#6b7480}',
    'code{font:12px ui-monospace,Consolas,monospace;word-break:break-all}',
    'tr{break-inside:avoid}',
    '@media print{main{padding:0}h2{break-after:avoid}}'
  ].join('\n');

  function tableHtml(heads, rows) {
    if (!rows.length) return '';
    const cell = (c) => '<td>' + (c && c.html !== undefined ? c.html : esc(c)) + '</td>';
    return '<table><thead><tr>' + heads.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map((r) => '<tr>' + r.map(cell).join('') + '</tr>').join('') + '</tbody></table>';
  }

  const ENTRY_LABEL = { clock: 'Clock', inject: 'Inject', decision: 'Decision', note: 'Note', expect: 'Assessment', amend: 'Correction' };

  function entryText(s, en) {
    if (en.kind === 'inject') return (en.status === 'skipped' ? 'Skipped: ' : '') + en.text + (en.clock ? ' (' + en.clock + ')' : '');
    if (en.kind === 'expect') return expectLabel(en.status) + ': ' + en.text;
    if (en.kind === 'amend') return 'Corrects #' + en.ref + ': ' + en.text;
    const tags = (en.tags || []).map(tagLabel).join(', ');
    return (tags ? '[' + tags + '] ' : '') + en.text + (en.by ? ' (' + en.by + ')' : '');
  }

  function renderReportHtml(s, opts) {
    const o = opts || {};
    const sm = summarize(s, s.clock.endedAt ? Date.parse(s.clock.endedAt) : undefined);
    const sealed = !!s.seal;
    const out = [];
    const sec = (title, body) => { if (body) out.push('<h2>' + esc(title) + '</h2>' + body); };
    out.push('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      esc(s.meta.name) + ' - after-action report</title><style>' + REPORT_CSS + '</style></head><body><main>');
    out.push('<p class="kicker">After-action report</p><h1>' + esc(s.meta.name) + '</h1><p class="sub">' + esc(typeLabel(s.meta.type)) + ' &middot; ' +
      esc(s.meta.date) + ' &middot; ' + (sealed ? 'Sealed ' + esc(fmtUtc(s.seal.at)) : 'Draft, not sealed') + '</p>');

    const plans = s.meta.plans.map((p) => p.name + (p.version ? ' (version ' + p.version + ')' : '')).join('; ');
    const glance = [
      ['Type', typeLabel(s.meta.type)],
      ['Date', s.meta.date],
      ['Started', fmtUtc(s.clock.startedAt)],
      ['Ended', fmtUtc(s.clock.endedAt)],
      ['Elapsed', s.clock.startedAt ? fmtElapsed(sm.elapsedMs) : ''],
      ['Facilitator', s.meta.facilitator],
      ['Scribe', s.meta.scribe],
      ['Executive sponsor', s.meta.sponsor],
      ['Location', s.meta.location],
      ['Scenario', s.scenario ? s.scenario.title + ' (' + s.scenario.version + (s.scenario.custom ? ', custom pack' : '') + ')' : 'None, facilitator led'],
      ['Plans exercised', plans],
      ['Participants', s.participants.filter((p) => p.present).length + ' present of ' + s.participants.length + ' listed'],
      ['Recovery targets', [s.meta.rtoTarget && 'RTO target ' + s.meta.rtoTarget + ' min', s.meta.rtoMeasured && 'RTO measured ' + s.meta.rtoMeasured + ' min',
        s.meta.rpoTarget && 'RPO target ' + s.meta.rpoTarget + ' min', s.meta.rpoMeasured && 'RPO measured ' + s.meta.rpoMeasured + ' min'].filter(Boolean).join(', ')],
      ['Result', s.result.outcome ? ratingLabel(s.result.outcome) : '']
    ].filter((r) => r[1]);
    out.push('<dl class="glance">' + glance.map((r) => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') + '</dl>');

    sec('Scope', block(s.meta.scope));
    sec('Limitations', block(s.meta.limitations));
    if (s.scenario) sec('Scenario', block(s.scenario.data.summary) + (s.scenario.data.disclaimer ? '<p class="muted">' + esc(s.scenario.data.disclaimer) + '</p>' : ''));

    sec('Objectives', tableHtml(['Objective', 'Success criterion set before the start', 'Rating', 'Measured or noted'],
      s.objectives.map((ob) => [ob.text, ob.criterion, ratingLabel(ob.rating), [ob.measured, ob.comment].filter(Boolean).join('. ')])));

    const times = Object.keys(sm.firstByTag).map((t) => [tagLabel(t), fmtElapsed(sm.firstByTag[t])]);
    if (times.length) sec('Time to first decision by type', tableHtml(['Decision type', 'Elapsed'], times));

    sec('Timeline', tableHtml(['Elapsed', 'Type', 'Entry'],
      s.log.map((en) => [fmtElapsed(en.ms), (ENTRY_LABEL[en.kind] || en.kind) + ' #' + en.n, entryText(s, en)])));

    const exRows = [];
    for (const inj of injectList(s)) {
      if (inj.state.status !== 'released') continue;
      for (const x of inj.state.expect) exRows.push([inj.title, x.text, expectLabel(x.status), x.status === 'pending' ? '' : fmtElapsed(x.ms)]);
    }
    sec('Expected actions', tableHtml(['Inject', 'Expected action', 'Result', 'Elapsed'], exRows));

    const skipped = injectList(s).filter((x) => x.state.status === 'skipped').map((x) => x.title);
    if (skipped.length) sec('Injects not played', '<p>' + esc(skipped.join('; ')) + '</p>');

    sec('Findings', tableHtml(['Id', 'Kind', 'Category', 'Finding', 'Root cause'],
      s.findings.map((f) => [f.id, f.kind === 'gap' ? 'Gap' : 'Strength', categoryLabel(f.category), f.text, f.rootCause])));
    sec('Actions', tableHtml(['Id', 'Action', 'Owner', 'Due', 'Priority', 'Status'],
      s.actions.map((a) => [a.id, a.text, a.owner, a.due, priorityLabel(a.priority), a.status])));
    sec('Observations', block(s.result.observations));
    sec('Lessons learned', block(s.result.lessons));
    sec('Participants', tableHtml(['Name', 'Role', 'Present'],
      s.participants.map((p) => [(s.seal && !s.seal.includeNames) ? p.name + ' (not in the evidence record)' : p.name, p.role, p.present ? 'Yes' : 'No'])));
    sec('Sign-off', tableHtml(['Role', 'Name', 'Date'], s.signoff.map((x) => [x.role, x.name || '', x.date || ''])));

    let integrity = '<p>Log entries: ' + s.log.length + '.<br>Log head: <code>' + esc(chainHead(s)) + '</code>';
    if (sealed) integrity += '<br>Evidence record SHA-256: <code>' + esc(s.seal.recordHash) + '</code>';
    integrity += '</p>';
    if (o.verify) {
      const v = verifySession(s);
      integrity += '<p>' + (v.ok ? 'All integrity checks passed.' : 'Integrity checks failed: ' + esc(v.checks.filter((c) => !c.ok).map((c) => c.name).join(', ')) + '.') + '</p>';
    }
    integrity += '<p class="muted">Record the log head or the evidence hash somewhere that is not this file, such as a ticket or your GRC tool. A hash that sits only in the file it protects shows nothing if both are rewritten.</p>';
    sec('Integrity', integrity);
    out.push('<p class="muted">Generated by NaughtaDrill ' + esc(VERSION) + '.</p></main></body></html>');
    return out.join('');
  }

  const mdc = (v) => String(v == null ? '' : v).replace(/[\\`*_{}\[\]<>|]/g, '\\$&').replace(/\r?\n/g, ' ');

  function renderReportMarkdown(s) {
    const sm = summarize(s, s.clock.endedAt ? Date.parse(s.clock.endedAt) : undefined);
    const L = [];
    const table = (heads, rows) => {
      if (!rows.length) return;
      L.push('| ' + heads.join(' | ') + ' |', '| ' + heads.map(() => '---').join(' | ') + ' |');
      for (const r of rows) L.push('| ' + r.map(mdc).join(' | ') + ' |');
      L.push('');
    };
    L.push('# ' + mdc(s.meta.name), '', mdc(typeLabel(s.meta.type)) + ', ' + mdc(s.meta.date) + ', ' + (s.seal ? 'sealed ' + fmtUtc(s.seal.at) : 'draft, not sealed'), '');
    table(['Item', 'Value'], [
      ['Started', fmtUtc(s.clock.startedAt)], ['Ended', fmtUtc(s.clock.endedAt)], ['Elapsed', s.clock.startedAt ? fmtElapsed(sm.elapsedMs) : ''],
      ['Facilitator', s.meta.facilitator], ['Scribe', s.meta.scribe], ['Executive sponsor', s.meta.sponsor],
      ['Scenario', s.scenario ? s.scenario.title + ' ' + s.scenario.version : 'None'],
      ['Plans exercised', s.meta.plans.map((p) => p.name + (p.version ? ' ' + p.version : '')).join('; ')],
      ['Result', s.result.outcome ? ratingLabel(s.result.outcome) : '']
    ].filter((r) => r[1]));
    if (s.meta.scope) L.push('## Scope', '', mdc(s.meta.scope), '');
    if (s.meta.limitations) L.push('## Limitations', '', mdc(s.meta.limitations), '');
    if (s.objectives.length) { L.push('## Objectives', ''); table(['Objective', 'Success criterion', 'Rating', 'Measured'], s.objectives.map((o) => [o.text, o.criterion, ratingLabel(o.rating), o.measured])); }
    L.push('## Timeline', '');
    table(['Elapsed', 'Type', 'Entry'], s.log.map((en) => [fmtElapsed(en.ms), ENTRY_LABEL[en.kind] || en.kind, entryText(s, en)]));
    if (s.findings.length) { L.push('## Findings', ''); table(['Id', 'Kind', 'Category', 'Finding', 'Root cause'], s.findings.map((f) => [f.id, f.kind, categoryLabel(f.category), f.text, f.rootCause])); }
    if (s.actions.length) { L.push('## Actions', ''); table(['Id', 'Action', 'Owner', 'Due', 'Priority'], s.actions.map((a) => [a.id, a.text, a.owner, a.due, priorityLabel(a.priority)])); }
    if (s.result.observations) L.push('## Observations', '', mdc(s.result.observations), '');
    if (s.result.lessons) L.push('## Lessons learned', '', mdc(s.result.lessons), '');
    L.push('## Integrity', '', 'Log entries: ' + s.log.length, '', 'Log head: `' + chainHead(s) + '`', '');
    if (s.seal) L.push('Evidence record SHA-256: `' + s.seal.recordHash + '`', '');
    return L.join('\n');
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function concat(chunks) {
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out;
  }

  function zip(files, now) {
    const d = new Date(now == null ? Date.now() : now);
    const dosTime = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
    const dosDate = ((Math.max(1980, d.getUTCFullYear()) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
      const name = utf8(f.name);
      const data = f.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const v = new DataView(local.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
      v.setUint16(10, dosTime, true); v.setUint16(12, dosDate, true); v.setUint32(14, crc, true);
      v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, name.length, true); v.setUint16(28, 0, true);
      local.set(name, 30);
      chunks.push(local, data);
      const cen = new Uint8Array(46 + name.length);
      const c = new DataView(cen.buffer);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      cen.set(name, 46);
      central.push(cen);
      offset += local.length + data.length;
    }
    const cd = concat(central);
    const end = new Uint8Array(22);
    const e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cd.length, true); e.setUint32(16, offset, true);
    return concat(chunks.concat([cd, end]));
  }

  function slug(name) {
    const t = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
    return t || 'exercise';
  }

  function buildBundle(s, now) {
    // the date names the folder inside the zip, so only a plain date may reach it
    const base = slug(s.meta.name) + (DATE_RE.test(s.meta.date) ? '-' + s.meta.date : '');
    const files = [
      { name: base + '/after-action-report.html', data: utf8(renderReportHtml(s, { verify: true })) },
      { name: base + '/after-action-report.md', data: utf8(renderReportMarkdown(s)) },
      { name: base + '/actions.csv', data: utf8(actionsCsv(s)) },
      { name: base + '/register-row.csv', data: utf8(registerRowCsv(s)) }
    ];
    if (s.seal) files.push({ name: base + '/evidence.json', data: utf8(evidenceFile(s)) });
    files.push({ name: base + '/session.json', data: utf8(JSON.stringify(s, null, 2) + '\n') });
    files.push({ name: base + '/VERIFY.txt', data: utf8('Open session.json in the Verify tab of naughtadrill.html, or run: node verify.mjs session.json\n') });
    return zip(files, now);
  }

  function poisoned(v, depth) {
    if (depth > 24) return true;
    if (Array.isArray(v)) return v.some((x) => poisoned(x, depth + 1));
    if (isObj(v)) {
      for (const k of Object.keys(v)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
        if (poisoned(v[k], depth + 1)) return true;
      }
    }
    return false;
  }

  function sanitizeSession(input) {
    const errors = [];
    const fail = (m) => errors.push(m);
    if (!isObj(input)) return { ok: false, errors: ['The file is not an exercise'], session: null };
    if (poisoned(input, 0)) return { ok: false, errors: ['The file contains keys that are not allowed or is nested too deeply'], session: null };
    if (input.schema !== SESSION_SCHEMA) return { ok: false, errors: ['Not a NaughtaDrill exercise file (schema is ' + String(input.schema).slice(0, 40) + ')'], session: null };

    const s = (v, max) => {
      if (v === undefined || v === null) return '';
      if (typeof v !== 'string') { fail('A text field has the wrong type'); return ''; }
      if (v.length > max) { fail('A text field is longer than ' + max + ' characters'); return v.slice(0, max); }
      return v;
    };
    const arr = (v, max, what) => {
      if (v === undefined) return [];
      if (!Array.isArray(v)) { fail(what + ' must be a list'); return []; }
      if (v.length > max) { fail(what + ' has more than ' + max + ' items'); return v.slice(0, max); }
      return v;
    };
    const obj = (v, what) => { if (!isObj(v)) { fail(what + ' is missing'); return {}; } return v; };
    const oneOf = (v, set, dflt) => (set.includes(v) ? v : dflt);

    const out = { schema: SESSION_SCHEMA };
    out.id = /^[a-z0-9-]{4,64}$/.test(input.id) ? input.id : (fail('The exercise id is not valid'), randomId());
    out.tool = s(input.tool, 40);
    out.createdAt = s(input.createdAt, 40);
    out.updatedAt = s(input.updatedAt, 40);

    const m = obj(input.meta, 'meta');
    out.meta = {
      name: s(m.name, LIMITS.short), type: oneOf(m.type, EXERCISE_TYPES.map((t) => t.id), 'tabletop'),
      date: m.date == null || m.date === '' || DATE_RE.test(m.date) ? s(m.date, 10) : (fail('The exercise date is not a date'), ''),
      facilitator: s(m.facilitator, 100), scribe: s(m.scribe, 100), sponsor: s(m.sponsor, 100), location: s(m.location, 100),
      scope: s(m.scope, LIMITS.text), limitations: s(m.limitations, LIMITS.text),
      plans: arr(m.plans, LIMITS.plans, 'plans').map((p) => ({ name: s(isObj(p) ? p.name : '', 100), version: s(isObj(p) ? p.version : '', 40) })),
      rtoTarget: s(m.rtoTarget, 20), rtoMeasured: s(m.rtoMeasured, 20), rpoTarget: s(m.rpoTarget, 20), rpoMeasured: s(m.rpoMeasured, 20)
    };

    if (input.scenario === null) out.scenario = null;
    else {
      const sc = obj(input.scenario, 'scenario');
      const v = validateScenario(sc.data);
      if (!v.ok) v.errors.forEach((e) => fail('Embedded scenario: ' + e));
      out.scenario = { id: s(sc.id, 64), version: s(sc.version, 20), title: s(sc.title, LIMITS.short), hash: s(sc.hash, 64), custom: !!sc.custom, data: v.scenario };
    }

    out.participants = arr(input.participants, LIMITS.participants, 'participants').map((p) => {
      const q = isObj(p) ? p : {};
      return { id: s(q.id, 20), name: s(q.name, 100), role: s(q.role, 60), present: q.present !== false };
    });
    out.objectives = arr(input.objectives, 30, 'objectives').map((o) => {
      const q = isObj(o) ? o : {};
      return { id: s(q.id, 64), text: s(q.text, 400), criterion: s(q.criterion, 400), rating: oneOf(q.rating, RATINGS, ''), measured: s(q.measured, 200), comment: s(q.comment, 400) };
    });

    out.injects = {};
    const rawInj = obj(input.injects, 'injects');
    const expState = (e) => {
      const q = isObj(e) ? e : {};
      return { text: s(q.text, 500), status: oneOf(q.status, EXPECT_STATES, 'pending'), at: s(q.at, 40), ms: Number.isFinite(q.ms) ? q.ms : 0 };
    };
    const injState = (st) => {
      const q = isObj(st) ? st : {};
      return { status: oneOf(q.status, ['pending', 'released', 'skipped'], 'pending'), releasedAt: s(q.releasedAt, 40), ms: Number.isFinite(q.ms) ? q.ms : 0, expect: arr(q.expect, 12, 'expected actions').map(expState) };
    };
    if (out.scenario && out.scenario.data) for (const inj of out.scenario.data.injects) out.injects[inj.id] = injState(rawInj[inj.id]);

    out.adhoc = arr(input.adhoc, 50, 'ad hoc injects').map((a) => {
      const q = isObj(a) ? a : {};
      return {
        id: s(q.id, 20), adhoc: true, at: 0, clock: s(q.clock, 40), phase: 'Ad hoc', title: s(q.title, LIMITS.short), from: s(q.from, 100), body: s(q.body, LIMITS.text),
        roles: [], tags: [], questions: [], expect: arr(q.expect, 12, 'expected actions').map((x) => s(x, 500)), notes: '', state: injState(q.state)
      };
    });

    const KEYS = ['n', 't', 'ms', 'kind', 'text', 'by', 'tags', 'inject', 'ref', 'status', 'idx', 'clock', 'objectivesHash', 'prev', 'hash'];
    out.log = arr(input.log, LIMITS.log, 'log').map((en, i) => {
      const q = isObj(en) ? en : {};
      const e = {};
      for (const k of KEYS) {
        if (!has(q, k)) continue;
        const v = q[k];
        if (['n', 'ms', 'ref', 'idx'].includes(k)) { if (Number.isFinite(v)) e[k] = v; else fail('Log entry ' + (i + 1) + ' has a bad ' + k); }
        else if (k === 'tags') { if (Array.isArray(v) && v.length <= 8 && v.every((x) => typeof x === 'string' && x.length <= 24)) e.tags = v; else fail('Log entry ' + (i + 1) + ' has bad tags'); }
        else if (typeof v === 'string' && v.length <= (k === 'text' ? LIMITS.text : 200)) e[k] = v;
        else fail('Log entry ' + (i + 1) + ' has a bad ' + k);
      }
      if (!LOG_KINDS.includes(e.kind)) fail('Log entry ' + (i + 1) + ' has an unknown type');
      return e;
    });

    out.findings = arr(input.findings, LIMITS.findings, 'findings').map((f) => {
      const q = isObj(f) ? f : {};
      return { id: s(q.id, 20), kind: q.kind === 'strength' ? 'strength' : 'gap', category: oneOf(q.category, CATEGORIES.map((c) => c.id), 'process'), text: s(q.text, LIMITS.text), rootCause: s(q.rootCause, LIMITS.text), inject: s(q.inject, 64) };
    });
    out.actions = arr(input.actions, LIMITS.actions, 'actions').map((a) => {
      const q = isObj(a) ? a : {};
      return { id: s(q.id, 20), text: s(q.text, LIMITS.text), owner: s(q.owner, 100), due: /^\d{4}-\d{2}-\d{2}$/.test(q.due || '') ? q.due : '', priority: oneOf(q.priority, PRIORITIES, 'medium'), finding: s(q.finding, 64), status: q.status === 'closed' ? 'closed' : 'open' };
    });

    const c = obj(input.clock, 'clock');
    out.clock = {
      state: oneOf(c.state, ['idle', 'running', 'paused', 'ended'], 'idle'),
      runStartedAt: Number.isFinite(c.runStartedAt) ? c.runStartedAt : null,
      accumulatedMs: Number.isFinite(c.accumulatedMs) && c.accumulatedMs >= 0 ? c.accumulatedMs : 0,
      startedAt: s(c.startedAt, 40), endedAt: s(c.endedAt, 40)
    };
    const r = obj(input.result, 'result');
    out.result = { outcome: oneOf(r.outcome, OUTCOMES, ''), observations: s(r.observations, LIMITS.long), lessons: s(r.lessons, LIMITS.long) };
    out.signoff = arr(input.signoff, 6, 'sign-off').map((x) => {
      const q = isObj(x) ? x : {};
      return { role: s(q.role, 60), name: s(q.name, 100), date: s(q.date, 10) };
    });
    if (input.seal === null || input.seal === undefined) out.seal = null;
    else {
      const sl = obj(input.seal, 'seal');
      out.seal = { at: s(sl.at, 40), includeNames: !!sl.includeNames, head: s(sl.head, 64), recordHash: s(sl.recordHash, 64) };
    }
    return { ok: errors.length === 0, errors, session: out };
  }

  return {
    VERSION, SCENARIO_SCHEMA, SESSION_SCHEMA, EVIDENCE_SCHEMA, EXERCISE_TYPES, DECISION_TAGS, CATEGORIES, EXPECT_STATES, RATINGS, PRIORITIES, OUTCOMES, LIMITS,
    sha256Hex, sha256Bytes, canonical, randomId, cleanText, fmtElapsed, fmtUtc, typeLabel, tagLabel, categoryLabel, ratingLabel, expectLabel, priorityLabel,
    validateScenario, scenarioHash, newSession, cloneSetup, elapsedMs, startExercise, pauseExercise, resumeExercise, endExercise, recoverRunning,
    injectList, releaseInject, skipInject, addAdhocInject, markExpect, logEntry, amendEntry, addParticipant, parsePeople, addFinding, updateFinding, addAction, updateAction, removeItem, restoreItem,
    chainHead, verifyChain, verifySession, matchesRecorded, summarize, buildEvidence, sealSession, evidenceFile, isEvidence,
    csvCell, actionsCsv, registerRowCsv, esc, renderReportHtml, renderReportMarkdown, crc32, zip, slug, buildBundle, sanitizeSession, utf8
  };
});
