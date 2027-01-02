import SpriteKit
import SwiftUI

struct ContentView: View {
    @ObservedObject var model: GameModel
    @Environment(\.scenePhase) private var phase
    @FocusState private var easyFocused: Bool

    var body: some View {
        ZStack {
            SpriteView(scene: model.scene)
            switch model.screen {
            case .menu: menu
            case .paused: paused
            case .over: over
            case .playing: EmptyView()
            }
        }
        .ignoresSafeArea()
        .onChange(of: phase) { _, new in
            if new != .active { model.pause() }
        }
    }

    private var menu: some View {
        Panel(title: "Playroom Siege") {
            Button("1 spelare mot datorn: Lätt") { model.start(players: 1, difficulty: "easy") }
                .focused($easyFocused)
            Button("1 spelare mot datorn: Vanlig") { model.start(players: 1, difficulty: "normal") }
            Button(model.padCount >= 2 ? "2 spelare" : "2 spelare kräver två handkontroller") {
                model.start(players: 2, difficulty: "normal")
            }
            .disabled(model.padCount < 2)
            Button("Mätvärden: \(model.showPerformance ? "på" : "av")") { model.showPerformance.toggle() }
            Text("Samla klossar, bygg murar och stå vid motståndarens flagga i 5 sekunder.")
            Text("Handkontroll: styrspak, A skjut, B bygg, Meny pausar.\nSiri Remote: pekytan styr, klick skjuter, spela/pausa bygger.")
                .font(.caption)
        }
        // Vänta ett varv: fokus kan inte sättas innan knappen finns på skärmen.
        .task {
            try? await Task.sleep(for: .milliseconds(300))
            easyFocused = true
        }
    }

    private var paused: some View {
        Panel(title: "Paus") {
            Button("Fortsätt") { model.resume() }
            Button("Till menyn") { model.quit() }
            if !model.message.isEmpty { Text(model.message) }
        }
        .onExitCommand { model.resume() }
    }

    private var over: some View {
        Panel(title: model.message) {
            Button("Spela igen") { model.again() }
            Button("Till menyn") { model.quit() }
        }
        .onExitCommand { model.quit() }
    }
}

private struct Panel<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(spacing: 24) {
            Text(title)
                .font(.system(size: 64, weight: .heavy, design: .rounded))
                .foregroundStyle(Color(red: 1, green: 0.82, blue: 0.4))
            content
        }
        .multilineTextAlignment(.center)
        .padding(48)
        .frame(width: 960)
        .background(Color(red: 0.18, green: 0.15, blue: 0.31).opacity(0.96), in: RoundedRectangle(cornerRadius: 40))
        // Panelen är mörk: då får knapparna själva läsbar text, även när de är markerade.
        .environment(\.colorScheme, .dark)
    }
}
