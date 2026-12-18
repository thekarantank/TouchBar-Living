import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let root = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
let frameCount = 64
let destination = CGImageDestinationCreateWithURL(output as CFURL,
    UTType.gif.identifier as CFString, frameCount, nil)!
CGImageDestinationSetProperties(destination,
    [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
let timing = [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFDelayTime: 0.14]] as CFDictionary
for frame in 0..<frameCount {
    let stripNames = [
        "Wide Scene Frames/train/\((frame * 2) % 128)-0.png",
        "Deluxe Scene Frames/dino/\(frame).png",
        "Deluxe Scene Frames/ecg/\(frame)-1.png"
    ]
    let canvas = CGContext(data: nil, width: 826, height: 110, bitsPerComponent: 8,
        bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    canvas.setFillColor(CGColor(red: 0.043, green: 0.059, blue: 0.09, alpha: 1))
    canvas.fill(CGRect(x: 0, y: 0, width: 826, height: 110))
    canvas.interpolationQuality = .none
    for (index, name) in stripNames.enumerated() {
        let url = root.appendingPathComponent(name)
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let strip = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
            throw CocoaError(.fileReadNoSuchFile, userInfo: [NSURLErrorKey: url])
        }
        canvas.draw(strip, in: CGRect(x: 0, y: 76 - 36 * index, width: 826, height: 30))
    }
    CGImageDestinationAddImage(destination, canvas.makeImage()!, timing)
}
guard CGImageDestinationFinalize(destination) else { throw CocoaError(.fileWriteUnknown) }
