const {spawn} = require('child_process');

const SSH_TARGET = 'deploy@90.156.229.58';
const REMOTE_API = '/srv/api';
const REMOTE_TMP = '~/apiTmp';
const SERVICE = 'api';
const WSL_ARCHIVE = '/tmp/dnd-api-deploy.tar.gz';
const REMOTE_ARCHIVE = '~/dnd-api-deploy.tar.gz';

const WSL_PATH = process.cwd()
	.replace(/^([A-Z]):/, (_, d) => `/mnt/${d.toLowerCase()}`)
	.replace(/\\/g, '/');

function run(cmd, args, opts = {}) {
	return new Promise((resolve, reject) => {
		const proc = spawn(cmd, args, opts);
		proc.on('close', (code) => {
			if (code === 0) resolve();
			else reject(new Error(`"${cmd}" завершился с кодом ${code}`));
		});
	});
}

function askPassword(prompt) {
	return new Promise((resolve) => {
		process.stdout.write(prompt);
		const chars = [];
		process.stdin.setRawMode(true);
		process.stdin.resume();
		process.stdin.setEncoding('utf8');
		const onData = (char) => {
			if (char === '\r' || char === '\n') {
				process.stdin.setRawMode(false);
				process.stdin.pause();
				process.stdin.removeListener('data', onData);
				process.stdout.write('\n');
				resolve(chars.join(''));
			} else if (char === '') {
				process.exit();
			} else if (char === '') {
				chars.pop();
			} else {
				chars.push(char);
			}
		};
		process.stdin.on('data', onData);
	});
}

function sshSudo(cmd, password) {
	return new Promise((resolve, reject) => {
		const proc = spawn('ssh', [SSH_TARGET, `sudo -S -p "" ${cmd}`], {
			stdio: ['pipe', 'inherit', 'inherit'],
		});
		proc.stdin.write(password + '\n');
		proc.stdin.end();
		proc.on('close', (code) => {
			if (code === 0) resolve();
			else reject(new Error(`sudo "${cmd}" завершился с кодом ${code}`));
		});
	});
}

const SSH_OPTS = ['-o', 'ServerAliveInterval=30', '-o', 'ServerAliveCountMax=10'];

const ssh = (cmd) =>
	run('ssh', [...SSH_OPTS, SSH_TARGET, cmd], {stdio: ['ignore', 'inherit', 'inherit']});

// nvm инициализируется в ~/.bashrc, который не выполняется в неинтерактивной
// оболочке, поэтому без явной загрузки npm из WSL резолвится в виндовый (interop).
// --exec обязателен: без него wsl склеивает аргументы и теряет кавычки.
const WSL_NVM_INIT =
	'export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"; nvm use node >/dev/null 2>&1';

const wslArgs = (cmd) => ['--exec', 'bash', '--login', '-c', `${WSL_NVM_INIT}; ${cmd}`];

const wsl = (cmd) => run('wsl', wslArgs(cmd), {stdio: ['ignore', 'inherit', 'inherit']});

async function checkWslDeps() {
	const deps = {
		rsync: 'sudo apt install rsync',
		tar: 'sudo apt install tar',
		npm: 'установить Node.js через NVM: nvm install 22',
	};
	const missing = [];
	for (const [dep, hint] of Object.entries(deps)) {
		try {
			await run('wsl', wslArgs(`which ${dep}`), {stdio: 'ignore'});
		} catch {
			missing.push(`  ${dep}  →  ${hint}`);
		}
	}
	if (missing.length) {
		throw new Error(`WSL: отсутствуют зависимости:\n${missing.join('\n')}`);
	}
	console.log('WSL: все зависимости на месте.\n');
}

async function timed(label, fn) {
	console.log(`\n=== ${label} ===`);
	const t = Date.now();
	await fn();
	const sec = ((Date.now() - t) / 1000).toFixed(1);
	console.log(`✓ ${label}: ${sec}с`);
}

async function main() {
	const totalStart = Date.now();

	console.log('=== Проверка WSL ===');
	await checkWslDeps();

	console.log('=== Ввод sudo-пароля ===');
	const sudoPass = await askPassword('sudo-пароль: ');
	await sshSudo('true', sudoPass);
	console.log('Пароль принят.');

	// Сборка идёт в WSL: на сервер уезжает готовый build и node_modules без dev-зависимостей.
	// node_modules собираются под Linux, поэтому нативные модули (bcrypt) подходят серверу.
	await timed('Сборка в WSL', () =>
		wsl(`cd "${WSL_PATH}" && npm install --no-audit --no-fund && npm run build && npm prune --omit=dev`),
	);

	await timed('Архивирование', () =>
		wsl(`tar czf ${WSL_ARCHIVE} -C "${WSL_PATH}" build node_modules package.json`),
	);

	// prune вырезает dev-зависимости из рабочего дерева — возвращаем их, чтобы после
	// деплоя локально снова были tsc, codegen и прочие инструменты
	await timed('Восстановление dev-зависимостей', () =>
		wsl(`cd "${WSL_PATH}" && npm install --no-audit --no-fund`),
	);

	await timed('Копирование архива на сервер', () =>
		run('wsl', ['rsync', '-az', '--info=progress2', WSL_ARCHIVE, `${SSH_TARGET}:${REMOTE_ARCHIVE}`], {
			stdio: ['ignore', 'inherit', 'inherit'],
		}),
	);

	await timed('Распаковка на сервере', () =>
		ssh(`mkdir -p ${REMOTE_TMP} && tar xzf ${REMOTE_ARCHIVE} -C ${REMOTE_TMP} && rm ${REMOTE_ARCHIVE}`),
	);

	await timed('Атомарный своп', () =>
		sshSudo(`rsync -ar --delete ${REMOTE_TMP}/ ${REMOTE_API}/`, sudoPass),
	);

	await timed('Перезапуск сервиса', () => sshSudo(`systemctl restart ${SERVICE}`, sudoPass));

	await timed('Очистка', () => ssh(`rm -rf ${REMOTE_TMP}`));

	const total = ((Date.now() - totalStart) / 1000).toFixed(1);
	console.log(`\n=== Готово. Общее время: ${total}с ===`);
}

main().catch((e) => {
	console.error(e.message);
	process.exit(1);
});
