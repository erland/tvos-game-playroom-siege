import SpriteKit

extension SKColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
                  blue: CGFloat(hex & 0xff) / 255, alpha: alpha)
    }
}

private struct Particle {
    let node: SKSpriteNode
    var vx, vy, life: Double
    let spin, gravity: Double
}

/// Ritar spelläget. Alla koordinater in är spelets (origo uppe till vänster).
final class GameScene: SKScene {
    weak var model: GameModel?
    var showPerformance = false {
        didSet { perf.isHidden = !showPerformance }
    }

    private static let tile = 60.0
    private static let step = 1.0 / 60.0
    private static let colors = [SKColor(hex: 0xe85d4a), SKColor(hex: 0x3f8fe0)]
    private static let confetti = [0xffd166, 0x06d6a0, 0xef476f, 0x4cc9f0].map { SKColor(hex: UInt32($0)) }

    private let core = Core()
    private let sound = Sound()
    private var textures: [String: SKTexture] = [:]
    private var pool: [SKSpriteNode] = []
    private var used = 0
    private var particles: [Particle] = []
    private let rings = SKNode()
    private let clock = GameScene.label(size: 40)
    private let names = [GameScene.label(size: 30), GameScene.label(size: 30)]
    private let loads = [GameScene.label(size: 24), GameScene.label(size: 24)]
    private let perf = GameScene.label(size: 28)

    /// 0 = datorn mot sig själv bakom menyn.
    private var players = 0
    private var lastTime: TimeInterval?
    private var accumulator = 0.0
    private var time = 0.0
    private var menuWasPressed = false
    private var awaitMenuRelease = true
    private var samples: [Double] = []

    override init() {
        super.init(size: CGSize(width: 1920, height: 1080))
        scaleMode = .aspectFit
        backgroundColor = SKColor(hex: 0x1c1830)

        let floor = SKSpriteNode(texture: texture("background"), size: size)
        floor.position = CGPoint(x: 960, y: 540)
        floor.zPosition = -10
        addChild(floor)

        rings.zPosition = 5_000
        addChild(rings)

        place(clock, 960, 38)
        for i in 0..<2 {
            let left = i == 0 ? 36.0 : 1540.0
            names[i].horizontalAlignmentMode = .left
            names[i].fontColor = Self.colors[i]
            place(names[i], left, 36)
            loads[i].horizontalAlignmentMode = .left
            place(loads[i], left, 80)
        }
        place(perf, 960, 1050)
        perf.isHidden = true
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    // MARK: - Match

    func startDemo() { start(players: 0, difficulty: "normal") }

    func start(players: Int, difficulty: String) {
        self.players = players
        core.newGame(seed: Int.random(in: 1...1_000_000), humans: players, difficulty: difficulty)
        particles.forEach { $0.node.removeFromParent() }
        particles = []
        resume()
    }

    func resume() {
        accumulator = 0
        // Knappen som stängde menyn ska inte direkt pausa igen.
        awaitMenuRelease = true
    }

    override func update(_ currentTime: TimeInterval) {
        var dt = min(0.1, currentTime - (lastTime ?? currentTime))
        lastTime = currentTime
        if model?.screen == .paused { return }
        // Små variationer i bildtakten ska inte ge noll eller två steg i en bildruta.
        if abs(dt - Self.step) < 0.002 { dt = Self.step }
        time += dt

        // Pausa när menyknappen släpps, så att trycket inte går vidare till menyn.
        let pressed = Pads.menuPressed()
        if !pressed { awaitMenuRelease = false }
        let released = menuWasPressed && !pressed
        menuWasPressed = pressed && !awaitMenuRelease

        let playing = model?.screen == .playing
        let began = DispatchTime.now().uptimeNanoseconds
        accumulator += dt
        let input = playing && players > 0 ? Pads.controls(players: players) : []
        while accumulator >= Self.step - 1e-6 {
            core.tick(controls: input, dt: Self.step)
            accumulator -= Self.step
        }
        let state = core.snapshot()
        record(Double(DispatchTime.now().uptimeNanoseconds - began) / 1_000_000)

        for event in state.events {
            burst(event)
            if playing { sound.play(event.type) }
        }
        draw(state)
        animateParticles(dt)

        if state.over {
            if model?.screen == .menu {
                startDemo()
            } else if playing {
                model?.finish(title(state.winner))
            }
        } else if released && playing {
            model?.pause()
        }
    }

    private func title(_ winner: Int?) -> String {
        guard let winner else { return "Oavgjort!" }
        if players == 2 { return winner == 0 ? "Röd vann!" : "Blå vann!" }
        return winner == 0 ? "Du vann!" : "Datorn vann!"
    }

    /// Tid per bildruta för logik och överföring till Swift. Budgeten är 16,7 ms.
    private func record(_ milliseconds: Double) {
        samples.append(milliseconds)
        guard samples.count >= 300 else { return }
        let sorted = samples.sorted()
        let mean = samples.reduce(0, +) / Double(samples.count)
        let text = String(format: "Logik per bildruta: medel %.2f ms, 99 %% %.2f ms, max %.2f ms",
                          mean, sorted[sorted.count * 99 / 100], sorted[sorted.count - 1])
        perf.text = text
        print("PERF \(text)")
        fflush(stdout)
        samples.removeAll(keepingCapacity: true)
    }

    // MARK: - Ritning

    private static func label(size: CGFloat) -> SKLabelNode {
        let node = SKLabelNode(fontNamed: "AvenirNext-Bold")
        node.fontSize = size
        node.verticalAlignmentMode = .center
        node.zPosition = 10_000
        return node
    }

    private func place(_ node: SKNode, _ x: Double, _ y: Double) {
        node.position = CGPoint(x: x, y: 1080 - y)
        addChild(node)
    }

    private func texture(_ name: String) -> SKTexture {
        if let texture = textures[name] { return texture }
        guard let url = Bundle.main.url(forResource: name, withExtension: "png", subdirectory: "Art"),
              let image = UIImage(contentsOfFile: url.path) else {
            fatalError("Bilden \(name) saknas")
        }
        let texture = SKTexture(image: image)
        textures[name] = texture
        return texture
    }

    /// Nästa lediga nod. Noderna återanvänds och ritas i den ordning de hämtas.
    private func next() -> SKSpriteNode {
        if used == pool.count {
            let node = SKSpriteNode()
            pool.append(node)
            addChild(node)
        }
        let node = pool[used]
        node.zPosition = CGFloat(used)
        node.isHidden = false
        node.alpha = 1
        node.zRotation = 0
        used += 1
        return node
    }

    private func sprite(_ name: String, _ x: Double, _ y: Double, angle: Double = 0,
                        scale: Double = 1, stretch: Double = 1, alpha: Double = 1) {
        let node = next()
        let image = texture(name)
        node.texture = image
        // Bilderna är sparade i dubbel upplösning.
        node.size = CGSize(width: image.size().width / 2 * scale, height: image.size().height / 2 * scale * stretch)
        node.position = CGPoint(x: x, y: 1080 - y)
        node.zRotation = -angle
        node.alpha = alpha
    }

    private func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ color: SKColor) {
        let node = next()
        node.texture = nil
        node.color = color
        node.size = CGSize(width: w, height: h)
        node.position = CGPoint(x: x, y: 1080 - y)
    }

    private func ring(_ x: Double, _ y: Double, radius: Double, part: Double, color: SKColor,
                      width: CGFloat, dashed: Bool = false, fill: SKColor = .clear) {
        let arc = CGMutablePath()
        arc.addArc(center: .zero, radius: radius, startAngle: .pi / 2,
                   endAngle: .pi / 2 - .pi * 2 * part, clockwise: true)
        let path: CGPath = dashed ? arc.copy(dashingWithPhase: 0, lengths: [14, 12]) : arc
        let node = SKShapeNode(path: path)
        node.position = CGPoint(x: x, y: 1080 - y)
        node.strokeColor = color
        node.fillColor = fill
        node.lineWidth = width
        rings.addChild(node)
    }

    private func draw(_ state: Snapshot) {
        used = 0
        rings.removeAllChildren()
        let t = Self.tile

        for base in state.bases {
            let x = Double(base.col + 1) * t
            let y = Double(base.row + 1) * t
            ring(x, y, radius: 115, part: 1,
                 color: base.owner.map { Self.colors[$0] } ?? SKColor(white: 1, alpha: 0.3),
                 width: 4, dashed: true)
            sprite("base_\(base.kind)", x, y)
            if let owner = base.owner { sprite("flag_\(owner)", x, y - 48, scale: 0.6) }
            if let by = base.captureBy {
                ring(x, y, radius: 70, part: base.capture, color: Self.colors[by], width: 10)
            }
        }
        for fort in state.forts {
            rect(fort.flag.x, fort.flag.y, 72, 72, Self.colors[fort.owner].withAlphaComponent(0.25))
            for s in fort.slots {
                sprite(s.hp == 0 ? "slot_\(fort.owner)" : "wall_\(fort.owner)_\(s.hp)",
                       (Double(s.col) + 0.5) * t, (Double(s.row) + 0.5) * t)
            }
            sprite("flag_\(fort.owner)", fort.flag.x, fort.flag.y)
            if let by = fort.captureBy {
                ring(fort.flag.x, fort.flag.y, radius: 48, part: fort.capture, color: Self.colors[by], width: 12)
            }
        }
        // Visa var byggknappen skulle sätta en mur.
        for ghost in state.ghosts {
            let x = (Double(ghost.col) + 0.5) * t
            let y = (Double(ghost.row) + 0.5) * t
            for (dx, dy, w, h) in [(0.0, -27.0, 59.0, 5.0), (0, 27, 59, 5), (-27, 0, 5, 59), (27, 0, 5, 59)] {
                rect(x + dx, y + dy, w, h, .white)
            }
        }
        for p in state.pickups {
            if p.kind == "block" {
                sprite("block_\(abs(Int((p.x + p.y).rounded())) % 4)", p.x, p.y)
            } else {
                sprite("battery", p.x, p.y + sin(time * 4) * 3)
            }
        }
        for (i, v) in state.vehicles.enumerated() where v.respawnIn <= 0 {
            let alpha = v.invulnerable > 0 ? 0.5 + 0.4 * sin(time * 20) : 1
            rect(v.x + 3, v.y + 6, 44, 44, SKColor(white: 0, alpha: 0.2))
            sprite("cart_\(i)", v.x, v.y, angle: v.angle, alpha: alpha)
            // Uppdragningsnyckeln snurrar när vagnen rullar.
            sprite("key", v.x - cos(v.angle) * 31, v.y - sin(v.angle) * 31, angle: v.angle,
                   stretch: v.moving ? abs(cos(time * 12)) : 1, alpha: alpha)
            for b in 0..<v.blocks { rect(v.x - 27.5 + Double(b) * 8, v.y - 36, 7, 7, SKColor(hex: 0xffd166)) }
            for h in 0..<max(0, 3 - v.hits) { rect(v.x - 12 + Double(h) * 12, v.y + 34, 8, 8, .white) }
            if v.battery < 35 {
                bar(v.x - 22, v.y + 45, 44, 7, v.battery / 100, SKColor(hex: v.battery < 15 ? 0xef476f : 0xffd166))
            }
        }
        for s in state.shots { sprite("shot_\(s.owner)", s.x, s.y) }

        hud(state)
        for i in used..<pool.count { pool[i].isHidden = true }
    }

    private func bar(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ part: Double, _ color: SKColor) {
        rect(x + w / 2, y, w, h, SKColor(white: 1, alpha: 0.25))
        if part > 0 { rect(x + w * part / 2, y, w * part, h, color) }
    }

    private func hud(_ state: Snapshot) {
        let seconds = Int(state.timeLeft.rounded(.up))
        let dark = SKColor(white: 0, alpha: 0.5)
        rect(960, 36, 160, 56, dark)
        clock.text = String(format: "%d:%02d", seconds / 60, seconds % 60)
        clock.fontColor = seconds <= 30 ? SKColor(hex: 0xffd166) : .white
        let labels = players == 1 ? ["Röd", "Datorn"] : ["Röd", "Blå"]
        for (i, v) in state.vehicles.enumerated() {
            let left = i == 0 ? 16.0 : 1520.0
            rect(left + 192, 58, 384, 100, dark)
            names[i].text = "\(labels[i])  \(state.score[i]) p"
            loads[i].text = "Klossar \(v.blocks)/8"
            bar(left + 210, 80, 160, 22, v.battery / 100, SKColor(hex: v.battery < 20 ? 0xef476f : 0x3bb273))
        }
    }

    // MARK: - Effekter

    private func burst(_ event: Snapshot.Event) {
        let bricks = [0xf4a259, 0xffd166, 0xe85d4a, 0x06a77d].map { SKColor(hex: UInt32($0)) }
        let feathers = [SKColor.white, SKColor(hex: 0xeee3ff)]
        switch event.type {
        case "wallBreak": spawn(event, 16, bricks)
        case "wallHit": spawn(event, 4, Array(bricks.prefix(2)))
        case "hit": spawn(event, 6, Self.confetti)
        case "broken":
            spawn(event, 30, Self.confetti)
            spawn(event, 10, feathers, feather: true)
        case "capture", "end": spawn(event, 60, Self.confetti)
        case "build": spawn(event, 8, [Self.colors[event.player], .white])
        default: break
        }
    }

    private func spawn(_ event: Snapshot.Event, _ count: Int, _ colors: [SKColor], feather: Bool = false) {
        for i in 0..<count {
            let angle = Double.random(in: 0..<(.pi * 2))
            let speed = Double.random(in: 60...300)
            let side = Double.random(in: 6...14)
            let node = SKSpriteNode(color: colors[i % colors.count],
                                    size: CGSize(width: feather ? side * 2 : side, height: feather ? side / 3 : side))
            node.position = CGPoint(x: event.x, y: 1080 - event.y)
            node.zPosition = 8_000
            addChild(node)
            particles.append(Particle(node: node, vx: cos(angle) * speed, vy: sin(angle) * speed - 80,
                                      life: Double.random(in: 0.6...1.2), spin: Double.random(in: -8...8),
                                      gravity: feather ? 60 : 420))
        }
    }

    private func animateParticles(_ dt: Double) {
        for i in particles.indices {
            particles[i].life -= dt
            particles[i].vy += particles[i].gravity * dt
            particles[i].vx *= 1 - dt
            let p = particles[i]
            p.node.position.x += p.vx * dt
            p.node.position.y -= p.vy * dt
            p.node.zRotation += p.spin * dt
            p.node.alpha = max(0, min(1, p.life * 2))
            if p.life <= 0 { p.node.removeFromParent() }
        }
        particles.removeAll { $0.life <= 0 }
    }
}
