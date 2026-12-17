/** Reference texts: every other language has the same keys (checked by TypeScript). */
export const en = {
    'stat.status': 'Status',
    'stat.eta': 'ETA',
    'stat.elapsed': 'Elapsed',
    'stat.remaining': 'Remaining',
    'stat.bed': 'Bed',
    'stat.hotend': 'Hotend',
    'stat.hotend2': 'Hotend 2',
    'stat.layer': 'Layer',
    'stat.file': 'File',

    'status.processing': 'Printing',
    'status.simulating': 'Simulating',
    'status.pausing': 'Pausing',
    'status.paused': 'Paused',
    'status.resuming': 'Resuming',
    'status.cancelling': 'Cancelling',
    'status.changingTool': 'Changing tool',
    'status.idle': 'Idle',
    'status.busy': 'Busy',
    'status.starting': 'Starting',
    'status.updating': 'Updating',
    'status.halted': 'Emergency stop',
    'status.off': 'Off',
    'status.disconnected': 'Disconnected',
    'status.offline': 'Offline',
    'status.unknown': 'Unknown',

    'action.pause': 'Pause',
    'action.resume': 'Resume',
    'action.cancel': 'Cancel',
    'action.cancel_confirm': 'Cancel the current print? It cannot be resumed.',

    'card.no_name': '(no name)',
    'unit.day': 'd',

    'twin.loading_view': 'Loading the 3D view…',
    'twin.integration_required': 'Duet3D integration 0.3.0 or later is required',
    'twin.reading_gcode': 'Reading the G-code from the Duet…',
    'twin.unreadable_gcode': 'Unreadable G-code',
    'twin.no_print': 'No print',
    'twin.loading_part': 'Loading the part…',
    'twin.part_unavailable': 'Part unavailable ({error})',
};

export type TextKey = keyof typeof en;

export type Texts = { [key in TextKey]: string };
