ObjC.import("AppKit");
function run(args) {
    const request = JSON.parse(args[0]);
    if (typeof request.title !== "string" || !/^[a-z0-9-]{1,48}$/.test(request.key)) throw Error("Bad card request");
    const path = args[1] + "/" + request.key + ".png";
    const width = 826, height = 30;
    const bitmap = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
        null, width, height, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
    const context = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(bitmap);
    const tones = {blue:[.42,.87,1],green:[.44,.93,.64],purple:[.78,.65,1],amber:[1,.75,.40],red:[1,.43,.44]};
    const rgb = tones[request.tone] || tones.blue;
    const accent = $.NSColor.colorWithSRGBRedGreenBlueAlpha(rgb[0],rgb[1],rgb[2],1);
    const rect = (x,y,w,h) => $.NSMakeRect(x,y,w,h);
    const rounded = (x,y,w,h,r) => $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(rect(x,y,w,h),r,r);
    const fill = (r,color) => { color.setFill; $.NSBezierPath.bezierPathWithRect(r).fill; };
    const art = typeof request.art === "string" && /^(eggs|pets|icons)\/[a-z0-9-]+\/\d+\.png$/.test(request.art);
    $.NSGraphicsContext.saveGraphicsState;
    $.NSGraphicsContext.setCurrentContext(context);
    fill(rect(0,0,width,height), $.NSColor.blackColor);
    if (art) {
        const sprite = $.NSImage.alloc.initWithContentsOfFile(args[2] + "/Living Frames/" + request.art);
        context.setImageInterpolation(1); // nearest neighbour
        sprite.drawInRect(rect(0,0,width,height));
        $.NSColor.blackColor.colorWithAlphaComponent(0.90).setFill;
        rounded(55,1,716,28,8).fill;
    } else {
        accent.colorWithAlphaComponent(0.14).setFill;
        rounded(2,1,width-4,height-2,9).fill;
    }
    function draw(text,x,w,size,color,align) {
        const style = $.NSMutableParagraphStyle.alloc.init;
        style.alignment = align;
        style.lineBreakMode = 4;
        const attributes = $.NSMutableDictionary.dictionary;
        attributes.setObjectForKey($.NSFont.monospacedSystemFontOfSizeWeight(size,.3),$.NSFontAttributeName);
        attributes.setObjectForKey(color,$.NSForegroundColorAttributeName);
        attributes.setObjectForKey(style,$.NSParagraphStyleAttributeName);
        $(text).drawInRectWithAttributes(rect(x,2,w,23),attributes);
    }
    draw(request.title,art?74:17,art?395:449,19,accent,0);
    draw(typeof request.detail==="string"?request.detail:"",475,art?276:335,17,$.NSColor.colorWithWhiteAlpha(.94,1),1);
    if (typeof request.progress === "number") {
        fill(rect(art?63:11,1,Math.round((art?700:804)*Math.max(0,Math.min(1,request.progress/100))),2), accent);
    }
    $.NSGraphicsContext.restoreGraphicsState;
    const png = bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary);
    if (!png.writeToFileAtomically(path,true)) throw Error("Card file unavailable");
    return path;
}
