import SpriteKit

/// Spelplanen. Allt som står upp ritas bakifrån och fram, så att närmare saker täcker.
@MainActor
final class Board {
    private struct Motion {
        var x = 0.0, y = 0.0, travelled = 0.0, recoil = 0.0, hurt = 0.0, dust = 0.0
    }

    let node = SKNode()
    private let textures: Textures
    private let pool: SpritePool
    private let effects: Effects
    private var motion = [Motion(), Motion()]
    /// Murar som just träffats eller byggts, per ruta.
    private var shaking: [String: Double] = [:]
    private var building: [String: Double] = [:]
    private var quake = 0.0
    private var baseRings: [SKShapeNode] = []
    private var flagRings: [SKShapeNode] = []
    private var captureRings: [String: (back: SKShapeNode, front: SKShapeNode)] = [:]

    private static let tile = 60.0

    init(textures: Textures) {
        self.textures = textures
        pool = SpritePool(parent: node)
        effects = Effects(parent: node, textures: textures)
        let floor = SKSpriteNode(texture: textures["background"], size: CGSize(width: 1920, height: 1080))
        floor.position = CGPoint(x: 960, y: 540)
        floor.zPosition = -10
        node.addChild(floor)
    }

    func clear() {
        effects.clear()
        motion = [Motion(), Motion()]
        shaking = [:]
        building = [:]
        quake = 0
    }

    private static func key(_ x: Double, _ y: Double) -> String { "\(Int(x / tile)),\(Int(y / tile))" }

    func handle(_ e: Snapshot.Event) {
        let key = Self.key(e.x, e.y)
        switch e.type {
        case "shot":
            motion[e.player].recoil = 1
            effects.flash(e.x, e.y - 16, size: 70, life: 0.14)
        case "wallHit", "wallBreak":
            shaking[key] = 1
            // Bitarna har murens färg, alltså motsatt skyttens.
            effects.chips(e.x, e.y, count: e.type == "wallBreak" ? 14 : 3, player: 1 - e.player)
            effects.dust(e.x, e.y, size: 46, life: 0.5)
            if e.type == "wallBreak" { quake = max(quake, 0.7) }
        case "hit":
            let near = hypot(motion[0].x - e.x, motion[0].y - e.y) < hypot(motion[1].x - e.x, motion[1].y - e.y) ? 0 : 1
            motion[near].hurt = 1
            effects.confetti(e.x, e.y, count: 10)
            effects.flash(e.x, e.y, size: 90, life: 0.18)
        case "broken":
            effects.confetti(e.x, e.y, count: 34)
            effects.chips(e.x, e.y, count: 8, player: e.player)
            effects.feathers(e.x, e.y, count: 12)
            effects.flash(e.x, e.y, size: 180, life: 0.3)
            quake = 1
        case "build":
            building[key] = 0
            effects.wave(e.x, e.y, size: 60, life: 0.35, color: Palette.players[e.player])
        case "respawn":
            effects.wave(e.x, e.y, size: 80, life: 0.5, color: Palette.players[e.player])
        case "bounce":
            effects.dust(e.x, e.y, size: 24, life: 0.3)
        case "capture", "end":
            effects.confetti(e.x, e.y, count: 80)
            effects.wave(e.x, e.y, size: 220, life: 0.8, color: e.player < 0 ? .white : Palette.players[e.player])
            quake = max(quake, 0.5)
        default:
            break
        }
    }

    private func animate(_ state: Snapshot, _ dt: Double) {
        for (i, v) in state.vehicles.enumerated() {
            var m = motion[i]
            let moved = hypot(v.x - m.x, v.y - m.y)
            // Stora hopp är återuppbyggnad hemma, inte körning.
            if moved < 40 { m.travelled += moved }
            m.x = v.x
            m.y = v.y
            m.recoil = max(0, m.recoil - dt * 7)
            m.hurt = v.hits > 0 && v.respawnIn <= 0 ? max(0, m.hurt - dt * 3) : 0
            m.dust -= dt
            if v.respawnIn <= 0 && v.moving && moved > 0.5 && m.dust <= 0 {
                m.dust = 0.07
                effects.dust(v.x - cos(v.angle) * 30, v.y - sin(v.angle) * 30 + 6, size: 20, life: 0.45)
            }
            motion[i] = m
        }
        shaking = shaking.mapValues { $0 - dt * 4 }.filter { $0.value > 0 }
        building = building.mapValues { $0 + dt * 3.5 }.filter { $0.value < 1 }
        quake = max(0, quake - dt * 3)
    }

    /// Överskjutande studs för saker som poppar upp.
    private static func pop(_ t: Double) -> Double { 1 + 2.7 * pow(t - 1, 3) + 1.7 * pow(t - 1, 2) }

    func draw(_ state: Snapshot, time: Double, dt: Double) {
        animate(state, dt)
        node.position = CGPoint(x: sin(time * 53) * quake * 7, y: cos(time * 61) * quake * 7)
        effects.update(dt)

        pool.begin()
        drawRings(state, time: time)
        drawFloorDetails(state)
        drawStanding(state, time: time)
        drawOverlays(state, time: time)
        pool.end()
    }

    private func drawFloorDetails(_ state: Snapshot) {
        let t = Self.tile
        for fort in state.forts {
            pool.light(textures["glow_warm"], fort.flag.x, fort.flag.y, z: 1, width: 150, height: 150, alpha: 0.3)
            for s in fort.slots where s.hp == 0 {
                pool.sprite(textures["slot_\(fort.owner)"], (Double(s.col) + 0.5) * t, (Double(s.row) + 0.5) * t, z: 3)
            }
        }
        // Strålkastare.
        for v in state.vehicles where v.respawnIn <= 0 {
            let beam = pool.light(textures["beam"], v.x + cos(v.angle) * 20, v.y + sin(v.angle) * 20, z: 4,
                                  width: 200, height: 150, alpha: v.battery > 0 ? 0.55 : 0.15)
            beam.anchorPoint = CGPoint(x: 0, y: 0.5)
            beam.zRotation = -v.angle
        }
    }

    /// Djupet följer y-läget: 100 längst bak och 1180 längst fram.
    private func drawStanding(_ state: Snapshot, time: Double) {
        let t = Self.tile
        let wave = Int(time * 8) % 6
        for o in state.obstacles {
            pool.sprite(textures[o.kind], (Double(o.col) + Double(o.w) / 2) * t,
                        (Double(o.row) + Double(o.h) / 2) * t, z: 100 + Double(o.row) * t + 1)
        }
        for base in state.bases {
            let x = Double(base.col + 1) * t
            let y = Double(base.row + 1) * t
            let z = 100 + y - t / 2
            pool.sprite(textures["base_\(base.kind)"], x, y, z: z)
            if let owner = base.owner {
                pool.sprite(textures["flag_\(owner)_\(wave)"], x + 30, y - 30, z: z + 0.5, scale: 0.35)
            }
        }
        for fort in state.forts {
            for s in fort.slots where s.hp > 0 {
                let key = "\(s.col),\(s.row)"
                let x = (Double(s.col) + 0.5) * t
                let y = (Double(s.row) + 0.5) * t
                let grow = building[key].map { 0.4 + 0.6 * Self.pop($0) } ?? 1
                pool.sprite(textures["wall_\(fort.owner)_\(s.hp)"], x + sin(time * 60) * (shaking[key] ?? 0) * 5, y,
                            // Vänster först, så att skuggan hamnar under grannen till höger.
                            z: 100 + y + x / 10_000, scale: 0.5 * grow)
            }
            pool.sprite(textures["flag_\(fort.owner)_\(wave)"], fort.flag.x, fort.flag.y, z: 100 + fort.flag.y)
        }
        for (i, v) in state.vehicles.enumerated() where v.respawnIn <= 0 {
            let m = motion[i]
            let count = Textures.directions
            let direction = ((Int((v.angle / (.pi * 2) * Double(count)).rounded()) % count) + count) % count
            let frame = (Int(m.travelled / 7) % Textures.phases) * count + direction
            let back = m.recoil * 7
            let x = v.x - cos(v.angle) * back + sin(time * 70) * m.hurt * 4
            let y = v.y - sin(v.angle) * back - (v.moving ? abs(sin(m.travelled / 9)) * 2.5 : 0)
            let alpha = v.invulnerable > 0 ? 0.55 + 0.4 * sin(time * 18) : 1
            pool.sprite(textures.cart(player: i, frame: frame), x, y, z: 100 + v.y, alpha: alpha)
        }
        for p in state.pickups {
            if p.kind == "block" {
                let color = (Int(p.x / t) + Int(p.y / t)) % 4
                pool.sprite(textures["block_\(color)"], p.x, p.y, z: 100 + p.y)
                let twinkle = sin(time * 3 + p.x) - 0.9
                if twinkle > 0 {
                    pool.light(textures["glow_warm"], p.x - 6, p.y - 10, z: 101 + p.y, width: 30, height: 30, alpha: twinkle * 9)
                }
            } else {
                pool.light(textures["glow_green"], p.x, p.y, z: 99 + p.y, width: 80, height: 80,
                           alpha: 0.35 + 0.2 * sin(time * 4))
                pool.sprite(textures["battery"], p.x, p.y - 3 + sin(time * 4) * 3, z: 100 + p.y)
            }
        }
    }

    private func drawOverlays(_ state: Snapshot, time: Double) {
        for s in state.shots {
            let angle = atan2(s.vy, s.vx)
            for i in 1...4 {
                let k = Double(i)
                pool.light(textures["glow_warm"], s.x - cos(angle) * k * 12, s.y - 16 - sin(angle) * k * 12, z: 1300,
                           width: 30 - k * 4, height: 30 - k * 4, alpha: 0.9 - k * 0.18)
            }
            pool.light(textures["glow_warm"], s.x, s.y - 16, z: 1301, width: 54, height: 54, alpha: 0.6)
            pool.sprite(textures["cork_\(s.owner)"], s.x, s.y, z: 1302, scale: 0.625, angle: angle)
        }

        // Visa var byggknappen skulle sätta en mur.
        let grow = sin(time * 7) * 3
        for ghost in state.ghosts {
            let x = (Double(ghost.col) + 0.5) * Self.tile
            let y = (Double(ghost.row) + 0.5) * Self.tile
            let half = 27 + grow
            for (dx, dy, w, h) in [(0, -half, half * 2 + 5, 5), (0, half, half * 2 + 5, 5),
                                   (-half, 0, 5, half * 2 + 5), (half, 0, 5, half * 2 + 5)] {
                pool.rect(x + dx, y + dy, w, h, .white, z: 1350)
            }
        }

        // Last, liv och batteri ovanpå allt så att det alltid går att läsa.
        for v in state.vehicles where v.respawnIn <= 0 {
            for b in 0..<v.blocks {
                pool.sprite(textures["block_\(b % 4)"], v.x - Double(v.blocks - 1) * 5 + Double(b) * 10, v.y - 44,
                            z: 1450 + Double(b) * 0.1, scale: 0.21)
            }
            for h in 0..<3 {
                pool.rect(v.x - 12 + Double(h) * 12, v.y + 38, 8, 8,
                          h < 3 - v.hits ? .white : SKColor(white: 0, alpha: 0.4), z: 1451)
            }
            if v.battery < 35 {
                let part = v.battery / 100
                pool.rect(v.x, v.y + 50, 44, 7, SKColor(white: 0, alpha: 0.55), z: 1452)
                if part > 0 {
                    pool.rect(v.x - 22 + 22 * part, v.y + 50, 44 * part, 7,
                              v.battery < 15 ? SKColor(hex: 0xef476f) : Palette.yellow, z: 1453)
                }
            }
        }
    }

    private func shape(color: SKColor, width: CGFloat, z: CGFloat) -> SKShapeNode {
        let shape = SKShapeNode()
        shape.strokeColor = color
        shape.fillColor = .clear
        shape.lineWidth = width
        shape.lineCap = .round
        shape.zPosition = z
        node.addChild(shape)
        return shape
    }

    private func drawRings(_ state: Snapshot, time: Double) {
        let t = Self.tile
        if baseRings.isEmpty {
            baseRings = state.bases.map { base in
                let ring = shape(color: .white, width: 4, z: 2)
                ring.path = arcPath(radius: 115).copy(dashingWithPhase: 0, lengths: [14, 16])
                ring.position = point(Double(base.col + 1) * t, Double(base.row + 1) * t)
                return ring
            }
            flagRings = state.forts.map { fort in
                let ring = shape(color: .white, width: 5, z: 2)
                ring.path = arcPath(radius: 48)
                ring.position = point(fort.flag.x, fort.flag.y)
                return ring
            }
        }
        for (ring, base) in zip(baseRings, state.bases) {
            ring.strokeColor = base.owner.map { Palette.players[$0] } ?? SKColor(white: 1, alpha: 0.28)
            // Streckningen vandrar långsamt runt lägret.
            ring.zRotation = -time * 14 / 115
        }
        for (ring, fort) in zip(flagRings, state.forts) {
            ring.strokeColor = Palette.players[fort.owner].withAlphaComponent(0.4)
        }

        for (i, base) in state.bases.enumerated() {
            capture("base\(i)", Double(base.col + 1) * t, Double(base.row + 1) * t,
                    radius: 78, part: base.capture, by: base.captureBy, time: time)
        }
        for (i, fort) in state.forts.enumerated() {
            capture("fort\(i)", fort.flag.x, fort.flag.y, radius: 48, part: fort.capture, by: fort.captureBy, time: time)
        }
    }

    private func capture(_ id: String, _ x: Double, _ y: Double, radius: Double, part: Double, by: Int?, time: Double) {
        if captureRings[id] == nil {
            captureRings[id] = (shape(color: SKColor(white: 0, alpha: 0.35), width: 14, z: 1400),
                                shape(color: .white, width: 10, z: 1401))
        }
        let (back, front) = captureRings[id]!
        back.isHidden = by == nil
        front.isHidden = by == nil
        guard let by else { return }
        back.position = point(x, y)
        front.position = point(x, y)
        back.path = arcPath(radius: radius)
        front.path = arcPath(radius: radius, part: part)
        front.strokeColor = Palette.players[by]
        front.lineWidth = 10 + sin(time * 14) * 2
    }
}
