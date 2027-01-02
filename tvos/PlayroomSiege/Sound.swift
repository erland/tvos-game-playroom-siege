import AVFoundation

/// Ljudfilerna skapas av `npm run build:art`.
final class Sound {
    private var players: [String: [AVAudioPlayer]] = [:]

    init() {
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        let urls = Bundle.main.urls(forResourcesWithExtension: "wav", subdirectory: "Sounds") ?? []
        for url in urls {
            // Några exemplar av varje så att samma ljud kan överlappa.
            players[url.deletingPathExtension().lastPathComponent] = (0..<3).compactMap { _ -> AVAudioPlayer? in
                let player = try? AVAudioPlayer(contentsOf: url)
                player?.prepareToPlay()
                return player
            }
        }
    }

    func play(_ name: String) {
        guard let list = players[name] else { return }
        (list.first { !$0.isPlaying })?.play()
    }
}
