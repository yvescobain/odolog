// swift-tools-version: 5.9
import PackageDescription

// 원본: https://github.com/Jakubantalik/Libraries.dev (MIT, LICENSE)
// 커밋 d25a1ec56affa146096b509626b2eb87ce8d1587 의 packages/bot-avatars/ports/ios/BotAvatarsKit/Sources 그대로. 고치지 않음
// 원격으로 걸면 저장소 전체(280MB)를 받고 main 을 따라가 저절로 바뀜
let package = Package(
    name: "BotAvatarsKit",
    platforms: [.iOS(.v17)],
    products: [.library(name: "BotAvatarsKit", targets: ["BotAvatarsKit"])],
    targets: [.target(name: "BotAvatarsKit")]
)
