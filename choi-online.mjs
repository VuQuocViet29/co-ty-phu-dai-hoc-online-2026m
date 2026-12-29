// Bấm đúp CHOI-ONLINE.bat (Windows) hoặc CHOI-ONLINE.command (Mac) để chạy file này.
// Tự tải cloudflared (nếu thiếu), bật server, lấy link công khai và mở trình duyệt.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, chmodSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const win = process.platform === 'win32';
const port = process.env.PORT || '3000';
const BASE = 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
const children = [];
const stop = (msg) => {
  if (msg) console.error('\n❌ ' + msg);
  children.forEach((c) => c.kill());
  process.exit(msg ? 1 : 0);
};
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

async function getCloudflared() {
  const local = dir + (win ? 'cloudflared.exe' : 'cloudflared');
  if (existsSync(local)) return local;
  if (!spawnSync('cloudflared', ['--version']).error) return 'cloudflared';
  const arch = process.arch === 'arm64' && !win ? 'arm64' : 'amd64';
  const file = win ? 'cloudflared-windows-amd64.exe' : process.platform === 'darwin' ? `cloudflared-darwin-${arch}.tgz` : `cloudflared-linux-${arch}`;
  console.log('Đang tải cloudflared (chỉ lần đầu, khoảng vài chục MB)...');
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`Tải cloudflared lỗi ${res.status}`);
  const tmp = dir + file + '.part';
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  if (file.endsWith('.tgz')) execFileSync('tar', ['-xzf', tmp, '-C', dir]);
  else renameSync(tmp, local);
  if (!win) chmodSync(local, 0o755);
  return local;
}

function openBrowser(url) {
  const [cmd, args] = win ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore' }).on('error', () => {});
}

try {
  const cloudflared = await getCloudflared();

  const server = spawn(process.execPath, [dir + 'server/server.js'], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT: port } });
  children.push(server);
  server.on('exit', () => stop(`Server không chạy được. Cổng ${port} có thể đang bận: đóng cửa sổ game cũ rồi thử lại.`));
  await new Promise((ok) => server.stdout.once('data', ok));

  const tunnel = spawn(cloudflared, ['tunnel', '--url', `http://localhost:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(tunnel);
  tunnel.on('error', (e) => stop('Không chạy được cloudflared: ' + e.message));
  tunnel.on('exit', () => stop('Đường hầm bị ngắt. Kiểm tra mạng rồi chạy lại.'));
  console.log('Đang xin link công khai...');
  let found = false, output = '';
  const watch = (chunk) => {
    if (found) return;
    output += chunk;
    const m = output.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
    if (!m) return;
    found = true;
    console.log(`\n✅ XONG! Link chơi:\n\n    ${m[0]}\n\nĐang mở trình duyệt. Tạo phòng rồi bấm "Chép link mời".\nGIỮ cửa sổ này mở trong lúc chơi. Đóng nó là tắt game.\n`);
    setTimeout(() => openBrowser(m[0]), 5000); // chờ link kịp có hiệu lực
  };
  tunnel.stdout.on('data', watch);
  tunnel.stderr.on('data', watch);
} catch (e) {
  stop(e.message + '\nKiểm tra mạng rồi chạy lại.');
}
