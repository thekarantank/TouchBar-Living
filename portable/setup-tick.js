const setupPrefix=%PORTABLE_PREFIX%;
const readSetup=name=>get_string_variable({variable_name:setupPrefix+name});
const writeSetup=(name,to)=>set_string_variable({variable_name:setupPrefix+name,to});
const stage=await readSetup("Stage");
const status=await readSetup("Status");
if(stage) {
    const index=Number(await readSetup("Part")) || 0;
    if(index===%PORTABLE_PART_COUNT%) {
        const home=await readSetup("Home");
        const resource=home && home+"/Resources/"+%PORTABLE_VERSION%;
        const marker=resource && readFile(resource+"/.initialized-sha256",false);
        if (String(marker||"").trim()===%PORTABLE_DIGEST%) {
            await writeSetup("Resources",resource);
            await writeSetup("Stage","");
            await writeSetup("Running","");
            await writeSetup("Status","Ready");
        }
    }
    const start=Date.now();
    const prior=Number(await readSetup("PartStarted")) || 0;
    const timeout=index===%PORTABLE_PART_COUNT% ? 90000 : 9000;
    if(await readSetup("Stage") && (!prior || start-prior>timeout)) {
        const attempts=Number(await readSetup("PartAttempts")) || 0;
        if(attempts>=3) {
            await writeSetup("Status","Setup error");
            await writeSetup("Error","A resource part timed out. Open About and choose Repair.");
            await writeSetup("Stage","");
            await writeSetup("Running","");
        } else {
            await writeSetup("PartStarted",String(start));
            await writeSetup("PartAttempts",String(attempts+1));
            const name=%PORTABLE_DEPLOY% + " " + index;
            trigger_named_async_without_response({trigger_name:name});
        }
    }
} else if (!status || status==="Ready") {
    trigger_named_async_without_response({trigger_name:%PORTABLE_SETUP%});
}
