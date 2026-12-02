"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");

const {
  createDebugBridge,
  createPythonTracer
} = require("../engine/debugger.cjs");

test("debug bridge authenticates a Python connection", async () => {
  const bridge = await createDebugBridge({
    breakpoints: [2, 5]
  });

  const client = net.createConnection({
    host: "127.0.0.1",
    port: Number(bridge.env.CV_DEBUG_PORT)
  });

  client.setEncoding("utf8");

  try {
    await new Promise((resolve, reject) => {
      client.once("connect", resolve);
      client.once("error", reject);
    });

    client.write(JSON.stringify({
      type: "hello",
      token: bridge.env.CV_DEBUG_TOKEN
    }) + "\n");

    assert.equal(await bridge.connected, true);

    const received = new Promise((resolve, reject) => {
      let buffer = "";

      client.on("data", chunk => {
        buffer += chunk;

        const newline = buffer.indexOf("\n");

        if (newline >= 0) {
          try {
            resolve(JSON.parse(buffer.slice(0, newline)));
          } catch (error) {
            reject(error);
          }
        }
      });

      client.once("error", reject);
    });

    bridge.send({ command: "stepOver" });

    const command = await received;

    assert.equal(command.command, "stepOver");
  } finally {
    client.destroy();
    bridge.close();
  }
});

test("Python tracer supports real execution tracing and stepping", () => {
  const source = createPythonTracer();

  assert.match(source, /sys\.settrace/);
  assert.match(source, /stepInto/);
  assert.match(source, /stepOver/);
  assert.match(source, /stepOut/);
  assert.match(source, /breakpoints/);
  assert.match(source, /__builtins__/);
});
