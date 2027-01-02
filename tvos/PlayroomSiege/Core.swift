import Foundation
import JavaScriptCore

struct Snapshot: Decodable {
    struct Vehicle: Decodable {
        let x, y, angle, battery, respawnIn, invulnerable: Double
        let blocks, hits: Int
        let moving: Bool
    }
    struct Slot: Decodable { let col, row, hp: Int }
    struct Point: Decodable { let x, y: Double }
    struct Fort: Decodable {
        let owner: Int
        let flag: Point
        let slots: [Slot]
        let capture: Double
        let captureBy: Int?
    }
    struct Base: Decodable {
        let kind: String
        let col, row: Int
        let owner, captureBy: Int?
        let capture: Double
    }
    struct Event: Decodable { let type: String; let x, y: Double; let player: Int }
    struct Obstacle: Decodable { let kind: String; let col, row, w, h: Int }
    struct Shot: Decodable { let owner: Int; let x, y, vx, vy: Double }
    struct Pickup: Decodable { let kind: String; let x, y: Double }

    let vehicles: [Vehicle]
    let forts: [Fort]
    let bases: [Base]
    let obstacles: [Obstacle]
    let events: [Event]
    let ghosts: [Slot]
    let shots: [Shot]
    let pickups: [Pickup]
    let timeLeft: Double
    let over: Bool
    let winner: Int?
    let score: [Int]
}

/// Spellogiken från src/core, byggd till core.js.
final class Core {
    private let context = JSContext()!
    private let siege: JSValue
    private let decoder = JSONDecoder()

    init() {
        context.exceptionHandler = { _, error in
            fatalError("JavaScript-fel: \(error?.toString() ?? "okänt")")
        }
        guard let url = Bundle.main.url(forResource: "core", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8) else {
            fatalError("core.js saknas i appen")
        }
        context.evaluateScript(source)
        siege = context.objectForKeyedSubscript("Siege")
    }

    func newGame(seed: Int, humans: Int, difficulty: String) {
        siege.invokeMethod("newGame", withArguments: [seed, humans, difficulty])
    }

    func tick(controls: [Double], dt: Double) {
        siege.invokeMethod("tick", withArguments: [controls, dt])
    }

    func snapshot() -> Snapshot {
        let json = siege.invokeMethod("snapshot", withArguments: [])!.toString()!
        do {
            return try decoder.decode(Snapshot.self, from: Data(json.utf8))
        } catch {
            fatalError("Kunde inte läsa spelläget: \(error)")
        }
    }
}
