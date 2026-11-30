// Runs inside the sandboxed audit frame (spec 01, R2.3 and R2.8). Plain JavaScript with no
// imports: it is loaded with `?raw` and inlined as a <script nonce="...">, after axe-core and
// the config script. Do not serialize TypeScript functions into this file (tech.md).
(function () {
  'use strict';

  var SOURCE = 'ghost-hunt-runner';
  var MAX_ERROR_LENGTH = 300;
  var config = window.__GHOST_HUNT__;

  function post(message) {
    // The frame has an opaque origin, so '*' is the only possible target. The payload is the
    // user's own page data; the parent only trusts it after checking source, nonce and schema.
    parent.postMessage(JSON.parse(JSON.stringify(message)), '*');
  }

  function postError(error) {
    var text = String((error && error.message) || error);
    post({
      source: SOURCE,
      nonce: config && config.nonce,
      type: 'error',
      message: text.slice(0, MAX_ERROR_LENGTH),
    });
  }

  // R2.8: a click inside the audited page must never load another document.
  function cancelNavigation() {
    document.addEventListener(
      'click',
      function (event) {
        var target = event.target;
        if (target && target.closest && target.closest('a, area')) event.preventDefault();
      },
      true,
    );
    document.addEventListener(
      'submit',
      function (event) {
        event.preventDefault();
      },
      true,
    );
  }

  // Selectors are resolved against the very document that axe audited, here in the frame.
  // A selector that does not match exactly one element, or that crosses a shadow root or a
  // frame, gives no rectangle rather than a wrong one.
  function rectFor(target) {
    if (target.length !== 1 || typeof target[0] !== 'string') return null;
    try {
      var found = document.querySelectorAll(target[0]);
      if (found.length !== 1) return null;
      var r = found[0].getBoundingClientRect();
      return {
        x: r.left + window.scrollX,
        y: r.top + window.scrollY,
        width: r.width,
        height: r.height,
      };
    } catch (e) {
      return null;
    }
  }

  function checks(list) {
    return list.map(function (c) {
      return { id: c.id, data: c.data, message: c.message };
    });
  }

  function rules(list) {
    return list.map(function (rule) {
      return {
        id: rule.id,
        impact: rule.impact || null,
        tags: rule.tags,
        help: rule.help,
        helpUrl: rule.helpUrl,
        nodes: rule.nodes.map(function (node) {
          return {
            target: node.target,
            html: node.html,
            impact: node.impact || null,
            failureSummary: node.failureSummary,
            any: checks(node.any),
            all: checks(node.all),
            none: checks(node.none),
            rect: rectFor(node.target),
          };
        }),
      };
    });
  }

  function audit() {
    return axe
      .run(document, {
        runOnly: { type: 'tag', values: config.tags },
        resultTypes: ['violations', 'incomplete'],
      })
      .then(function (results) {
        var body = document.body;
        post({
          source: SOURCE,
          nonce: config.nonce,
          type: 'result',
          payload: {
            axeVersion: axe.version,
            documentHeight: Math.max(
              document.documentElement.scrollHeight,
              body ? body.scrollHeight : 0,
            ),
            violations: rules(results.violations),
            incomplete: rules(results.incomplete),
          },
        });
      });
  }

  function start() {
    try {
      audit().catch(postError);
    } catch (e) {
      postError(e);
    }
  }

  try {
    if (!config || typeof config.nonce !== 'string' || !Array.isArray(config.tags)) {
      throw new Error('The runner config is missing.');
    }
    cancelNavigation();
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
  } catch (e) {
    postError(e);
  }
})();
