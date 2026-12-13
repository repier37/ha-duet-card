export enum ThreedyPrinter {
    I3 = "I3",
    Cantilever = "Cantilever",
    CoreXY = "CoreXY"
}

export enum ThreedyTheme {
    Default = "Default",
    Neumorphic = "Neumorphic"
}

export enum ThreedyCondition {
    Status = "Status",
    ETA = "ETA",
    Elapsed = "Elapsed",
    Hotend = "Hotend",
    Hotend2 = "Hotend2",
    Bed = "Bed",
    Remaining = "Remaining",
    Progress = 'Progress',
    Layer = 'Layer',
    File = 'File'

}

export enum ThreedyTemperatureUnit {
    F = "F",
    C = "C"
}


export type Enum = {
    [key: number]: any;
}

export type ThreedyConfig = {

    type: string,
    base_entity?: string,
    name?: string,
    printer_type?: ThreedyPrinter,
    monitored?: ThreedyCondition[],
    theme?: ThreedyTheme,
    font?: string,
    scale?: number,
    round_temperature?: boolean,
    round_time?: boolean
    temperature_unit?: ThreedyTemperatureUnit,
    use_24hr?: boolean,
    use_mqtt?: boolean,
    light_entity?: string,
    power_entity?: string,
    camera_entity?: string,
    always_show?: boolean;
    show_thumbnail?: boolean;   // default true: file thumbnail next to the %
    show_actions?: boolean;     // default true: pause / resume / cancel buttons
    vertical?: boolean;
    round?: boolean;
    printer_config?: any;
    twin_3d?: boolean;         // 3D view of the part (needs hass-Duet3D >= 0.3.0)
    twin_height?: number;      // height of the 3D view in px (default 320)
    filament_color?: string;   // colour of the part, #rrggbb (default natural PLA)
    bed_color?: string;        // colour of the print sheet, #rrggbb (default textured PEI)
}




/**

 From Home Assistant Frontend

 **/

import {
    HassEntities,
} from "home-assistant-js-websocket";

export interface HomeAssistant {
    states: HassEntities;
    callService (domain: string, service: string, serviceData?: object, target?: any): Promise<any>;
    [propName: string] : any;
}
