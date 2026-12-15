const { execFile } = require("node:child_process");
const dns = require("node:dns");
const net = require("node:net");
const ipaddr = require("ipaddr.js");

const GLOBAL_IPV6 = ipaddr.parseCIDR("2000::/3");
const SPECIAL_IPV6 = ["2001::/23", "2002::/16", "3fff::/20"].map((range) => ipaddr.parseCIDR(range));
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const TCP_PORT = 443;
const CHECK_TIMEOUT_MS = 2000;

function parseHost(value) {
  if (typeof value !== "string") return null;
  const host = value.trim();
  if (!host || host.length > 254 || host.includes("%")) return null;
  if (net.isIP(host)) return host;

  const name = host.replace(/\.$/, "");
  if (name.length > 253 || /^[0-9.]+$/.test(name)) return null;
  return name.split(".").every((label) => HOST_LABEL.test(label)) ? host : null;
}

function isPublicAddress(address) {
  const parsed = ipaddr.parse(address);
  if (parsed.range() !== "unicast") return false;
  if (parsed.kind() === "ipv4") return true;
  return parsed.match(GLOBAL_IPV6) && !SPECIAL_IPV6.some((range) => parsed.match(range));
}

function resolveHost(host) {
  const signal = AbortSignal.timeout(CHECK_TIMEOUT_MS);
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    dns.lookup(host, { all: true }, (error, addresses) => {
      signal.removeEventListener("abort", abort);
      if (error) reject(error);
      else resolve(addresses);
    });
  });
}

function checkPing({ address, family }) {
  const windows = process.platform === "win32";
  const mac = process.platform === "darwin";
  const familyFlag = family === 6 ? "-6" : "-4";
  const waitSeconds = String(CHECK_TIMEOUT_MS / 1000);
  const waitMilliseconds = String(CHECK_TIMEOUT_MS);
  const command = mac && family === 6 ? "ping6" : "ping";
  const flags = windows
    ? [familyFlag, "-n", "1", "-w", waitMilliseconds]
    : mac
      ? ["-c", "1"]
      : [familyFlag, "-c", "1", "-W", waitSeconds];

  return new Promise((resolve) => {
    // The child receives fixed options and a numeric address, with no shell.
    execFile(command, [...flags, address], {
      timeout: 4000, maxBuffer: 8192, windowsHide: true,
    }, (error, stdout) => {
      if (error?.code === "ENOENT") {
        resolve({ status: "error", detail: "Ping is unavailable in this environment." });
      } else if (error || (windows && !/(?:TTL=\d+|[=<]\s*\d+\s*ms\b)/i.test(stdout))) {
        resolve({ status: "down", detail: "No ICMP echo reply." });
      } else {
        resolve({ status: "up", detail: stdout.trim().slice(0, 800) || "ICMP echo reply received." });
      }
    });
  });
}

function checkPublicTcp({ address, family }) {
  const start = performance.now();
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: address, family, port: TCP_PORT });
    const finish = (status, detail) => {
      socket.destroy();
      resolve({ status, detail });
    };
    socket.setTimeout(CHECK_TIMEOUT_MS);
    socket.once("connect", () => {
      const elapsed = Math.round(performance.now() - start);
      finish("up", "TCP port 443 accepted the connection (" + elapsed + " ms).");
    });
    socket.once("timeout", () => finish("down", "No TCP reply from port 443 within 2 seconds."));
    socket.once("error", () => finish("down", "Could not connect to TCP port 443."));
  });
}

async function checkHost(host, hosted) {
  const family = net.isIP(host);
  const name = host.replace(/\.$/, "");
  if (hosted && !family && !name.includes(".")) {
    return { status: "blocked", detail: "Hosted checks require a public hostname or IP address." };
  }

  let addresses;
  try {
    addresses = family ? [{ address: host, family }] : await resolveHost(host);
  } catch (error) {
    if (error.name === "TimeoutError") {
      return { status: "down", detail: "Host name lookup timed out." };
    }
    return { status: "down", detail: "Host name could not be resolved." };
  }
  if (!addresses.length) {
    return { status: "down", detail: "Host name could not be resolved." };
  }

  if (hosted) {
    if (addresses.some(({ address }) => !isPublicAddress(address))) {
      return { status: "blocked", detail: "Hosted checks require a public hostname or IP address." };
    }
    // Connect directly to a vetted address, without a second name lookup.
    return checkPublicTcp(addresses.find((address) => address.family === 4) || addresses[0]);
  }

  return checkPing(addresses[0]);
}

module.exports = { checkHost, parseHost };
