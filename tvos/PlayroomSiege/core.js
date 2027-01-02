(function() {
	// src/core/config.ts
	/** Alla startvärden samlade, justera efter speltester. */
	var CFG = {
		tile: 60,
		cols: 32,
		rows: 18,
		matchSeconds: 360,
		vehicleRadius: 22,
		speed: 210,
		/** Fartfaktor med full last. */
		fullLoadFactor: .7,
		/** Fartfaktor med tomt batteri. */
		emptyBatteryFactor: .35,
		maxBlocks: 8,
		hitsToBreak: 3,
		respawnSeconds: 3,
		invulnerableSeconds: 1.5,
		batteryMax: 100,
		batteryDrainPerSecond: 1.4,
		batteryHomeChargePerSecond: 25,
		fireCooldown: .45,
		shotSpeed: 620,
		shotLifetime: 1.1,
		shotBounces: 2,
		shotRadius: 8,
		/** Siktehjälp: halv konvinkel i radianer och räckvidd. */
		aimAssistAngle: .35,
		aimAssistRange: 520,
		wallCost: 2,
		wallHp: 3,
		buildReach: 100,
		captureSeconds: 5,
		flagCaptureRadius: 48,
		baseCaptureRadius: 115,
		pointsPerFort: 3,
		pointsPerBase: 1,
		maxFloorBlocks: 16,
		blockSpawnSeconds: 1.6,
		baseBlockSeconds: 6,
		maxFloorBatteries: 2,
		batterySpawnSeconds: 12
	};
	var WIDTH = CFG.cols * CFG.tile;
	var HEIGHT = CFG.rows * CFG.tile;
	// src/core/map.ts
	var tileCenter = (col, row) => ({
		x: (col + .5) * CFG.tile,
		y: (row + .5) * CFG.tile
	});
	var mirrorCol = (col) => CFG.cols - 1 - col;
	/** Fortets förbestämda murplatser: kanten på en 5x5-ruta runt flaggan. */
	function fort(player, mirrored) {
		const flagCol = 3;
		const flagRow = 8;
		const built = /* @__PURE__ */ new Set([
			"1,6",
			"1,7",
			"1,8",
			"1,9",
			"1,10",
			"2,6",
			"3,6",
			"2,10",
			"3,10",
			"5,8"
		]);
		const slots = [];
		for (let row = 6; row <= 10; row++) for (let col = 1; col <= 5; col++) {
			if (!(Math.abs(row - flagRow) === 2 || Math.abs(col - flagCol) === 2)) continue;
			slots.push({
				col: mirrored ? mirrorCol(col) : col,
				row,
				hp: built.has(`${col},${row}`) ? CFG.wallHp : 0
			});
		}
		const side = (col) => mirrored ? mirrorCol(col) : col;
		return {
			home: player,
			owner: player,
			flag: tileCenter(side(flagCol), flagRow),
			spawn: tileCenter(side(2), flagRow),
			slots,
			captureBy: null,
			capture: 0
		};
	}
	/** Banan "Barnrummet", spegelvänd så att båda sidor har samma läge. */
	function playroom() {
		const base = (kind, row) => ({
			kind,
			col: 15,
			row,
			owner: null,
			captureBy: null,
			capture: 0,
			blockTimer: 0
		});
		return {
			forts: [fort(0, false), fort(1, true)],
			bases: [
				base("shoebox", 2),
				base("pillows", 8),
				base("dollhouse", 14)
			],
			obstacles: [
				{
					col: 9,
					row: 3,
					w: 1,
					h: 3,
					kind: "books"
				},
				{
					col: 9,
					row: 12,
					w: 1,
					h: 3,
					kind: "books"
				},
				{
					col: 11,
					row: 8,
					w: 2,
					h: 1,
					kind: "crayons"
				}
			].flatMap((o) => [o, {
				...o,
				col: CFG.cols - o.col - o.w
			}])
		};
	}
	// src/core/rng.ts
	/** Deterministisk slump (mulberry32) så att matcher kan återskapas. */
	function random(state) {
		state.seed = state.seed + 0x6d2b79f5 | 0;
		let t = Math.imul(state.seed ^ state.seed >>> 15, 1 | state.seed);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	}
	// src/core/types.ts
	var NO_INPUT = {
		moveX: 0,
		moveY: 0,
		fire: false,
		build: false
	};
	// src/core/game.ts
	function createGame(seed = 1) {
		const map = playroom();
		const state = {
			...map,
			vehicles: map.forts.map((f, id) => ({
				id,
				x: f.spawn.x,
				y: f.spawn.y,
				angle: id === 0 ? 0 : Math.PI,
				blocks: 0,
				battery: CFG.batteryMax,
				hits: 0,
				respawnIn: 0,
				invulnerable: 0,
				cooldown: 0,
				buildHeld: false,
				moving: false
			})),
			shots: [],
			pickups: [],
			timeLeft: CFG.matchSeconds,
			blockTimer: 0,
			batteryTimer: CFG.batterySpawnSeconds,
			seed,
			over: false,
			winner: null,
			events: []
		};
		for (let i = 0; i < 5; i++) spawnPair(state, "block");
		return state;
	}
	var distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
	var alive = (v) => v.respawnIn <= 0;
	var baseCenter = (b) => ({
		x: (b.col + 1) * CFG.tile,
		y: (b.row + 1) * CFG.tile
	});
	/** Möbler och läger: fasta för alla. */
	function isFurniture(state, col, row) {
		if (col < 0 || row < 0 || col >= CFG.cols || row >= CFG.rows) return true;
		const inside = (c, r, w, h) => col >= c && col < c + w && row >= r && row < r + h;
		return state.obstacles.some((o) => inside(o.col, o.row, o.w, o.h)) || state.bases.some((b) => inside(b.col, b.row, 2, 2));
	}
	function wallAt(state, col, row) {
		for (const fort of state.forts) for (const slot of fort.slots) if (slot.hp > 0 && slot.col === col && slot.row === row) return {
			fort,
			slot
		};
		return null;
	}
	/** Murar stoppar alla, även ägaren. Den som byggt in sig får skjuta sig ut. */
	function isSolid(state, col, row) {
		return isFurniture(state, col, row) || wallAt(state, col, row) !== null;
	}
	function overlapsTile(v, col, row) {
		const t = CFG.tile;
		const nx = Math.min((col + 1) * t, Math.max(col * t, v.x));
		const ny = Math.min((row + 1) * t, Math.max(row * t, v.y));
		return Math.hypot(v.x - nx, v.y - ny) < CFG.vehicleRadius;
	}
	function score(state, player) {
		const forts = state.forts.filter((f) => f.owner === player && f.home !== player).length;
		const bases = state.bases.filter((b) => b.owner === player).length;
		return forts * CFG.pointsPerFort + bases * CFG.pointsPerBase;
	}
	function step(state, inputs, dt) {
		state.events = [];
		if (state.over) return;
		state.timeLeft = Math.max(0, state.timeLeft - dt);
		for (const v of state.vehicles) stepVehicle(state, v, inputs[v.id] ?? NO_INPUT, dt);
		separateVehicles(state);
		state.shots = state.shots.filter((s) => stepShot(state, s, dt));
		collectPickups(state);
		spawnPickups(state, dt);
		stepCaptures(state, dt);
		checkEnd(state);
	}
	function emit(state, type, at, player) {
		state.events.push({
			type,
			x: at.x,
			y: at.y,
			player
		});
	}
	function stepVehicle(state, v, input, dt) {
		const buildPressed = input.build && !v.buildHeld;
		v.buildHeld = input.build;
		if (!alive(v)) {
			v.respawnIn -= dt;
			if (v.respawnIn <= 0) respawn(state, v);
			return;
		}
		v.invulnerable = Math.max(0, v.invulnerable - dt);
		v.cooldown = Math.max(0, v.cooldown - dt);
		let mx = input.moveX;
		let my = input.moveY;
		const length = Math.hypot(mx, my);
		if (length > 1) {
			mx /= length;
			my /= length;
		}
		v.moving = length > .15;
		if (v.moving) {
			v.angle = Math.atan2(my, mx);
			let speed = CFG.speed * (1 - (1 - CFG.fullLoadFactor) * (v.blocks / CFG.maxBlocks));
			if (v.battery <= 0) speed *= CFG.emptyBatteryFactor;
			moveVehicle(state, v, mx * speed * dt, my * speed * dt);
			v.battery = Math.max(0, v.battery - CFG.batteryDrainPerSecond * dt);
		}
		if (state.forts.some((f) => f.owner === v.id && distance(v, f.flag) < CFG.tile * 2)) v.battery = Math.min(CFG.batteryMax, v.battery + CFG.batteryHomeChargePerSecond * dt);
		if (input.fire && v.cooldown <= 0) fire(state, v);
		if (buildPressed) build(state, v);
	}
	function moveVehicle(state, v, dx, dy) {
		v.x += dx;
		pushOut(state, v);
		v.y += dy;
		pushOut(state, v);
	}
	/** Knuffar ut vagnen ur fasta rutor (cirkel mot rektangel). */
	function pushOut(state, v) {
		const r = CFG.vehicleRadius;
		const t = CFG.tile;
		v.x = Math.min(WIDTH - r, Math.max(r, v.x));
		v.y = Math.min(HEIGHT - r, Math.max(r, v.y));
		for (let row = Math.floor((v.y - r) / t); row <= Math.floor((v.y + r) / t); row++) for (let col = Math.floor((v.x - r) / t); col <= Math.floor((v.x + r) / t); col++) {
			if (!isSolid(state, col, row)) continue;
			const nx = Math.min((col + 1) * t, Math.max(col * t, v.x));
			const ny = Math.min((row + 1) * t, Math.max(row * t, v.y));
			const d = Math.hypot(v.x - nx, v.y - ny);
			if (d >= r) continue;
			if (d > 0) {
				v.x = nx + (v.x - nx) / d * r;
				v.y = ny + (v.y - ny) / d * r;
			} else {
				const exits = [
					{
						d: v.x - col * t,
						x: col * t - r,
						y: v.y
					},
					{
						d: (col + 1) * t - v.x,
						x: (col + 1) * t + r,
						y: v.y
					},
					{
						d: v.y - row * t,
						x: v.x,
						y: row * t - r
					},
					{
						d: (row + 1) * t - v.y,
						x: v.x,
						y: (row + 1) * t + r
					}
				].sort((a, b) => a.d - b.d);
				v.x = exits[0].x;
				v.y = exits[0].y;
			}
		}
	}
	function separateVehicles(state) {
		const [a, b] = state.vehicles;
		if (!alive(a) || !alive(b)) return;
		const d = distance(a, b);
		const min = CFG.vehicleRadius * 2;
		if (d >= min || d === 0) return;
		const push = (min - d) / 2;
		const ux = (b.x - a.x) / d;
		const uy = (b.y - a.y) / d;
		moveVehicle(state, a, -ux * push, -uy * push);
		moveVehicle(state, b, ux * push, uy * push);
	}
	/** Vinkeln mot närmaste mål i siktkonen, annars rakt fram. */
	function aimAngle(state, v) {
		const targets = [];
		for (const other of state.vehicles) if (other.id !== v.id && alive(other)) targets.push({
			at: other,
			weight: .5
		});
		for (const f of state.forts) {
			if (f.owner === v.id) continue;
			for (const s of f.slots) if (s.hp > 0) targets.push({
				at: tileCenter(s.col, s.row),
				weight: 1
			});
		}
		let best = v.angle;
		let bestCost = 1e400;
		for (const { at, weight } of targets) {
			const d = distance(v, at);
			if (d > CFG.aimAssistRange) continue;
			const angle = Math.atan2(at.y - v.y, at.x - v.x);
			const off = Math.abs(Math.atan2(Math.sin(angle - v.angle), Math.cos(angle - v.angle)));
			if (off > CFG.aimAssistAngle) continue;
			const cost = d * weight * (1 + off);
			if (cost < bestCost) {
				bestCost = cost;
				best = angle;
			}
		}
		return best;
	}
	function fire(state, v) {
		v.cooldown = CFG.fireCooldown;
		const angle = aimAngle(state, v);
		state.shots.push({
			owner: v.id,
			x: v.x,
			y: v.y,
			vx: Math.cos(angle) * CFG.shotSpeed,
			vy: Math.sin(angle) * CFG.shotSpeed,
			life: CFG.shotLifetime,
			bounces: CFG.shotBounces
		});
		emit(state, "shot", v, v.id);
	}
	/** Returnerar false när skottet ska tas bort. */
	function stepShot(state, shot, dt) {
		shot.life -= dt;
		if (shot.life <= 0) return false;
		const parts = Math.max(1, Math.ceil(CFG.shotSpeed * dt / (CFG.tile / 4)));
		for (let i = 0; i < parts; i++) {
			const px = shot.x;
			const py = shot.y;
			shot.x += shot.vx * dt / parts;
			shot.y += shot.vy * dt / parts;
			for (const v of state.vehicles) {
				if (v.id === shot.owner || !alive(v)) continue;
				if (distance(shot, v) < CFG.vehicleRadius + CFG.shotRadius) {
					hitVehicle(state, v, shot.owner);
					return false;
				}
			}
			const col = Math.floor(shot.x / CFG.tile);
			const row = Math.floor(shot.y / CFG.tile);
			const wall = wallAt(state, col, row);
			if (wall) {
				wall.slot.hp -= 1;
				emit(state, wall.slot.hp === 0 ? "wallBreak" : "wallHit", tileCenter(col, row), shot.owner);
				return false;
			}
			if (isFurniture(state, col, row)) {
				if (shot.bounces <= 0) return false;
				shot.bounces -= 1;
				if (Math.floor(px / CFG.tile) !== col) shot.vx = -shot.vx;
				if (Math.floor(py / CFG.tile) !== row) shot.vy = -shot.vy;
				shot.x = px;
				shot.y = py;
				emit(state, "bounce", shot, shot.owner);
			}
		}
		return true;
	}
	function hitVehicle(state, v, by) {
		if (v.invulnerable > 0) return;
		v.hits += 1;
		if (v.hits < CFG.hitsToBreak) {
			emit(state, "hit", v, by);
			return;
		}
		for (let i = 0; i < v.blocks; i++) {
			const a = i / v.blocks * Math.PI * 2;
			const x = v.x + Math.cos(a) * 45;
			const y = v.y + Math.sin(a) * 45;
			const free = !isFurniture(state, Math.floor(x / CFG.tile), Math.floor(y / CFG.tile));
			state.pickups.push({
				kind: "block",
				x: free ? x : v.x,
				y: free ? y : v.y
			});
		}
		v.blocks = 0;
		v.respawnIn = CFG.respawnSeconds;
		emit(state, "broken", v, v.id);
	}
	function respawn(state, v) {
		const fort = state.forts.find((f) => f.home === v.id);
		v.x = fort.spawn.x;
		v.y = fort.spawn.y;
		v.respawnIn = 0;
		v.hits = 0;
		v.battery = CFG.batteryMax;
		v.invulnerable = CFG.invulnerableSeconds;
		emit(state, "respawn", v, v.id);
	}
	/** Murplatsen som byggknappen skulle påverka just nu. */
	function buildTarget(state, v) {
		let best = null;
		let bestCost = 1e400;
		for (const fort of state.forts) {
			if (fort.owner !== v.id) continue;
			for (const slot of fort.slots) {
				if (slot.hp >= CFG.wallHp) continue;
				const at = tileCenter(slot.col, slot.row);
				if (slot.hp === 0 && state.vehicles.some((o) => alive(o) && overlapsTile(o, slot.col, slot.row))) continue;
				const d = distance(v, at);
				if (d >= CFG.buildReach) continue;
				const cost = d - ((at.x - v.x) * Math.cos(v.angle) + (at.y - v.y) * Math.sin(v.angle)) / (d || 1) * 20;
				if (cost < bestCost) {
					bestCost = cost;
					best = slot;
				}
			}
		}
		return best;
	}
	function build(state, v) {
		if (v.blocks < CFG.wallCost) return;
		const slot = buildTarget(state, v);
		if (!slot) return;
		v.blocks -= CFG.wallCost;
		slot.hp = CFG.wallHp;
		emit(state, "build", tileCenter(slot.col, slot.row), v.id);
	}
	function collectPickups(state) {
		state.pickups = state.pickups.filter((p) => {
			for (const v of state.vehicles) {
				if (!alive(v) || distance(v, p) > CFG.vehicleRadius + 16) continue;
				if (p.kind === "block") {
					if (v.blocks >= CFG.maxBlocks) continue;
					v.blocks += 1;
					emit(state, "pickup", p, v.id);
				} else {
					if (v.battery > CFG.batteryMax - 5) continue;
					v.battery = CFG.batteryMax;
					emit(state, "charge", p, v.id);
				}
				return false;
			}
			return true;
		});
	}
	function isFreeSpot(state, col, row) {
		if (isFurniture(state, col, row)) return false;
		if (state.forts.some((f) => {
			const fc = Math.floor(f.flag.x / CFG.tile);
			const fr = Math.floor(f.flag.y / CFG.tile);
			return Math.abs(col - fc) <= 2 && Math.abs(row - fr) <= 2;
		})) return false;
		const at = tileCenter(col, row);
		return !state.pickups.some((p) => distance(p, at) < CFG.tile / 2);
	}
	/** Lägger ut två saker spegelvänt så att ingen sida gynnas. */
	function spawnPair(state, kind) {
		for (let attempt = 0; attempt < 20; attempt++) {
			const col = 1 + Math.floor(random(state) * (CFG.cols / 2 - 1));
			const row = 2 + Math.floor(random(state) * (CFG.rows - 3));
			const mirrored = CFG.cols - 1 - col;
			if (!isFreeSpot(state, col, row) || !isFreeSpot(state, mirrored, row)) continue;
			state.pickups.push({
				kind,
				...tileCenter(col, row)
			}, {
				kind,
				...tileCenter(mirrored, row)
			});
			return;
		}
	}
	function spawnPickups(state, dt) {
		const count = (kind) => state.pickups.filter((p) => p.kind === kind).length;
		state.blockTimer -= dt;
		if (state.blockTimer <= 0) {
			state.blockTimer = CFG.blockSpawnSeconds;
			if (count("block") < CFG.maxFloorBlocks) spawnPair(state, "block");
		}
		state.batteryTimer -= dt;
		if (state.batteryTimer <= 0) {
			state.batteryTimer = CFG.batterySpawnSeconds;
			if (count("battery") < CFG.maxFloorBatteries) spawnPair(state, "battery");
		}
		for (const base of state.bases) {
			if (base.owner === null) continue;
			base.blockTimer -= dt;
			if (base.blockTimer > 0) continue;
			base.blockTimer = CFG.baseBlockSeconds;
			const center = baseCenter(base);
			if (state.pickups.filter((p) => distance(p, center) < CFG.tile * 2.5).length >= 3) continue;
			const a = random(state) * Math.PI * 2;
			state.pickups.push({
				kind: "block",
				x: center.x + Math.cos(a) * CFG.tile * 1.6,
				y: center.y + Math.sin(a) * CFG.tile * 1.6
			});
		}
	}
	/**
	* En erövring går framåt när exakt en utmanare är på plats och ägaren inte
	* försvarar. Lämnar utmanaren platsen sjunker mätaren igen.
	*/
	function advanceCapture(target, owner, present, dt) {
		const rate = dt / CFG.captureSeconds;
		if (present.length === 1 && present[0] !== owner) {
			const who = present[0];
			if (target.captureBy !== who) {
				target.captureBy = who;
				target.capture = 0;
			}
			target.capture += rate;
			if (target.capture >= 1 - 1e-9) {
				target.capture = 0;
				target.captureBy = null;
				return who;
			}
		} else if (present.length < 2) {
			target.capture = Math.max(0, target.capture - rate * 2);
			if (target.capture === 0) target.captureBy = null;
		}
		return null;
	}
	function stepCaptures(state, dt) {
		const within = (at, radius) => state.vehicles.filter((v) => alive(v) && distance(v, at) <= radius).map((v) => v.id);
		for (const fort of state.forts) {
			const taker = advanceCapture(fort, fort.owner, within(fort.flag, CFG.flagCaptureRadius), dt);
			if (taker === null) continue;
			fort.owner = taker;
			emit(state, "capture", fort.flag, taker);
		}
		for (const base of state.bases) {
			const center = baseCenter(base);
			const taker = advanceCapture(base, base.owner, within(center, CFG.baseCaptureRadius), dt);
			if (taker === null) continue;
			base.owner = taker;
			base.blockTimer = 1;
			emit(state, "capture", center, taker);
		}
	}
	function checkEnd(state) {
		if (new Set(state.forts.map((f) => f.owner)).size === 1) state.winner = state.forts[0].owner;
		else if (state.timeLeft <= 0) {
			const a = score(state, 0);
			const b = score(state, 1);
			state.winner = a === b ? null : a > b ? 0 : 1;
		} else return;
		state.over = true;
		emit(state, "end", {
			x: WIDTH / 2,
			y: HEIGHT / 2
		}, state.winner ?? -1);
	}
	// src/core/ai.ts
	var LEVELS = {
		/** throttle: hur hårt datorn gasar. fireChance: hur villigt den skjuter. */
		easy: {
			throttle: .6,
			fireChance: .25,
			think: .6,
			attackAt: 200
		},
		normal: {
			throttle: .9,
			fireChance: .8,
			think: .3,
			attackAt: 90
		}
	};
	function createBot(player, difficulty, seed = 7) {
		return {
			player,
			difficulty,
			seed,
			clock: player * .15,
			elapsed: 0,
			goal: null,
			path: [],
			fire: false
		};
	}
	function botInput(state, bot, dt) {
		const me = state.vehicles[bot.player];
		if (!alive(me)) {
			bot.goal = null;
			bot.path = [];
			return NO_INPUT;
		}
		const level = LEVELS[bot.difficulty];
		bot.elapsed += dt;
		bot.clock -= dt;
		if (bot.clock <= 0) {
			bot.clock = level.think;
			bot.goal = chooseGoal(state, bot, me);
			bot.path = findPath(state, me, bot.goal.at);
			bot.fire = random(bot) < level.fireChance;
		}
		const goal = bot.goal;
		if (!goal) return NO_INPUT;
		while (bot.path.length && distance(me, bot.path[0]) < 14) bot.path.shift();
		let next = bot.path[0] ?? goal.at;
		const arrived = distance(me, goal.at) <= goal.reach;
		let fire = false;
		const blocked = wallAt(state, Math.floor(next.x / CFG.tile), Math.floor(next.y / CFG.tile)) !== null && distance(me, next) < CFG.tile * 1.8;
		const enemy = state.vehicles.find((v) => v.id !== me.id && alive(v) && distance(me, v) < 360);
		let moveX = 0;
		let moveY = 0;
		if (blocked || !arrived) {
			const d = distance(me, next) || 1;
			const gas = blocked && d < CFG.tile * 1.2 ? .2 : level.throttle;
			moveX = (next.x - me.x) / d * gas;
			moveY = (next.y - me.y) / d * gas;
		}
		if (blocked) fire = true;
		else if (enemy && bot.fire) {
			const d = distance(me, enemy);
			if (arrived) {
				moveX = (enemy.x - me.x) / d * .2;
				moveY = (enemy.y - me.y) / d * .2;
			}
			const toEnemy = Math.atan2(enemy.y - me.y, enemy.x - me.x);
			fire = Math.cos(toEnemy - me.angle) > .9 && !ownWallBetween(state, me, enemy);
		}
		const build = !!goal.build && me.blocks >= CFG.wallCost && buildTarget(state, me) !== null && !me.buildHeld;
		return {
			moveX,
			moveY,
			fire,
			build
		};
	}
	function chooseGoal(state, bot, me) {
		const nearest = (items) => items.slice().sort((a, b) => distance(me, a) - distance(me, b))[0];
		const home = state.forts.find((f) => f.home === me.id);
		if (home.capture > .1) return {
			at: home.flag,
			reach: 30
		};
		if (me.battery < 15) {
			const battery = nearest(state.pickups.filter((p) => p.kind === "battery"));
			return battery ? {
				at: battery,
				reach: 4
			} : {
				at: home.flag,
				reach: 30
			};
		}
		const gaps = home.owner === me.id ? home.slots.filter((s) => s.hp === 0 && !overlapsTile(me, s.col, s.row)) : [];
		if (gaps.length > 2 && me.blocks >= 4) return {
			at: nearest(gaps.map((s) => ({
				...tileCenter(s.col, s.row),
				s
			}))),
			reach: CFG.buildReach - 20,
			build: true
		};
		const blocks = state.pickups.filter((p) => p.kind === "block");
		if (me.blocks < 4 && blocks.length && distance(me, nearest(blocks)) < 600) return {
			at: nearest(blocks),
			reach: 4
		};
		const base = nearest(state.bases.filter((b) => b.owner !== me.id).map((b) => ({
			...baseCenter(b),
			b
		})));
		const enemyFort = state.forts.find((f) => f.owner !== me.id);
		if (enemyFort && (!base || bot.elapsed > LEVELS[bot.difficulty].attackAt)) return {
			at: enemyFort.flag,
			reach: 20
		};
		if (base) return {
			at: base,
			reach: CFG.baseCaptureRadius - 25
		};
		return {
			at: home.flag,
			reach: 30
		};
	}
	/** Så att datorn inte skjuter sönder sitt eget fort i onödan. */
	function ownWallBetween(state, me, to) {
		const steps = Math.ceil(distance(me, to) / (CFG.tile / 4));
		for (let i = 1; i <= steps; i++) {
			const x = me.x + (to.x - me.x) * i / steps;
			const y = me.y + (to.y - me.y) * i / steps;
			if (wallAt(state, Math.floor(x / CFG.tile), Math.floor(y / CFG.tile))?.fort.owner === me.id) return true;
		}
		return false;
	}
	/**
	* Kortaste vägen på rutnätet. Murar kostar extra (de kan skjutas sönder), helst
	* inte de egna. Möbler och läger går inte att passera.
	*/
	function findPath(state, me, to) {
		const { cols, rows, tile } = CFG;
		const index = (c, r) => r * cols + c;
		const start = index(Math.floor(me.x / tile), Math.floor(me.y / tile));
		const goalCol = Math.floor(to.x / tile);
		const goalRow = Math.floor(to.y / tile);
		const cost = new Array(cols * rows).fill(1e400);
		const from = new Array(cols * rows).fill(-1);
		const open = [start];
		cost[start] = 0;
		let best = start;
		let bestH = 1e400;
		while (open.length) {
			let pick = 0;
			for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[pick]]) pick = i;
			const current = open.splice(pick, 1)[0];
			const c = current % cols;
			const r = Math.floor(current / cols);
			const h = Math.abs(c - goalCol) + Math.abs(r - goalRow);
			if (h < bestH) {
				bestH = h;
				best = current;
			}
			if (h === 0) break;
			for (const [dc, dr] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			]) {
				const nc = c + dc;
				const nr = r + dr;
				if (isFurniture(state, nc, nr)) continue;
				const wall = wallAt(state, nc, nr);
				const step = wall ? 1 + wall.slot.hp * (wall.fort.owner === me.id ? 6 : 3) : 1;
				const n = index(nc, nr);
				if (cost[current] + step >= cost[n]) continue;
				cost[n] = cost[current] + step;
				from[n] = current;
				if (!open.includes(n)) open.push(n);
			}
		}
		const path = [];
		for (let n = best; n !== start && n >= 0; n = from[n]) path.unshift(tileCenter(n % cols, Math.floor(n / cols)));
		if (bestH === 0) path.push(to);
		return path;
	}
	// src/core/bridge.ts
	/**
	* Ingången för tvOS: Swift anropar de här funktionerna i JavaScriptCore och får
	* tillbaka läget som JSON.
	*/
	var state = createGame();
	var bots = [];
	var humans = 0;
	var events = [];
	/** humans: antal spelare med handkontroll. Datorn tar resten. */
	function newGame(seed, players, difficulty = "normal") {
		state = createGame(seed);
		humans = players;
		bots = [0, 1].slice(humans).map((p) => createBot(p, difficulty, seed + p));
		events = [];
	}
	/** controls: [x, y, skjut, bygg] för varje mänsklig spelare i tur och ordning. */
	function tick(controls, dt) {
		const inputs = [NO_INPUT, NO_INPUT];
		for (let p = 0; p * 4 < controls.length; p++) {
			const [moveX, moveY, fire, build] = controls.slice(p * 4, p * 4 + 4);
			inputs[p] = {
				moveX,
				moveY,
				fire: !!fire,
				build: !!build
			};
		}
		for (const bot of bots) inputs[bot.player] = botInput(state, bot, dt);
		step(state, inputs, dt);
		events.push(...state.events);
	}
	function snapshot() {
		const ghosts = state.vehicles.slice(0, humans).filter((v) => alive(v) && v.blocks >= CFG.wallCost).map((v) => buildTarget(state, v)).filter((slot) => slot !== null);
		const json = JSON.stringify({
			...state,
			events,
			ghosts,
			score: [score(state, 0), score(state, 1)]
		});
		events = [];
		return json;
	}
	globalThis.Siege = {
		newGame,
		tick,
		snapshot
	};
})();
