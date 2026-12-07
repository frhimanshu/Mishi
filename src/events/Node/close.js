const RESET = "\x1b[0m";
const PINK = 0xfce0e5;

function paint(text) {
  const r = (PINK >> 16) & 255;
  const g = (PINK >> 8) & 255;
  const b = PINK & 255;
  return `\x1b[38;2;${r};${g};${b}m${text}${RESET}`;
}

function line(name, message) {
  return `${paint("[Lavalink]")} ${paint(name)} | ${message}`;
}


module.exports = {
  name: "close",
  run: async (client, name, code, reason) => {
    if (code && code.toString().includes("ETIMEDOUT")) {
      return;
    }

    client.logger.log(
      line(
        name,
        `Connection closed | Code: ${code ?? "Unknown"} | Reason: ${reason || "No reason provided"}`,
      ),
      "warn",
    );
  },
};
