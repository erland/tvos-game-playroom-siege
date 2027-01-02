import GameController
import SpriteKit

/// Enkel ritning med rektanglar: det här testet handlar om prestanda, inte utseende.
final class GameScene: SKScene {
    private static let tile = 60.0
    private static let step = 1.0 / 60.0
    private static let colors: [SKColor] = [
        SKColor(red: 0.91, green: 0.36, blue: 0.29, alpha: 1),
        SKColor(red: 0.25, green: 0.56, blue: 0.88, alpha: 1),
    ]

    private let core = Core()
    private var pool: [SKSpriteNode] = []
    private var used = 0
    private let hud = SKLabelNode(fontNamed: "AvenirNext-Bold")
    private let perf = SKLabelNode(fontNamed: "Menlo")

    private var controllers: [GCController] = []
    private var lastTime: TimeInterval?
    private var accumulator = 0.0
    private var overFor = 0.0
    private var samples: [Double] = []

    override init() {
        super.init(size: CGSize(width: 1920, height: 1080))
        scaleMode = .aspectFit
        backgroundColor = SKColor(red: 0.79, green: 0.61, blue: 0.43, alpha: 1)
        for (label, y, size) in [(hud, 1030.0, 40.0), (perf, 30.0, 28.0)] {
            label.position = CGPoint(x: 960, y: y)
            label.fontSize = size
            label.zPosition = 10_000
            addChild(label)
        }
        restart()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    /// Utan handkontroll spelar datorn mot sig själv, med en spelar du mot datorn.
    private func restart() {
        controllers = Array(GCController.controllers().filter { $0.extendedGamepad != nil }.prefix(2))
        core.newGame(seed: Int.random(in: 1...1_000_000), humans: controllers.count)
        overFor = 0
    }

    private func controls() -> [Double] {
        controllers.flatMap { controller -> [Double] in
            guard let pad = controller.extendedGamepad else { return [0, 0, 0, 0] }
            var x = Double(pad.leftThumbstick.xAxis.value)
            // Spelets y-axel pekar nedåt.
            var y = -Double(pad.leftThumbstick.yAxis.value)
            if hypot(x, y) < 0.22 { x = 0; y = 0 }
            if pad.dpad.left.isPressed { x = -1 }
            if pad.dpad.right.isPressed { x = 1 }
            if pad.dpad.up.isPressed { y = -1 }
            if pad.dpad.down.isPressed { y = 1 }
            let fire = pad.buttonA.isPressed || pad.rightTrigger.isPressed
            let build = pad.buttonB.isPressed || pad.buttonX.isPressed
            return [x, y, fire ? 1 : 0, build ? 1 : 0]
        }
    }

    override func update(_ currentTime: TimeInterval) {
        let dt = min(0.1, currentTime - (lastTime ?? currentTime))
        lastTime = currentTime

        let connected = GCController.controllers().filter { $0.extendedGamepad != nil }.prefix(2)
        if Array(connected) != controllers { restart() }

        let start = DispatchTime.now().uptimeNanoseconds
        accumulator += dt
        let input = controls()
        while accumulator >= Self.step {
            core.tick(controls: input, dt: Self.step)
            accumulator -= Self.step
        }
        let state = core.snapshot()
        record(Double(DispatchTime.now().uptimeNanoseconds - start) / 1_000_000)

        draw(state)

        if state.over {
            overFor += dt
            if overFor > 4 { restart() }
        }
    }

    /// Tid per bildruta för logik och överföring till Swift. Budgeten vid 60 bilder/s är 16,7 ms.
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

    /// x och y är mittpunkten i spelets koordinater (y nedåt).
    private func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double,
                      _ color: SKColor, angle: Double = 0) {
        if used == pool.count {
            let node = SKSpriteNode()
            pool.append(node)
            addChild(node)
        }
        let node = pool[used]
        node.position = CGPoint(x: x, y: 1080 - y)
        node.size = CGSize(width: w, height: h)
        node.color = color
        node.zRotation = -angle
        node.zPosition = CGFloat(used)
        node.isHidden = false
        used += 1
    }

    private func tiles(_ col: Int, _ row: Int, _ w: Int, _ h: Int, _ color: SKColor) {
        let t = Self.tile
        rect((Double(col) + Double(w) / 2) * t, (Double(row) + Double(h) / 2) * t,
             Double(w) * t - 4, Double(h) * t - 4, color)
    }

    private func draw(_ state: Snapshot) {
        used = 0
        for o in state.obstacles { tiles(o.col, o.row, o.w, o.h, .brown) }
        for b in state.bases {
            tiles(b.col, b.row, 2, 2, b.owner.map { Self.colors[$0] } ?? .lightGray)
        }
        for fort in state.forts {
            let color = Self.colors[fort.owner]
            for s in fort.slots {
                // Tomma platser syns svagt, skadade murar blir blekare.
                let alpha = s.hp == 0 ? 0.15 : 0.4 + 0.2 * Double(s.hp)
                tiles(s.col, s.row, 1, 1, color.withAlphaComponent(alpha))
            }
            rect(fort.flag.x, fort.flag.y, 30, 30, color)
            if fort.capture > 0 { rect(fort.flag.x, fort.flag.y - 45, 90 * fort.capture, 12, .white) }
        }
        for p in state.pickups {
            rect(p.x, p.y, 22, 22, p.kind == "block" ? .yellow : .green)
        }
        for (i, v) in state.vehicles.enumerated() where v.respawnIn <= 0 {
            rect(v.x, v.y, 46, 40, Self.colors[i], angle: v.angle)
            rect(v.x + cos(v.angle) * 26, v.y + sin(v.angle) * 26, 24, 10, .darkGray, angle: v.angle)
        }
        for s in state.shots { rect(s.x, s.y, 16, 16, .white) }
        for i in used..<pool.count { pool[i].isHidden = true }

        let time = Int(state.timeLeft.rounded(.up))
        let blocks = state.vehicles.map(\.blocks)
        var text = String(format: "Röd %d p (%d klossar)   %d:%02d   Blå %d p (%d klossar)",
                          state.score[0], blocks[0], time / 60, time % 60, state.score[1], blocks[1])
        if state.over {
            text = state.winner.map { $0 == 0 ? "Röd vann!" : "Blå vann!" } ?? "Oavgjort!"
        }
        hud.text = text
    }
}
