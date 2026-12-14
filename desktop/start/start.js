// The start screen: which mode, which server, and what to do when it can't be
// reached. All it can do is make the three calls in preload.ts.
const app = window.dossier;
const element = (id) => document.getElementById(id);

function show(id) {
  for (const section of ["choose", "server", "unreachable", "starting", "local-problem"]) element(section).hidden = section !== id;
}

const MESSAGES = {
  invalid: "这看起来不像一个地址。请试试类似 https://dossier.example.com 的格式。",
  unreachable: "无法连接该地址。请检查地址，并确认服务器正在运行。",
  certificate: "无法信任该服务器的证书，因此 Dossier 不会连接。",
  "not-dossier": "这看起来不是 Dossier 服务器。",
  unencrypted: "这个地址没有加密，密码会以明文传输。除非你信任当前网络，否则请使用 https://。再次点击「连接」继续。",
};

let confirmedAddress = null;

function setMessage(status) {
  const message = element("server-message");
  message.textContent = MESSAGES[status] ?? "";
  message.classList.toggle("warning", status === "unencrypted");
}

function showServerForm(address = "") {
  show("server");
  element("address").value = address;
  setMessage(null);
  element("address").focus();
}

element("pick-server").addEventListener("click", () => showServerForm());
element("pick-local").addEventListener("click", () => void app.useThisComputer());
element("problem-retry").addEventListener("click", () => void app.retry());
element("problem-download").addEventListener("click", () => void app.openReleases());
element("problem-choose").addEventListener("click", () => {
  show("choose");
  element("pick-local").focus();
});
element("back").addEventListener("click", () => {
  show("choose");
  element("pick-server").focus();
});
element("address").addEventListener("input", () => {
  confirmedAddress = null;
  setMessage(null);
});

element("server-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const address = element("address").value;
  const connect = element("connect");
  connect.disabled = true;
  connect.textContent = "连接中…";
  setMessage(null);
  try {
    const { status } = await app.connect(address, confirmedAddress === address);
    if (status === "unencrypted") confirmedAddress = address;
    if (status !== "ok") {
      setMessage(status);
      element("address").focus();
    }
  } finally {
    connect.disabled = false;
    connect.textContent = "连接";
  }
});

element("retry").addEventListener("click", async () => {
  const retry = element("retry");
  retry.disabled = true;
  retry.textContent = "正在重试…";
  element("retry-message").textContent = "";
  try {
    const { status } = await app.retry();
    if (status !== "ok") element("retry-message").textContent = status === "unreachable" ? "仍然没有响应。" : MESSAGES[status];
  } finally {
    retry.disabled = false;
    retry.textContent = "重试";
    retry.focus();
  }
});

function showProblem({ kind, detail, log }) {
  const newer = kind === "newer-database";
  element("problem-title").textContent = newer ? "这些数据需要更新版本的 Dossier" : kind === "port-busy" ? "有另一个程序占用了端口" : "Dossier 无法启动";
  element("problem-text").textContent = newer ? "你的数据上次被更新版本的 Dossier 使用过，这个版本无法打开。数据没有被修改。请从发布页面下载最新版本。" : detail;
  element("problem-log").textContent = newer ? "" : `The log is at ${log}`;
  element("problem-retry").hidden = newer;
  element("problem-download").hidden = !newer;
  show("local-problem");
  element(newer ? "problem-download" : "problem-retry").focus();
}

async function start() {
  const state = await app.state();
  element("version").textContent = `Dossier ${state.version}`;
  element("change").onclick = () => showServerForm(state.address);
  element("pick-local").disabled = !state.localAvailable;
  element("local-note").hidden = state.localAvailable;
  if (state.screen === "starting") return show("starting");
  if (state.screen === "local-problem") return showProblem(state);
  if (state.screen === "server") return showServerForm(state.address);
  if (state.screen === "unreachable") {
    element("unreachable-title").textContent = state.certificate ? "无法信任服务器的证书" : "无法连接你的服务器";
    element("unreachable-text").textContent = state.certificate
      ? `${state.address} sent a certificate Dossier can't trust, so it won't connect.`
      : `${state.address} isn't answering. Check that it's running and that you're online.`;
    show("unreachable");
    element("retry").focus();
    return;
  }
  show("choose");
}

void start();
