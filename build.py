import json
import shlex
import argparse
import uuid
from pathlib import Path
from contextual_build import CONTEXT_GROUP, controls, uid

stage = Path(__file__).parent
destination = Path.home() / 'Documents/BetterTouchTool Dashboard'
parser = argparse.ArgumentParser()
parser.add_argument('--scene-duration-ms', type=int, default=600_000)
parser.add_argument('--destination', type=Path, default=destination)
args = parser.parse_args()
destination = args.destination.expanduser().resolve()
assert args.scene_duration_ms >= 600
scenes = json.loads((stage / 'scenes.json').read_text())
namespace = uuid.UUID('C8777681-76DA-4A88-9AA0-24B03A6FFB52')

def identifier(name):
    return str(uuid.uuid5(namespace, name)).upper()

touch_bar = 'BTTTriggerTypeTouchBar'
metrics = ['cpu', 'memory', 'battery', 'download', 'upload', 'storage', 'cat']
widget_ids = {key: identifier(key) for key in metrics}
widgets_source = (stage / 'widgets.js').read_text()
widgets_source = (
    f'const widgetIDs = {json.dumps(widget_ids)};\n'
    f'const binary = {json.dumps(shlex.quote(str(destination / "sample-living")))};\n'
    f'const contextGroup = {json.dumps(CONTEXT_GROUP)};\n'
    + widgets_source
)

def action(number, name, **options):
    return dict(BTTPredefinedActionType=number, BTTPredefinedActionName=name, **options)

def sequence(*actions):
    return [dict(item, BTTOrder=index, BTTEnabled=1, BTTEnabled2=1) for index,item in enumerate(actions)]

def trigger(key, kind, description, order, *, trigger_class=touch_bar, action_type=-1, **options):
    return dict(BTTUUID=identifier(key), BTTTriggerType=kind, BTTTriggerClass=trigger_class,
                BTTTriggerTypeDescription=description, BTTEnabled=1, BTTEnabled2=1,
                BTTOrder=order, BTTDisplayOrder=order, BTTPredefinedActionType=action_type, **options)

def appearance(label, symbol, width, *, icon_only=False, placement=0):
    return dict(BTTTBName=label, BTTTouchBarItemPlacement=placement,
                BTTTouchBarOnlyShowIcon=icon_only, BTTTouchBarItemIconType=1,
                BTTTouchBarItemSFSymbolDefaultIcon=symbol, BTTTouchBarItemIconWidth=14,
                BTTTouchBarItemIconHeight=14, BTTTouchBarIconTextOffset=5,
                BTTTouchBarButtonUseFixedWidth=True, BTTTouchBarButtonWidth=width,
                BTTTouchBarButtonFontSize=14, BTTTouchBarButtonCornerRadius=6,
                BTTTouchBarButtonColor='0, 0, 0, 255', BTTTouchBarFontColor='159, 167, 178, 255',
                BTTTouchBarFreeSpaceBeforeButton=0, BTTTouchBarFreeSpaceAfterButton=3,
                BTTTouchBarItemPadding=0)

def temporary_number(name, value):
    return action(292, 'Set Variable', BTTVariableName='LocalTouchBarMonitor.' + name,
                  BTTVariableValue=str(value), BTTVariableType=1, BTTVariablePersist=0)

def activity_tab(tab):
    return action(954, 'Click UI Target', BTTAdditionalActionData=dict(
        BTTMacroTarget={'app': {'bundleID': 'com.apple.ActivityMonitor', 'name': 'Activity Monitor'},
                        'window': {'match': 'auto'},
                        'element': {'role': 'AXRadioButton', 'description': tab}},
        BTTMacroTimeout=5, BTTMacroOnFailure=1, BTTMacroClickMode=0,
        BTTMacroActivateApp=True, BTTMacroAllowCoordinateFallback=False,
        BTTMacroStepName=f'Open Activity Monitor · {tab}'))

def settings(pane):
    return action(59, 'Open URL', BTTOpenURL='x-apple.systempreferences:' + pane)

def metric(key, order, name, symbol, width, tap):
    expression = 'poll()' if key == 'cpu' else f'getReading({json.dumps(key)})'
    if key == 'cpu':
        source = widgets_source
    else:
        source = ('async function getReading(key) { return await get_string_variable('
                  '{variable_name: "LocalTouchBarMonitor." + key}) || '
                  'JSON.stringify({text: "—", font_color: "159, 167, 178, 255"}); }\n')
    function_name = 'localTouchBarMonitor_' + key
    source = f'async function {function_name}() {{\n' + source + f'\nreturn {expression};\n}}\n'
    config = appearance(name, symbol, width)
    config.update(BTTTouchBarButtonTextAlignment=1, BTTTouchBarIconTextOffset=2,
                  BTTTouchBarButtonFixedWidthCutOff=1,
                  BTTScriptType=3, BTTScriptFunctionToCall=function_name, BTTTouchBarAppleScriptString=source,
                  BTTTouchBarScriptUpdateInterval=1 if key == 'cpu' else 0,
                  BTTTouchBarAppleScriptStringRunOnInit=True)
    return trigger(key, 639, 'Apple Script / Java Script Widget', order,
                   action_type=366, BTTTouchBarButtonName=name, BTTWidgetName=name, BTTTriggerConfig=config,
                   BTTActionsToExecute=sequence(tap))

menu_name = 'Touch Bar Scene Picker'
pin_trigger = 'Touch Bar Scenes · Toggle Pin'
picker_trigger = 'Touch Bar Scenes · Open Picker'
living_actions = {
    1: 'pet.feed', 2: 'pet.pet', 3: 'pet.play', 4: 'pet.treat', 5: 'pet.ball',
    6: 'pet.sleep', 7: 'pet.wake', 8: 'pet.stats', 9: 'pet.accessory', 10: 'pet.rename',
    11: 'cat.switch', 12: 'dog.switch',
    21: 'aquarium.feed', 22: 'aquarium.collection', 23: 'aquarium.theme',
    24: 'aquarium.stats', 25: 'aquarium.bubbles', 26: 'aquarium.species', 27: 'aquarium.names', 28: 'aquarium.decor',
    31: 'tasks.list', 32: 'tasks.next', 33: 'tasks.minimize', 34: 'eggs.log', 35: 'settings.edit',
}
scene_source = (stage / 'scene_rotation.js').read_text().replace(
    '%LIVING%', (stage / 'living.js').read_text()
).replace('%DASHBOARD%', json.dumps(str(destination))).replace(
    '%SCENE_IDS%', json.dumps([item[0] for item in scenes])
).replace('%SCENE_DURATION%', str(args.scene_duration_ms)).replace(
    '%LIVING_CONFIG%', json.dumps(json.loads((stage / 'living-defaults.json').read_text()))
).replace('%LIVING_CATALOG%', (stage / 'living-catalog.json').read_text()).replace(
    '%LIVING_COMMANDS%', json.dumps(living_actions)
).replace('%LIVING_BINARY%', json.dumps(shlex.quote(str(destination / "sample-living"))))
tap_cycle = action(
    335, 'Cycle Through Multiple Actions',
    BTTAdditionalActions=sequence(temporary_number('sceneTap', 1), temporary_number('sceneTap', 2)),
    BTTAdditionalActionData={'BTTActionCycleThroughMultipleResetAfterTimeout': True,
                             'BTTActionCycleThroughMultipleResetTimeout': 0.36},
)
cat_config = appearance('Animated Scenes', '', 417, icon_only=True, placement=2)
cat_config.update(BTTTouchBarItemIconType=0, BTTTouchBarIconInvert=False,
                  BTTTouchBarItemIconWidth=413, BTTTouchBarItemIconHeight=24,
                  BTTTouchBarFreeSpaceAfterButton=0,
                  BTTScriptType=3, BTTScriptFunctionToCall='localTouchBarMonitor_deluxe',
                  BTTTouchBarLongPressActionName=pin_trigger,
                  BTTTouchBarAppleScriptString=scene_source, BTTTouchBarScriptUpdateInterval=0.22,
                  BTTTouchBarAppleScriptStringRunOnInit=True)
cat = trigger('cat', 639, 'Apple Script / Java Script Widget', 7,
              action_type=366, BTTTouchBarButtonName='Animated Scenes', BTTWidgetName='Animated Scenes',
              BTTTriggerConfig=cat_config, BTTActionsToExecute=sequence(tap_cycle))
next_scene_config = appearance('Next Scene', 'forward.end.fill', 31, icon_only=True, placement=2)
next_scene_config.update(BTTTouchBarItemIconWidth=16, BTTTouchBarItemIconHeight=16,
                         BTTTouchBarButtonColor='27, 30, 43, 255',
                         BTTTouchBarFontColor='223, 226, 255, 255',
                         BTTTouchBarLongPressActionName=picker_trigger,
                         BTTTouchBarFreeSpaceAfterButton=0)
next_scene = trigger(
    'next-scene', 629, 'Touch Bar Button', 8, action_type=366,
    BTTTouchBarButtonName='Next Scene', BTTTriggerConfig=next_scene_config,
    BTTActionsToExecute=sequence(temporary_number('sceneCommand', -2)),
)
def named_trigger(key, name, *actions):
    return trigger(key, 643, 'Reusable Named Trigger', 0, trigger_class='BTTTriggerTypeOtherTriggers',
                   action_type=366, BTTTriggerName=name, BTTActionsToExecute=sequence(*actions))


close = action(191, 'Close currently open Touch Bar group')
open_picker = action(205, 'Open Touch Bar Group With Name', BTTOpenGroupWithName=menu_name)
picker_open = named_trigger('picker-open', picker_trigger, temporary_number('scenePickerOpening', 1),
                            temporary_number('sceneCommand', 0), temporary_number('sceneTap', 0), open_picker)
pin_toggle = named_trigger('scene-pin', pin_trigger, temporary_number('sceneCommand', -1))

picker_timer_source = '''async function bttScenePickerTimer() {
    const group = await get_active_touch_bar_group();
    if (group !== "Touch Bar Scene Picker" && group !== %GROUP_ID%) return "";
    const key = {variable_name: "LocalTouchBarMonitor.scenePickerOpening"};
    const state = globalThis.bttPickerClock ??= {start: 0};
    const paused = Number(await get_string_variable({variable_name:"TouchBarLiving.Context.paused"})) || 0;
    const now = Date.now()-paused;
    if (Number(await get_number_variable(key)) === 1 || state.start === 0) {
        state.start = now;
        await set_number_variable({...key, to: 0});
    }
    if (now - state.start >= 15000) {
        state.start = 0;
        await set_number_variable({variable_name: "LocalTouchBarMonitor.sceneCommand", to: 98});
        trigger_action({json: JSON.stringify({BTTPredefinedActionType: 191}), wait_for_reply: false});
    }
    return "";
}'''.replace('%GROUP_ID%', json.dumps(identifier('scene-picker')))

back_appearance = appearance('Back', 'chevron.backward', 33, icon_only=True, placement=1)
back_appearance.update(BTTScriptType=3, BTTScriptFunctionToCall='bttScenePickerTimer',
                       BTTTouchBarAppleScriptString=picker_timer_source, BTTTouchBarScriptUpdateInterval=1,
                       BTTTouchBarAppleScriptStringRunOnInit=True, BTTTouchBarFreeSpaceAfterButton=0)
picker_back = trigger('picker-back', 639, 'Apple Script / Java Script Widget', 0, action_type=366,
                      BTTTouchBarButtonName='Back', BTTWidgetName='Back', BTTTriggerConfig=back_appearance,
                      BTTActionsToExecute=sequence(temporary_number('sceneCommand', 98), close))


def picker_choice(index, scene):
    key, name, label, symbol = scene
    config = appearance(name, symbol, 51)
    config.update(BTTTouchBarButtonFontSize=10, BTTTouchBarButtonTextAlignment=1,
                  BTTTouchBarItemIconWidth=10, BTTTouchBarItemIconHeight=10,
                  BTTTouchBarIconTextOffset=2, BTTTouchBarButtonFixedWidthCutOff=1,
                  BTTTouchBarFreeSpaceAfterButton=1)
    function = 'bttSceneOption' + str(index)
    source = f'''async function {function}() {{
        const active = Number(await get_number_variable({{variable_name: "LocalTouchBarMonitor.sceneActive"}})) === {index};
        return JSON.stringify({{
            text: {json.dumps(label)},
            font_color: active ? "234, 242, 255, 255" : "159, 169, 189, 255",
            background_color: active ? "42, 59, 88, 255" : "14, 18, 28, 255"
        }});
    }}'''
    config.update(BTTScriptType=3, BTTScriptFunctionToCall=function, BTTTouchBarAppleScriptString=source,
                  BTTTouchBarScriptUpdateInterval=0, BTTTouchBarAppleScriptStringRunOnInit=True)
    return trigger('picker-' + key, 639, 'Apple Script / Java Script Widget', index,
                   action_type=366, BTTTouchBarButtonName=name, BTTWidgetName=name, BTTTriggerConfig=config,
                   BTTActionsToExecute=sequence(temporary_number('sceneCommand', index), close))


random_appearance = appearance('Random', 'shuffle', 39, icon_only=True, placement=2)
random_appearance.update(BTTTouchBarButtonColor='27, 30, 43, 255', BTTTouchBarFreeSpaceAfterButton=0)
picker_random = trigger('picker-random', 629, 'Touch Bar Button', 17, action_type=366,
                        BTTTouchBarButtonName='Random Scene', BTTTriggerConfig=random_appearance,
                        BTTActionsToExecute=sequence(temporary_number('sceneCommand', 99), close))
living_name = 'Touch Bar Living Controls'
pet_name = 'Touch Bar Pet Care'
fish_name = 'Touch Bar Aquarium Care'

def open_group(name):
    return action(205, 'Open Touch Bar Group With Name', BTTOpenGroupWithName=name)

def menu_button(key, label, symbol, order, *actions, width=73, icon_only=False):
    cfg = appearance(label, "", width, icon_only=icon_only)
    cfg.update(BTTTouchBarButtonTextAlignment=1, BTTTouchBarItemIconType=0, BTTTouchBarButtonFontSize=11, BTTTouchBarItemIconWidth=11,
               BTTTouchBarItemIconHeight=11, BTTTouchBarIconTextOffset=2,
               BTTTouchBarButtonColor='27, 30, 43, 255')
    return trigger(key, 629, 'Touch Bar Button', order, action_type=366,
                   BTTTouchBarButtonName=label, BTTTriggerConfig=cfg,
                   BTTActionsToExecute=sequence(*actions))

def hidden_group(key, name, entries):
    clock = ('bttLivingTimer' + key.title().replace('-', ''))
    source = '''async function %CLOCK%() {
        const active = await get_active_touch_bar_group();
        const entry = globalThis.%CLOCK%State ??= {start:0};
        if (active !== %NAME% && active !== %ID%) {
            if (active !== "Touch Bar Context Controls") entry.start = 0;
            return "";
        }
        const pause = Number(await get_string_variable({variable_name:"TouchBarLiving.Context.paused"})) || 0;
        const now = Date.now()-pause;
        const flag = {variable_name:"LocalTouchBarMonitor.livingMenuOpen"};
        if (!entry.start || Number(await get_number_variable(flag)) === 1) {
            entry.start = now;
            await set_number_variable({...flag,to:0});
        }
        if (now-entry.start>=20000) {
            entry.start = 0;
            trigger_action({json:JSON.stringify({BTTPredefinedActionType:191}),wait_for_reply:false});
        }
        return "";
    }'''.replace('%CLOCK%', clock).replace('%NAME%', json.dumps(name)).replace('%ID%', json.dumps(identifier(key)))
    cfg = appearance('Back','chevron.backward',37,icon_only=True)
    cfg.update(BTTScriptType=3,BTTScriptFunctionToCall=clock,
               BTTTouchBarAppleScriptString=source,BTTTouchBarScriptUpdateInterval=1,
               BTTTouchBarAppleScriptStringRunOnInit=True)
    back = trigger(key+'-back',639,'Apple Script / Java Script Widget',0,action_type=366,
                   BTTTouchBarButtonName='Back',BTTWidgetName='Back',BTTTriggerConfig=cfg,
                   BTTActionsToExecute=sequence(close))
    result=trigger(key,630,'Group',10,BTTTouchBarButtonName=name,
                   BTTTriggerConfig=appearance(name,'sparkles',33,icon_only=True),
                   BTTActionsToExecute=[back]+entries)
    result.update(BTTEnabled=0,BTTEnabled2=0)
    return result

open_living = menu_button('picker-living','Living','sparkles',18,close,temporary_number('livingMenuOpen',1),open_group(living_name),width=69)
living_group = hidden_group('living-menu',living_name,[
    menu_button('living-pet','Pet Care','pawprint',1,close,temporary_number('livingMenuOpen',1),open_group(pet_name)),
    menu_button('living-fish','Aquarium','fish',2,close,temporary_number('livingMenuOpen',1),open_group(fish_name),width=97),
]+[menu_button('living-'+str(code),label,symbol,i,temporary_number('livingCommand',code),close,width=width)
   for i,(code,label,symbol,width) in enumerate([
       (31,'Tasks','list.bullet',72),(32,'Next Task','forward.end',87),(33,'Task View','eye.slash',118),
       (34,'Discoveries','sparkles',98),(35,'Settings','gearshape',75)
   ],3)])
pet_group = hidden_group('pet-menu',pet_name,[
    menu_button('pet-'+str(code),label,symbol,i,temporary_number('livingCommand',code),close,width=width)
    for i,(code,label,symbol,width) in enumerate([
        (11,'Cat','cat',53),(12,'Dog','dog',53),(1,'Feed','fork.knife',61),(2,'Pet','heart',55),
        (3,'Play','sparkles',60),(4,'Treat','gift',59),(5,'Ball','circle.fill',52),(6,'Sleep','moon.zzz',62),
        (7,'Wake','sun.max',63),(8,'Stats','chart.bar',59),(9,'Style','eyeglasses',62),(10,'Name','pencil',63)
    ],1)])
fish_group = hidden_group('fish-menu',fish_name,[
    menu_button('fish-'+str(code),label,symbol,i,temporary_number('livingCommand',code),close,width=width)
    for i,(code,label,symbol,width) in enumerate([
        (21,'Feed','fish',65),(22,'Collection','list.bullet',92),(23,'Theme','paintpalette',75),
        (24,'Stats','chart.bar',68),(25,'Bubbles','bubbles.and.sparkles',79),(26,'Species','fish',79),(27,'Names','pencil',72),(28,'Decor','leaf',70)
    ],1)])

def system_event(key, kind, label, value):
    return trigger(key,kind,label,0,trigger_class='BTTTriggerTypeOtherTriggers',
                   action_type=366,BTTActionsToExecute=sequence(temporary_number('livingSignal',value)))

living_events=[system_event('living-lock',738,'Did Lock Screen',1),
               system_event('living-unlock',739,'Did Unlock Screen',2)]
picker = trigger('scene-picker', 630, 'Group', 9, BTTTouchBarButtonName=menu_name,
                 BTTTriggerConfig=appearance(menu_name, 'square.grid.2x2', 33, icon_only=True),
                 BTTActionsToExecute=[picker_back] + [picker_choice(i, row) for i, row in enumerate(scenes, 1)]
                 + [picker_random, open_living])
# BetterTouchTool can open a hidden group by name, so the picker adds no root item.
picker['BTTEnabled'] = 0
picker['BTTEnabled2'] = 0

content = [
    metric('cpu', 1, 'CPU', 'cpu', 92, activity_tab('CPU')),
    metric('memory', 2, 'Memory', 'memorychip', 96, activity_tab('Memory')),
    metric('battery', 3, 'Battery', 'battery.100percent', 62, settings('com.apple.Battery-Settings.extension')),
    metric('download', 4, 'Download', 'arrow.down', 89, settings('com.apple.Network-Settings.extension')),
    metric('upload', 5, 'Upload', 'arrow.up', 89, activity_tab('Network')),
    metric('storage', 6, 'SSD Free Space', 'internaldrive', 80, settings('com.apple.settings.Storage')),
    cat,
    next_scene,
    picker,
    picker_open,
    pin_toggle,
    living_group, pet_group, fish_group,
] + living_events
preset = {
    'BTTPresetName': 'Touch Bar System Monitor',
    'BTTPresetUUID': identifier('preset'),
    'BTTPresetContent': [{'BTTAppBundleIdentifier': 'BT.G', 'BTTAppName': 'Global', 'BTTTriggers': content}],
    'BTTPresetSnapAreas': [],
}
(stage / 'Touch Bar System Monitor.bttpreset').write_text(json.dumps(preset, ensure_ascii=False, indent=2) + '\n')
(stage / 'ids.json').write_text(json.dumps(dict(widget_ids, next=identifier('next-scene'), picker=identifier('picker-open'),
                                                   pin=identifier('scene-pin'), back=identifier('picker-back'),
                                                   random=identifier('picker-random'),
                                                   choices={row[0]: identifier('picker-' + row[0]) for row in scenes})))

# The contextual overlay is an independently disableable companion preset with no visible root items.
context_preset = {
    'BTTPresetName': 'Touch Bar Context Controls',
    'BTTPresetUUID': uid('prototype'),
    'BTTPresetContent': [{'BTTAppBundleIdentifier': 'BT.G', 'BTTAppName': 'Global',
                          'BTTTriggers': controls(destination, poll_source=widgets_source)}],
    'BTTPresetSnapAreas': [],
}
(stage / 'Touch Bar Context Controls.bttpreset').write_text(json.dumps(context_preset, ensure_ascii=False, indent=2) + '\n')
