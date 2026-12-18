ObjC.import("AppKit");
function text(file) {
    return ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(file,$.NSUTF8StringEncoding,null));
}
function run(args) {
    const [profilesPath,folder] = args;
    const profiles = Object.keys(JSON.parse(text(profilesPath)).profiles);
    const manager = $.NSFileManager.defaultManager;
    manager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(folder,true,$({"NSFilePosixPermissions":448}),null);
    const appByBundle = {};
    const paths = ["/Applications","/System/Applications","/System/Applications/Utilities","/System/Library/CoreServices",
        ObjC.unwrap($.NSHomeDirectory()) + "/Applications"];
    for (const base of paths) {
        const items = manager.contentsOfDirectoryAtPathError(base,null);
        for (let n=0;n<(Number(items.count)||0);n++) {
            const name = ObjC.unwrap(items.objectAtIndex(n));
            if (!name.endsWith(".app")) continue;
            const path = base + "/" + name;
            const bundle = ObjC.unwrap($.NSBundle.bundleWithPath(path).bundleIdentifier);
            if (typeof bundle==="string") appByBundle[bundle]=path;
        }
    }
    const index = {};
    for (const id of profiles) {
        if (!/^[a-zA-Z0-9.-]+$/.test(id) || !appByBundle[id]) continue;
        const image = $.NSWorkspace.sharedWorkspace.iconForFile(appByBundle[id]);
        const rep = $.NSBitmapImageRep.imageRepWithData(image.TIFFRepresentation);
        const bytes = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG,$.NSDictionary.dictionary);
        const name = id+".png";
        if (bytes.writeToFileAtomically(folder+"/"+name,true)) index[id]=name;
    }
    $(JSON.stringify(index)).writeToFileAtomicallyEncodingError(folder+"/index.json",true,$.NSUTF8StringEncoding,null);
    return Object.keys(index).length;
}
