// SPIKE (spec 01 task 6.0): smallest runner. Task 8.1 replaces it with the specified one.
(function () {
  var cfg = window.__GHOST_HUNT__;
  function post(msg) {
    parent.postMessage(JSON.parse(JSON.stringify(msg)), '*');
  }
  function rectOf(node) {
    if (node.target.length !== 1 || typeof node.target[0] !== 'string') return null;
    var found = document.querySelectorAll(node.target[0]);
    if (found.length !== 1) return null;
    var r = found[0].getBoundingClientRect();
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  }
  function rules(list) {
    return list.map(function (r) {
      return {
        id: r.id,
        impact: r.impact || null,
        tags: r.tags,
        help: r.help,
        helpUrl: r.helpUrl,
        nodes: r.nodes.map(function (n) {
          return {
            target: n.target,
            html: n.html,
            impact: n.impact || null,
            failureSummary: n.failureSummary,
            any: n.any.map(function (c) {
              return { id: c.id, data: c.data, message: c.message };
            }),
            all: n.all.map(function (c) {
              return { id: c.id, data: c.data, message: c.message };
            }),
            none: n.none.map(function (c) {
              return { id: c.id, data: c.data, message: c.message };
            }),
            rect: rectOf(n),
          };
        }),
      };
    });
  }
  function start() {
    axe
      .run(document, {
        runOnly: { type: 'tag', values: cfg.tags },
        resultTypes: ['violations', 'incomplete'],
      })
      .then(function (res) {
        post({
          source: 'ghost-hunt-runner',
          nonce: cfg.nonce,
          type: 'result',
          payload: {
            axeVersion: axe.version,
            documentHeight: Math.max(
              document.documentElement.scrollHeight,
              document.body.scrollHeight,
            ),
            violations: rules(res.violations),
            incomplete: rules(res.incomplete),
          },
        });
      })
      .catch(function (e) {
        post({
          source: 'ghost-hunt-runner',
          nonce: cfg.nonce,
          type: 'error',
          message: String(e && e.message),
        });
      });
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
})();
