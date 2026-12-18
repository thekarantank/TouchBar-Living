const prefix = %PORTABLE_PREFIX%;
const version = %PORTABLE_VERSION%;
const digest = %PORTABLE_DIGEST%;
const folder = %PORTABLE_FOLDER%;
const installScript = %PORTABLE_INSTALL_SCRIPT%;
const get = name => get_string_variable({variable_name:prefix+name});
const set = (name,to) => set_string_variable({variable_name:prefix+name,to});
const quote = text => "'" + String(text).replace(/'/g,"'\\''") + "'";
async function installer(verb, stage = "") {
    const args = [installScript,"touchbar-living",verb,version,digest,folder,stage].map(quote).join(" ");
    return String(await runShellScript({script:"/bin/bash -c "+args}) || "").trim().split("\n");
}
async function ready(result) {
    if (result.length!==3 || result[0]!=="ready" || !result[1].startsWith("/") ||
        !result[2].startsWith(result[1]+"/Resources/")) return false;
    await set("Home",result[1]);
    await set("Resources",result[2]);
    await set("Stage","");
    await set("Status","Ready");
    await set("Running","");
    return true;
}
async function failure(detail) {
    await set("Status", "Setup error");
    await set("Error",String(detail || "Resources could not be prepared.").slice(0,180));
    await set("Running","");
    await set("Stage","");
}
async function prepare(repair) {
    const existing=Number(await get("Running")) || 0;
    if (existing && Date.now()-existing<180000) return;
    await set("Running",String(Date.now()));
    await set("Status","Preparing");
    await set("Error","");
    try {
        const result=await installer(repair?"repair":"prepare");
        if (await ready(result)) return;
        if (result.length!==3 || result[0]!=="stage" ||
            !result[2].startsWith(result[1]+"/Resources/.stage-")) {
            await failure(result.join(" "));
            return;
        }
        await set("Home",result[1]);
        await set("Resources","");
        await set("Part","0");
        await set("PartStarted","");
        await set("PartAttempts","");
        await set("Status","Setup 0%");
        await set("Stage",result[2]);
    } catch (error) { await failure(error.message); }
}
