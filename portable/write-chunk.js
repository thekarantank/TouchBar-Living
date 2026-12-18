const prefix=%PORTABLE_PREFIX%;
const stage=await get_string_variable({variable_name:prefix+"Stage"});
const index=%PORTABLE_PART%;
const key=name=>({variable_name:prefix+name});
if (!stage || !stage.startsWith("/") || !stage.includes("/Resources/.stage-") ||
   Number(await get_string_variable(key("Part")))!==index) return;
const payload=%PORTABLE_PAYLOAD%;
const path=stage+"/part-%PORTABLE_INDEX%";
const quote=text=>"'"+String(text).replace(/'/g,"'\\''")+"'";
try {
    try { await writeStringToFile(payload,path,false); } catch (_) {}
    if ((readFile(path,false) || "").length!==payload.length) {
        for(let i=0;i<payload.length;i+=60000) {
            const slice=payload.slice(i,i+60000);
            await runShellScript({script:"umask 077; /usr/bin/printf '%s' "+quote(slice)+(i===0?" > ":" >> ")+quote(path)});
        }
    }
    if ((readFile(path,false) || "").length!==payload.length) throw Error("A resource part could not be written");
    if(await get_string_variable(key("Stage"))!==stage) return;
    await set_string_variable({...key("Status"),to:"Setup %PORTABLE_PROGRESS%%"});
    await set_string_variable({...key("Part"),to:String(index+1)});
    await set_string_variable({...key("PartAttempts"),to:""});
    await set_string_variable({...key("PartStarted"),to:""});
} catch (error) {
    await set_string_variable({variable_name:prefix+"Stage",to:""});
    await set_string_variable({variable_name:prefix+"Running",to:""});
    await set_string_variable({variable_name:prefix+"Status",to:"Setup error"});
    await set_string_variable({variable_name:prefix+"Error",to:error.message});
}
