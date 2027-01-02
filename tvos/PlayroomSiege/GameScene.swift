import SpriteKit

/// Kör matchen: styrning, spellogik, ljud och pauser.
final class GameScene: SKScene {
    weak var model: GameModel?
    var showPerformance = false {
        didSet { perf.isHidden = !showPerformance }
    }

    private static let step = 1.0 / 60.0

    private let core = Core()
    private let sound = Sound()
    private let board: Board
    private let hud: Hud
    private let perf = SKLabelNode(fontNamed: "AvenirNext-Bold")

    /// 0 = datorn mot sig själv bakom menyn.
    private var players = 0
    private var lastTime: TimeInterval?
    private var accumulator = 0.0
    private var time = 0.0
    private var menuWasPressed = false
    private var awaitMenuRelease = true
    private var samples: [Double] = []
    private var samplesSince: TimeInterval?

    override init() {
        let textures = Textures()
        board = Board(textures: textures)
        hud = Hud(textures: textures)
        super.init(size: CGSize(width: 1920, height: 1080))
        scaleMode = .aspectFit
        backgroundColor = SKColor(hex: 0x1c1830)
        addChild(board.node)
        addChild(hud.node)
        perf.fontSize = 28
        perf.position = CGPoint(x: 960, y: 20)
        perf.zPosition = 4000
        perf.isHidden = true
        addChild(perf)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    // MARK: - Match

    func startDemo() { start(players: 0, difficulty: "normal") }

    func start(players: Int, difficulty: String) {
        self.players = players
        core.newGame(seed: Int.random(in: 1...1_000_000), humans: players, difficulty: difficulty)
        board.clear()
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
        board.node.isPaused = model?.screen == .paused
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
        record(Double(DispatchTime.now().uptimeNanoseconds - began) / 1_000_000, at: currentTime)

        for event in state.events {
            board.handle(event)
            if playing { sound.play(event.type) }
        }
        board.draw(state, time: time, dt: dt)
        hud.update(state, labels: players == 1 ? ["Röd", "Datorn"] : ["Röd", "Blå"])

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
    private func record(_ milliseconds: Double, at now: TimeInterval) {
        let since = samplesSince ?? now
        if samples.isEmpty { samplesSince = now }
        samples.append(milliseconds)
        guard samples.count >= 300 else { return }
        let sorted = samples.sorted()
        let mean = samples.reduce(0, +) / Double(samples.count)
        // 60 betyder att även ritningen hinner med.
        let fps = Double(samples.count - 1) / max(0.001, now - since)
        let text = String(format: "%.0f bilder/s. Logik per bildruta: medel %.2f ms, 99 %% %.2f ms, max %.2f ms",
                          fps, mean, sorted[sorted.count * 99 / 100], sorted[sorted.count - 1])
        perf.text = text
        print("PERF \(text)")
        fflush(stdout)
        samples.removeAll(keepingCapacity: true)
    }
}
