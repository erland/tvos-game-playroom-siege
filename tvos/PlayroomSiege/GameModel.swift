import Combine
import GameController
import SwiftUI

enum Screen: Equatable { case menu, playing, paused, over }

/// Delas mellan menyerna (SwiftUI) och spelplanen (SpriteKit).
@MainActor
final class GameModel: ObservableObject {
    @Published private(set) var screen = Screen.menu {
        didSet { onScreenChange?(screen) }
    }
    @Published private(set) var padCount = 0
    @Published private(set) var message = ""
    @Published var showPerformance = false {
        didSet { scene.showPerformance = showPerformance }
    }

    var onScreenChange: ((Screen) -> Void)?
    let scene = GameScene()

    private var players = 1
    private var difficulty = "easy"
    private var observers: [NSObjectProtocol] = []

    init() {
        scene.model = self
        for name in [Notification.Name.GCControllerDidConnect, .GCControllerDidDisconnect] {
            observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) {
                [weak self] _ in Task { @MainActor in self?.controllersChanged() }
            })
        }
        controllersChanged()
        scene.startDemo()
        // Används av byggmaskinens skärmbild: starta direkt i en match.
        if UserDefaults.standard.bool(forKey: "autostart") { start(players: 1, difficulty: "normal") }
    }

    private func controllersChanged() {
        padCount = Pads.extended().count
        if screen == .playing && players == 2 && padCount < 2 { pause("En handkontroll kopplades ifrån.") }
    }

    func start(players: Int, difficulty: String) {
        if players == 2 && Pads.extended().count < 2 { return }
        self.players = players
        self.difficulty = difficulty
        message = ""
        scene.start(players: players, difficulty: difficulty)
        screen = .playing
    }

    func again() { start(players: players, difficulty: difficulty) }

    func pause(_ reason: String = "") {
        guard screen == .playing else { return }
        message = reason
        screen = .paused
    }

    func resume() {
        if players == 2 && Pads.extended().count < 2 { return }
        scene.resume()
        screen = .playing
    }

    func finish(_ title: String) {
        message = title
        screen = .over
    }

    func quit() {
        scene.startDemo()
        screen = .menu
    }
}
