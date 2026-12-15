// Injected before loading the local test fixture. No app dependency on the
// harness: all non-diagnostic checks also run on an unmodified published build.
export function installProbe({ diagnostic }) {
  const data = window.measure = { active: null, rows: [], pending: 0, errors: [], requests: [], replies: 0,
    timeOrigin: performance.timeOrigin, stale: 0, diagnostic };
  const expected = [], plans = [], payloads = [];
  const editorSource = () => window.rmdEditorProbe.read(document.querySelector('#source-editor'));
  let activeSource, lastVisible = -1, observer;
  const findRow = source => {
    if (source == null) return;
    const index = expected.lastIndexOf(source);
    return index < 0 ? undefined : data.rows[index];
  };
  const apply = (source, change) => source.slice(0, change.from) + change.insert + source.slice(change.to);
  const bytes = input => input == null ? 0 : new TextEncoder().encode(JSON.stringify(input)).length;
  const workerPurpose = name => name.includes('local-compile-worker') ? 'preview' :
    name.includes('analysis-') ? 'analysis' : name.includes('completion-') ? 'completion' : null;
  let workerId = 0;
  window.Worker = class extends Worker {
    constructor(url, ...args) {
      super(url, ...args);
      const file = new URL(url, location.href).pathname.split('/').at(-1), purpose = workerPurpose(file);
      if (!purpose) return;
      const id = ++workerId, sends = new Map(), sources = new Map();
      const post = this.postMessage.bind(this);
      this.postMessage = (msg, ...args) => {
        if (typeof msg?.id !== 'number' || (typeof msg.source !== 'string' && !msg.edit)) return post(msg, ...args);
        const base = sources.get(msg.baseRevision);
        const input = msg.source ?? (base == null ? null : apply(base, msg.edit));
        if (msg.revision != null) sources.set(msg.revision, input);
        if (sources.size > 5) sources.delete(sources.keys().next().value);
        const row = findRow(input);
        const request = { purpose, worker: id, file, documentId: msg.documentId ?? null,
          id: msg.id, revision: msg.revision, sourceRevision: msg.sourceRevision, traceId: msg.traceId,
          baseRevision: msg.baseRevision, keyIndex: row?.index, sourceUnits: input?.length,
          transferredUnits: msg.edit ? msg.edit.insert.length : msg.source.length,
          analysis: msg.includeAuthorAnalysis === true };
        if (purpose === 'preview' && data.active && !row) data.errors.push(['unknown input revision', request]);
        if (purpose === 'preview') data.pending++;
        data.requests.push(request);
        sends.set(msg.id, { request, row });
        request.sent = performance.now();
        return post(msg, ...args);
      };
      this.addEventListener('message', ({ data: reply }) => {
        const received = performance.now(), sent = sends.get(reply?.id);
        if (!sent) return;
        const { request, row } = sent;
        if (reply.kind === 'author-analysis') {
          sends.delete(reply.id);
          data.pending--;
          if (reply.revision !== request.revision || (reply.documentId ?? null) !== request.documentId ||
              reply.sourceRevision !== request.sourceRevision) data.errors.push(['analysis identity', request]);
          if (row) row.analysisMs = reply.analysisMs;
          if (sent.payload) sent.payload.analysis = reply.analysis;
          return;
        }
        request.received = received;
        request.rtt = received - request.sent;
        if (!reply.analysisPending) sends.delete(reply.id);
        if (reply.revision !== request.revision || (reply.documentId ?? null) !== request.documentId ||
            reply.sourceRevision !== request.sourceRevision) data.errors.push(['revision identity', request]);
        if (diagnostic && reply.__rmdP4Trace) {
          const trace = reply.__rmdP4Trace;
          for (const field of ['id', 'revision', 'sourceRevision', 'traceId', 'documentId']) {
            if ((trace[field] ?? null) !== (request[field] ?? null)) data.errors.push(['worker trace mismatch', field]);
          }
          if (!row || purpose !== 'preview') request.workerTrace = trace;
        }
        request.backend = reply.metrics?.backend;
        request.route = reply.metrics?.route;
        if (purpose !== 'preview') return;
        if (!reply.analysisPending) data.pending--;
        data.replies++;
        if (!reply.ok || (!reply.patch && !reply.flatResult && !reply.result?.ok) ||
            reply.metrics?.backend !== 'v3' || reply.metrics.fallbackReason) {
          data.errors.push({ id: reply.id, metrics: reply.metrics, ok: reply.ok, result: reply.result?.ok });
        }
        if (!row) return;
        row.calls++;
        const nodes = reply.patch?.document.nodes;
        const prose = reply.patch?.document.prose;
        Object.assign(row, { sent: request.sent, received, sentEpoch: performance.timeOrigin + request.sent,
          receivedEpoch: performance.timeOrigin + received, rtt: request.rtt, compile: reply.metrics?.compileMs,
          analysisMs: reply.metrics?.analysisMs, patchEncodeMs: reply.metrics?.patchEncodeMs,
          backend: reply.metrics?.backend, route: reply.metrics?.route, fallbackReason: reply.metrics?.fallbackReason,
          wire: reply.patch ? 'patch' : 'full', compactProse: Boolean(prose),
          shifted: prose ? prose.ids.length - 1 : nodes?.filter(n => n.subtree).length,
          records: prose ? 1 : nodes?.length, removed: reply.patch?.document.removed?.length, revision: reply.revision,
          documentId: request.documentId, sourceRevision: reply.sourceRevision, requestId: request.id,
          traceId: request.traceId, purpose, analysis: request.analysis });
        if (diagnostic) {
          // Do not stringify a large analysis in the timed message handler.
          sent.payload = { row, patch: reply.patch, analysis: reply.analysis };
          payloads.push(sent.payload);
          row.incremental = reply.incremental;
          row.workerMetrics = reply.metrics;
          row.workerTrace = reply.__rmdP4Trace;
          data.translated = new Set(nodes?.filter(n => n.subtree).map(n => n.id));
        }
      });
      this.addEventListener('error', e => data.errors.push(e.message));
    }
  };

  if (diagnostic) {
    // Only diagnostic builds call this from preview acceptance and the preview layout effect.
    window.__rmdPreviewProbe = (stage, source, detail) => {
      const row = findRow(source);
      if (!row) return;
      if (stage === 'committed' && row.index < lastVisible) data.stale++;
      row[stage] ??= performance.mark('rmd-' + stage + ':' + row.index).startTime;
      if (stage === 'accepted') row.hostMetrics = detail;
      if (stage === 'committed') row.runtimeToCommitMs = detail;
    };
  }

  const checkPreview = stage => {
    if (stage.getAttribute('aria-busy') !== 'false') return;
    const view = stage.querySelector('.local-document');
    if (!view) return;
    const latest = data.active;
    const plan = plans[latest.index];
    const target = plan.table ? view.querySelector('tbody td') :
      Array.from(view.children).slice(0, 8).find(node => node.textContent === plan.text);
    if (!target || target.textContent !== plan.text) {
      // A continuous prefix is unique. Observe a regression even after the
      // latest value first appeared and before the next key arrives.
      if (plan.typing && lastVisible >= 0) {
        const prefix = view.children[1]?.textContent;
        if (prefix && plans.slice(0, lastVisible).some(other => other.text === prefix)) data.stale++;
      }
      return;
    }
    if (latest.dom != null || latest.received == null) return;
    const row = latest;
    row.dom = performance.mark('rmd-dom:' + row.index).startTime;
    if (diagnostic) {
      row.newRoots ??= 0;
      row.unchangedRootRenders ??= 0;
      row.rootMounts ??= 0;
    }
    row.sourceMatches = editorSource() === expected[row.index];
    if (!row.sourceMatches) data.errors.push(['wrong editor source', row.index]);
    if (row.index < lastVisible) data.stale++;
    for (let i = lastVisible + 1; i < row.index; i++) {
      // A later, verified source contains every preceding character of a burst.
      if (plan.typing && expected[row.index].length > expected[i].length &&
          plan.text.startsWith(plans[i].text)) data.rows[i].supersededBy = row.index;
    }
    lastVisible = row.index;
    requestAnimationFrame(() => {
      row.raf = performance.mark('rmd-raf:' + row.index).startTime;
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        row.afterRaf = performance.now() - row.start;
        const rect = target.getBoundingClientRect(), clip = document.querySelector('.editor-preview').getBoundingClientRect();
        row.visible = target.isConnected && rect.width > 0 && rect.height > 0 && rect.bottom > Math.max(0, clip.top)
          && rect.top < Math.min(innerHeight, clip.bottom) && rect.right > Math.max(0, clip.left)
          && rect.left < Math.min(innerWidth, clip.right) && target.textContent === plan.text;
        channel.port1.close(); channel.port2.close();
      };
      channel.port2.postMessage(null);
    });
  };
  window.previewMeasurements = () => {
    // These are proxies, not structured-clone wire sizes. Diagnostic runs
    // retain only one short sample batch and are excluded from latency gates.
    for (const { row, patch, analysis } of payloads) {
      row.patchJsonBytes = bytes(patch);
      row.analysisJsonBytes = bytes(analysis);
    }
    payloads.length = 0;
    return data;
  };
  window.previewFinalMatches = () => {
    const plan = plans.at(-1);
    const view = document.querySelector('.preview-stage[aria-busy="false"] .local-document');
    if (!view || !plan || editorSource() !== activeSource) return false;
    return plan.table ? view.querySelector('tbody td')?.textContent === plan.text :
      Array.from(view.children).slice(0, 8).some(node => node.textContent === plan.text);
  };
  document.addEventListener('keydown', e => {
    if (!e.isTrusted || e.key === 'Control' || e.key === 'Shift' || !data.plan?.length) return;
    const plan = data.plan.shift();
    if (!e.target?.closest('.cm-editor') || plan.key !== e.key.toLowerCase()) {
      data.errors.push('Unexpected keyboard event: ' + e.key); return;
    }
    const row = data.active = { index: data.rows.length, start: e.timeStamp, key: e.key, calls: 0 };
    row.observed = performance.mark('rmd-key:' + row.index).startTime;
    data.rows.push(row);
    plans.push(plan);
    activeSource = apply(activeSource ?? editorSource(), plan.change);
    expected.push(activeSource);
    if (observer) return;
    const stage = document.querySelector('.preview-stage');
    observer = new MutationObserver(records => {
      if (diagnostic) {
        const row = data.active;
        for (const record of records) {
          if (record.type !== 'childList') continue;
          if (record.target.classList?.contains('local-document')) {
            row.newRoots = (row.newRoots ?? 0) + record.addedNodes.length;
          }
        }
      }
      checkPreview(stage);
    });
    observer.observe(stage, { subtree: true, attributes: true, attributeFilter: ['aria-busy'], characterData: true, childList: true });
  }, true);
}

// This optional observer is deliberately isolated from the scored bundle. It
// counts React 19 work on node-bearing function components, not DOM writes or
// an estimate from the number of shifted source ranges. Bail out on reused
// branches. The same wrapper never runs during the production latency pass.
export function installRenderProbe() {
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id, root) {
      const measurement = window.measure, row = measurement?.active;
      if (!row || !row.received || !root.current) return;
      row.reactCommits = (row.reactCommits ?? 0) + 1;
      const mounted = new Set(), unchanged = new Set(), changed = new Set();
      const pending = [root.current];
      while (pending.length) {
        const fiber = pending.pop();
        if (!fiber) continue;
        const previous = fiber.alternate;
        const node = fiber.memoizedProps?.node;
        if (node?.id && node.range && (fiber.flags & 1)) {
          if (!previous) mounted.add(node.id);
          else if (node === previous.memoizedProps?.node || measurement.translated?.has(node.id)) {
            if (!unchanged.has(node.id)) {
              const byKind = row.unchangedByKind ??= {};
              const kind = node.name ?? node.type;
              byKind[kind] = (byKind[kind] ?? 0) + 1;
            }
            unchanged.add(node.id);
          }
          else changed.add(node.id);
        }
        if (fiber.child && fiber.child !== previous?.child) {
          for (let child = fiber.child; child; child = child.sibling) pending.push(child);
        }
      }
      row.rootMounts = (row.rootMounts ?? 0) + mounted.size;
      row.unchangedRootRenders = (row.unchangedRootRenders ?? 0) + unchanged.size;
      row.reusedRootsChanged = (row.reusedRootsChanged ?? 0) + changed.size;
    },
  };
}
