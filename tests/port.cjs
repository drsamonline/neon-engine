// tests/port.cjs — the harness must never take a port it does not own.
//
// On 2026-12-16 `npm test` died before a single assertion ran:
//   listen EADDRINUSE: address already in use 127.0.0.1:8080
// The cause was the harness, not the engine: the tests read `PORT`, and the host
// (this sandbox, and many CI images) exports `PORT` for its OWN server. So the
// smoke and world tests inherited a port already owned by another process and
// could never bind — the suite reported "broken" for a reason that had nothing
// to do with the code under test.
//
// This test pins the fix without a browser, so it runs in milliseconds:
//   * `PORT` is ignored, even when it names a socket that is demonstrably taken;
//   * port 0 gets a real, free port back from the OS and that port serves the
//     harness page;
//   * the test's own variable (NEON_TEST_PORT) still pins a port, and a value
//     that is not a port is a named error rather than a mystery bind failure.
//
// Run: node tests/port.cjs
'use strict';
const http = require('http');
const { testPort, serve, PAGE_PATH } = require('./harness.cjs');

let pass = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  failures.push(name + (detail ? ' — ' + detail : ''));
}

/** Bind a socket the way the host's own server does: it owns the port, not us. */
function squatter() {
  return new Promise((resolve, reject) => {
    const s = http.createServer((req, res) => { res.writeHead(204); res.end(); });
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
}

/** Listen on a taken port, resolving with the error instead of throwing. */
function listenExpectingFailure(port) {
  return new Promise((resolve) => {
    const s = http.createServer();
    s.on('error', (e) => resolve(e));
    s.on('listening', () => { s.close(); resolve(null); });
    s.listen(port, '127.0.0.1');
  });
}

function get(port, path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
  });
}

async function main() {
  const held = await squatter();
  const busyPort = held.address().port;
  // Every server this test opens is closed in the finally below, so a failing
  // assertion exits with a failure instead of hanging on a listening socket.
  let server = null;
  const saved = { PORT: process.env.PORT, NEON_TEST_PORT: process.env.NEON_TEST_PORT };
  try {

    // The premise: that port really is unusable to anyone else. If this is not
    // true the rest of the test proves nothing, so it is asserted, not assumed.
    const collision = await listenExpectingFailure(busyPort);
    ok('a port held by another process refuses a second bind', collision && collision.code === 'EADDRINUSE',
      collision ? 'got ' + collision.code : 'the second bind succeeded — the premise is wrong');

    // 1. The host's PORT is ignored, even when it points at the taken socket.
    process.env.PORT = String(busyPort);
    delete process.env.NEON_TEST_PORT;
    ok('testPort() ignores PORT, whatever it says', testPort() === 0, 'got ' + testPort());

    // 2. …so the harness binds a free port of the OS's choosing, not the busy one.
    server = await serve(testPort());
    const port = server.address().port;
    ok('the harness binds a real port', Number.isInteger(port) && port > 0, 'got ' + port);
    ok('the harness never binds the port PORT named', port !== busyPort, 'both are ' + port);

    const res = await get(port, PAGE_PATH);
    ok('the harness page is served on the assigned port', res.status === 200, 'HTTP ' + res.status);
    ok('the page served is the harness document', /Neon Engine test harness/.test(res.body),
      'body starts: ' + JSON.stringify(res.body.slice(0, 40)));

    // 3. The test's own variable still pins a port, and a bad value is named.
    const pinned = await squatter();
    const pinPort = pinned.address().port;
    await new Promise((r) => pinned.close(r));
    process.env.NEON_TEST_PORT = String(pinPort);
    ok('NEON_TEST_PORT pins the port when set', testPort() === pinPort, 'got ' + testPort());
    process.env.NEON_TEST_PORT = 'eight-thousand';
    let threw = null;
    try { testPort(); } catch (e) { threw = e; }
    ok('a NEON_TEST_PORT that is not a port is a named error',
      threw && /NEON_TEST_PORT is not a port/.test(threw.message), threw ? threw.message : 'no error thrown');

  } finally {
    if (saved.PORT === undefined) delete process.env.PORT; else process.env.PORT = saved.PORT;
    if (saved.NEON_TEST_PORT === undefined) delete process.env.NEON_TEST_PORT;
    else process.env.NEON_TEST_PORT = saved.NEON_TEST_PORT;
    if (server) await new Promise((r) => server.close(r));
    await new Promise((r) => held.close(r));
  }

  if (failures.length) {
    console.error('port test FAILED');
    for (const f of failures) console.error('  FAIL: ' + f);
    process.exitCode = 1;
    return;
  }
  console.log('port test passed — ' + pass + ' assertions');
}

main().then(
  () => process.exit(process.exitCode || 0),
  (e) => { console.error('FAIL: ' + e.message); process.exit(1); },
);
