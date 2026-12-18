// Assembles screenshots supplied by the native validation run. No mock controls.
import AppKit
import Foundation

let input = URL(fileURLWithPath: CommandLine.arguments[1])
let gallery = URL(fileURLWithPath: CommandLine.arguments[2])
let output = URL(fileURLWithPath: CommandLine.arguments[3])
let panels = [
    ("System Monitor", "native-ecg.png"),
    ("World Clock", "native-world.png"),
    ("Contextual controls", "native-context.png"),
    ("Task progress", "native-task.png")
]
let w = 1700, h = 1380
let cg = CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,
    space:CGColorSpace(name:CGColorSpace.sRGB)!,
    bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(cgContext:cg,flipped:false)
func color(_ r:CGFloat,_ g:CGFloat,_ b:CGFloat)->CGColor {
    NSColor(srgbRed:r/255,green:g/255,blue:b/255,alpha:1).cgColor
}
func rect(_ x:CGFloat,_ y:CGFloat,_ width:CGFloat,_ height:CGFloat)->CGRect {
    CGRect(x:x,y:CGFloat(h)-y-height,width:width,height:height)
}
func label(_ title:String,_ x:CGFloat,_ y:CGFloat,_ size:CGFloat,
           _ weight:NSFont.Weight,_ tone:CGColor) {
    NSString(string:title).draw(at:CGPoint(x:x,y:CGFloat(h)-y-size*1.2),
        withAttributes:[.font:NSFont.systemFont(ofSize:size,weight:weight),
                         .foregroundColor:NSColor(cgColor:tone)!])
}
func load(_ url:URL) throws ->CGImage {
    guard let rep = NSImage(contentsOf:url)?.representations.first as? NSBitmapImageRep,
          let image = rep.cgImage else {
        throw NSError(domain:"TouchBar preview",code:1,
                      userInfo:[NSLocalizedDescriptionKey:"Missing input image \(url.lastPathComponent)"])
    }
    return image
}
cg.setFillColor(color(11,15,23))
cg.fill(rect(0,0,CGFloat(w),CGFloat(h)))
label("TouchBar Living",36,25,54,.semibold,color(241,245,255))
label("Native Touch Bar captures",38,91,21,.regular,color(155,174,204))
for (i,panel) in panels.enumerated() {
    let y=CGFloat(137+i*91)
    cg.addPath(CGPath(roundedRect:rect(35,y,1630,83),cornerWidth:11,cornerHeight:11,transform:nil))
    cg.setFillColor(color(20,27,40)); cg.fillPath()
    label(panel.0,50,y+5,17,.semibold,color(226,234,246))
    let image=try load(input.appendingPathComponent(panel.1))
    cg.interpolationQuality = .high
    cg.draw(image,in:rect(50,y+29,1600,47.8))
}
let image=try load(gallery)
cg.interpolationQuality = .high
let targetW:CGFloat=1630
let targetH=targetW*CGFloat(image.height)/CGFloat(image.width)
cg.draw(image,in:rect(35,511,targetW,targetH))
NSGraphicsContext.restoreGraphicsState()
let bitmap=NSBitmapImageRep(cgImage:cg.makeImage()!)
try bitmap.representation(using:.png,properties:[:])!.write(to:output)
